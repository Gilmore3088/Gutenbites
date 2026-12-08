/**
 * Shared contracts for the content-engine production line (epic E01).
 * Every outside service sits behind one of these interfaces so the worker can
 * be tested, and run end to end, without touching a paid service.
 */

export interface Persona {
  slug: string;
  name: string;
  identity: string;
  style: string;
  catchphrase: string | null;
  bestWith: string;
  /** Narration voice id for the configured narration service; null until the owner picks one. */
  voice: string | null;
}

export interface ScriptLine {
  /** Persona slug of the speaker (AD-8). */
  persona: string;
  text: string;
}

export interface Book {
  id: string;
  gutenbergId: number;
  title: string;
  author: string;
  feedSlug: string;
  status: string;
  personaSlugs: string[];
  rawKey: string | null;
  cleanKey: string | null;
  scriptText: string | null;
  reviewText: string | null;
  scriptTargetWords: number | null;
  regenCount: number;
  /** Times the owner has rejected this Book's audio since it was last named. */
  rejectCount: number;
  /** Times the owner has rejected this Book's Final post since it was last named. */
  postRejectCount: number;
  /** Whether someone changed this Book's text, audio or state by hand; null until recorded. */
  neededManualFix: boolean | null;
  publishedAt: string | null;
  retryCount: number;
  errorMsg: string | null;
  totalCostUsd: number;
}

export type BookPatch = Partial<Omit<Book, "id" | "gutenbergId">> & { language?: string };

export interface Episode {
  titleId: string;
  /** The Episode title, part of the web copy. */
  title: string;
  /** The Episode description, part of the web copy; null until it is written. */
  description: string | null;
  wordCount: number;
  audioRawKey: string | null;
  audioFinalKey: string | null;
  durationSecs: number | null;
  fileSizeBytes: number | null;
  ttsCharCount: number | null;
  /** The public address of the audio; null until the Episode is published. */
  audioUrl: string | null;
  publishedAt: string | null;
  status: string;
}

export type ApprovalKind = "audio" | "final_post";
export type ApprovalAnswer = "approved" | "rejected";

export interface Approval {
  id: string;
  titleId: string;
  kind: ApprovalKind;
  attempt: number;
  answer: ApprovalAnswer | null;
  /** The owner's optional note on a rejection. */
  reason: string | null;
  requestedAt: string | null;
  remindedAt: string | null;
  answeredAt: string | null;
}

export interface CostEntry {
  titleId: string;
  step: string;
  service: string;
  units: number;
  unitKind: "input_tokens" | "output_tokens" | "characters";
  costUsd: number;
}

export interface FeedMusic {
  introMusicKey: string | null;
  outroMusicKey: string | null;
}

export interface Store {
  findBookByGutenbergId(gutenbergId: number): Promise<Book | null>;
  createBook(input: { gutenbergId: number; feedSlug: string; personaSlugs: string[] }): Promise<Book>;
  getBook(id: string): Promise<Book>;
  listActiveBooks(): Promise<Book[]>;
  updateBook(id: string, patch: BookPatch): Promise<void>;
  /** Moves a Book from one state to the next, clears its failure count and logs the change. */
  transition(id: string, from: string, to: string, patch?: BookPatch, meta?: Record<string, unknown>): Promise<void>;
  getFeed(slug: string): Promise<FeedMusic | null>;
  saveEpisode(titleId: string, patch: Partial<Omit<Episode, "titleId">>): Promise<void>;
  getEpisode(titleId: string): Promise<Episode | null>;
  addCost(entry: CostEntry): Promise<void>;
  bookCost(titleId: string): Promise<number>;
  monthSpend(now: Date): Promise<number>;
  getSpendLimit(): Promise<number | null>;
  createApproval(titleId: string, kind: ApprovalKind, attempt: number): Promise<Approval>;
  /** The newest approval record of this kind for the Book, if any. */
  latestApproval(titleId: string, kind: ApprovalKind): Promise<Approval | null>;
  markApprovalRequested(id: string, at: Date): Promise<void>;
  getApproval(id: string): Promise<Approval | null>;
  /** Saves the owner's answer only if none exists yet; false means an earlier answer stands (AD-5). */
  recordAnswer(id: string, answer: ApprovalAnswer, reason: string | null, at: Date): Promise<boolean>;
  markApprovalReminded(id: string, at: Date): Promise<void>;
  logEvent(titleId: string, type: string, from: string | null, to: string | null, meta?: Record<string, unknown>): Promise<void>;
  countEvents(titleId: string, type: string): Promise<number>;
}

export interface Storage {
  uploadText(key: string, body: string): Promise<void>;
  uploadBuffer(key: string, body: Buffer, contentType: string): Promise<void>;
  downloadText(key: string): Promise<string>;
  downloadBuffer(key: string): Promise<Buffer>;
  /** Returns null when the file does not exist. */
  tryDownloadText(key: string): Promise<string | null>;
  /** The address listeners use for a published file. */
  publicUrl(key: string): string;
}

export interface LlmRequest {
  model: string;
  system: string;
  prompt: string;
  maxTokens: number;
}

export interface LlmResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface Llm {
  complete(request: LlmRequest): Promise<LlmResponse>;
}

export interface Tts {
  synthesize(text: string, voice: string): Promise<{ audio: Buffer; charCount: number }>;
}

export interface AudioTools {
  finish(
    raw: Buffer,
    music: { intro: Buffer | null; outro: Buffer | null }
  ): Promise<{ audio: Buffer; durationSecs: number }>;
}

export interface Gutenberg {
  fetchRdf(gutenbergId: number): Promise<string>;
  fetchText(gutenbergId: number): Promise<string>;
}

export interface EmailMessage {
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<{ id: string | null }>;
}

export interface ModelPrice {
  inputPerMillionTokens: number;
  outputPerMillionTokens: number;
}

export interface EngineConfig {
  models: { script: string; review: string; summary: string; tts: string };
  ttsProvider: string;
  prices: {
    claude: Record<string, ModelPrice>;
    ttsPerMillionChars: Record<string, number>;
  };
  script: {
    minWords: number;
    maxWords: number;
    targetWords: number;
    maxRewrites: number;
    maxInputChars: number;
    summaryPartChars: number;
    maxOutputTokens: number;
  };
  audio: { minSecs: number; maxSecs: number };
  limits: {
    maxStepFailures: number;
    maxRegenerations: number;
    maxRejections: number;
    reminderAfterDays: number;
    bookCeilingUsd: number;
    defaultMonthlyLimitUsd: number;
  };
  defaultPersona: string;
  /** The two Personas of a two-host Episode when the owner names none. */
  defaultPair: string[];
  personas: Persona[];
  email: { owner: string; from: string };
  siteUrl: string;
}

export interface Deps {
  store: Store;
  storage: Storage;
  llm: Llm;
  tts: Tts;
  audio: AudioTools;
  gutenberg: Gutenberg;
  email: EmailSender;
  config: EngineConfig;
  now: () => Date;
}

/** Thrown by a step when retrying cannot help; the Book is stopped at once. */
export class StopBookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StopBookError";
  }
}

export type StepOutcome = "advanced" | "waiting" | "held";

export type Step = (book: Book, deps: Deps) => Promise<StepOutcome>;
