import "./book-review.css";

function paragraphs(text: string | null): string[] {
  return (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/**
 * The Review on a Book's public page (E01-REQ-13). The page gets the text only
 * once the owner has approved the Final post; its last line says AI wrote it.
 */
export function BookReview({ review, episodeDescription }: { review: string; episodeDescription: string | null }) {
  const body = paragraphs(review);
  const aiLine = body.length > 1 ? body.pop() : null;
  const [about] = paragraphs(episodeDescription);

  return (
    <section className="book-review-section" aria-labelledby="book-review-heading">
      <div className="book-review-inner">
        {about && <p className="book-review-about">{about}</p>}
        <h2 id="book-review-heading" className="chapter-list-heading">The Review</h2>
        <div className="book-review-body">
          {body.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
        {aiLine && <p className="book-review-note">{aiLine}</p>}
      </div>
    </section>
  );
}
