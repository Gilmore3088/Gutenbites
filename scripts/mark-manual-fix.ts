import { loadLocalEnv } from "./load-env";

loadLocalEnv();

const USAGE = 'Usage: npm run book:manual-fix -- --book <gutenberg id> --what "what was changed by hand"';

function readFlag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? undefined : process.argv[index + 1];
  return value && !value.startsWith("--") ? value : undefined;
}

/**
 * Notes that a Book's text, audio or state was changed by hand (E01-REQ-24).
 * Run it whenever such a change is made; the pipeline log then shows that the
 * published Book needed a manual fix. A rejection is not a manual fix.
 */
async function main(): Promise<void> {
  const book = readFlag("book");
  const what = readFlag("what");
  if (!book || !what) {
    console.error(USAGE);
    process.exit(1);
  }

  const { getSupabase } = await import("../src/lib/supabase");
  const { SupabaseStore } = await import("../src/pipeline/episode/adapters/supabase-store");
  const { recordManualFix } = await import("../src/pipeline/episode/manual-fix");

  const store = new SupabaseStore(getSupabase());
  const found = await store.findBookByGutenbergId(Number(book));
  if (!found) {
    console.error(`Book ${book} was not found`);
    process.exit(1);
  }
  await recordManualFix(found.id, what, { store });
  console.log(`Noted a manual fix for "${found.title}": ${what}`);
}

main().catch((err) => {
  console.error("Could not note the manual fix:", err instanceof Error ? err.message : err);
  process.exit(1);
});
