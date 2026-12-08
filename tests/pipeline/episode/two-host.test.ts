import { describe, it, expect, beforeEach } from "vitest";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { parseScript } from "../../../src/pipeline/episode/script-format";
import { startBook } from "../../../src/pipeline/episode/start";
import { CO_HOST_WORD, makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import { answerLatest, countSubjects, subjects } from "./helpers";

const DUO = { gutenbergId: 1342, feedSlug: "classics", personaSlugs: ["margo-vale", "dee-marlow"] };
const SPEAKER_LINE = /^(MARGO VALE|DEE MARLOW): \S/;
const AUDIO_READY = /audio is ready/i;

async function queueDuo(h: TestHarness, input = DUO): Promise<string> {
  const result = await startBook(input, h);
  if (!result.ok) throw new Error(result.reason);
  return result.book.id;
}

function speakers(script: string): Set<string> {
  return new Set(script.split("\n\n").map((line) => line.split(":")[0]));
}

function voicesUsed(h: TestHarness, from = 0): Set<string> {
  return new Set(h.tts.calls.slice(from).map((c) => c.voice));
}

describe("a two-host Episode (E01-REQ-31)", () => {
  let h: TestHarness;
  beforeEach(() => {
    h = makeHarness();
  });

  it("writes the script as a conversation: every line is marked with one of the two Personas and both speak", async () => {
    const id = await queueDuo(h);
    const [result] = await runWorker(h);

    expect(result.steps).toEqual(["ingest", "clean", "write", "narrate", "finish", "await_audio"]);
    const book = await h.store.getBook(id);
    expect(book.status).toBe("audio_pending");

    const lines = book.scriptText!.split("\n\n");
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.every((line) => SPEAKER_LINE.test(line))).toBe(true);
    expect(speakers(book.scriptText!)).toEqual(new Set(["MARGO VALE", "DEE MARLOW"]));
  });

  it("gives the writer both personalities and asks for a conversation", async () => {
    await queueDuo(h);
    await runWorker(h);

    const [call] = h.llm.callsFor("SCRIPT");
    expect(call.system).toContain("Margo Vale");
    expect(call.system).toContain("Warm and unhurried");
    expect(call.system).toContain("Dee Marlow");
    expect(call.system).toContain("Honest and funny");
    expect(call.prompt).toMatch(/conversation/i);
    expect(call.prompt).toContain('"MARGO VALE: "');
    expect(call.prompt).toContain('"DEE MARLOW: "');
  });

  it("narrates each line in its own Persona's configured voice", async () => {
    const id = await queueDuo(h);
    await runWorker(h);

    expect(voicesUsed(h)).toEqual(new Set(["voice-margo", "voice-dee"]));
    for (const call of h.tts.calls) {
      expect(call.voice).toBe(call.text.includes(CO_HOST_WORD) ? "voice-dee" : "voice-margo");
    }

    const book = await h.store.getBook(id);
    const lines = parseScript(book.scriptText!, h.config.personas);
    expect(lines.some((l) => l.persona === "dee-marlow" && l.text.includes(CO_HOST_WORD))).toBe(true);
    expect(lines.some((l) => l.persona === "margo-vale" && !l.text.includes(CO_HOST_WORD))).toBe(true);
    expect((await h.store.getEpisode(id))?.wordCount).toBe(3000);
  });

  it("names both hosts in the owner's emails", async () => {
    await queueDuo(h);
    await runWorker(h);

    expect(h.email.sent[0].text).toContain("Hosts: Margo Vale and Dee Marlow");
    expect(h.email.sent[1].text).toContain("hosted by Margo Vale and Dee Marlow");
  });

  it("accepts any two Personas, in the order the owner names them", async () => {
    const id = await queueDuo(h, { ...DUO, personaSlugs: ["dee-marlow", "felix-okafor"] });
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.scriptText).toMatch(/^DEE MARLOW: /);
    expect(speakers(book.scriptText!)).toEqual(new Set(["DEE MARLOW", "FELIX OKAFOR"]));
    expect(voicesUsed(h)).toEqual(new Set(["voice-dee", "voice-felix"]));
  });

  it("keeps the Review in one voice: the first Persona named", async () => {
    const id = await queueDuo(h);
    await runWorker(h);

    const [review] = h.llm.callsFor("REVIEW");
    expect(review.system).toContain("You are Margo Vale");
    expect(review.system).not.toContain("Honest and funny");
    const reviewText = (await h.store.getBook(id)).reviewText!;
    expect(reviewText).not.toMatch(/MARGO VALE:|DEE MARLOW:/);

    const other = makeHarness();
    await queueDuo(other, { ...DUO, personaSlugs: ["dee-marlow", "margo-vale"] });
    await runWorker(other);
    expect(other.llm.callsFor("REVIEW")[0].system).toContain("You are Dee Marlow");
  });
});

describe("two-host length checks and regeneration (E01-REQ-31)", () => {
  it.each([
    ["8 minutes", 8 * 60],
    ["35 minutes", 35 * 60],
  ])("regenerates a two-host audio of %s as a conversation, before any audio email", async (_label, secs) => {
    const h = makeHarness();
    h.audio.durations = [secs];
    const id = await queueDuo(h);

    const [result] = await runWorker(h);

    expect(result.steps.filter((s) => s === "narrate")).toHaveLength(2);
    const book = await h.store.getBook(id);
    expect(book.status).toBe("audio_pending");
    expect(book.regenCount).toBe(1);
    expect(countSubjects(h, AUDIO_READY)).toBe(1);
    expect(subjects(h).indexOf("Audio is ready: Pride and Prejudice")).toBe(h.email.sent.length - 1);

    const [revise] = h.llm.callsFor("REVISE");
    expect(revise.system).toContain("Dee Marlow");
    expect(revise.prompt).toContain('"DEE MARLOW: "');
    expect(speakers(book.scriptText!)).toEqual(new Set(["MARGO VALE", "DEE MARLOW"]));
  });

  it("writes a rejected two-host audio again as a two-host conversation", async () => {
    const h = makeHarness();
    h.llm.scriptWords = [3000, 2400];
    const id = await queueDuo(h);
    await runWorker(h);
    const narrationCalls = h.tts.calls.length;

    await answerLatest(h, id, "rejected", "More of Dee's questions.");
    await runWorker(h);

    const second = h.llm.callsFor("SCRIPT")[1];
    expect(second.system).toContain("Margo Vale");
    expect(second.system).toContain("Dee Marlow");
    expect(second.prompt).toContain("More of Dee's questions.");
    expect(second.prompt).toMatch(/conversation/i);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("audio_pending");
    expect(speakers(book.scriptText!)).toEqual(new Set(["MARGO VALE", "DEE MARLOW"]));
    expect(voicesUsed(h, narrationCalls)).toEqual(new Set(["voice-margo", "voice-dee"]));
    expect(countSubjects(h, AUDIO_READY)).toBe(2);
  });

  it("asks for a rewrite when one host never speaks, before any narration is paid for", async () => {
    const h = makeHarness();
    h.llm.soloDrafts = 1;
    const id = await queueDuo(h);
    await runWorker(h);

    const [revise] = h.llm.callsFor("REVISE");
    expect(revise.prompt).toContain("Dee Marlow never speaks");
    const book = await h.store.getBook(id);
    expect(book.status).toBe("audio_pending");
    expect(speakers(book.scriptText!)).toEqual(new Set(["MARGO VALE", "DEE MARLOW"]));
  });

  it("never narrates a two-host script in which only one host speaks", async () => {
    const h = makeHarness();
    h.llm.soloDrafts = Number.MAX_SAFE_INTEGER;
    const id = await queueDuo(h);
    await runWorker(h);

    expect(h.tts.calls).toHaveLength(0);
    expect(countSubjects(h, AUDIO_READY)).toBe(0);
    const book = await h.store.getBook(id);
    expect(book.scriptText).toBeNull();
    expect(book.errorMsg ?? "").toMatch(/never speaks|both/i);
  });
});

describe("two-host voices (AD-6, AD-8)", () => {
  it("stops before any paid call when the second Persona has no voice configured", async () => {
    const h = makeHarness();
    const dee = h.config.personas.findIndex((p) => p.slug === "dee-marlow");
    h.config.personas[dee] = { ...h.config.personas[dee], voice: null };
    const id = await queueDuo(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/Dee Marlow has no narration voice/);
    expect(h.llm.calls).toHaveLength(0);
    expect(h.tts.calls).toHaveLength(0);
    expect(h.store.costs).toHaveLength(0);
  });

  it("stops before any paid call when both Personas are set to the same voice", async () => {
    const h = makeHarness();
    const dee = h.config.personas.findIndex((p) => p.slug === "dee-marlow");
    h.config.personas[dee] = { ...h.config.personas[dee], voice: "voice-margo" };
    const id = await queueDuo(h);
    await runWorker(h);

    const book = await h.store.getBook(id);
    expect(book.status).toBe("stopped");
    expect(book.errorMsg).toMatch(/same narration voice/i);
    expect(h.llm.calls).toHaveLength(0);
    expect(h.tts.calls).toHaveLength(0);
  });

  it("stops a Book whose record holds three Personas, before any paid call", async () => {
    const h = makeHarness();
    const id = await queueDuo(h);
    await h.store.updateBook(id, { personaSlugs: ["margo-vale", "dee-marlow", "felix-okafor"] });
    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("stopped");
    expect(h.llm.calls).toHaveLength(0);
    expect(h.tts.calls).toHaveLength(0);
  });
});

describe("a one-host Episode is produced as before (E01-REQ-31)", () => {
  it("writes one speaker, uses one voice and never asks for a conversation", async () => {
    const h = makeHarness();
    const result = await startBook({ ...DUO, personaSlugs: ["margo-vale"] }, h);
    if (!result.ok) throw new Error(result.reason);
    await runWorker(h);

    const book = await h.store.getBook(result.book.id);
    expect(book.status).toBe("audio_pending");
    expect(speakers(book.scriptText!)).toEqual(new Set(["MARGO VALE"]));
    expect(voicesUsed(h)).toEqual(new Set(["voice-margo"]));

    const [call] = h.llm.callsFor("SCRIPT");
    expect(call.system).toMatch(/^You are Margo Vale, a host of the GutenBites podcast\./);
    expect(call.system).not.toContain("Dee Marlow");
    expect(call.prompt).not.toMatch(/conversation/i);
    expect(h.email.sent[0].text).toContain("Host: Margo Vale.");
    expect(h.email.sent[1].text).toContain("hosted by Margo Vale.");
  });
});
