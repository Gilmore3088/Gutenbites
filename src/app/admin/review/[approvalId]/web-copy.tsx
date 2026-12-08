import type { ReviewAudio } from "./load";

function paragraphs(text: string | null): string[] {
  return (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** The web copy of a Final post: Episode title, Episode description and the Review (E01-REQ-10). */
export function WebCopy({ review }: { review: ReviewAudio }) {
  return (
    <section className="review-copy" aria-label="The web copy">
      <p className="review-copy-label">Episode title</p>
      <h2 className="review-copy-title">{review.episodeTitle}</h2>

      <p className="review-copy-label">Episode description</p>
      <div className="review-copy-description">
        {paragraphs(review.episodeDescription).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>

      <div className="review-text">
        <p className="review-copy-label">The Review</p>
        {paragraphs(review.reviewText).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
}
