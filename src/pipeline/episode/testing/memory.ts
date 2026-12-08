import type { Chapter, Title } from "../../../lib/supabase";
import { WORKER_STATES } from "../states";
import type {
  Approval, ApprovalAnswer, ApprovalKind, Book, BookPatch, CostEntry, Episode, FeedMusic, Storage, Store,
} from "../types";

export interface LoggedEvent {
  titleId: string;
  type: string;
  from: string | null;
  to: string | null;
  meta: Record<string, unknown>;
}

/** In-memory stand-in for the database, used by tests and the mock end-to-end run. */
export class MemoryStore implements Store {
  books: Book[] = [];
  episodes: Episode[] = [];
  approvals: Approval[] = [];
  costs: Array<CostEntry & { createdAt: Date }> = [];
  events: LoggedEvent[] = [];
  feeds: Record<string, FeedMusic> = { classics: { introMusicKey: null, outroMusicKey: null } };
  spendLimit: number | null = 25;
  clock: () => Date = () => new Date();
  private nextId = 1;

  private id(prefix: string): string {
    return `${prefix}-${this.nextId++}`;
  }

  private find(id: string): Book {
    const book = this.books.find((b) => b.id === id);
    if (!book) throw new Error(`Book not found: ${id}`);
    return book;
  }

  async findBookByGutenbergId(gutenbergId: number): Promise<Book | null> {
    const book = this.books.find((b) => b.gutenbergId === gutenbergId);
    return book ? { ...book } : null;
  }

  async createBook(input: { gutenbergId: number; feedSlug: string; personaSlugs: string[] }): Promise<Book> {
    const book: Book = {
      id: this.id("book"),
      gutenbergId: input.gutenbergId,
      title: `Gutenberg #${input.gutenbergId}`,
      author: "Unknown",
      feedSlug: input.feedSlug,
      status: "queued",
      personaSlugs: input.personaSlugs,
      rawKey: null,
      cleanKey: null,
      scriptText: null,
      reviewText: null,
      scriptTargetWords: null,
      regenCount: 0,
      rejectCount: 0,
      postRejectCount: 0,
      neededManualFix: null,
      publishedAt: null,
      retryCount: 0,
      errorMsg: null,
      totalCostUsd: 0,
    };
    this.books.push(book);
    return { ...book };
  }

  async getBook(id: string): Promise<Book> {
    return { ...this.find(id) };
  }

  async listActiveBooks(): Promise<Book[]> {
    return this.books.filter((b) => WORKER_STATES.includes(b.status)).map((b) => ({ ...b }));
  }

  async updateBook(id: string, patch: BookPatch): Promise<void> {
    const { language: _language, ...rest } = patch;
    Object.assign(this.find(id), rest);
  }

  async transition(
    id: string, from: string, to: string, patch: BookPatch = {}, meta: Record<string, unknown> = {}
  ): Promise<void> {
    const book = this.find(id);
    if (book.status !== from) {
      throw new Error(`State transition failed: book ${id} is not in state ${from}`);
    }
    await this.updateBook(id, { ...patch, status: to, retryCount: 0, errorMsg: null });
    await this.logEvent(id, "state_transition", from, to, meta);
  }

  async getFeed(slug: string): Promise<FeedMusic | null> {
    return this.feeds[slug] ?? null;
  }

  async saveEpisode(titleId: string, patch: Partial<Omit<Episode, "titleId">>): Promise<void> {
    let episode = this.episodes.find((e) => e.titleId === titleId);
    if (!episode) {
      episode = {
        titleId, title: "", description: null, wordCount: 0, audioRawKey: null, audioFinalKey: null,
        durationSecs: null, fileSizeBytes: null, ttsCharCount: null, audioUrl: null, publishedAt: null,
        status: "pending",
      };
      this.episodes.push(episode);
    }
    Object.assign(episode, patch);
  }

  async getEpisode(titleId: string): Promise<Episode | null> {
    const episode = this.episodes.find((e) => e.titleId === titleId);
    return episode ? { ...episode } : null;
  }

  async addCost(entry: CostEntry): Promise<void> {
    this.costs.push({ ...entry, createdAt: this.clock() });
    this.find(entry.titleId).totalCostUsd = await this.bookCost(entry.titleId);
  }

  async bookCost(titleId: string): Promise<number> {
    return this.costs.filter((c) => c.titleId === titleId).reduce((sum, c) => sum + c.costUsd, 0);
  }

  async monthSpend(now: Date): Promise<number> {
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    return this.costs
      .filter((c) => c.createdAt.getTime() >= monthStart)
      .reduce((sum, c) => sum + c.costUsd, 0);
  }

  async getSpendLimit(): Promise<number | null> {
    return this.spendLimit;
  }

  async createApproval(titleId: string, kind: ApprovalKind, attempt: number): Promise<Approval> {
    const approval: Approval = {
      id: this.id("approval"), titleId, kind, attempt, answer: null, reason: null,
      requestedAt: null, remindedAt: null, answeredAt: null,
    };
    this.approvals.push(approval);
    return { ...approval };
  }

  async latestApproval(titleId: string, kind: ApprovalKind): Promise<Approval | null> {
    const matching = this.approvals
      .filter((a) => a.titleId === titleId && a.kind === kind)
      .sort((a, b) => b.attempt - a.attempt);
    return matching.length > 0 ? { ...matching[0] } : null;
  }

  private findApproval(id: string): Approval {
    const approval = this.approvals.find((a) => a.id === id);
    if (!approval) throw new Error(`Approval not found: ${id}`);
    return approval;
  }

  async markApprovalRequested(id: string, at: Date): Promise<void> {
    this.findApproval(id).requestedAt = at.toISOString();
  }

  async getApproval(id: string): Promise<Approval | null> {
    const approval = this.approvals.find((a) => a.id === id);
    return approval ? { ...approval } : null;
  }

  async recordAnswer(id: string, answer: ApprovalAnswer, reason: string | null, at: Date): Promise<boolean> {
    const approval = this.findApproval(id);
    if (approval.answer !== null) return false;
    Object.assign(approval, { answer, reason, answeredAt: at.toISOString() });
    return true;
  }

  async markApprovalReminded(id: string, at: Date): Promise<void> {
    this.findApproval(id).remindedAt = at.toISOString();
  }

  async logEvent(
    titleId: string, type: string, from: string | null, to: string | null,
    meta: Record<string, unknown> = {}
  ): Promise<void> {
    this.events.push({ titleId, type, from, to, meta });
  }

  async countEvents(titleId: string, type: string): Promise<number> {
    return this.events.filter((e) => e.titleId === titleId && e.type === type).length;
  }

  /** The Book as its `titles` row, the way the public Feed and book page read it. */
  titleRow(id: string): Title {
    const book = this.find(id);
    const createdAt = this.clock().toISOString();
    const privateColumns = { script_text: book.scriptText, total_cost_usd: book.totalCostUsd };
    return {
      id: book.id, gutenberg_id: book.gutenbergId, title: book.title, author: book.author, language: "en",
      feed_slug: book.feedSlug, status: book.status as Title["status"], priority_score: 0,
      raw_r2_key: book.rawKey, clean_r2_key: book.cleanKey, intro_text: null, cover_art_url: null,
      seo_description: null, error_msg: book.errorMsg, retry_count: book.retryCount,
      published_at: book.publishedAt, created_at: createdAt, updated_at: createdAt,
      persona_slugs: book.personaSlugs, review_text: book.reviewText,
      // Private columns ride along, as in the real table, so tests can prove the public views drop them.
      ...privateColumns,
    };
  }

  /** The Book's Episode as its single `chapters` row (AD-4). */
  chapterRows(id: string): Chapter[] {
    return this.episodes.filter((e) => e.titleId === id).map((e) => ({
      id: `chapter-${e.titleId}`, title_id: e.titleId, chapter_num: 1, chapter_title: e.title,
      description: e.description, word_count: e.wordCount, text_r2_key: null,
      audio_raw_r2_key: e.audioRawKey, audio_final_r2_key: e.audioFinalKey, audio_url: e.audioUrl,
      duration_secs: e.durationSecs, file_size_bytes: e.fileSizeBytes, status: e.status,
      tts_char_count: e.ttsCharCount, pronunciation_hints: [], published_at: e.publishedAt,
      created_at: this.clock().toISOString(),
    }));
  }
}

export class MemoryStorage implements Storage {
  files = new Map<string, Buffer>();

  async uploadText(key: string, body: string): Promise<void> {
    this.files.set(key, Buffer.from(body, "utf8"));
  }

  async uploadBuffer(key: string, body: Buffer): Promise<void> {
    this.files.set(key, body);
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    const file = this.files.get(key);
    if (!file) throw new Error(`Storage download failed for ${key}: not found`);
    return file;
  }

  async downloadText(key: string): Promise<string> {
    return (await this.downloadBuffer(key)).toString("utf8");
  }

  async tryDownloadText(key: string): Promise<string | null> {
    const file = this.files.get(key);
    return file ? file.toString("utf8") : null;
  }

  publicUrl(key: string): string {
    return `https://storage.example.test/${key}`;
  }
}
