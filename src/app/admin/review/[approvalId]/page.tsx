import { isSupabaseConfigured } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";
import { AnswerForm } from "./answer-form";
import { requireOwner } from "./auth";
import { loadReviewAudio, type ReviewAudio } from "./load";
import "./review.css";

export const dynamic = "force-dynamic";

const SECONDS_PER_MINUTE = 60;

function Message({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="admin-empty">
      <h1 className="admin-section-heading">{heading}</h1>
      <p>{body}</p>
    </div>
  );
}

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

/** Shows the answer that stands: the first one given (E01-REQ-28). */
function Verdict({ review }: { review: ReviewAudio }) {
  if (review.answer === "approved") {
    return (
      <section className="review-verdict" aria-label="Your answer">
        <h2>You approved this audio</h2>
        <p>{formatWhen(review.answeredAt)}. The Final post comes by email after the next production run.</p>
      </section>
    );
  }
  if (review.answer === "rejected") {
    return (
      <section className="review-verdict rejected" aria-label="Your answer">
        <h2>You rejected this audio</h2>
        <p>
          {formatWhen(review.answeredAt)}. A new script and narration replace it; a new email arrives when it is
          ready. The player above plays whichever audio is current.
        </p>
        {review.note && <blockquote>{review.note}</blockquote>}
      </section>
    );
  }
  return (
    <section className="review-verdict rejected" aria-label="Status">
      <h2>This audio is no longer waiting for an answer</h2>
      <p>The Book has moved on or was stopped. Use the link in the most recent email.</p>
    </section>
  );
}

function ReviewText({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <section className="review-text" aria-label="The Review">
      <h2>The Review</h2>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </section>
  );
}

/** The page the approval emails link to, for the logged-in owner only (AD-5). */
export default async function ReviewAudioPage({ params }: { params: { approvalId: string } }) {
  await requireOwner();

  if (!isSupabaseConfigured()) {
    return <Message heading="Not connected" body="The database is not configured in this environment." />;
  }

  const review = await loadReviewAudio(getSupabase(), params.approvalId);
  if (!review) {
    return <Message heading="Nothing to hear" body="This link does not match an episode that is waiting for you." />;
  }

  const minutes = Math.round(review.durationSecs / SECONDS_PER_MINUTE);
  const isFinalPost = review.kind === "final_post";

  return (
    <div>
      <header className="admin-page-header">
        <h1>{review.title}</h1>
        <p>
          {isFinalPost ? "Final post · " : ""}
          {review.author} &middot; about {minutes} minutes &middot; hosted by {review.personas.join(", ")}
        </p>
      </header>

      <section className="qa-card">
        <div className="qa-card-body">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls preload="metadata" src={review.audioUrl} style={{ width: "100%" }}>
            Your browser cannot play this audio.
          </audio>
        </div>
      </section>

      {!isFinalPost && (review.canAnswer ? <AnswerForm approvalId={review.approvalId} /> : <Verdict review={review} />)}
      {isFinalPost && review.reviewText && <ReviewText text={review.reviewText} />}

      <p className="qa-card-meta">
        {isFinalPost
          ? "Nothing is published yet. Approving the Final post comes in a later release."
          : "Nothing is published yet."}{" "}
        The link to this audio stays valid for one hour; reload the page for a fresh one.
      </p>
    </div>
  );
}
