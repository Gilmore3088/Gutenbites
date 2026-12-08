import { describe, it, expect, beforeEach } from "vitest";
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

describe("production worker: one Book end to end", () => {
  let h: TestHarness;
  beforeEach(() => {
    h = makeHarness();
  });

  it("takes a named Book to audio pending and emails a start notice then an audio link", async () => {
    const id = await queueBook(h);
    const [result] = await runWorker(h);

    expect(result.steps).toEqual(["ingest", "clean", "write", "narrate", "finish", "await_audio"]);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");

    expect(h.email.sent).toHaveLength(2);
    expect(h.email.sent[0].subject).toMatch(/started/i);
    expect(h.email.sent[1].subject).toMatch(/audio/i);
    expect(h.email.sent.every((m) => m.to === "owner@example.test")).toBe(true);

    const approval = h.store.approvals[0];
    expect(approval.kind).toBe("audio");
    expect(approval.requestedAt).not.toBeNull();
    expect(h.email.sent[1].text).toContain(`https://site.example.test/admin/review/${approval.id}`);
  });

  it("stores the Episode as the single chapter row with a 10 to 30 minute audio", async () => {
    const id = await queueBook(h);
    await runWorker(h);

    expect(h.store.episodes).toHaveLength(1);
    const episode = await h.store.getEpisode(id);
    expect(episode?.durationSecs).toBeGreaterThanOrEqual(600);
    expect(episode?.durationSecs).toBeLessThanOrEqual(1800);
    expect(h.storage.files.has(episode!.audioFinalKey!)).toBe(true);
  });

  it("saves one Review and a persona-marked script (E01-REQ-05, E01-REQ-29)", async () => {
    const id = await queueBook(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.reviewText).toContain("A warm, written review of the book.");
    expect(h.llm.callsFor("REVIEW")).toHaveLength(1);
    expect(book.scriptText).toMatch(/^MARGO VALE: /);
    expect(h.llm.callsFor("SCRIPT")[0].system).toContain("Margo Vale");
    expect(h.llm.callsFor("SCRIPT")[0].system).toContain("Warm and unhurried");
  });

  it("narrates every line in the Persona's configured voice (E01-REQ-30)", async () => {
    await queueBook(h);
    await runWorker(h);

    expect(h.tts.calls.length).toBeGreaterThan(0);
    expect(new Set(h.tts.calls.map((c) => c.voice))).toEqual(new Set(["voice-margo"]));
  });

  it("stops before any paid call when the Persona has no voice configured", async () => {
    h = makeHarness();
    h.config.personas[0] = { ...h.config.personas[0], voice: null };
    const id = await queueBook(h);
    await runWorker(h);

    expect(h.tts.calls).toHaveLength(0);
    expect((await h.store.getBook(id)).status).toBe("stopped");
    expect((await h.store.getBook(id)).errorMsg).toMatch(/voice/i);
  });

  it("does nothing more for a Book already waiting on the owner", async () => {
    await queueBook(h);
    await runWorker(h);
    await runWorker(h);

    expect(h.email.sent).toHaveLength(2);
    expect(h.llm.calls.length).toBe(2);
  });
});

describe("public domain check (E01-REQ-02, INV-3)", () => {
  it("refuses a Book not listed as public domain in the USA and makes no paid call", async () => {
    const h = makeHarness();
    h.gutenberg.rdf = COPYRIGHTED_RDF;
    const id = await queueBook(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/public domain/i);
    expect(h.llm.calls).toHaveLength(0);
    expect(h.tts.calls).toHaveLength(0);
    expect(h.store.costs).toHaveLength(0);
    expect(h.gutenberg.textFetches).toBe(0);
    expect(subjects(h).some((s) => /started/i.test(s))).toBe(false);
  });
});

describe("length checks (E01-REQ-06, E01-REQ-27)", () => {
  it("rewrites a script outside 1,500 to 4,500 words before any narration is paid for", async () => {
    const h = makeHarness();
    h.llm.scriptWords = [900, 3000];
    const id = await queueBook(h);
    await runWorker(h);

    expect(h.llm.callsFor("SCRIPT")).toHaveLength(1);
    expect(h.llm.callsFor("REVISE")).toHaveLength(1);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
    expect(h.tts.calls.every((c) => c.text.split(/\s+/).length <= 60)).toBe(true);
  });

  it.each([
    ["8 minutes", 8 * 60],
    ["35 minutes", 35 * 60],
  ])("regenerates the Episode when the audio is %s, before any audio email", async (_label, secs) => {
    const h = makeHarness();
    h.audio.durations = [secs];
    const id = await queueBook(h);

    const [result] = await runWorker(h);

    expect(result.steps.filter((s) => s === "narrate")).toHaveLength(2);
    expect(h.audio.calls).toBe(2);
    const book = await h.store.getBook(id);
    expect(book.status).toBe("audio_pending");
    expect(book.regenCount).toBe(1);
    expect(subjects(h).filter((s) => /audio/i.test(s))).toHaveLength(1);
    expect(h.store.events.some((e) => e.type === "regenerate")).toBe(true);
  });

  it("aims the regenerated script at a length that fits the measured speaking rate", async () => {
    const h = makeHarness();
    h.audio.durations = [8 * 60];
    const id = await queueBook(h);
    await runWorker(h);

    const target = (await h.store.getBook(id)).scriptTargetWords!;
    expect(target).toBeGreaterThan(3000);
    expect(target).toBeLessThanOrEqual(4500);
    expect(h.llm.callsFor("REVISE")[0].prompt).toContain(String(target));
  });

  it("stops the Book and emails the owner after 3 regenerations still miss the range", async () => {
    const h = makeHarness();
    h.audio.durations = [480, 480, 480, 480];
    const id = await queueBook(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.regenCount).toBe(3);
    expect(subjects(h).some((s) => /audio is ready/i.test(s))).toBe(false);
    expect(subjects(h).some((s) => /stopped/i.test(s))).toBe(true);
  });
});
