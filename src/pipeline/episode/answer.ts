import type { Approval, ApprovalAnswer, Deps } from "./types";

const WAITING_STATE: Record<string, string> = { audio: "audio_pending", final_post: "post_pending" };
const MAX_NOTE_CHARS = 500;
const MS_PER_SECOND = 1000;

export interface AnswerInput {
  answer: ApprovalAnswer;
  /** Optional short note; kept only with a rejection. */
  note?: string | null;
}

export type AnswerResult =
  | { status: "recorded"; approval: Approval }
  /** An earlier answer stands; `approval` carries it (E01-REQ-28). */
  | { status: "already_answered"; approval: Approval }
  /** The Book is no longer waiting on this approval, so nothing was recorded. */
  | { status: "closed"; approval: Approval }
  | { status: "not_found" };

function cleanNote(input: AnswerInput): string | null {
  if (input.answer !== "rejected") return null;
  const note = (input.note ?? "").trim().slice(0, MAX_NOTE_CHARS);
  return note === "" ? null : note;
}

/**
 * Records the owner's answer to one approval email. The caller must already
 * have checked that the request comes from the logged-in owner (AD-5). This
 * only saves the answer; the worker acts on it at its next run (AD-3).
 */
export async function answerApproval(
  approvalId: string, input: AnswerInput, deps: Pick<Deps, "store" | "now">
): Promise<AnswerResult> {
  const { store } = deps;

  const approval = await store.getApproval(approvalId);
  if (!approval) return { status: "not_found" };
  if (approval.answer !== null) return { status: "already_answered", approval };

  const book = await store.getBook(approval.titleId);
  const latest = await store.latestApproval(approval.titleId, approval.kind);
  const isWaiting = book.status === WAITING_STATE[approval.kind]
    && latest?.id === approval.id
    && approval.requestedAt !== null;
  if (!isWaiting) return { status: "closed", approval };

  const answeredAt = deps.now();
  const note = cleanNote(input);
  const isFirst = await store.recordAnswer(approval.id, input.answer, note, answeredAt);
  const saved = (await store.getApproval(approval.id)) ?? approval;
  if (!isFirst) return { status: "already_answered", approval: saved };

  // E01-REQ-25: how long the owner took, from the approval email to the answer.
  const secondsToAnswer = Math.round(
    (answeredAt.getTime() - Date.parse(approval.requestedAt as string)) / MS_PER_SECOND
  );
  await store.logEvent(book.id, "approval_answered", null, null, {
    approval_id: approval.id,
    kind: approval.kind,
    attempt: approval.attempt,
    answer: input.answer,
    note,
    seconds_to_answer: secondsToAnswer,
  });
  return { status: "recorded", approval: saved };
}
