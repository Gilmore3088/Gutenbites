import { StopBookError } from "../types";
import type { Approval, Book, Deps, StepOutcome } from "../types";
import { saveRejectedCopy } from "../web-copy";
import { publishBook } from "./publish";
import { remindIfDue } from "./reminder";

/** E01-REQ-11: a rejection sends the Book back for new web copy; the audio stays. */
async function rewriteAfterRejection(book: Book, approval: Approval, deps: Deps): Promise<StepOutcome> {
  const { store, config } = deps;
  const rejections = book.postRejectCount + 1;
  const maxRejections = config.limits.maxRejections;

  // The third rejection stops the Book; no further web copy is written.
  if (rejections >= maxRejections) {
    await store.logEvent(book.id, "rejection_limit", null, null, {
      approval_id: approval.id, kind: approval.kind, rejections,
    });
    throw new StopBookError(`You rejected the Final post ${maxRejections} times, so no further web copy was written`);
  }

  await saveRejectedCopy(book, approval, deps);
  await store.saveEpisode(book.id, { description: null });
  await store.transition(
    book.id, "post_pending", "audio_approved",
    { reviewText: null, postRejectCount: rejections },
    { reason: "final_post_rejected", approval_id: approval.id, rejections, note: approval.reason }
  );
  return "advanced";
}

/**
 * post pending: the Book waits here for the owner (INV-2). Nothing is public
 * until the owner approves the Final post; this is the only step that publishes (AD-3).
 */
export async function awaitPostStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const approval = await deps.store.latestApproval(book.id, "final_post");
  if (!approval?.requestedAt) {
    throw new StopBookError("The Book was marked post pending, but no Final post was sent for it");
  }

  if (approval.answer === "approved") return publishBook(book, approval, deps);
  if (approval.answer === "rejected") return rewriteAfterRejection(book, approval, deps);

  await remindIfDue(book, approval, deps);
  return "waiting";
}
