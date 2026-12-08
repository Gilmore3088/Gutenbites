import { describe, it, expect, beforeEach } from "vitest";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";
import { makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import {
  BOOK, answerLatest, bookWithAudioWaiting, countSubjects, latestAudioApproval, setHoursLater,
} from "./helpers";

const AUDIO_READY = /audio is ready/i;
const NOTE = "Too much about the ball, not enough about Darcy's letter.";

describe("audio rejected (E01-REQ-09)", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    h.llm.scriptWords = [3000, 2400];
    id = await bookWithAudioWaiting(h);
  });

  it("writes a new script, narrates it and emails a new audio link", async () => {
    const first = await latestAudioApproval(h, id);
    const narrationCalls = h.tts.calls.length;
    await answerLatest(h, id, "rejected", NOTE);

    const [run] = await runWorker(h);

    expect(run.steps).toEqual(["await_audio", "write", "narrate", "finish", "await_audio"]);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
    expect(h.llm.callsFor("SCRIPT")).toHaveLength(2);
    expect(h.tts.calls.length).toBeGreaterThan(narrationCalls);

    const second = await latestAudioApproval(h, id);
    expect(second.attempt).toBe(first.attempt + 1);
    expect(second.answer).toBeNull();
    expect(countSubjects(h, AUDIO_READY)).toBe(2);
    expect(h.email.sent.at(-1)!.text).toContain(`https://site.example.test/admin/review/${second.id}`);
  });

  it("replaces the first audio with the new one", async () => {
    const before = await h.store.getEpisode(id);
    const audioBefore = h.storage.files.get(before!.audioFinalKey!)!;
    await answerLatest(h, id, "rejected");
    await runWorker(h);

    const after = await h.store.getEpisode(id);
    expect(h.store.episodes).toHaveLength(1);
    expect(after!.audioFinalKey).toBe(before!.audioFinalKey);
    expect(after!.wordCount).toBe(2400);
    expect(h.storage.files.get(after!.audioFinalKey!)!.equals(audioBefore)).toBe(false);
  });

  it("gives the writer the owner's note and the rejected script", async () => {
    const rejectedScript = (await h.store.getBook(id)).scriptText!;
    await answerLatest(h, id, "rejected", NOTE);
    await runWorker(h);

    const prompt = h.llm.callsFor("SCRIPT")[1].prompt;
    expect(prompt).toContain(NOTE);
    expect(prompt).toContain(rejectedScript.slice(0, 200));
    expect((await latestAudioApproval(h, id)).reason).toBeNull();
    expect(h.store.approvals[0].reason).toBe(NOTE);
  });

  it("regenerates without a note when the owner leaves none", async () => {
    await answerLatest(h, id, "rejected", "   ");
    await runWorker(h);

    expect(h.store.approvals[0].reason).toBeNull();
    expect(countSubjects(h, AUDIO_READY)).toBe(2);
  });

  it("keeps the Review as first written", async () => {
    await answerLatest(h, id, "rejected", NOTE);
    await runWorker(h);

    expect(h.llm.callsFor("REVIEW")).toHaveLength(1);
    expect((await h.store.getBook(id)).reviewText).toContain("A warm, written review of the book.");
  });

  it("counts the regeneration toward the Book cost and the monthly spend", async () => {
    const bookBefore = await h.store.bookCost(id);
    const monthBefore = await h.store.monthSpend(h.now());
    await answerLatest(h, id, "rejected", NOTE);
    await runWorker(h);

    const added = (await h.store.bookCost(id)) - bookBefore;
    expect(added).toBeGreaterThan(0);
    expect((await h.store.monthSpend(h.now())) - monthBefore).toBeCloseTo(added, 8);
    expect((await h.store.getBook(id)).totalCostUsd).toBeCloseTo(bookBefore + added, 8);
  });

  it("then approves the new audio and sends the Final post", async () => {
    await answerLatest(h, id, "rejected", NOTE);
    await runWorker(h);
    await answerLatest(h, id, "approved");
    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("post_pending");
    expect(countSubjects(h, /final post/i)).toBe(1);
  });

  it("starts the 2 day reminder clock again from the new audio email", async () => {
    setHoursLater(h, 40);
    await answerLatest(h, id, "rejected");
    await runWorker(h);

    setHoursLater(h, 60);
    await runWorker(h);
    expect(countSubjects(h, /reminder/i)).toBe(0);

    setHoursLater(h, 88);
    await runWorker(h);
    expect(countSubjects(h, /reminder/i)).toBe(1);
  });
});

describe("rejection limit (E01-REQ-20)", () => {
  async function rejectTimes(h: TestHarness, id: string, times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      await answerLatest(h, id, "rejected", `note ${i + 1}`);
      await runWorker(h);
    }
  }

  it("stops the Book on the third rejection and emails the owner; no fourth audio is made", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    await rejectTimes(h, id, 2);
    const narrationCalls = h.tts.calls.length;
    const scriptCalls = h.llm.callsFor("SCRIPT").length;

    await rejectTimes(h, id, 1);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/rejected the audio 3 times/i);
    expect(countSubjects(h, AUDIO_READY)).toBe(3);
    expect(h.tts.calls).toHaveLength(narrationCalls);
    expect(h.llm.callsFor("SCRIPT")).toHaveLength(scriptCalls);
    expect(h.email.sent.at(-1)!.subject).toMatch(/stopped/i);
    expect(countSubjects(h, /final post/i)).toBe(0);
  });

  it("counts rejections afresh when the owner names the stopped Book again", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    await rejectTimes(h, id, 3);
    expect((await h.store.getBook(id)).status).toBe("stopped");

    const restarted = await startBook(BOOK, h);
    expect(restarted.ok).toBe(true);
    await runWorker(h);
    await rejectTimes(h, id, 1);

    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });
});
