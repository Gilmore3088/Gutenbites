import type { SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";
import { personaNames } from "@/lib/engine-config";

const SIGNED_URL_SECONDS = 3600;
const EPISODE_CHAPTER_NUM = 1;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReviewAudio {
  title: string;
  author: string;
  personas: string[];
  durationSecs: number;
  audioUrl: string;
}

/**
 * Loads what the audio review page shows. The audio is not public before
 * publishing, so the player gets a short-lived signed link instead.
 */
export async function loadReviewAudio(db: SupabaseClient, approvalId: string): Promise<ReviewAudio | null> {
  if (!UUID_PATTERN.test(approvalId)) return null;

  const { data: approval } = await db
    .from("approvals")
    .select("title_id, kind")
    .eq("id", approvalId)
    .maybeSingle();
  if (!approval || approval.kind !== "audio") return null;

  const { data: title } = await db
    .from("titles")
    .select("title, author, persona_slugs")
    .eq("id", approval.title_id)
    .maybeSingle();
  const { data: episode } = await db
    .from("chapters")
    .select("audio_final_r2_key, duration_secs")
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
  return {
    title: title.title,
    author: title.author,
    personas: ((title.persona_slugs as string[] | null) ?? []).map((slug) => names[slug] ?? slug),
    durationSecs: episode.duration_secs ?? 0,
    audioUrl: signed.signedUrl,
  };
}
