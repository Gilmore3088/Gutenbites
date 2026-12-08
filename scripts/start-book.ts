import { loadLocalEnv } from "./load-env";

loadLocalEnv();

const USAGE = [
  "Usage: npm run book:start -- --book <gutenberg id> --feed <feed slug> [--persona <slug>] [--persona <slug>] [--hosts 2]",
  "  One --persona makes a one-host Episode; two make a conversation. The first one named writes the Review.",
  "  --hosts 2 with no --persona uses the default pair from config/personas.json.",
].join("\n");

function readFlag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? undefined : process.argv[index + 1];
  return value && !value.startsWith("--") ? value : undefined;
}

/** Every value given for a flag that may repeat; "a,b" counts as two. */
function readFlags(name: string): string[] {
  return process.argv
    .flatMap((arg, index) => (arg === `--${name}` ? [process.argv[index + 1]] : []))
    .filter((value): value is string => Boolean(value) && !value.startsWith("--"))
    .flatMap((value) => value.split(",").map((slug) => slug.trim()).filter(Boolean));
}

/** The owner names a Book, its Feed and one or two Personas (E01-REQ-01, E01-REQ-31). The worker picks it up on its next run. */
async function main(): Promise<void> {
  const book = readFlag("book");
  const feed = readFlag("feed");
  const personaSlugs = readFlags("persona");
  const hosts = readFlag("hosts");
  if (!book || !feed) {
    console.error(USAGE);
    process.exit(1);
  }

  const { loadEngineConfig } = await import("../src/lib/engine-config");
  const { getSupabase } = await import("../src/lib/supabase");
  const { SupabaseStore } = await import("../src/pipeline/episode/adapters/supabase-store");
  const { startBook } = await import("../src/pipeline/episode/start");

  const result = await startBook(
    { gutenbergId: Number(book), feedSlug: feed, personaSlugs, hosts: hosts ? Number(hosts) : undefined },
    { store: new SupabaseStore(getSupabase()), config: loadEngineConfig() }
  );

  if (!result.ok) {
    console.error(`Refused: ${result.reason}`);
    process.exit(1);
  }
  const { gutenbergId, feedSlug, personaSlugs: queued } = result.book;
  console.log(`Queued Book ${gutenbergId} on feed "${feedSlug}" with ${queued.join(" and ")}.`);
}

main().catch((err) => {
  console.error("Could not start the Book:", err instanceof Error ? err.message : err);
  process.exit(1);
});
