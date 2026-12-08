/**
 * Mock end-to-end run of one Book, through the owner's answers. No account,
 * key or network is needed: the database, storage, Claude and email are
 * in-memory stand-ins. Narration is silence of the right length, and the
 * audio is finished with the real ffmpeg.
 *
 *   npm run worker:mock
 */
import { MockEmailSender } from "../src/lib/email";
import { publicBookView, publishedFeedEntries } from "../src/lib/public-view";
import type { Feed } from "../src/lib/supabase";
import { ffmpegAudioTools, silentTts } from "../src/pipeline/episode/adapters/audio";
import { answerApproval } from "../src/pipeline/episode/answer";
import { runWorker } from "../src/pipeline/episode/runner";
import { startBook } from "../src/pipeline/episode/start";
import { FakeGutenberg, FakeLlm, testConfig } from "../src/pipeline/episode/testing/fakes";
import { MemoryStorage, MemoryStore } from "../src/pipeline/episode/testing/memory";
import type { ApprovalAnswer, ApprovalKind, Deps } from "../src/pipeline/episode/types";
import { generateRssXml } from "../src/rss/generate";

const GUTENBERG_ID = 1342;
const EXPECTED_STATE = "published";
const EXPECTED_SUBJECTS = [
  /^Started/, /^Audio is ready/, /^Reminder/, /^New audio is ready/, /^Final post/, /^New Final post/, /^Published/,
];
const FEED: Feed = {
  slug: "classics", name: "GutenBites Classics", description: "Classic books in half an hour.", voice_id: "mock",
  intro_music_r2: null, outro_music_r2: null, rss_url: null, created_at: new Date(0).toISOString(),
};
const COPY_NOTE = "A plainer title, please.";
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const REJECTION_NOTE = "Less plot summary, more on why it still matters.";

async function main(): Promise<void> {
  const email = new MockEmailSender();
  const store = new MemoryStore();
  let clock = new Date();
  const now = () => clock;
  store.clock = now;
  const deps: Deps = {
    store,
    storage: new MemoryStorage(),
    llm: new FakeLlm(),
    tts: silentTts,
    audio: ffmpegAudioTools,
    gutenberg: new FakeGutenberg(),
    email,
    config: testConfig(),
    now,
  };

  async function workerRun(label: string): Promise<void> {
    const before = email.sent.length;
    const [result] = await runWorker(deps);
    console.log(`\n${label}`);
    console.log(`  Steps: ${result.steps.join(" -> ") || "(nothing to do)"}`);
    console.log(`  State: ${result.fromStatus} -> ${result.toStatus}`);
    for (const message of email.sent.slice(before)) console.log(`  Email: "${message.subject}"`);
  }

  async function ownerAnswers(
    bookId: string, answer: ApprovalAnswer, note?: string, kind: ApprovalKind = "audio"
  ): Promise<void> {
    const approval = await store.latestApproval(bookId, kind);
    if (!approval) throw new Error(`No ${kind} approval to answer`);
    const result = await answerApproval(approval.id, { answer, note }, deps);
    const press = answer === "approved" ? "Approve" : "Reject";
    const on = kind === "audio" ? "the audio" : "the Final post";
    console.log(`\nOwner presses ${press} on ${on}${note ? ` with the note "${note}"` : ""}: ${result.status}`);
  }

  /** What the public can see right now: the Feed's items and the Book's page. */
  function publicState(bookId: string): { feedItems: number; xml: string; page: ReturnType<typeof publicBookView> } {
    const title = store.titleRow(bookId);
    const chapters = store.chapterRows(bookId);
    const xml = generateRssXml(FEED, publishedFeedEntries([title], chapters));
    return { feedItems: (xml.match(/<item>/g) ?? []).length, xml, page: publicBookView(title, chapters, FEED.name) };
  }

  function assertNothingPublic(bookId: string, when: string): void {
    const { feedItems, page } = publicState(bookId);
    if (feedItems !== 0 || page !== null) throw new Error(`Publish gate broken ${when}`);
    console.log(`  Public check ${when}: Feed has 0 Episodes; the Book's page says "not found".`);
  }

  const started = await startBook({ gutenbergId: GUTENBERG_ID, feedSlug: "classics", personaSlugs: [] }, deps);
  if (!started.ok) throw new Error(started.reason);
  const bookId = started.book.id;
  console.log(`Named Book ${GUTENBERG_ID} with persona ${started.book.personaSlugs.join(", ")}`);

  await workerRun("Worker run 1: make the audio");

  clock = new Date(clock.getTime() + 2 * MS_PER_DAY);
  await workerRun("Worker run 2: two days later, no answer yet");
  await workerRun("Worker run 3: still no answer (no second reminder)");

  await ownerAnswers(bookId, "rejected", REJECTION_NOTE);
  await workerRun("Worker run 4: make a new audio");

  await ownerAnswers(bookId, "approved");
  await ownerAnswers(bookId, "rejected", "A second press changes nothing");
  await workerRun("Worker run 5: send the Final post");
  assertNothingPublic(bookId, "while the Final post waits");

  const firstTitle = (await store.getEpisode(bookId))?.title;
  const audioKey = (await store.getEpisode(bookId))?.audioFinalKey;
  await ownerAnswers(bookId, "rejected", COPY_NOTE, "final_post");
  await workerRun("Worker run 6: write new web copy, keep the audio");
  const secondEpisode = await store.getEpisode(bookId);
  console.log(`  Episode title was "${firstTitle}", is now "${secondEpisode?.title}"`);
  if (secondEpisode?.title === firstTitle || secondEpisode?.audioFinalKey !== audioKey) {
    throw new Error("The rejection should change the web copy and keep the audio");
  }
  assertNothingPublic(bookId, "after the rejection");

  await ownerAnswers(bookId, "approved", undefined, "final_post");
  await workerRun("Worker run 7: publish");

  const live = publicState(bookId);
  const enclosure = /<enclosure url="([^"]+)"/.exec(live.xml)?.[1];
  console.log(`\nFeed now lists ${live.feedItems} Episode: "${secondEpisode?.title}"`);
  console.log(`  Audio link: ${enclosure}`);
  console.log(`Book page shows the Review: "${live.page?.book.review_text?.split("\n")[0]}"`);
  const published = email.sent.at(-1);
  console.log(`Published email:\n  ${published?.text.split("\n\n").join("\n  ")}`);
  const publishedEvent = store.events.find((e) => e.type === "published");
  console.log(`Pipeline log: published, needed a manual fix: ${publishedEvent?.meta.needed_manual_fix}`);
  if (live.feedItems !== 1 || !enclosure || !live.page?.book.review_text) {
    throw new Error("After approval the Feed should list the Episode and the page should show the Review");
  }

  const book = await store.getBook(bookId);
  const answered = store.events.filter((e) => e.type === "approval_answered");
  const times = answered.map((e) => `${e.meta.answer} after ${e.meta.seconds_to_answer}s`).join("; ");
  console.log(`\nCost records: ${store.costs.length}, total $${book.totalCostUsd.toFixed(4)} (mock prices)`);
  console.log(`Approval times logged: ${times}`);

  const subjects = email.sent.map((m) => m.subject);
  const emailsMatch = subjects.length === EXPECTED_SUBJECTS.length
    && EXPECTED_SUBJECTS.every((pattern, i) => pattern.test(subjects[i]));
  if (book.status !== EXPECTED_STATE || !emailsMatch) {
    throw new Error(
      `Expected state ${EXPECTED_STATE} and ${EXPECTED_SUBJECTS.length} emails in order; got ${book.status} and: ${subjects.join(" | ")}`
    );
  }
  console.log("\nMock run passed.");
}

main().catch((err) => {
  console.error("Mock run failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
