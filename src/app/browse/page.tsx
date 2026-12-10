"use client";

import { useEffect, useState } from "react";
import { commonsImage, findRoom, HALL_PAINTING } from "@/lib/rooms";
import { LibraryFooter, LibraryNav } from "../library-chrome";
import "../library-pages.css";

interface BookEntry {
  id: string;
  gutenberg_id: number;
  title: string;
  author: string;
  feed_slug: string;
  published_at: string | null;
  chapter_count?: number;
  total_duration?: number;
}

const FEED_LABELS: Record<string, string> = {
  classics: "Classics",
  "world-voices": "World Voices",
  "strange-gothic": "Strange & Gothic",
  "short-sharp": "Short & Sharp",
  "big-ideas": "Big Ideas",
  "hidden-gems": "Hidden Gems",
};

const ALL_FEEDS = [
  "all",
  "classics",
  "world-voices",
  "strange-gothic",
  "short-sharp",
  "big-ideas",
  "hidden-gems",
] as const;

function formatRuntime(secs: number | undefined): string {
  if (!secs) return "";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function BrowsePage() {
  const [books, setBooks] = useState<BookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  useEffect(() => {
    fetch("/api/books")
      .then((res) => res.json())
      .then((data) => setBooks(data.books ?? []))
      .catch(() => setBooks([]))
      .finally(() => setLoading(false));
  }, []);

  const filteredBooks =
    activeFilter === "all"
      ? books
      : books.filter((b) => b.feed_slug === activeFilter);

  const presentFeeds = ALL_FEEDS.filter(
    (f) => f === "all" || books.some((b) => b.feed_slug === f)
  );

  return (
    <div className="library library-page">
      <LibraryNav />

      <main className="browse-main">
        {/* HERO */}
        <div
          className="browse-hero"
          style={{
            backgroundImage: `linear-gradient(0deg, #0d0906, #0d090699), url('${commonsImage(HALL_PAINTING, 1920)}')`,
          }}
        >
          <div className="browse-hero-inner">
            <div className="browse-hero-eyebrow">The shelves</div>
            <h1>Every book in the library</h1>
            <p className="browse-hero-sub">
              Take one down and stay a while.
            </p>
          </div>
        </div>

        {/* FILTER TABS */}
        <div className="browse-filters">
          <div className="browse-filters-inner">
            {presentFeeds.map((f) => (
              <button
                key={f}
                className={`filter-tab ${activeFilter === f ? "filter-tab--active" : ""}`}
                onClick={() => setActiveFilter(f)}
              >
                {f === "all" ? "All" : (FEED_LABELS[f] ?? f)}
              </button>
            ))}
          </div>
        </div>

        {/* BOOK GRID */}
        <div className="browse-grid-section">
          <div className="browse-grid-inner">
            {loading ? (
              <div
                style={{
                  padding: "5rem 0",
                  textAlign: "center",
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.75rem",
                  letterSpacing: "0.1em",
                  color: "var(--ink-muted)",
                }}
              >
                Loading...
              </div>
            ) : filteredBooks.length === 0 ? (
              <div className="browse-empty">
                <p>Coming soon</p>
                <p>We&rsquo;re working on titles for this feed. Check back shortly.</p>
              </div>
            ) : (
              <div className="browse-grid">
                {filteredBooks.map((book) => {
                  const room = findRoom(book.gutenberg_id);
                  const feedLabel =
                    FEED_LABELS[book.feed_slug] ?? book.feed_slug;
                  const runtime = formatRuntime(book.total_duration);
                  const chapCount = book.chapter_count;

                  return (
                    <a
                      key={book.id}
                      href={`/books/${book.gutenberg_id}`}
                      className="book-card"
                    >
                      {room && (
                        <img
                          className="book-card-art"
                          src={commonsImage(room.portrait, 300)}
                          alt=""
                          loading="lazy"
                        />
                      )}
                      <div className="book-card-body">
                        <span className="book-card-feed-badge">
                          {feedLabel}
                        </span>
                        <h3 className="book-card-title">{book.title}</h3>
                        <p className="book-card-author">{book.author}</p>
                        <div className="book-card-meta">
                          <span className="book-card-stats">
                            {chapCount != null && chapCount > 0
                              ? `${chapCount} ch${chapCount !== 1 ? "s" : ""}`
                              : ""}
                            {chapCount != null && chapCount > 0 && runtime
                              ? " \u00b7 "
                              : ""}
                            {runtime}
                          </span>
                          <span className="book-card-listen">
                            Listen
                            <svg
                              width="10"
                              height="10"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                            >
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </span>
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      <LibraryFooter />
    </div>
  );
}
