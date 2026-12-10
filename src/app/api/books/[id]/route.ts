import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { publicBookView } from "@/lib/public-view";
import { getSupabase } from "@/lib/supabase";
import type { Chapter, Title } from "@/lib/supabase";

// Always read the database: a cached answer keeps showing a Book after it is hidden
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const supabase = getSupabase();

  const isNumeric = /^\d+$/.test(id);
  const { data: title, error } = isNumeric
    ? await supabase
        .from("titles")
        .select("*")
        .eq("gutenberg_id", parseInt(id))
        .eq("status", "published")
        .single()
    : await supabase
        .from("titles")
        .select("*")
        .eq("id", id)
        .eq("status", "published")
        .single();

  if (error || !title) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const { data: chapters } = await supabase
    .from("chapters")
    .select("*")
    .eq("title_id", title.id)
    .eq("status", "published")
    .order("chapter_num");

  const { data: feed } = await supabase
    .from("feeds")
    .select("name, slug")
    .eq("slug", title.feed_slug)
    .single();

  // The publish gate (INV-2): only published rows and only public fields leave the server.
  const view = publicBookView(title as Title, (chapters ?? []) as Chapter[], feed?.name ?? title.feed_slug);
  if (!view) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }
  return NextResponse.json(view);
}
