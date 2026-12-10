import { execSync } from "child_process";
import { readFileSync, unlinkSync, mkdtempSync } from "fs";
import path from "path";
import os from "os";
import { ttsModel, ttsProvider } from "./engine-config";

const MAX_CHUNK_CHARS = 4096; // OpenAI per-request cap, the lowest of the providers
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [1000, 5000, 15000];
const TTS_PROVIDER = ttsProvider(); // "elevenlabs" | "openai" | "mock"
// Lower stability lets the voice vary its delivery; higher values sound flat
const VOICE_SETTINGS = { stability: 0.35, similarity_boost: 0.75 };

export function chunkTextBySentence(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+[\s]*/g) || [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current.length + sentence.length > MAX_CHUNK_CHARS && current.length > 0) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim().length > 0) chunks.push(current.trim());
  return chunks;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateMockAudio(): Buffer {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mock-tts-"));
  const outPath = path.join(tmpDir, "mock.mp3");
  try {
    execSync(
      `ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=stereo -t 3 -codec:a libmp3lame -b:a 128k "${outPath}"`,
      { stdio: "pipe" }
    );
    return readFileSync(outPath);
  } finally {
    try { unlinkSync(outPath); } catch {}
    try { require("fs").rmdirSync(tmpDir); } catch {}
  }
}

async function synthesizeOpenAI(
  text: string,
  voice: string,
  model: string
): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const response = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          input: text,
          voice: voice,
          response_format: "mp3",
          speed: 1.0,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`OpenAI TTS error ${response.status}: ${errorBody}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < MAX_RETRIES - 1) await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
  throw new Error(`OpenAI TTS failed after ${MAX_RETRIES} attempts: ${lastError?.message}`);
}

async function synthesizeElevenLabs(
  text: string,
  voiceId: string,
  model: string
): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set");

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text,
            model_id: model,
            voice_settings: VOICE_SETTINGS,
          }),
        }
      );

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`ElevenLabs error ${response.status}: ${errorBody}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < MAX_RETRIES - 1) await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
  throw new Error(`ElevenLabs failed after ${MAX_RETRIES} attempts: ${lastError?.message}`);
}

export async function synthesizeChunk(
  text: string,
  voiceId?: string
): Promise<{ audio: Buffer; charCount: number }> {
  if (TTS_PROVIDER === "mock") {
    return { audio: generateMockAudio(), charCount: text.length };
  }

  let audio: Buffer;

  if (TTS_PROVIDER === "openai") {
    // Opt-in only: OpenAI retires its narration model on 2027-01-06
    // Voice options: alloy, echo, fable, onyx, nova, shimmer
    const voice = process.env.OPENAI_TTS_VOICE ?? "onyx";
    audio = await synthesizeOpenAI(text, voice, ttsModel());
  } else {
    const voice = voiceId ?? process.env.ELEVENLABS_VOICE_ID ?? "";
    audio = await synthesizeElevenLabs(text, voice, ttsModel());
  }

  return { audio, charCount: text.length };
}

export interface VoiceRequest {
  provider: string;
  model: string;
  voice: string;
}

/** Narrates text in one named voice; the provider, model and voice all come from configuration. */
export async function synthesizeWithVoice(
  text: string,
  request: VoiceRequest
): Promise<{ audio: Buffer; charCount: number }> {
  const { provider, model, voice } = request;
  if (provider === "openai") {
    return { audio: await synthesizeOpenAI(text, voice, model), charCount: text.length };
  }
  if (provider === "elevenlabs") {
    return { audio: await synthesizeElevenLabs(text, voice, model), charCount: text.length };
  }
  throw new Error(`Unknown narration provider "${provider}"`);
}
