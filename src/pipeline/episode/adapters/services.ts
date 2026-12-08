import { askClaude } from "../../../lib/claude";
import {
  downloadBufferFromR2, downloadFromR2, getPublicUrl, uploadBufferToR2, uploadToR2,
} from "../../../lib/r2";
import { synthesizeWithVoice } from "../../../lib/tts";
import type { EngineConfig, Gutenberg, Llm, Storage, Tts } from "../types";

const GUTENBERG_CACHE = "https://www.gutenberg.org/cache/epub";
const NOT_FOUND_PATTERN = /not found|does not exist|404/i;

async function fetchGutenbergFile(gutenbergId: number, extension: "rdf" | "txt"): Promise<string> {
  const response = await fetch(`${GUTENBERG_CACHE}/${gutenbergId}/pg${gutenbergId}.${extension}`);
  if (!response.ok) {
    throw new Error(`Project Gutenberg returned ${response.status} for Book ${gutenbergId} (.${extension})`);
  }
  return response.text();
}

export const gutenberg: Gutenberg = {
  fetchRdf: (id) => fetchGutenbergFile(id, "rdf"),
  fetchText: (id) => fetchGutenbergFile(id, "txt"),
};

/** Supabase Storage, through the existing helpers (named "r2" for historical reasons). */
export const supabaseStorage: Storage = {
  uploadText: (key, body) => uploadToR2(key, body, "text/plain"),
  uploadBuffer: (key, body, contentType) => uploadBufferToR2(key, body, contentType),
  downloadText: (key) => downloadFromR2(key),
  downloadBuffer: (key) => downloadBufferFromR2(key),
  publicUrl: (key) => getPublicUrl(key),
  async tryDownloadText(key) {
    try {
      return await downloadFromR2(key);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (NOT_FOUND_PATTERN.test(message)) return null;
      throw err;
    }
  },
};

export const claudeLlm: Llm = {
  complete: (request) =>
    askClaude(request.prompt, { model: request.model, system: request.system, maxTokens: request.maxTokens }),
};

export function createTts(config: EngineConfig): Tts {
  return {
    synthesize: (text, voice) =>
      synthesizeWithVoice(text, { provider: config.ttsProvider, model: config.models.tts, voice }),
  };
}
