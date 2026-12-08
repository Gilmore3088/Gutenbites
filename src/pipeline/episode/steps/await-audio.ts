import { saveRejectedScript } from "../rejection";
import { announceStep } from "./announce";
import { remindIfDue } from "./reminder";
import { StopBookError } from "../types";
import type { Approval, Book, Deps, StepOutcome } from "../types";

/** E01-REQ-09: a rejection sends the Book back for a new script and a new narration. */
async function regenerateAfterRejection(book: Book, approval: Approval, deps: Deps): Promise<StepOutcome> {
  const { store, config } = deps;
  const rejections = book.rejectCount + 1;
  const maxRejections = config.limits.maxRejections;

  // E01-REQ-20: the third rejection stops the Book; no further audio is made.
  if (rejections >= maxRejections) {
    await store.logEvent(book.id, "rejection_limit", null, null, { approval_id: approval.id, rejections });
    throw new StopBookError(`You rejected the audio ${maxRejections} times, so no further audio was made`);
  }

  await saveRejectedScript(book, approval, deps);
  await store.transition(
    book.id, "audio_pending", "cleaned",
    { scriptText: null, regenCount: 0, rejectCount: rejections },
    { reason: "audio_rejected", approval_id: approval.id, rejections, note: approval.reason }
  );
  return "advanced";
}

/**
 * audio pending: the Book waits here for the owner (INV-1). The worker sends
 * the audio email once, then acts on the answer the approval page recorded.
 */
export async function awaitAudioStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store } = deps;

  const approval = await store.latestApproval(book.id, "audio");
  if (!approval) throw new Error(`Book ${book.id} is audio pending but has no approval record`);
  if (!approval.requestedAt) return announceStep(book, deps);

  if (approval.answer === "approved") {
    await store.transition(book.id, "audio_pending", "audio_approved", {}, { approval_id: approval.id });
    return "advanced";
  }
  if (approval.answer === "rejected") return regenerateAfterRejection(book, approval, deps);

  await remindIfDue(book, approval, deps);
  return "waiting";
}
