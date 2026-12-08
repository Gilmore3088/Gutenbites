import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabase, verifyAdmin } from "@/lib/supabase";
import { loadReviewAudio } from "./load";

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

/** The page the audio-ready email links to: a player, for the logged-in owner only (AD-5). */
export default async function ReviewAudioPage({ params }: { params: { approvalId: string } }) {
  const auth = await verifyAdmin(null, cookies().get("sb-access-token")?.value);
  if (!auth.valid) redirect("/admin/login");

  if (!isSupabaseConfigured()) {
    return <Message heading="Not connected" body="The database is not configured in this environment." />;
  }

  const review = await loadReviewAudio(getSupabase(), params.approvalId);
  if (!review) {
    return <Message heading="Nothing to hear" body="This link does not match an episode that is waiting for you." />;
  }

  const minutes = Math.round(review.durationSecs / SECONDS_PER_MINUTE);

  return (
    <div>
      <header className="admin-page-header">
        <h1>{review.title}</h1>
        <p>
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

      <p className="qa-card-meta">
        Nothing is published yet. The link to this audio stays valid for one hour; reload the page for a
        fresh one.
      </p>
    </div>
  );
}
