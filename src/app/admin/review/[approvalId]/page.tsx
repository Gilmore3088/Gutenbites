import { isSupabaseConfigured } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";
import { AnswerForm } from "./answer-form";
import { requireOwner } from "./auth";
import { loadReviewAudio } from "./load";
import { Verdict } from "./verdict";
import { WebCopy } from "./web-copy";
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

      {isFinalPost && <WebCopy review={review} />}

      {review.canAnswer
        ? <AnswerForm approvalId={review.approvalId} kind={review.kind} />
        : <Verdict review={review} />}

      <p className="qa-card-meta">
        {review.answer === "approved" && isFinalPost ? "" : "Nothing is published yet. "}
        The link to this audio stays valid for one hour; reload the page for a fresh one.
      </p>
    </div>
  );
}
