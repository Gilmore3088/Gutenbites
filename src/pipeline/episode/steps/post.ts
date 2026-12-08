import { finalPost } from "../emails";
import { personasForBook } from "../personas";
import { StopBookError } from "../types";
import type { Book, Deps, StepOutcome } from "../types";
import { ensureWebCopy } from "../web-copy";

const POST_KIND = "final_post";
const STEP = "post";

/**
 * audio approved -> post pending: emails the owner the Final post, once
 * (E01-REQ-08, E01-REQ-10). After a rejected Final post this step first writes
 * new web copy (E01-REQ-11); the audio is never touched here.
 */
export async function postStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, email, config } = deps;

  // INV-1: no Final post leaves without an approved audio, whatever the Book's state says.
  const audioApproval = await store.latestApproval(book.id, "audio");
  if (audioApproval?.answer !== "approved") {
    throw new StopBookError("The Book was marked audio approved, but no approved audio was found");
  }

  await ensureWebCopy(book, STEP, deps);
  const current = await store.getBook(book.id);
  const episode = await store.getEpisode(book.id);
  if (!current.reviewText || !episode?.description) throw new Error(`Book ${book.id} has no web copy saved`);

  // Reuse a record this step created on an earlier, interrupted try; otherwise open a new one.
  const latest = await store.latestApproval(book.id, POST_KIND);
  const isOpen = latest !== null && latest.answer === null;
  const approval = isOpen ? latest : await store.createApproval(book.id, POST_KIND, (latest?.attempt ?? 0) + 1);

  if (!approval.requestedAt) {
    const [persona] = personasForBook(book, config);
    await email.send(finalPost(deps, current, persona, episode, {
      approvalId: approval.id,
      costUsd: await store.bookCost(book.id),
      isReplacement: book.postRejectCount > 0,
    }));
    await store.markApprovalRequested(approval.id, deps.now());
    await store.logEvent(book.id, "final_post_sent", null, null, { approval_id: approval.id });
  }

  await store.transition(book.id, "audio_approved", "post_pending", {}, { approval_id: approval.id });
  return "advanced";
}
