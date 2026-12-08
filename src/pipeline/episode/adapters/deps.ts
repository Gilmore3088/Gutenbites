import { createEmailSender } from "../../../lib/email";
import { loadEngineConfig } from "../../../lib/engine-config";
import { getSupabase } from "../../../lib/supabase";
import type { Deps } from "../types";
import { ffmpegAudioTools, silentTts } from "./audio";
import { claudeLlm, createTts, gutenberg, supabaseStorage } from "./services";
import { SupabaseStore } from "./supabase-store";

/** Wires the worker to the real services named in the environment. */
export function buildDeps(env: Record<string, string | undefined> = process.env): Deps {
  const config = loadEngineConfig(env);
  return {
    store: new SupabaseStore(getSupabase()),
    storage: supabaseStorage,
    llm: claudeLlm,
    tts: config.ttsProvider === "mock" ? silentTts : createTts(config),
    audio: ffmpegAudioTools,
    gutenberg,
    email: createEmailSender(env),
    config,
    now: () => new Date(),
  };
}
