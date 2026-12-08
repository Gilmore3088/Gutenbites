import { describe, it, expect, beforeEach } from "vitest";
import { answerApproval } from "../../../src/pipeline/episode/answer";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import {
  answerLatest, bookWithAudioWaiting, countSubjects, latestAudioApproval, setHoursLater,
} from "./helpers";

const FINAL_POST = /final post/i;
const REMINDER = /reminder/i;

describe("audio approved (E01-REQ-08)", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    id = await bookWithAudioWaiting(h);
  });

  it("sends the Final post email with the Review and a link to the audio", async () => {
    const result = await answerLatest(h, id, "approved");
    expect(result.status).toBe("recorded");

    const [run] = await runWorker(h);
    expect(run.steps).toEqual(["await_audio", "post", "await_post"]);
    expect((await h.store.getBook(id)).status).toBe("post_pending");

    const finalPost = h.email.sent.find((m) => FINAL_POST.test(m.subject))!;
    expect(finalPost.to).toBe("owner@example.test");
    expect(finalPost.text).toContain("A warm, written review of the book.");
    const postApproval = (await h.store.latestApproval(id, "final_post"))!;
    expect(finalPost.text).toContain(`https://site.example.test/admin/review/${postApproval.id}`);
    expect(postApproval.requestedAt).not.toBeNull();
  });

  it("sends the Final post once, however often the worker runs", async () => {
    await answerLatest(h, id, "approved");
    await runWorker(h);
    await runWorker(h);
    await runWorker(h);

    expect(countSubjects(h, FINAL_POST)).toBe(1);
  });

  it("spends nothing more when the audio is approved", async () => {
    const costBefore = await h.store.bookCost(id);
    await answerLatest(h, id, "approved");
    await runWorker(h);

    expect(await h.store.bookCost(id)).toBe(costBefore);
  });
});

describe("audio gate (E01-REQ-16, INV-1)", () => {
  it("sends no Final post while the audio waits without an answer", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);

    await runWorker(h);
    setHoursLater(h, 24 * 10);
    await runWorker(h);

    expect(countSubjects(h, FINAL_POST)).toBe(0);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
    expect(await h.store.latestApproval(id, "final_post")).toBeNull();
  });

  it("refuses to send a Final post for a Book marked approved without an approved audio", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    await h.store.updateBook(id, { status: "audio_approved" });

    await runWorker(h);

    expect(countSubjects(h, FINAL_POST)).toBe(0);
    expect((await h.store.getBook(id)).status).toBe("stopped");
  });
});

describe("reminder (E01-REQ-15)", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    id = await bookWithAudioWaiting(h);
  });

  it("sends nothing before the approval email is 2 days old", async () => {
    setHoursLater(h, 47);
    await runWorker(h);

    expect(countSubjects(h, REMINDER)).toBe(0);
  });

  it("sends one reminder with the link when the email is 2 days old", async () => {
    setHoursLater(h, 48);
    await runWorker(h);

    const approval = await latestAudioApproval(h, id);
    const reminder = h.email.sent.find((m) => REMINDER.test(m.subject))!;
    expect(reminder.text).toContain(`https://site.example.test/admin/review/${approval.id}`);
    expect(approval.remindedAt).not.toBeNull();
    expect(h.store.events.some((e) => e.type === "reminder_sent")).toBe(true);
  });

  it("never sends a second reminder; the Book waits for the owner", async () => {
    for (const hours of [48, 72, 24 * 7, 24 * 30]) {
      setHoursLater(h, hours);
      await runWorker(h);
    }

    expect(countSubjects(h, REMINDER)).toBe(1);
    expect((await h.store.getBook(id)).status).toBe("audio_pending");
  });

  it("sends no reminder once the owner has answered", async () => {
    setHoursLater(h, 12);
    await answerLatest(h, id, "approved");
    setHoursLater(h, 72);
    await runWorker(h);

    expect(countSubjects(h, REMINDER)).toBe(0);
  });
});

describe("first answer counts (E01-REQ-28)", () => {
  it("keeps Approve when Reject is pressed afterwards on the same email", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    const approval = await latestAudioApproval(h, id);

    const first = await answerApproval(approval.id, { answer: "approved" }, h);
    const second = await answerApproval(approval.id, { answer: "rejected", note: "changed my mind" }, h);

    expect(first.status).toBe("recorded");
    expect(second.status).toBe("already_answered");
    expect(second.status === "already_answered" && second.approval.answer).toBe("approved");
    expect((await latestAudioApproval(h, id)).reason).toBeNull();

    await runWorker(h);
    expect((await h.store.getBook(id)).status).toBe("post_pending");
    expect(h.llm.callsFor("SCRIPT")).toHaveLength(1);
  });

  it("still shows the first answer after the worker has moved the Book on", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    const approval = await latestAudioApproval(h, id);
    await answerApproval(approval.id, { answer: "approved" }, h);
    await runWorker(h);

    const late = await answerApproval(approval.id, { answer: "rejected" }, h);
    expect(late.status).toBe("already_answered");
    expect((await h.store.getBook(id)).status).toBe("post_pending");
  });
});

describe("recording an answer", () => {
  it("logs the time from the approval email to the answer (E01-REQ-25)", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    setHoursLater(h, 5);
    await answerLatest(h, id, "approved");

    const event = h.store.events.find((e) => e.type === "approval_answered")!;
    expect(event.meta).toMatchObject({ kind: "audio", answer: "approved", seconds_to_answer: 5 * 3600 });
    expect((await latestAudioApproval(h, id)).answeredAt).toBe("2026-12-08T17:00:00.000Z");
  });

  it("reports an unknown approval and records nothing", async () => {
    const h = makeHarness();
    await bookWithAudioWaiting(h);

    expect((await answerApproval("approval-999", { answer: "approved" }, h)).status).toBe("not_found");
    expect(h.store.events.some((e) => e.type === "approval_answered")).toBe(false);
  });

  it("does not accept an answer for a Book that is no longer waiting", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    await h.store.updateBook(id, { status: "stopped" });

    expect((await answerLatest(h, id, "approved")).status).toBe("closed");
    expect((await latestAudioApproval(h, id)).answer).toBeNull();
  });
});
