import type { ReviewAudio } from "./load";

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

const WORDING = {
  audio: {
    approved: "You approved this audio",
    approvedNext: "The Final post comes by email after the next production run.",
    rejected: "You rejected this audio",
    rejectedNext:
      "A new script and narration replace it; a new email arrives when it is ready. The player above plays whichever audio is current.",
    closed: "This audio is no longer waiting for an answer",
  },
  final_post: {
    approved: "You approved this Final post",
    approvedNext:
      "The Episode and the Review go live at the next production run. An email with both links follows.",
    rejected: "You rejected this Final post",
    rejectedNext:
      "A new title, description and Review are being written; a new email arrives when they are ready. The audio stays the same. The copy below is whichever is current.",
    closed: "This Final post is no longer waiting for an answer",
  },
};

/** Shows the answer that stands: the first one given (E01-REQ-28). */
export function Verdict({ review }: { review: ReviewAudio }) {
  const wording = WORDING[review.kind];
  if (review.answer === "approved") {
    return (
      <section className="review-verdict" aria-label="Your answer">
        <h2>{wording.approved}</h2>
        <p>{formatWhen(review.answeredAt)}. {wording.approvedNext}</p>
      </section>
    );
  }
  if (review.answer === "rejected") {
    return (
      <section className="review-verdict rejected" aria-label="Your answer">
        <h2>{wording.rejected}</h2>
        <p>{formatWhen(review.answeredAt)}. {wording.rejectedNext}</p>
        {review.note && <blockquote>{review.note}</blockquote>}
      </section>
    );
  }
  return (
    <section className="review-verdict rejected" aria-label="Status">
      <h2>{wording.closed}</h2>
      <p>The Book has moved on or was stopped. Use the link in the most recent email.</p>
    </section>
  );
}
