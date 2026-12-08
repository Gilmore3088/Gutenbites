import type { Chapter, Title } from "./supabase";

const PUBLISHED = "published";

/**
 * The publish gate for everything the public can read (E01-REQ-17, INV-2).
 * The Feed and the book page both pass their rows through here, so a Book or
 * an Episode that is not published cannot appear, whatever a query returned.
 */

function isPublished(row: { status: string }): boolean {
  return row.status === PUBLISHED;
}

function publishedChapters(title: Title, chapters: Chapter[]): Chapter[] {
  return chapters
    .filter((chapter) => chapter.title_id === title.id && isPublished(chapter))
    .sort((a, b) => a.chapter_num - b.chapter_num);
}

/** A content-engine Book has Personas; the older chapter-narration Books do not. */
function isEpisodeBook(title: Title): boolean {
  return Array.isArray(title.persona_slugs);
}

/** The Feed's contents: published Books only, each with its published Episodes only. */
export function publishedFeedEntries(
  titles: Title[], chapters: Chapter[]
): Array<{ title: Title; chapters: Chapter[] }> {
  return titles
    .filter(isPublished)
    .map((title) => ({ title, chapters: publishedChapters(title, chapters) }));
}

export interface PublicBookView {
  book: {
    id: string;
    gutenberg_id: number;
    title: string;
    author: string;
    feed_slug: string;
    feed_name: string;
    intro_text: string | null;
    cover_art_url: string | null;
    seo_description: string | null;
    published_at: string | null;
    /** The Review; null on the older chapter-narration Books. */
    review_text: string | null;
    is_episode: boolean;
  };
  chapters: Array<{
    id: string;
    chapter_num: number;
    chapter_title: string;
    description: string | null;
    word_count: number;
    audio_url: string | null;
    duration_secs: number | null;
    published_at: string | null;
  }>;
}

/**
 * What the public book page may show, or null when the page must say "not
 * found". Only the listed fields leave the server: never the script, the cost
 * or an error message.
 */
export function publicBookView(title: Title | null, chapters: Chapter[], feedName: string): PublicBookView | null {
  if (!title || !isPublished(title)) return null;

  const visible = publishedChapters(title, chapters);
  const isEpisode = isEpisodeBook(title);
  // A content-engine Book is public only together with its published Episode.
  if (isEpisode && visible.length === 0) return null;

  return {
    book: {
      id: title.id,
      gutenberg_id: title.gutenberg_id,
      title: title.title,
      author: title.author,
      feed_slug: title.feed_slug,
      feed_name: feedName,
      intro_text: title.intro_text,
      cover_art_url: title.cover_art_url,
      seo_description: title.seo_description,
      published_at: title.published_at,
      review_text: isEpisode ? title.review_text ?? null : null,
      is_episode: isEpisode,
    },
    chapters: visible.map((chapter) => ({
      id: chapter.id,
      chapter_num: chapter.chapter_num,
      chapter_title: chapter.chapter_title,
      description: chapter.description ?? null,
      word_count: chapter.word_count,
      audio_url: chapter.audio_url,
      duration_secs: chapter.duration_secs,
      published_at: chapter.published_at,
    })),
  };
}
