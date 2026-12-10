import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "fs";
import { loadEngineConfig, claudeCostUsd, ttsCostUsd } from "../../src/lib/engine-config";

const ENV = { OWNER_EMAIL: "owner@example.test", SITE_URL: "https://site.example.test/" };

describe("loadEngineConfig (AD-6, AD-8)", () => {
  it("loads the six Personas with Margo Vale as the default", () => {
    const config = loadEngineConfig(ENV);
    expect(config.personas.map((p) => p.slug)).toEqual([
      "margo-vale", "felix-okafor", "imogen-hale", "bram-alder", "nell-quince", "dee-marlow",
    ]);
    expect(config.defaultPersona).toBe("margo-vale");
    expect(config.defaultPair).toEqual(["margo-vale", "dee-marlow"]);
  });

  it("lets environment variables override model names and a Persona's voice", () => {
    const config = loadEngineConfig({
      ...ENV, CLAUDE_SCRIPT_MODEL: "some-other-model", TTS_MODEL: "other-tts",
      PERSONA_VOICE_MARGO_VALE: "voice-123",
    });
    expect(config.models.script).toBe("some-other-model");
    expect(config.models.tts).toBe("other-tts");
    expect(config.personas[0].voice).toBe("voice-123");
  });

  it("treats empty variables, as GitHub Actions passes unset ones, as not set", () => {
    const config = loadEngineConfig({
      ...ENV, EMAIL_FROM: "", TTS_PROVIDER: "", CLAUDE_SCRIPT_MODEL: "", PERSONA_VOICE_MARGO_VALE: "",
    });
    expect(config.email.from).toMatch(/onboarding@resend\.dev/);
    expect(config.ttsProvider).toBe("elevenlabs");
    expect(config.models.script).not.toBe("");
    expect(config.personas[0].voice).toBeNull();
  });

  it("takes the owner address from the environment and trims the site URL", () => {
    const config = loadEngineConfig(ENV);
    expect(config.email.owner).toBe("owner@example.test");
    expect(config.siteUrl).toBe("https://site.example.test");
  });

  it("fails clearly when the owner address is missing", () => {
    expect(() => loadEngineConfig({ SITE_URL: "https://x.test" })).toThrow(/OWNER_EMAIL/);
  });

  it("holds the approved limits: $25 a month, 1,500 to 4,500 words, 10 to 30 minutes, 3 tries", () => {
    const config = loadEngineConfig(ENV);
    expect(config.limits.defaultMonthlyLimitUsd).toBe(25);
    expect(config.limits.maxStepFailures).toBe(3);
    expect([config.script.minWords, config.script.maxWords]).toEqual([1500, 4500]);
    expect([config.audio.minSecs, config.audio.maxSecs]).toEqual([600, 1800]);
  });

  it("prices every configured Claude model and the narration provider", () => {
    const config = loadEngineConfig(ENV);
    for (const model of [config.models.script, config.models.review, config.models.summary]) {
      expect(config.prices.claude[model]).toBeDefined();
    }
    expect(config.prices.ttsPerMillionChars[config.ttsProvider]).toBeGreaterThan(0);
  });
});

describe("cost from usage (AD-7)", () => {
  const config = loadEngineConfig(ENV);

  it("computes Claude cost from token counts", () => {
    const price = config.prices.claude[config.models.script];
    const cost = claudeCostUsd(config, config.models.script, 1_000_000, 1_000_000);
    expect(cost.input + cost.output).toBeCloseTo(price.inputPerMillionTokens + price.outputPerMillionTokens, 8);
  });

  it("computes narration cost from character counts", () => {
    expect(ttsCostUsd(config, 1_000_000)).toBeCloseTo(config.prices.ttsPerMillionChars[config.ttsProvider], 8);
  });

  it("refuses to guess a price for an unknown model", () => {
    expect(() => claudeCostUsd(config, "unknown-model", 1, 1)).toThrow(/price/i);
  });
});

describe("repository hygiene", () => {
  it("keeps the owner's address out of the configuration files", () => {
    const personas = readFileSync("config/personas.json", "utf8");
    const engine = readFileSync("config/engine.json", "utf8");
    expect(personas + engine).not.toMatch(/@gmail|@outlook|@yahoo|@icloud/i);
  });

  it("keeps model names out of the worker's code (AD-6)", () => {
    const files = [
      "src/lib/claude.ts", "src/lib/tts.ts", "src/lib/engine-config.ts",
      "src/pipeline/episode/prompts.ts", "src/pipeline/episode/costs.ts",
      "src/pipeline/episode/steps/write.ts", "src/pipeline/episode/steps/narrate.ts",
      "src/pipeline/episode/adapters/services.ts",
    ];
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/claude-(opus|sonnet|haiku)|tts-1|eleven_/);
    }
  });

  it("runs no production from the website: no Vercel cron (AD-1)", () => {
    expect(readFileSync("vercel.json", "utf8")).not.toMatch(/cron/);
    expect(existsSync("src/app/api/cron/pipeline/route.ts")).toBe(false);
    const workflow = readFileSync(".github/workflows/production-worker.yml", "utf8");
    expect(workflow).toMatch(/schedule:/);
    expect(workflow).toMatch(/workflow_dispatch:/);
    expect(workflow).toMatch(/ffmpeg/);
  });
});
