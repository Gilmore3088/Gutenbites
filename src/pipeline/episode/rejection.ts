import type { Approval, Book, Deps } from "./types";

export interface RejectionFeedback {
  note: string | null;
  rejectedScript: string | null;
}

export function rejectedScriptKey(book: Book, attempt: number): string {
  return `scripts/${book.gutenbergId}/rejected-${attempt}.txt`;
}

/** Keeps the rejected script so the next one can be written against it. */
export async function saveRejectedScript(book: Book, approval: Approval, deps: Deps): Promise<void> {
  if (book.scriptText) {
    await deps.storage.uploadText(rejectedScriptKey(book, approval.attempt), book.scriptText);
  }
}

/** What the writer needs after the owner rejected the audio; null when the last audio was not rejected. */
export async function rejectionFeedback(book: Book, deps: Deps): Promise<RejectionFeedback | null> {
  if (book.rejectCount === 0) return null;
  const latest = await deps.store.latestApproval(book.id, "audio");
  if (latest?.answer !== "rejected") return null;
  return {
    note: latest.reason,
    rejectedScript: await deps.storage.tryDownloadText(rejectedScriptKey(book, latest.attempt)),
  };
}
