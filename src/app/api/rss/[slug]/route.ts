import { NextRequest, NextResponse } from "next/server";
import { publishedFeedEntries } from "@/lib/public-view";
import { getSupabase } from "@/lib/supabase";
import type { Feed, Title, Chapter } from "@/lib/supabase";
import { generateRssXml } from "@/rss/generate";

const CACHE_MAX_AGE_SECONDS = 900; // 15 minutes

// Always read the database: a cached answer keeps showing a Book after it is hidden
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const supabase = getSupabase();

  const { data: feed, error: feedError } = await supabase
    .from("feeds")
    .select("*")
    .eq("slug", slug)
    .single();

  if (feedError || !feed) {
    return NextResponse.json({ error: "Feed not found" }, { status: 404 });
  }

  const { data: titles, error: titlesError } = await supabase
    .from("titles")
    .select("*")
    .eq("feed_slug", slug)
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (titlesError || !titles) {
    return NextResponse.json({ error: "Failed to fetch titles" }, { status: 500 });
  }

  const allChapters: Chapter[] = [];

  for (const title of titles as Title[]) {
    const { data: chapters, error: chaptersError } = await supabase
      .from("chapters")
      .select("*")
      .eq("title_id", title.id)
      .eq("status", "published")
      .order("chapter_num", { ascending: true });

    if (!chaptersError && chapters) allChapters.push(...(chapters as Chapter[]));
  }

  // The publish gate (INV-2) is applied to the rows again, whatever the queries returned.
  const xml = generateRssXml(feed as Feed, publishedFeedEntries(titles as Title[], allChapters));

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_MAX_AGE_SECONDS}`,
    },
  });
}
