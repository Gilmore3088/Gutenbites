import { audioReady } from "../emails";
import { personasForBook } from "../personas";
import type { Book, Deps, StepOutcome } from "../types";

/**
 * audio pending: emails the owner the link to listen, once (E01-REQ-07).
 * Called by the await-audio step, which then waits for the owner's answer.
 */
export async function announceStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, email, config } = deps;

  const approval = await store.latestApproval(book.id, "audio");
  if (!approval) throw new Error(`Book ${book.id} is audio pending but has no approval record`);
  if (approval.requestedAt) return "waiting";

  const episode = await store.getEpisode(book.id);
  const [persona] = personasForBook(book, config);
  const cost = await store.bookCost(book.id);

  const isReplacement = book.rejectCount > 0;
  await email.send(audioReady(deps, book, persona, approval.id, episode?.durationSecs ?? 0, cost, isReplacement));
  await store.markApprovalRequested(approval.id, deps.now());
  await store.logEvent(book.id, "audio_ready_sent", null, null, { approval_id: approval.id });
  return "waiting";
}
