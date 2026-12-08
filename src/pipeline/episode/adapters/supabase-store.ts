import type { SupabaseClient } from "@supabase/supabase-js";
import { WORKER_STATES } from "../states";
import type {
  Approval, ApprovalAnswer, ApprovalKind, Book, BookPatch, CostEntry, Episode, FeedMusic, Store,
} from "../types";

const EPISODE_CHAPTER_NUM = 1; // AD-4: an Episode is the single chapter row of its Book.
const SPEND_LIMIT_KEY = "monthly_spend_limit_usd";

const BOOK_COLUMNS: Record<string, string> = {
  title: "title", author: "author", language: "language", feedSlug: "feed_slug", status: "status",
  personaSlugs: "persona_slugs", rawKey: "raw_r2_key", cleanKey: "clean_r2_key",
  scriptText: "script_text", reviewText: "review_text", scriptTargetWords: "script_target_words",
  regenCount: "regen_count", rejectCount: "audio_reject_count", postRejectCount: "post_reject_count",
  neededManualFix: "needed_manual_fix", publishedAt: "published_at",
  retryCount: "retry_count", errorMsg: "error_msg", totalCostUsd: "total_cost_usd",
};

const EPISODE_COLUMNS: Record<string, string> = {
  title: "chapter_title", description: "description", wordCount: "word_count", audioRawKey: "audio_raw_r2_key",
  audioUrl: "audio_url", publishedAt: "published_at",
  audioFinalKey: "audio_final_r2_key", durationSecs: "duration_secs",
  fileSizeBytes: "file_size_bytes", ttsCharCount: "tts_char_count", status: "status",
};

type Row = Record<string, unknown>;

function toColumns(patch: object, columns: Record<string, string>): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(patch)) {
    if (columns[key] && value !== undefined) row[columns[key]] = value;
  }
  return row;
}

function toBook(row: Row): Book {
  return {
    id: row.id as string,
    gutenbergId: row.gutenberg_id as number,
    title: row.title as string,
    author: row.author as string,
    feedSlug: row.feed_slug as string,
    status: row.status as string,
    personaSlugs: (row.persona_slugs as string[] | null) ?? [],
    rawKey: (row.raw_r2_key as string | null) ?? null,
    cleanKey: (row.clean_r2_key as string | null) ?? null,
    scriptText: (row.script_text as string | null) ?? null,
    reviewText: (row.review_text as string | null) ?? null,
    scriptTargetWords: (row.script_target_words as number | null) ?? null,
    regenCount: (row.regen_count as number | null) ?? 0,
    rejectCount: (row.audio_reject_count as number | null) ?? 0,
    postRejectCount: (row.post_reject_count as number | null) ?? 0,
    neededManualFix: (row.needed_manual_fix as boolean | null) ?? null,
    publishedAt: (row.published_at as string | null) ?? null,
    retryCount: (row.retry_count as number | null) ?? 0,
    errorMsg: (row.error_msg as string | null) ?? null,
    totalCostUsd: Number(row.total_cost_usd ?? 0),
  };
}

function toApproval(row: Row): Approval {
  return {
    id: row.id as string,
    titleId: row.title_id as string,
    kind: row.kind as ApprovalKind,
    attempt: row.attempt as number,
    answer: (row.answer as Approval["answer"]) ?? null,
    reason: (row.reason as string | null) ?? null,
    requestedAt: (row.requested_at as string | null) ?? null,
    remindedAt: (row.reminded_at as string | null) ?? null,
    answeredAt: (row.answered_at as string | null) ?? null,
  };
}

function check(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`${action} failed: ${error.message}`);
}

function sumCosts(rows: Row[] | null): number {
  return (rows ?? []).reduce((sum, row) => sum + Number(row.cost_usd ?? 0), 0);
}

/** The worker's view of the database, on the existing Supabase tables plus migration 002. */
export class SupabaseStore implements Store {
  constructor(private readonly db: SupabaseClient) {}

  async findBookByGutenbergId(gutenbergId: number): Promise<Book | null> {
    const { data, error } = await this.db.from("titles").select("*").eq("gutenberg_id", gutenbergId).maybeSingle();
    check(error, "Looking up the Book");
    return data ? toBook(data) : null;
  }

  async createBook(input: { gutenbergId: number; feedSlug: string; personaSlugs: string[] }): Promise<Book> {
    const { data, error } = await this.db.from("titles").insert({
      gutenberg_id: input.gutenbergId,
      feed_slug: input.feedSlug,
      persona_slugs: input.personaSlugs,
      status: "queued",
      title: `Gutenberg #${input.gutenbergId}`,
      author: "Unknown",
      language: "en",
    }).select("*").single();
    check(error, "Queueing the Book");
    return toBook(data as Row);
  }

  async getBook(id: string): Promise<Book> {
    const { data, error } = await this.db.from("titles").select("*").eq("id", id).single();
    check(error, `Loading Book ${id}`);
    return toBook(data as Row);
  }

  async listActiveBooks(): Promise<Book[]> {
    const { data, error } = await this.db.from("titles").select("*")
      .not("persona_slugs", "is", null)
      .in("status", WORKER_STATES)
      .order("created_at", { ascending: true });
    check(error, "Listing Books in production");
    return (data ?? []).map(toBook);
  }

  async updateBook(id: string, patch: BookPatch): Promise<void> {
    const { error } = await this.db.from("titles").update(toColumns(patch, BOOK_COLUMNS)).eq("id", id);
    check(error, `Updating Book ${id}`);
  }

  async transition(
    id: string, from: string, to: string, patch: BookPatch = {}, meta: Record<string, unknown> = {}
  ): Promise<void> {
    const row = toColumns({ ...patch, status: to, retryCount: 0, errorMsg: null }, BOOK_COLUMNS);
    const { data, error } = await this.db.from("titles").update(row).eq("id", id).eq("status", from).select("id");
    check(error, `State change ${from} -> ${to}`);
    if (!data || data.length === 0) {
      throw new Error(`State change failed: Book ${id} is not in state ${from}`);
    }
    await this.logEvent(id, "state_transition", from, to, meta);
  }

  async getFeed(slug: string): Promise<FeedMusic | null> {
    const { data, error } = await this.db.from("feeds").select("intro_music_r2, outro_music_r2").eq("slug", slug).maybeSingle();
    check(error, `Loading Feed ${slug}`);
    if (!data) return null;
    return { introMusicKey: data.intro_music_r2 ?? null, outroMusicKey: data.outro_music_r2 ?? null };
  }

  async saveEpisode(titleId: string, patch: Partial<Omit<Episode, "titleId">>): Promise<void> {
    const row = { ...toColumns(patch, EPISODE_COLUMNS), title_id: titleId, chapter_num: EPISODE_CHAPTER_NUM };
    const { error } = await this.db.from("chapters").upsert(row, { onConflict: "title_id,chapter_num" });
    check(error, "Saving the Episode");
  }

  async getEpisode(titleId: string): Promise<Episode | null> {
    const { data, error } = await this.db.from("chapters").select("*")
      .eq("title_id", titleId).eq("chapter_num", EPISODE_CHAPTER_NUM).maybeSingle();
    check(error, "Loading the Episode");
    if (!data) return null;
    return {
      titleId,
      title: data.chapter_title ?? "",
      description: data.description ?? null,
      wordCount: data.word_count ?? 0,
      audioRawKey: data.audio_raw_r2_key ?? null,
      audioFinalKey: data.audio_final_r2_key ?? null,
      durationSecs: data.duration_secs ?? null,
      fileSizeBytes: data.file_size_bytes ?? null,
      ttsCharCount: data.tts_char_count ?? null,
      audioUrl: data.audio_url ?? null,
      publishedAt: data.published_at ?? null,
      status: data.status,
    };
  }

  async addCost(entry: CostEntry): Promise<void> {
    const { error } = await this.db.from("book_costs").insert({
      title_id: entry.titleId, step: entry.step, service: entry.service,
      units: entry.units, unit_kind: entry.unitKind, cost_usd: entry.costUsd,
    });
    check(error, "Recording a cost");
    await this.updateBook(entry.titleId, { totalCostUsd: await this.bookCost(entry.titleId) });
  }

  async bookCost(titleId: string): Promise<number> {
    const { data, error } = await this.db.from("book_costs").select("cost_usd").eq("title_id", titleId);
    check(error, "Adding up the Book's cost");
    return sumCosts(data);
  }

  async monthSpend(now: Date): Promise<number> {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const { data, error } = await this.db.from("book_costs").select("cost_usd").gte("created_at", monthStart);
    check(error, "Adding up the month's spend");
    return sumCosts(data);
  }

  async getSpendLimit(): Promise<number | null> {
    const { data, error } = await this.db.from("settings").select("value").eq("key", SPEND_LIMIT_KEY).maybeSingle();
    check(error, "Reading the spend limit");
    const limit = Number(data?.value);
    return data && Number.isFinite(limit) ? limit : null;
  }

  async createApproval(titleId: string, kind: ApprovalKind, attempt: number): Promise<Approval> {
    const { data, error } = await this.db.from("approvals")
      .insert({ title_id: titleId, kind, attempt }).select("*").single();
    check(error, "Creating the approval record");
    return toApproval(data as Row);
  }

  async latestApproval(titleId: string, kind: ApprovalKind): Promise<Approval | null> {
    const { data, error } = await this.db.from("approvals").select("*")
      .eq("title_id", titleId).eq("kind", kind)
      .order("attempt", { ascending: false }).limit(1).maybeSingle();
    check(error, "Loading the approval record");
    return data ? toApproval(data) : null;
  }

  async markApprovalRequested(id: string, at: Date): Promise<void> {
    const { error } = await this.db.from("approvals").update({ requested_at: at.toISOString() }).eq("id", id);
    check(error, "Marking the approval as requested");
  }

  async getApproval(id: string): Promise<Approval | null> {
    const { data, error } = await this.db.from("approvals").select("*").eq("id", id).maybeSingle();
    check(error, "Loading the approval record");
    return data ? toApproval(data) : null;
  }

  async recordAnswer(id: string, answer: ApprovalAnswer, reason: string | null, at: Date): Promise<boolean> {
    // The "answer is null" filter makes the first answer win even if two arrive together (E01-REQ-28).
    const { data, error } = await this.db.from("approvals")
      .update({ answer, reason, answered_at: at.toISOString() })
      .eq("id", id).is("answer", null).select("id");
    check(error, "Saving the answer");
    return (data ?? []).length > 0;
  }

  async markApprovalReminded(id: string, at: Date): Promise<void> {
    const { error } = await this.db.from("approvals").update({ reminded_at: at.toISOString() }).eq("id", id);
    check(error, "Marking the approval as reminded");
  }

  async logEvent(
    titleId: string, type: string, from: string | null, to: string | null,
    meta: Record<string, unknown> = {}
  ): Promise<void> {
    const { error } = await this.db.from("pipeline_logs").insert({
      title_id: titleId, event_type: type, from_status: from, to_status: to, metadata: meta,
    });
    check(error, "Writing the pipeline log");
  }

  async countEvents(titleId: string, type: string): Promise<number> {
    const { count, error } = await this.db.from("pipeline_logs")
      .select("id", { count: "exact", head: true })
      .eq("title_id", titleId).eq("event_type", type);
    check(error, "Reading the pipeline log");
    return count ?? 0;
  }
}
