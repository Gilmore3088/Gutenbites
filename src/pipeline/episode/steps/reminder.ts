import { approvalReminder } from "../emails";
import type { Approval, Book, Deps } from "../types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * E01-REQ-15: one reminder when an approval email is 2 days old, and no more
 * after it. Shared by the audio approval and the Final post approval.
 */
export async function remindIfDue(book: Book, approval: Approval, deps: Deps): Promise<void> {
  const { store, email, config } = deps;
  if (approval.remindedAt || !approval.requestedAt) return;

  const ageMs = deps.now().getTime() - Date.parse(approval.requestedAt);
  if (ageMs < config.limits.reminderAfterDays * MS_PER_DAY) return;

  await email.send(approvalReminder(deps, book, approval, config.limits.reminderAfterDays));
  await store.markApprovalReminded(approval.id, deps.now());
  await store.logEvent(book.id, "reminder_sent", null, null, { approval_id: approval.id, kind: approval.kind });
}
