import { PUBLISHED_STATE } from "./states";
import type { Deps } from "./types";

export const MANUAL_FIX_EVENT = "manual_fix";

/**
 * E01-REQ-24: notes in the pipeline log that someone changed a Book's text,
 * audio or state by hand. A rejection is not a manual fix. The publish step
 * reads these notes; a Book already published is marked at once.
 */
export async function recordManualFix(
  titleId: string, what: string, deps: Pick<Deps, "store">
): Promise<void> {
  const { store } = deps;
  const book = await store.getBook(titleId);
  await store.logEvent(titleId, MANUAL_FIX_EVENT, book.status, book.status, { what });
  if (book.status === PUBLISHED_STATE && book.neededManualFix !== true) {
    await store.updateBook(titleId, { neededManualFix: true });
  }
}
