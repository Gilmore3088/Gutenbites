"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const MAX_NOTE_CHARS = 500;

type Answer = "approved" | "rejected";

/** Approve and Reject for the audio. The server keeps the first answer only. */
export function AnswerForm({ approvalId }: { approvalId: string }) {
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
      <section className="review-answer" aria-label="Reject the audio">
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
          placeholder="Less plot summary, more on why it still matters."
        />
        <p className="review-hint">
          A new script and a new narration will be made, using your note. It adds to this Book&rsquo;s cost.
        </p>
        <div className="review-actions">
          <button type="button" className="admin-btn danger" disabled={isSending} onClick={() => send("rejected")}>
            {isSending ? "Sending…" : "Reject and make a new one"}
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
          {isSending ? "Sending…" : "Approve the audio"}
        </button>
        <button type="button" className="admin-btn" disabled={isSending} onClick={() => setIsRejecting(true)}>
          Reject
        </button>
      </div>
      <p className="review-hint">Your first answer stands. Nothing is published by approving the audio.</p>
      {error && <p className="review-error" role="alert">{error}</p>}
    </section>
  );
}
