/**
 * Mock run of one two-host Episode up to "audio pending" (story 4). No
 * account, key or network is needed: the database, storage, Claude and email
 * are in-memory stand-ins. Narration is silence of the right length, and the
 * audio is finished with the real ffmpeg.
 *
 *   npm run worker:mock:duo
 */
import { MockEmailSender } from "../src/lib/email";
import { ffmpegAudioTools, silentTts } from "../src/pipeline/episode/adapters/audio";
import { runWorker } from "../src/pipeline/episode/runner";
import { parseScript } from "../src/pipeline/episode/script-format";
import { startBook } from "../src/pipeline/episode/start";
import { FakeGutenberg, FakeLlm, testConfig } from "../src/pipeline/episode/testing/fakes";
import { MemoryStorage, MemoryStore } from "../src/pipeline/episode/testing/memory";
import type { Deps, Tts } from "../src/pipeline/episode/types";

const GUTENBERG_ID = 1342;
const EXPECTED_STATE = "audio_pending";
const HOSTS_ASKED_FOR = 2;

async function main(): Promise<void> {
  const email = new MockEmailSender();
  const store = new MemoryStore();
  const now = () => new Date();
  store.clock = now;

  const linesByVoice = new Map<string, number>();
  const countingTts: Tts = {
    async synthesize(text, voice) {
      linesByVoice.set(voice, (linesByVoice.get(voice) ?? 0) + 1);
      return silentTts.synthesize(text, voice);
    },
  };

  const config = testConfig();
  const deps: Deps = {
    store, storage: new MemoryStorage(), llm: new FakeLlm(), tts: countingTts, audio: ffmpegAudioTools,
    gutenberg: new FakeGutenberg(), email, config, now,
  };

  // No Persona is named, so the default pair hosts: Margo Vale with Dee Marlow.
  const started = await startBook(
    { gutenbergId: GUTENBERG_ID, feedSlug: "classics", personaSlugs: [], hosts: HOSTS_ASKED_FOR }, deps
  );
  if (!started.ok) throw new Error(started.reason);
  console.log(`Named Book ${GUTENBERG_ID} with two hosts: ${started.book.personaSlugs.join(" and ")}`);

  const [result] = await runWorker(deps);
  console.log(`\nWorker run: make the audio`);
  console.log(`  Steps: ${result.steps.join(" -> ")}`);
  console.log(`  State: ${result.fromStatus} -> ${result.toStatus}`);
  for (const message of email.sent) console.log(`  Email: "${message.subject}"`);

  const book = await store.getBook(started.book.id);
  const hosts = config.personas.filter((p) => book.personaSlugs.includes(p.slug));
  const lines = parseScript(book.scriptText ?? "", hosts);
  console.log("\nScript, first four lines:");
  for (const line of (book.scriptText ?? "").split("\n\n").slice(0, 4)) console.log(`  ${line.slice(0, 70)}...`);
  for (const host of hosts) {
    const spoken = lines.filter((l) => l.persona === host.slug).length;
    console.log(`  ${host.name}: ${spoken} script lines, ${linesByVoice.get(host.voice ?? "") ?? 0} narration calls in voice "${host.voice}"`);
  }

  const episode = await store.getEpisode(book.id);
  console.log(`\nAudio: about ${Math.round((episode?.durationSecs ?? 0) / 60)} minutes`);
  console.log(`Audio email says: ${email.sent.at(-1)?.text.split("\n\n")[0]}`);

  const bothSpoke = hosts.length === HOSTS_ASKED_FOR
    && hosts.every((host) => (linesByVoice.get(host.voice ?? "") ?? 0) > 0);
  if (book.status !== EXPECTED_STATE || !bothSpoke) {
    throw new Error(`Expected state ${EXPECTED_STATE} with both voices used; got ${book.status}`);
  }
  console.log("\nTwo-host mock run passed.");
}

main().catch((err) => {
  console.error("Two-host mock run failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
