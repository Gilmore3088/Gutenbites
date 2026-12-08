"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const MAX_NOTE_CHARS = 500;

type Answer = "approved" | "rejected";
type Kind = "audio" | "final_post";

const WORDING: Record<Kind, {
  approve: string; reject: string; rejectLabel: string; placeholder: string; rejectHint: string; approveHint: string;
}> = {
  audio: {
    approve: "Approve the audio",
    reject: "Reject and make a new one",
    rejectLabel: "Reject the audio",
    placeholder: "Less plot summary, more on why it still matters.",
    rejectHint: "A new script and a new narration will be made, using your note. It adds to this Book\u2019s cost.",
    approveHint: "Your first answer stands. Nothing is published by approving the audio.",
  },
  final_post: {
    approve: "Approve and publish",
    reject: "Reject and write new copy",
    rejectLabel: "Reject the Final post",
    placeholder: "A plainer title; the review should say more about Elizabeth.",
    rejectHint:
      "A new title, description and Review will be written, using your note. The audio stays as it is, so no narration is paid for.",
    approveHint:
      "Your first answer stands. Approving puts the Episode on the Feed and the Review on the Book\u2019s page.",
  },
};

/** Approve and Reject for the audio or the Final post. The server keeps the first answer only. */
export function AnswerForm({ approvalId, kind = "audio" }: { approvalId: string; kind?: Kind }) {
  const wording = WORDING[kind];
  const router = useRouter();
  const [isRejecting, setIsRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(answer: Answer) {
    setIsSending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/approvals/${approvalId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer, note: answer === "rejected" ? note : undefined }),
      });
      if (response.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "The answer could not be saved.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The answer could not be saved.");
      setIsSending(false);
    }
  }

  if (isRejecting) {
    return (
      <section className="review-answer" aria-label={wording.rejectLabel}>
        <label className="review-note-label" htmlFor="reject-note">
          What should change? <span>Optional</span>
        </label>
        <textarea
          id="reject-note"
          className="review-note"
          rows={3}
          maxLength={MAX_NOTE_CHARS}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={wording.placeholder}
        />
        <p className="review-hint">{wording.rejectHint}</p>
        <div className="review-actions">
          <button type="button" className="admin-btn danger" disabled={isSending} onClick={() => send("rejected")}>
            {isSending ? "Sending…" : wording.reject}
          </button>
          <button type="button" className="admin-btn" disabled={isSending} onClick={() => setIsRejecting(false)}>
            Back
          </button>
        </div>
        {error && <p className="review-error" role="alert">{error}</p>}
      </section>
    );
  }

  return (
    <section className="review-answer" aria-label="Answer">
      <div className="review-actions">
        <button type="button" className="admin-btn primary" disabled={isSending} onClick={() => send("approved")}>
          {isSending ? "Sending…" : wording.approve}
        </button>
        <button type="button" className="admin-btn" disabled={isSending} onClick={() => setIsRejecting(true)}>
          Reject
        </button>
      </div>
      <p className="review-hint">{wording.approveHint}</p>
      {error && <p className="review-error" role="alert">{error}</p>}
    </section>
  );
}
