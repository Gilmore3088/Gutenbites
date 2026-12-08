import { draftKey } from "./write";
import { StopBookError } from "../types";
import type { Book, Deps, Episode, StepOutcome } from "../types";

const AUDIO_KIND = "audio";
/** Keep a regenerated script this far inside the word range so it does not miss again. */
const RANGE_MARGIN = 0.1;

function nextTargetWords(deps: Deps, episode: Episode, durationSecs: number): number {
  const { minWords, maxWords } = deps.config.script;
  const { minSecs, maxSecs } = deps.config.audio;
  const targetSecs = (minSecs + maxSecs) / 2;
  const scaled = Math.round(episode.wordCount * (targetSecs / Math.max(durationSecs, 1)));
  const floor = Math.ceil(minWords * (1 + RANGE_MARGIN));
  const ceiling = Math.floor(maxWords * (1 - RANGE_MARGIN));
  return Math.min(Math.max(scaled, floor), ceiling);
}

/** E01-REQ-27: audio outside 10 to 30 minutes sends the Book back for a new script and narration. */
async function regenerate(book: Book, episode: Episode, durationSecs: number, deps: Deps): Promise<StepOutcome> {
  const { store, storage, config } = deps;
  const minutes = (durationSecs / 60).toFixed(1);

  if (book.regenCount >= config.limits.maxRegenerations) {
    throw new StopBookError(
      `The audio was ${minutes} minutes after ${config.limits.maxRegenerations} regenerations; it must be 10 to 30 minutes`
    );
  }

  if (book.scriptText) await storage.uploadText(draftKey(book, book.regenCount), book.scriptText);
  const scriptTargetWords = nextTargetWords(deps, episode, durationSecs);

  await store.logEvent(book.id, "regenerate", "narrated", "cleaned", {
    duration_secs: durationSecs, script_target_words: scriptTargetWords, attempt: book.regenCount + 1,
  });
  await store.transition(book.id, "narrated", "cleaned", {
    scriptText: null, scriptTargetWords, regenCount: book.regenCount + 1,
  });
  return "advanced";
}

/** narrated -> audio pending: finishes the audio with ffmpeg and checks its length. */
export async function finishStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, storage, audio, config } = deps;

  const episode = await store.getEpisode(book.id);
  if (!episode?.audioRawKey) throw new Error(`Book ${book.id} has no narration saved`);

  const feed = await store.getFeed(book.feedSlug);
  const raw = await storage.downloadBuffer(episode.audioRawKey);
  const finished = await audio.finish(raw, {
    intro: feed?.introMusicKey ? await storage.downloadBuffer(feed.introMusicKey) : null,
    outro: feed?.outroMusicKey ? await storage.downloadBuffer(feed.outroMusicKey) : null,
  });

  const { minSecs, maxSecs } = config.audio;
  if (finished.durationSecs < minSecs || finished.durationSecs > maxSecs) {
    return regenerate(book, episode, finished.durationSecs, deps);
  }

  const audioFinalKey = `audio/final/${book.gutenbergId}/episode.mp3`;
  await storage.uploadBuffer(audioFinalKey, finished.audio, "audio/mpeg");
  await store.saveEpisode(book.id, {
    audioFinalKey,
    durationSecs: finished.durationSecs,
    fileSizeBytes: finished.audio.length,
    status: "audio_pending",
  });

  // Reuse an approval this step created on an earlier, interrupted try; otherwise open a new one.
  const latest = await store.latestApproval(book.id, AUDIO_KIND);
  const isUnsent = latest !== null && latest.requestedAt === null && latest.answer === null;
  if (!isUnsent) {
    await store.createApproval(book.id, AUDIO_KIND, (latest?.attempt ?? 0) + 1);
  }

  await store.transition(book.id, "narrated", "audio_pending", {}, {
    duration_secs: finished.durationSecs,
    cost_usd: await store.bookCost(book.id),
  });
  return "advanced";
}
