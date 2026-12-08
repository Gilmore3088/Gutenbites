import { describe, it, expect } from "vitest";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";
import { COPYRIGHTED_RDF, PUBLIC_DOMAIN_RDF, makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";

const BOOK = { gutenbergId: 1342, feedSlug: "classics", personaSlugs: ["margo-vale"] };

async function queueBook(h: TestHarness): Promise<string> {
  const result = await startBook(BOOK, h);
  if (!result.ok) throw new Error(result.reason);
  return result.book.id;
}

function subjects(h: TestHarness): string[] {
  return h.email.sent.map((m) => m.subject);
}

describe("retry and failure (E01-REQ-18, E01-REQ-19)", () => {
  it("retries only narration after one narration failure; no second writing cost", async () => {
    const h = makeHarness();
    h.tts.failNext = 1;
    const id = await queueBook(h);

    const [first] = await runWorker(h);
    expect(first.outcome).toBe("failed");
    const afterFailure = await h.store.getBook(id);
    expect(afterFailure.status).toBe("scripted");
    expect(afterFailure.retryCount).toBe(1);
    const writingCosts = h.store.costs.filter((c) => c.step === "write").length;
    const llmCalls = h.llm.calls.length;

    const [second] = await runWorker(h);
    expect(second.steps).toEqual(["narrate", "finish", "await_audio"]);
    expect(h.store.costs.filter((c) => c.step === "write")).toHaveLength(writingCosts);
    expect(h.llm.calls).toHaveLength(llmCalls);
    expect(h.gutenberg.textFetches).toBe(1);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
    expect(subjects(h).filter((s) => /started/i.test(s))).toHaveLength(1);
  });

  it("does not pay for the script twice when only the Review call fails", async () => {
    const h = makeHarness();
    const id = await queueBook(h);
    const original = h.llm.complete.bind(h.llm);
    let failedOnce = false;
    h.llm.complete = async (request) => {
      if (request.prompt.includes("TASK: REVIEW") && !failedOnce) {
        failedOnce = true;
        throw new Error("review call failed");
      }
      return original(request);
    };

    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("cleaned");
    await runWorker(h);

    expect(h.llm.callsFor("SCRIPT")).toHaveLength(1);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });

  it("stops the Book and sends a failure email after a step fails 3 times", async () => {
    const h = makeHarness();
    h.tts.failNext = 99;
    const id = await queueBook(h);

    await runWorker(h);
    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("scripted");
    const [third] = await runWorker(h);

    expect(third.outcome).toBe("stopped");
    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    const failure = h.email.sent.find((m) => /stopped/i.test(m.subject));
    expect(failure).toBeDefined();
    expect(failure!.text).toContain("narration service unavailable");

    await runWorker(h);
    expect(h.email.sent.filter((m) => /stopped/i.test(m.subject))).toHaveLength(1);
  });

  it("sends a fresh start notice when the owner names a stopped Book again", async () => {
    const h = makeHarness();
    h.gutenberg.rdf = COPYRIGHTED_RDF;
    const id = await queueBook(h);
    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("stopped");

    h.gutenberg.rdf = PUBLIC_DOMAIN_RDF;
    await startBook(BOOK, h);
    await runWorker(h);

    expect(subjects(h).filter((s) => /started/i.test(s))).toHaveLength(1);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });

  it("still stops the Book when the failure email itself cannot be sent", async () => {
    const h = makeHarness();
    h.gutenberg.rdf = COPYRIGHTED_RDF;
    h.email.failNext = 1;
    const id = await queueBook(h);
    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("stopped");
  });
});

describe("cost and spend limit (E01-REQ-21, E01-REQ-22, INV-4)", () => {
  it("records a cost for every paid call and shows the Book's total in the pipeline log", async () => {
    const h = makeHarness();
    const id = await queueBook(h);
    await runWorker(h);

    const writing = h.store.costs.filter((c) => c.step === "write");
    const narration = h.store.costs.filter((c) => c.step === "narrate");
    expect(writing).toHaveLength(h.llm.calls.length * 2);
    expect(narration).toHaveLength(h.tts.calls.length);
    expect(narration.every((c) => c.unitKind === "characters" && c.costUsd > 0)).toBe(true);

    // 1,000 input tokens at $3 per million plus 500 output tokens at $15 per million, twice.
    const expectedWriting = 2 * ((1000 * 3 + 500 * 15) / 1_000_000);
    expect(writing.reduce((s, c) => s + c.costUsd, 0)).toBeCloseTo(expectedWriting, 8);

    const book = await h.store.getBook(id);
    expect(book.totalCostUsd).toBeCloseTo(await h.store.bookCost(id), 8);
    const logged = h.store.events.find((e) => e.to === "audio_pending");
    expect(logged?.meta.cost_usd).toBeCloseTo(book.totalCostUsd, 8);
  });

  it("starts no new Book when the month's spend equals the spend limit", async () => {
    const h = makeHarness();
    const earlier = await startBook({ ...BOOK, gutenbergId: 11 }, h);
    if (!earlier.ok) throw new Error(earlier.reason);
    await h.store.updateBook(earlier.book.id, { status: "published" });
    await h.store.addCost({
      titleId: earlier.book.id, step: "narrate", service: "mock", units: 1, unitKind: "characters", costUsd: 25,
    });

    const id = await queueBook(h);
    const results = await runWorker(h);

    expect(results.find((r) => r.titleId === id)?.outcome).toBe("held");
    expect((await h.store.getBook(id)).status).toBe("queued");
    expect(h.email.sent).toHaveLength(0);
    expect(h.llm.calls).toHaveLength(0);
  });

  it("starts the Book when the month's spend is under the limit", async () => {
    const h = makeHarness();
    h.store.spendLimit = 25;
    const id = await queueBook(h);
    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });

  it("falls back to the configured default limit when no settings row exists", async () => {
    const h = makeHarness();
    h.store.spendLimit = null;
    h.config.limits.defaultMonthlyLimitUsd = 0;
    const id = await queueBook(h);
    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("queued");
  });

  it("stops a Book whose own cost reaches the per-Book ceiling before more paid work", async () => {
    const h = makeHarness();
    h.config.limits.bookCeilingUsd = 0.001;
    const id = await queueBook(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/ceiling/i);
    expect(h.tts.calls).toHaveLength(0);
  });
});

describe("long books", () => {
  it("summarizes a Book part by part when it does not fit the model's input", async () => {
    const h = makeHarness();
    h.config.script.maxInputChars = 200;
    h.config.script.summaryPartChars = 100;
    h.gutenberg.text = `*** START OF THE PROJECT GUTENBERG EBOOK X ***\n${"A long sentence here. ".repeat(20)}\n*** END OF THE PROJECT GUTENBERG EBOOK X ***`;
    const id = await queueBook(h);
    await runWorker(h);

    expect(h.llm.callsFor("SUMMARY").length).toBeGreaterThan(1);
    expect(h.llm.callsFor("SCRIPT")[0].prompt).toContain("A summary of this part of the book.");
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });
});
