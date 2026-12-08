import type { SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";
import { personaNames } from "@/lib/engine-config";

const SIGNED_URL_SECONDS = 3600;
const EPISODE_CHAPTER_NUM = 1;
/** The state in which each kind of approval waits for the owner's answer. */
const WAITING_STATE = { audio: "audio_pending", final_post: "post_pending" } as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isApprovalId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export interface ReviewAudio {
  approvalId: string;
  kind: "audio" | "final_post";
  title: string;
  author: string;
  personas: string[];
  durationSecs: number;
  audioUrl: string;
  /** The first answer given to this approval, if any; it stands (E01-REQ-28). */
  answer: "approved" | "rejected" | null;
  note: string | null;
  answeredAt: string | null;
  /** True while the Approve and Reject buttons should show. */
  canAnswer: boolean;
  /** The web copy, shown with the Final post only (E01-REQ-10). */
  episodeTitle: string | null;
  episodeDescription: string | null;
  reviewText: string | null;
}

/**
 * Loads what the approval page shows. The audio is not public before
 * publishing, so the player gets a short-lived signed link instead.
 */
export async function loadReviewAudio(db: SupabaseClient, approvalId: string): Promise<ReviewAudio | null> {
  if (!isApprovalId(approvalId)) return null;

  const { data: approval } = await db
    .from("approvals")
    .select("title_id, kind, answer, reason, requested_at, answered_at")
    .eq("id", approvalId)
    .maybeSingle();
  if (!approval || (approval.kind !== "audio" && approval.kind !== "final_post")) return null;

  const { data: title } = await db
    .from("titles")
    .select("title, author, persona_slugs, status, review_text")
    .eq("id", approval.title_id)
    .maybeSingle();
  const { data: episode } = await db
    .from("chapters")
    .select("audio_final_r2_key, duration_secs, chapter_title, description")
    .eq("title_id", approval.title_id)
    .eq("chapter_num", EPISODE_CHAPTER_NUM)
    .maybeSingle();
  if (!title || !episode?.audio_final_r2_key) return null;

  const { data: signed, error } = await db.storage
    .from(config.storage.bucket())
    .createSignedUrl(episode.audio_final_r2_key, SIGNED_URL_SECONDS);
  if (error || !signed) {
    throw new Error(`Could not create a link to the audio: ${error?.message ?? "no link returned"}`);
  }

  const names = personaNames();
  const isAudio = approval.kind === "audio";
  const answer = approval.answer ?? null;
  return {
    approvalId,
    kind: approval.kind,
    title: title.title,
    author: title.author,
    personas: ((title.persona_slugs as string[] | null) ?? []).map((slug) => names[slug] ?? slug),
    durationSecs: episode.duration_secs ?? 0,
    audioUrl: signed.signedUrl,
    answer,
    note: approval.reason ?? null,
    answeredAt: approval.answered_at ?? null,
    canAnswer: answer === null && Boolean(approval.requested_at)
      && title.status === WAITING_STATE[approval.kind as keyof typeof WAITING_STATE],
    episodeTitle: isAudio ? null : episode.chapter_title ?? null,
    episodeDescription: isAudio ? null : episode.description ?? null,
    reviewText: isAudio ? null : title.review_text ?? null,
  };
}
