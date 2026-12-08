import { audioReminder } from "../emails";
import { saveRejectedScript } from "../rejection";
import { announceStep } from "./announce";
import { StopBookError } from "../types";
import type { Approval, Book, Deps, StepOutcome } from "../types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

/** E01-REQ-15: one reminder when the approval email is 2 days old, and no more after it. */
async function remindIfDue(book: Book, approval: Approval, deps: Deps): Promise<void> {
  const { store, email, config } = deps;
  if (approval.remindedAt || !approval.requestedAt) return;

  const ageMs = deps.now().getTime() - Date.parse(approval.requestedAt);
  if (ageMs < config.limits.reminderAfterDays * MS_PER_DAY) return;

  await email.send(audioReminder(deps, book, approval.id, config.limits.reminderAfterDays));
  await store.markApprovalReminded(approval.id, deps.now());
  await store.logEvent(book.id, "reminder_sent", null, null, { approval_id: approval.id, kind: approval.kind });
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
