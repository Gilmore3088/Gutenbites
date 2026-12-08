/**
 * Book states on the content-engine path (design: "Component and state flows").
 * Stories 2 and 3 add the steps for audio_approved and post_pending.
 */
export const EPISODE_STATES = [
  "queued", "ingested", "cleaned", "scripted", "narrated",
  "audio_pending", "audio_approved", "post_pending", "published",
] as const;

export const STOPPED_STATE = "stopped";
export const PUBLISHED_STATE = "published";

export type EpisodeState = (typeof EPISODE_STATES)[number] | typeof STOPPED_STATE;

/** States the worker acts on in story 1, with the step that runs from each. */
export const STEP_FOR_STATE: Record<string, string> = {
  queued: "ingest",
  ingested: "clean",
  cleaned: "write",
  scripted: "narrate",
  narrated: "finish",
  audio_pending: "announce",
};

export const WORKER_STATES = Object.keys(STEP_FOR_STATE);
