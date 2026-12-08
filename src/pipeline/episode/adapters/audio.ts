import { execFileSync, execSync } from "child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { buildFfmpegCommand } from "../../postprocess";
import type { AudioTools, Tts } from "../types";

const SPOKEN_WORDS_PER_MINUTE = 150;
const SECONDS_PER_MINUTE = 60;

function withTempDir<T>(prefix: string, work: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  try {
    return work(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function probeDurationSecs(path: string): number {
  const output = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
    { encoding: "utf8" }
  ).trim();
  const seconds = parseFloat(output);
  if (!Number.isFinite(seconds)) throw new Error(`ffprobe could not measure the audio: "${output}"`);
  return Math.round(seconds);
}

/** Loudness-levels the narration, adds the Feed's music, and measures the result. Needs ffmpeg (AD-1). */
export const ffmpegAudioTools: AudioTools = {
  async finish(raw, music) {
    return withTempDir("gutenbites-episode-", (dir) => {
      const rawPath = join(dir, "raw.mp3");
      const finalPath = join(dir, "final.mp3");
      writeFileSync(rawPath, raw);

      let introMusicPath: string | null = null;
      let outroMusicPath: string | null = null;
      if (music.intro) {
        introMusicPath = join(dir, "intro.mp3");
        writeFileSync(introMusicPath, music.intro);
      }
      if (music.outro) {
        outroMusicPath = join(dir, "outro.mp3");
        writeFileSync(outroMusicPath, music.outro);
      }

      execSync(buildFfmpegCommand(rawPath, finalPath, { introMusicPath, outroMusicPath }), { stdio: "pipe" });
      return { audio: readFileSync(finalPath), durationSecs: probeDurationSecs(finalPath) };
    });
  },
};

/**
 * Free stand-in for narration (MOCK_TTS=true): silence as long as the text
 * would take to speak, so the length checks behave as they would for real.
 */
export const silentTts: Tts = {
  async synthesize(text) {
    const words = text.split(/\s+/).filter(Boolean).length;
    const seconds = Math.max(1, (words / SPOKEN_WORDS_PER_MINUTE) * SECONDS_PER_MINUTE);
    const audio = withTempDir("gutenbites-mock-tts-", (dir) => {
      const outPath = join(dir, "silence.mp3");
      execFileSync(
        "ffmpeg",
        ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", seconds.toFixed(2),
          "-codec:a", "libmp3lame", "-b:a", "32k", outPath],
        { stdio: "pipe" }
      );
      return readFileSync(outPath);
    });
    return { audio, charCount: text.length };
  },
};
