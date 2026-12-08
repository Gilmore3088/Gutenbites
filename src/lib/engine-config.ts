import engineJson from "../../config/engine.json";
import personasJson from "../../config/personas.json";
import type { EngineConfig, Persona } from "../pipeline/episode/types";

// GitHub Actions passes unset variables as empty strings, so empty counts as unset (|| not ??).
type Env = Record<string, string | undefined>;

const TOKENS_PER_MILLION = 1_000_000;
const CHARS_PER_MILLION = 1_000_000;

function voiceEnvName(slug: string): string {
  return `PERSONA_VOICE_${slug.toUpperCase().replace(/-/g, "_")}`;
}

function requireEnv(env: Env, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Model name for the older chapter-narration path, kept out of code (AD-6). */
export function legacyClaudeModel(env: Env = process.env): string {
  return env.CLAUDE_LEGACY_MODEL || engineJson.models.legacy;
}

export function ttsProvider(env: Env = process.env): string {
  if (env.MOCK_TTS === "true") return "mock";
  return env.TTS_PROVIDER || engineJson.tts.provider;
}

export function ttsModel(env: Env = process.env): string {
  const models: Record<string, string> = engineJson.tts.models;
  const provider = ttsProvider(env);
  const model = env.TTS_MODEL || models[provider];
  if (!model) throw new Error(`No narration model configured for provider "${provider}"`);
  return model;
}

export function defaultPersonaSlug(env: Env = process.env): string {
  return env.DEFAULT_PERSONA || personasJson.defaultPersona;
}

/** Persona display names by slug; needs no environment, so the website can use it. */
export function personaNames(): Record<string, string> {
  return Object.fromEntries(personasJson.personas.map((p) => [p.slug, p.name]));
}

/**
 * Builds the worker's configuration from config/*.json, with environment
 * variables taking precedence. Nothing here is a secret; keys stay in env.
 */
export function loadEngineConfig(env: Env = process.env): EngineConfig {
  const personas: Persona[] = personasJson.personas.map((persona) => ({
    ...persona,
    voice: env[voiceEnvName(persona.slug)] || persona.voice,
  }));

  return {
    models: {
      script: env.CLAUDE_SCRIPT_MODEL || engineJson.models.script,
      review: env.CLAUDE_REVIEW_MODEL || engineJson.models.review,
      summary: env.CLAUDE_SUMMARY_MODEL || engineJson.models.summary,
      tts: ttsModel(env),
    },
    ttsProvider: ttsProvider(env),
    prices: {
      claude: engineJson.prices.claude,
      ttsPerMillionChars: engineJson.prices.ttsPerMillionChars,
    },
    script: { ...engineJson.script },
    audio: { ...engineJson.audio },
    limits: { ...engineJson.limits },
    defaultPersona: defaultPersonaSlug(env),
    defaultPair: [...personasJson.defaultPair],
    personas,
    email: {
      owner: requireEnv(env, "OWNER_EMAIL"),
      from: env.EMAIL_FROM || engineJson.email.from,
    },
    siteUrl: requireEnv(env, "SITE_URL").replace(/\/+$/, ""),
  };
}

export function claudeCostUsd(
  config: EngineConfig, model: string, inputTokens: number, outputTokens: number
): { input: number; output: number } {
  const price = config.prices.claude[model];
  if (!price) {
    throw new Error(`No price configured for model "${model}"; add it to config/engine.json`);
  }
  return {
    input: (inputTokens * price.inputPerMillionTokens) / TOKENS_PER_MILLION,
    output: (outputTokens * price.outputPerMillionTokens) / TOKENS_PER_MILLION,
  };
}

export function ttsCostUsd(config: EngineConfig, charCount: number): number {
  const price = config.prices.ttsPerMillionChars[config.ttsProvider];
  if (price === undefined) {
    throw new Error(
      `No price configured for narration provider "${config.ttsProvider}"; add it to config/engine.json`
    );
  }
  return (charCount * price) / CHARS_PER_MILLION;
}
