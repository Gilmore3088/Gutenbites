import { MockEmailSender } from "../../../lib/email";
import type {
  AudioTools, Deps, EngineConfig, Gutenberg, Llm, LlmRequest, LlmResponse, Persona, Tts,
} from "../types";
import { MemoryStorage, MemoryStore } from "./memory";

export const SPOKEN_WORDS_PER_MINUTE = 150;
const SECONDS_PER_MINUTE = 60;
const WORDS_PER_SENTENCE = 15;

export const PUBLIC_DOMAIN_RDF = `<rdf:RDF>
  <dcterms:title>Pride and Prejudice</dcterms:title>
  <pgterms:name>Austen, Jane</pgterms:name>
  <dcterms:rights>Public domain in the USA.</dcterms:rights>
  <rdf:value>en</rdf:value>
</rdf:RDF>`;

export const COPYRIGHTED_RDF = PUBLIC_DOMAIN_RDF.replace(
  "Public domain in the USA.",
  "Copyrighted. Read the copyright notice inside this book for details."
);

export const BOOK_TEXT = [
  "*** START OF THE PROJECT GUTENBERG EBOOK PRIDE AND PREJUDICE ***",
  "It is a truth universally acknowledged, that a single man in possession",
  "of a good fortune, must be in want of a wife.",
  "*** END OF THE PROJECT GUTENBERG EBOOK PRIDE AND PREJUDICE ***",
].join("\n");

export const TEST_PERSONAS: Persona[] = [
  {
    slug: "margo-vale", name: "Margo Vale", identity: "A retired English teacher",
    style: "Warm and unhurried", catchphrase: "Here is what nobody tells you in school.",
    bestWith: "Austen", voice: "voice-margo",
  },
  {
    slug: "felix-okafor", name: "Felix Okafor", identity: "A quiz champion",
    style: "Fast and funny", catchphrase: "Okay, hear me out.",
    bestWith: "Adventure", voice: "voice-felix",
  },
];

export function testConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return {
    models: { script: "script-model", review: "review-model", summary: "summary-model", tts: "tts-model" },
    ttsProvider: "mock",
    prices: {
      claude: {
        "script-model": { inputPerMillionTokens: 3, outputPerMillionTokens: 15 },
        "review-model": { inputPerMillionTokens: 3, outputPerMillionTokens: 15 },
        "summary-model": { inputPerMillionTokens: 1, outputPerMillionTokens: 5 },
      },
      ttsPerMillionChars: { mock: 15 },
    },
    script: {
      minWords: 1500, maxWords: 4500, targetWords: 3000, maxRewrites: 3,
      maxInputChars: 500_000, summaryPartChars: 150_000, maxOutputTokens: 8192,
    },
    audio: { minSecs: 600, maxSecs: 1800 },
    limits: { maxStepFailures: 3, maxRegenerations: 3, maxRejections: 3, reminderAfterDays: 2, bookCeilingUsd: 5, defaultMonthlyLimitUsd: 25 },
    defaultPersona: "margo-vale",
    personas: TEST_PERSONAS.map((p) => ({ ...p })),
    email: { owner: "owner@example.test", from: "GutenBites <sender@example.test>" },
    siteUrl: "https://site.example.test",
    ...overrides,
  };
}

/** Builds a speaker-marked script with exactly `words` spoken words. */
export function makeScript(words: number, speaker = "MARGO VALE"): string {
  const lines: string[] = [];
  let remaining = words;
  while (remaining > 0) {
    const sentences: string[] = [];
    for (let s = 0; s < 4 && remaining > 0; s++) {
      const count = Math.min(WORDS_PER_SENTENCE, remaining);
      sentences.push(`${Array(count).fill("word").join(" ")}.`);
      remaining -= count;
    }
    lines.push(`${speaker}: ${sentences.join(" ")}`);
  }
  return lines.join("\n\n");
}

export class FakeLlm implements Llm {
  calls: LlmRequest[] = [];
  /** Word counts for successive script drafts; the last value repeats. */
  scriptWords: number[] = [3000];
  failNext = 0;

  private scriptDrafts = 0;
  private webCopies = 0;

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls.push(request);
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("writing service unavailable");
    }
    return { text: this.reply(request), inputTokens: 1000, outputTokens: 500 };
  }

  private reply(request: LlmRequest): string {
    if (request.prompt.includes("TASK: REVIEW")) return this.webCopy();
    if (request.prompt.includes("TASK: SUMMARY")) return "A summary of this part of the book.";
    const index = Math.min(this.scriptDrafts, this.scriptWords.length - 1);
    this.scriptDrafts++;
    return makeScript(this.scriptWords[index]);
  }

  /** The first web copy is fixed; each later one (after a rejection) differs from the one before. */
  private webCopy(): string {
    const take = ++this.webCopies;
    if (take === 1) {
      return [
        "TITLE: Pride and Prejudice in half an hour",
        "DESCRIPTION: Margo walks through the whole novel, from the first ball to the last letter.",
        "REVIEW:", "A warm, written review of the book.",
      ].join("\n");
    }
    return [
      `TITLE: Pride and Prejudice, take ${take}`,
      `DESCRIPTION: A new description of the episode, take ${take}.`,
      "REVIEW:", `A different review of the book, take ${take}.`,
    ].join("\n");
  }

  callsFor(task: "SCRIPT" | "REVISE" | "REVIEW" | "SUMMARY"): LlmRequest[] {
    return this.calls.filter((c) => c.prompt.includes(`TASK: ${task}`));
  }
}

export class FakeTts implements Tts {
  calls: Array<{ text: string; voice: string }> = [];
  failNext = 0;

  async synthesize(text: string, voice: string): Promise<{ audio: Buffer; charCount: number }> {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("narration service unavailable");
    }
    this.calls.push({ text, voice });
    const words = text.split(/\s+/).filter(Boolean).length;
    return { audio: Buffer.from(JSON.stringify({ words })), charCount: text.length };
  }
}

/** Measures "audio" made by FakeTts: each chunk carries its own word count. */
export class FakeAudioTools implements AudioTools {
  /** Fixed durations for successive calls; when empty, duration follows the word count. */
  durations: number[] = [];
  calls = 0;

  async finish(raw: Buffer): Promise<{ audio: Buffer; durationSecs: number }> {
    this.calls++;
    const fixed = this.durations.shift();
    if (fixed !== undefined) return { audio: raw, durationSecs: fixed };
    const chunks = raw.toString("utf8").match(/\{"words":\d+\}/g) ?? [];
    const words = chunks.reduce((sum, c) => sum + (JSON.parse(c) as { words: number }).words, 0);
    const durationSecs = Math.round((words / SPOKEN_WORDS_PER_MINUTE) * SECONDS_PER_MINUTE);
    return { audio: raw, durationSecs };
  }
}

export class FakeGutenberg implements Gutenberg {
  rdf = PUBLIC_DOMAIN_RDF;
  text = BOOK_TEXT;
  textFetches = 0;

  async fetchRdf(): Promise<string> {
    return this.rdf;
  }

  async fetchText(): Promise<string> {
    this.textFetches++;
    return this.text;
  }
}

export interface TestHarness extends Deps {
  store: MemoryStore;
  storage: MemoryStorage;
  llm: FakeLlm;
  tts: FakeTts;
  audio: FakeAudioTools;
  gutenberg: FakeGutenberg;
  email: MockEmailSender;
}

export function makeHarness(configOverrides: Partial<EngineConfig> = {}): TestHarness {
  const now = () => new Date("2026-12-08T12:00:00Z");
  const store = new MemoryStore();
  store.clock = now;
  return {
    store,
    storage: new MemoryStorage(),
    llm: new FakeLlm(),
    tts: new FakeTts(),
    audio: new FakeAudioTools(),
    gutenberg: new FakeGutenberg(),
    email: new MockEmailSender(),
    config: testConfig(configOverrides),
    now,
  };
}
