import { describe, it, expect, beforeEach } from "vitest";
import { recordManualFix } from "../../../src/pipeline/episode/manual-fix";
import { personaSystemPrompt, SUMMARY_SYSTEM_PROMPT } from "../../../src/pipeline/episode/prompts";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";
import { AI_LINE, parseWebCopy } from "../../../src/pipeline/episode/web-copy";
import { makeHarness, TEST_PERSONAS, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import {
  BOOK, answerFinalPost, bookWithFinalPostWaiting, countSubjects, latestFinalPost,
} from "./helpers";

const FINAL_POST = /final post/i;
const NOTE = "The title gives away the ending.";

describe("Final post rejected (E01-REQ-11)", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    id = await bookWithFinalPostWaiting(h);
  });

  it("emails a new Final post with new web copy and the same audio, with no narration cost", async () => {
    const before = { book: await h.store.getBook(id), episode: (await h.store.getEpisode(id))! };
    const audioBefore = h.storage.files.get(before.episode.audioFinalKey!)!;
    const narrationCalls = h.tts.calls.length;
    const narrationCosts = h.store.costs.filter((c) => c.unitKind === "characters").length;
    const first = await latestFinalPost(h, id);

    await answerFinalPost(h, id, "rejected", NOTE);
    const [run] = await runWorker(h);

    const after = { book: await h.store.getBook(id), episode: (await h.store.getEpisode(id))! };
    expect(run.steps).toEqual(["await_post", "post", "await_post"]);
    expect(after.book.status).toBe("post_pending");
    expect(after.episode.title).not.toBe(before.episode.title);
    expect(after.episode.description).not.toBe(before.episode.description);
    expect(after.book.reviewText).not.toBe(before.book.reviewText);
    expect(after.episode.description).toContain(AI_LINE);
    expect(after.book.reviewText).toContain(AI_LINE);

    expect(after.episode.audioFinalKey).toBe(before.episode.audioFinalKey);
    expect(h.storage.files.get(after.episode.audioFinalKey!)!.equals(audioBefore)).toBe(true);
    expect(after.book.scriptText).toBe(before.book.scriptText);
    expect(h.tts.calls).toHaveLength(narrationCalls);
    expect(h.audio.calls).toBe(1);
    expect(h.store.costs.filter((c) => c.unitKind === "characters")).toHaveLength(narrationCosts);

    const second = await latestFinalPost(h, id);
    const email = h.email.sent.at(-1)!;
    expect(second.attempt).toBe(first.attempt + 1);
    expect(second.answer).toBeNull();
    expect(countSubjects(h, FINAL_POST)).toBe(2);
    expect(email.subject).toMatch(/^new final post/i);
    expect(email.text).toContain(after.episode.title);
    expect(email.text).toContain(`/admin/review/${second.id}`);
  });

  it("gives the writer the owner's note and the rejected copy", async () => {
    const rejectedTitle = (await h.store.getEpisode(id))!.title;
    await answerFinalPost(h, id, "rejected", NOTE);
    await runWorker(h);

    const prompt = h.llm.callsFor("REVIEW").at(-1)!.prompt;
    expect(h.llm.callsFor("REVIEW")).toHaveLength(2);
    expect(prompt).toContain(NOTE);
    expect(prompt).toContain(rejectedTitle);
    expect(h.llm.callsFor("SCRIPT")).toHaveLength(1);
  });

  it("records the cost of the new writing against the Book", async () => {
    const cost = await h.store.bookCost(id);
    await answerFinalPost(h, id, "rejected");
    await runWorker(h);

    expect(await h.store.bookCost(id)).toBeGreaterThan(cost);
  });

  it("stops the Book at the third rejection and tells the owner", async () => {
    for (let i = 0; i < 3; i++) {
      await answerFinalPost(h, id, "rejected");
      await runWorker(h);
    }

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/rejected the Final post 3 times/);
    expect(countSubjects(h, FINAL_POST)).toBe(3);
    expect(h.llm.callsFor("REVIEW")).toHaveLength(3);
    expect(h.email.sent.at(-1)!.subject).toMatch(/^stopped/i);
  });

  it("counts Final post rejections afresh when a stopped Book is named again", async () => {
    for (let i = 0; i < 3; i++) {
      await answerFinalPost(h, id, "rejected");
      await runWorker(h);
    }
    await startBook(BOOK, h);

    expect((await h.store.getBook(id)).postRejectCount).toBe(0);
  });

  it("can be approved after a rejection, and the new copy is what goes live", async () => {
    await answerFinalPost(h, id, "rejected", NOTE);
    await runWorker(h);
    const title = (await h.store.getEpisode(id))!.title;
    await answerFinalPost(h, id, "approved");
    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("published");
    expect((await h.store.getEpisode(id))!.title).toBe(title);
    expect(h.store.events.find((e) => e.type === "published")!.meta).toMatchObject({ needed_manual_fix: false });
  });
});

describe("manual fix record (E01-REQ-24)", () => {
  it("shows in the pipeline log that a published Book needed a manual fix", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);
    await recordManualFix(id, "Corrected a misspelt name in the Review by hand", h);
    await answerFinalPost(h, id, "approved");
    await runWorker(h);

    const published = h.store.events.find((e) => e.type === "published")!;
    expect(h.store.events.find((e) => e.type === "manual_fix")!.meta).toMatchObject({
      what: "Corrected a misspelt name in the Review by hand",
    });
    expect(published.meta).toMatchObject({ needed_manual_fix: true, manual_fixes: 1 });
    expect((await h.store.getBook(id)).neededManualFix).toBe(true);
  });

  it("marks an already published Book when it is fixed by hand afterwards", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);
    await answerFinalPost(h, id, "approved");
    await runWorker(h);
    await recordManualFix(id, "Replaced the audio file", h);

    expect((await h.store.getBook(id)).neededManualFix).toBe(true);
  });
});

describe("must-never list in the writing prompts", () => {
  const system = personaSystemPrompt(TEST_PERSONAS[0]);

  it("forbids facts the Book does not contain", () => {
    expect(system).toMatch(/only what the book itself contains/i);
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/only what the book itself contains/i);
  });

  it("forbids medical, legal and financial advice", () => {
    expect(system).toMatch(/never give medical, legal or financial advice/i);
  });

  it("forbids presenting the narrator as human", () => {
    expect(system).toMatch(/never claim or imply that you are a human/i);
  });

  it("sends those rules with every script and web copy request", async () => {
    const h = makeHarness();
    await bookWithFinalPostWaiting(h);

    const writing = [...h.llm.callsFor("SCRIPT"), ...h.llm.callsFor("REVIEW")];
    expect(writing.length).toBeGreaterThanOrEqual(2);
    for (const call of writing) expect(call.system).toMatch(/only what the book itself contains/i);
  });
});

describe("parseWebCopy", () => {
  it("reads the three parts and adds the AI line once to the description and the Review", () => {
    const copy = parseWebCopy(`TITLE: "A Title"\nDESCRIPTION: Two lines\nof text. ${AI_LINE}\nREVIEW:\nOne.\n\nTwo.`);

    expect(copy.title).toBe("A Title");
    expect(copy.description).toBe(`Two lines of text.\n\n${AI_LINE}`);
    expect(copy.review).toBe(`One.\n\nTwo.\n\n${AI_LINE}`);
  });

  it("refuses copy with a part missing, so the step is retried", () => {
    expect(() => parseWebCopy("TITLE: A\nREVIEW:\nText")).toThrow(/description/i);
    expect(() => parseWebCopy("Just some prose.")).toThrow();
  });
});
