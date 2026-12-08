/**
 * Book states on the content-engine path (design: "Component and state flows").
 * A Book waits for the owner in audio_pending; story 3 adds the step for post_pending.
 */
export const EPISODE_STATES = [
  "queued", "ingested", "cleaned", "scripted", "narrated",
  "audio_pending", "audio_approved", "post_pending", "published",
] as const;

export const STOPPED_STATE = "stopped";
export const PUBLISHED_STATE = "published";

export type EpisodeState = (typeof EPISODE_STATES)[number] | typeof STOPPED_STATE;

/** States the worker acts on, with the step that runs from each. */
export const STEP_FOR_STATE: Record<string, string> = {
  queued: "ingest",
  ingested: "clean",
  cleaned: "write",
  scripted: "narrate",
  narrated: "finish",
  audio_pending: "await_audio",
  audio_approved: "post",
};

export const WORKER_STATES = Object.keys(STEP_FOR_STATE);
