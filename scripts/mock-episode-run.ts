/**
 * Mock end-to-end run of one Book. No account, key or network is needed:
 * the database, storage, Claude and email are in-memory stand-ins. Narration
 * is silence of the right length, and the audio is finished with the real ffmpeg.
 *
 *   npm run worker:mock
 */
import { MockEmailSender } from "../src/lib/email";
import { ffmpegAudioTools, silentTts } from "../src/pipeline/episode/adapters/audio";
import { runWorker } from "../src/pipeline/episode/runner";
import { startBook } from "../src/pipeline/episode/start";
import { FakeGutenberg, FakeLlm, testConfig } from "../src/pipeline/episode/testing/fakes";
import { MemoryStorage, MemoryStore } from "../src/pipeline/episode/testing/memory";
import type { Deps } from "../src/pipeline/episode/types";

const GUTENBERG_ID = 1342;
const EXPECTED_STATE = "audio_pending";
const EXPECTED_EMAILS = 2;
const SECONDS_PER_MINUTE = 60;

async function main(): Promise<void> {
  const email = new MockEmailSender();
  const store = new MemoryStore();
  const deps: Deps = {
    store,
    storage: new MemoryStorage(),
    llm: new FakeLlm(),
    tts: silentTts,
    audio: ffmpegAudioTools,
    gutenberg: new FakeGutenberg(),
    email,
    config: testConfig(),
    now: () => new Date(),
  };

  const started = await startBook({ gutenbergId: GUTENBERG_ID, feedSlug: "classics", personaSlugs: [] }, deps);
  if (!started.ok) throw new Error(started.reason);
  console.log(`Named Book ${GUTENBERG_ID} with persona ${started.book.personaSlugs.join(", ")}`);

  const [result] = await runWorker(deps);
  const episode = await store.getEpisode(result.titleId);
  const book = await store.getBook(result.titleId);
  const seconds = episode?.durationSecs ?? 0;

  console.log(`\nBook: ${result.title}`);
  console.log(`Steps: ${result.steps.join(" -> ")}`);
  console.log(`State: ${result.fromStatus} -> ${result.toStatus}`);
  console.log(`Audio: ${seconds} seconds (${(seconds / SECONDS_PER_MINUTE).toFixed(1)} minutes), ${episode?.fileSizeBytes} bytes`);
  console.log(`Cost records: ${store.costs.length}, total $${book.totalCostUsd.toFixed(4)} (mock prices)`);
  console.log(`\nEmails the mock sender recorded (${email.sent.length}):`);
  for (const message of email.sent) {
    console.log(`  - "${message.subject}"`);
    console.log(`    ${message.text.split("\n\n").slice(-1)[0]}`);
  }

  if (result.toStatus !== EXPECTED_STATE || email.sent.length !== EXPECTED_EMAILS) {
    throw new Error(
      `Expected state ${EXPECTED_STATE} and ${EXPECTED_EMAILS} emails; got ${result.toStatus} and ${email.sent.length}`
    );
  }
  console.log("\nMock run passed.");
}

main().catch((err) => {
  console.error("Mock run failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
