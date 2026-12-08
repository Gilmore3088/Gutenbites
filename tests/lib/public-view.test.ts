import { describe, it, expect } from "vitest";
import { publicBookView, publishedFeedEntries } from "../../src/lib/public-view";
import type { Chapter, Title } from "../../src/lib/supabase";

const TITLE: Title = {
  id: "title-1", gutenberg_id: 84, title: "Frankenstein", author: "Shelley, Mary", language: "en",
  feed_slug: "classics", status: "published", priority_score: 0, raw_r2_key: null, clean_r2_key: null,
  intro_text: "An introduction.", cover_art_url: null, seo_description: null, error_msg: null, retry_count: 0,
  published_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
};

function chapter(num: number, status: string, titleId = "title-1"): Chapter {
  return {
    id: `chapter-${titleId}-${num}`, title_id: titleId, chapter_num: num, chapter_title: `Chapter ${num}`,
    word_count: 100, text_r2_key: null, audio_raw_r2_key: null, audio_final_r2_key: null,
    audio_url: `https://storage.example.test/${num}.mp3`, duration_secs: 60, file_size_bytes: 1000, status,
    tts_char_count: null, pronunciation_hints: [], published_at: null, created_at: "2026-01-01T00:00:00Z",
  };
}

describe("publishedFeedEntries", () => {
  it("keeps only published Books and only their published chapters, in order", () => {
    const hidden: Title = { ...TITLE, id: "title-2", status: "post_pending" as Title["status"] };
    const chapters = [chapter(2, "published"), chapter(1, "published"), chapter(3, "processed"), chapter(1, "published", "title-2")];

    const entries = publishedFeedEntries([TITLE, hidden], chapters);

    expect(entries).toHaveLength(1);
    expect(entries[0].chapters.map((c) => c.chapter_num)).toEqual([1, 2]);
  });
});

describe("publicBookView", () => {
  it("still shows an older chapter-narration Book as before, without a Review", () => {
    const view = publicBookView(TITLE, [chapter(1, "published"), chapter(2, "processed")], "Classics")!;

    expect(view.book).toMatchObject({ title: "Frankenstein", feed_name: "Classics", review_text: null, is_episode: false });
    expect(view.chapters).toHaveLength(1);
  });

  it("says not found for a missing or unpublished Book", () => {
    expect(publicBookView(null, [], "Classics")).toBeNull();
    expect(publicBookView({ ...TITLE, status: "audio_pending" as Title["status"] }, [], "Classics")).toBeNull();
  });

  it("never shows the Review of a content-engine Book whose Episode is not published", () => {
    const book: Title = { ...TITLE, persona_slugs: ["margo-vale"], review_text: "A review." };

    expect(publicBookView(book, [chapter(1, "audio_pending")], "Classics")).toBeNull();
    expect(publicBookView(book, [chapter(1, "published")], "Classics")!.book.review_text).toBe("A review.");
  });
});
