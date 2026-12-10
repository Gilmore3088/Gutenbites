/** Hides published Books from the site and feeds, or brings them back. Reversible. */
import { loadLocalEnv } from "./load-env";

loadLocalEnv();

async function main(): Promise<void> {
  const [action, ...ids] = process.argv.slice(2);
  if ((action !== "hide" && action !== "show") || ids.length === 0) {
    throw new Error("Usage: set-book-visibility.ts <hide|show> <gutenberg id>...");
  }
  const [from, to] = action === "hide" ? ["published", "hidden"] : ["hidden", "published"];

  const { getSupabase } = await import("../src/lib/supabase");
  const { data, error } = await getSupabase()
    .from("titles")
    .update({ status: to })
    .in("gutenberg_id", ids.map(Number))
    .eq("status", from)
    .select("gutenberg_id, title");
  if (error) throw new Error(error.message);

  for (const book of data ?? []) console.log(`${to}: ${book.gutenberg_id} ${book.title}`);
  console.log(`Changed ${data?.length ?? 0} of ${ids.length} books`);
}

main().catch((err) => {
  console.error("Visibility change failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
