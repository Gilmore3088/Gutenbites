import { loadLocalEnv } from "./load-env";

loadLocalEnv();

const USAGE = "Usage: npm run book:start -- --book <gutenberg id> --feed <feed slug> [--persona <persona slug>]";

function readFlag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? undefined : process.argv[index + 1];
  return value && !value.startsWith("--") ? value : undefined;
}

/** The owner names a Book, its Feed and its Persona (E01-REQ-01). The worker picks it up on its next run. */
async function main(): Promise<void> {
  const book = readFlag("book");
  const feed = readFlag("feed");
  const persona = readFlag("persona");
  if (!book || !feed) {
    console.error(USAGE);
    process.exit(1);
  }

  const { loadEngineConfig } = await import("../src/lib/engine-config");
  const { getSupabase } = await import("../src/lib/supabase");
  const { SupabaseStore } = await import("../src/pipeline/episode/adapters/supabase-store");
  const { startBook } = await import("../src/pipeline/episode/start");

  const result = await startBook(
    { gutenbergId: Number(book), feedSlug: feed, personaSlugs: persona ? [persona] : [] },
    { store: new SupabaseStore(getSupabase()), config: loadEngineConfig() }
  );

  if (!result.ok) {
    console.error(`Refused: ${result.reason}`);
    process.exit(1);
  }
  const { gutenbergId, feedSlug, personaSlugs } = result.book;
  console.log(`Queued Book ${gutenbergId} on feed "${feedSlug}" with ${personaSlugs.join(", ")}.`);
}

main().catch((err) => {
  console.error("Could not start the Book:", err instanceof Error ? err.message : err);
  process.exit(1);
});
