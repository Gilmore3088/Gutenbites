import { audioReady } from "../emails";
import { personasForBook } from "../personas";
import type { Book, Deps, StepOutcome } from "../types";

/**
 * audio pending: emails the owner the link to listen, once (E01-REQ-07).
 * The Book then waits here for the owner; the answer arrives in story 2.
 */
export async function announceStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, email, config } = deps;

  const approval = await store.latestApproval(book.id, "audio");
  if (!approval) throw new Error(`Book ${book.id} is audio pending but has no approval record`);
  if (approval.requestedAt) return "waiting";

  const episode = await store.getEpisode(book.id);
  const [persona] = personasForBook(book, config);
  const cost = await store.bookCost(book.id);

  await email.send(audioReady(deps, book, persona, approval.id, episode?.durationSecs ?? 0, cost));
  await store.markApprovalRequested(approval.id, deps.now());
  await store.logEvent(book.id, "audio_ready_sent", null, null, { approval_id: approval.id });
  return "waiting";
}
