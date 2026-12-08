/**
 * Mock end-to-end run of one Book, through the owner's answers. No account,
 * key or network is needed: the database, storage, Claude and email are
 * in-memory stand-ins. Narration is silence of the right length, and the
 * audio is finished with the real ffmpeg.
 *
 *   npm run worker:mock
 */
import { MockEmailSender } from "../src/lib/email";
import { ffmpegAudioTools, silentTts } from "../src/pipeline/episode/adapters/audio";
import { answerApproval } from "../src/pipeline/episode/answer";
import { runWorker } from "../src/pipeline/episode/runner";
import { startBook } from "../src/pipeline/episode/start";
import { FakeGutenberg, FakeLlm, testConfig } from "../src/pipeline/episode/testing/fakes";
import { MemoryStorage, MemoryStore } from "../src/pipeline/episode/testing/memory";
import type { ApprovalAnswer, Deps } from "../src/pipeline/episode/types";

const GUTENBERG_ID = 1342;
const EXPECTED_STATE = "post_pending";
const EXPECTED_SUBJECTS = [/^Started/, /^Audio is ready/, /^Reminder/, /^New audio is ready/, /^Final post/];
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

  async function ownerAnswers(bookId: string, answer: ApprovalAnswer, note?: string): Promise<void> {
    const approval = await store.latestApproval(bookId, "audio");
    if (!approval) throw new Error("No audio approval to answer");
    const result = await answerApproval(approval.id, { answer, note }, deps);
    const press = answer === "approved" ? "Approve" : "Reject";
    console.log(`\nOwner presses ${press}${note ? ` with the note "${note}"` : ""}: ${result.status}`);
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
      `Expected state ${EXPECTED_STATE} and 5 emails in order; got ${book.status} and: ${subjects.join(" | ")}`
    );
  }
  console.log("\nMock run passed.");
}

main().catch((err) => {
  console.error("Mock run failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
