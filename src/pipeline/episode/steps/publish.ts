import { publishedNotice } from "../emails";
import { MANUAL_FIX_EVENT } from "../manual-fix";
import { PUBLISHED_STATE } from "../states";
import { StopBookError } from "../types";
import type { Approval, Book, Deps, StepOutcome } from "../types";
import { withAiLine } from "../web-copy";

export function feedUrl(deps: Deps, book: Book): string {
  return `${deps.config.siteUrl}/api/rss/${book.feedSlug}`;
}

export function bookPageUrl(deps: Deps, book: Book): string {
  return `${deps.config.siteUrl}/books/${book.gutenbergId}`;
}

/**
 * post pending -> published (E01-REQ-12, E01-REQ-13). Called only with the
 * owner's approved Final post; both approvals are checked again here, so no
 * other state or record can make an Episode or a Review public (INV-1, INV-2).
 */
export async function publishBook(book: Book, approval: Approval, deps: Deps): Promise<StepOutcome> {
  const { store, storage, email } = deps;

  if (approval.kind !== "final_post" || approval.answer !== "approved") {
    throw new StopBookError("Publishing was asked for without an approved Final post");
  }
  const audioApproval = await store.latestApproval(book.id, "audio");
  if (audioApproval?.answer !== "approved") {
    throw new StopBookError("The Final post was approved, but no approved audio was found");
  }

  const episode = await store.getEpisode(book.id);
  if (!episode?.audioFinalKey || !episode.durationSecs || !episode.fileSizeBytes) {
    throw new Error(`Book ${book.id} has no finished audio to publish`);
  }
  if (!episode.title || !episode.description || !book.reviewText) {
    throw new Error(`Book ${book.id} has no web copy to publish`);
  }

  // The AI line goes out with every Episode description and Review, even after a hand edit.
  const description = withAiLine(episode.description);
  const reviewText = withAiLine(book.reviewText);

  const manualFixes = await store.countEvents(book.id, MANUAL_FIX_EVENT);
  const neededManualFix = book.neededManualFix === true || manualFixes > 0;
  const publishedAt = deps.now().toISOString();

  // The Episode row is marked first; it stays invisible until the Book itself is published.
  await store.saveEpisode(book.id, {
    description, audioUrl: storage.publicUrl(episode.audioFinalKey), publishedAt, status: PUBLISHED_STATE,
  });
  await store.transition(
    book.id, "post_pending", PUBLISHED_STATE,
    { reviewText, publishedAt, neededManualFix },
    { approval_id: approval.id }
  );

  // E01-REQ-24: the pipeline log says whether this published Book needed a manual fix.
  const links = { episode_url: feedUrl(deps, book), review_url: bookPageUrl(deps, book) };
  await store.logEvent(book.id, "published", "post_pending", PUBLISHED_STATE, {
    needed_manual_fix: neededManualFix, manual_fixes: manualFixes, cost_usd: await store.bookCost(book.id), ...links,
  });

  // E01-REQ-14. The Book is already live, so a failed email is logged, not retried into a second publish.
  try {
    await email.send(publishedNotice(deps, book, episode.title, links.episode_url, links.review_url));
  } catch (err) {
    await store.logEvent(book.id, "published_email_failed", null, null, {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return "advanced";
}
