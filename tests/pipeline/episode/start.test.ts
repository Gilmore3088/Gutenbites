import { describe, it, expect } from "vitest";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";
import { makeHarness } from "../../../src/pipeline/episode/testing/fakes";

const INPUT = { gutenbergId: 1342, feedSlug: "classics", personaSlugs: ["felix-okafor"] };

describe("startBook (E01-REQ-01)", () => {
  it("queues a Book with its Feed and Persona", async () => {
    const h = makeHarness();
    const result = await startBook(INPUT, h);

    expect(result.ok).toBe(true);
    const book = await h.store.findBookByGutenbergId(1342);
    expect(book).toMatchObject({ status: "queued", feedSlug: "classics", personaSlugs: ["felix-okafor"] });
  });

  it("uses the default Persona, Margo Vale, when none is named", async () => {
    const h = makeHarness();
    await startBook({ gutenbergId: 1342, feedSlug: "classics", personaSlugs: [] }, h);
    expect((await h.store.findBookByGutenbergId(1342))?.personaSlugs).toEqual(["margo-vale"]);
  });

  it("refuses a Book that already has a published Episode (E01-REQ-23, INV-5)", async () => {
    const h = makeHarness();
    const first = await startBook(INPUT, h);
    if (!first.ok) throw new Error(first.reason);
    await h.store.updateBook(first.book.id, { status: "published" });

    const second = await startBook(INPUT, h);

    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toMatch(/already has a published Episode/i);
    expect(h.store.books).toHaveLength(1);
    expect((await h.store.getBook(first.book.id)).status).toBe("published");
  });

  it("refuses a Book that is already in production", async () => {
    const h = makeHarness();
    await startBook(INPUT, h);
    const second = await startBook(INPUT, h);
    expect(second.ok).toBe(false);
    expect(h.store.books).toHaveLength(1);
  });

  it("queues a stopped Book again from the start", async () => {
    const h = makeHarness();
    const first = await startBook(INPUT, h);
    if (!first.ok) throw new Error(first.reason);
    await h.store.updateBook(first.book.id, { status: "stopped", retryCount: 3, errorMsg: "boom", regenCount: 2 });

    const again = await startBook({ ...INPUT, personaSlugs: ["margo-vale"] }, h);

    expect(again.ok).toBe(true);
    expect(await h.store.getBook(first.book.id)).toMatchObject({
      status: "queued", retryCount: 0, errorMsg: null, regenCount: 0, personaSlugs: ["margo-vale"],
    });
  });

  it("refuses an unknown Persona, an unknown Feed and a bad Book id", async () => {
    const h = makeHarness();
    expect((await startBook({ ...INPUT, personaSlugs: ["nobody"] }, h)).ok).toBe(false);
    expect((await startBook({ ...INPUT, feedSlug: "no-such-feed" }, h)).ok).toBe(false);
    expect((await startBook({ ...INPUT, gutenbergId: -4 }, h)).ok).toBe(false);
    expect(h.store.books).toHaveLength(0);
  });

  it("refuses three Personas and makes no paid call (E01-REQ-31)", async () => {
    const h = makeHarness();
    const result = await startBook({ ...INPUT, personaSlugs: ["margo-vale", "felix-okafor", "dee-marlow"] }, h);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/one or two Personas/i);
    expect(h.store.books).toHaveLength(0);
    expect(await runWorker(h)).toEqual([]);
    expect(h.llm.calls).toHaveLength(0);
    expect(h.tts.calls).toHaveLength(0);
    expect(h.store.costs).toHaveLength(0);
    expect(h.email.sent).toHaveLength(0);
  });
});

describe("startBook with two Personas (E01-REQ-31)", () => {
  it("queues a Book with two Personas, in the order named", async () => {
    const h = makeHarness();
    const result = await startBook({ ...INPUT, personaSlugs: ["dee-marlow", "margo-vale"] }, h);

    expect(result.ok).toBe(true);
    expect((await h.store.findBookByGutenbergId(1342))?.personaSlugs).toEqual(["dee-marlow", "margo-vale"]);
  });

  it("refuses the same Persona named twice", async () => {
    const h = makeHarness();
    const result = await startBook({ ...INPUT, personaSlugs: ["margo-vale", "margo-vale"] }, h);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/twice/i);
    expect(h.store.books).toHaveLength(0);
  });

  it("pairs Margo Vale with Dee Marlow when two hosts are asked for and none is named", async () => {
    const h = makeHarness();
    const result = await startBook({ ...INPUT, personaSlugs: [], hosts: 2 }, h);

    expect(result.ok).toBe(true);
    expect((await h.store.findBookByGutenbergId(1342))?.personaSlugs).toEqual(["margo-vale", "dee-marlow"]);
  });

  it("still uses the one default Persona when no host count is given", async () => {
    const h = makeHarness();
    await startBook({ ...INPUT, personaSlugs: [], hosts: 1 }, h);
    expect((await h.store.findBookByGutenbergId(1342))?.personaSlugs).toEqual(["margo-vale"]);
  });

  it("refuses a host count that does not match the Personas named", async () => {
    const h = makeHarness();
    expect((await startBook({ ...INPUT, personaSlugs: ["margo-vale"], hosts: 2 }, h)).ok).toBe(false);
    expect((await startBook({ ...INPUT, personaSlugs: ["margo-vale", "dee-marlow"], hosts: 1 }, h)).ok).toBe(false);
    expect((await startBook({ ...INPUT, personaSlugs: [], hosts: 3 }, h)).ok).toBe(false);
    expect(h.store.books).toHaveLength(0);
  });
});
