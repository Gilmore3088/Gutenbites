import { describe, it, expect, beforeEach } from "vitest";
import { AI_LINE } from "../../../src/pipeline/episode/web-copy";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import {
  answerFinalPost, bookPage, bookWithAudioWaiting, bookWithFinalPostWaiting, countSubjects, feedXml,
  latestFinalPost, setHoursLater,
} from "./helpers";

const PUBLISHED = /^published/i;
const REMINDER = /reminder/i;
const REVIEW = "A warm, written review of the book.";
const EPISODE_TITLE = "Pride and Prejudice in half an hour";

describe("Final post content (E01-REQ-10)", () => {
  it("emails the Episode title, the Episode description, the Review and the link to the audio", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);

    const email = h.email.sent.find((m) => /^final post/i.test(m.subject))!;
    const episode = (await h.store.getEpisode(id))!;
    expect(email.text).toContain(EPISODE_TITLE);
    expect(email.text).toContain(episode.description!);
    expect(email.text).toContain(REVIEW);
    expect(email.text).toContain(`/admin/review/${(await latestFinalPost(h, id)).id}`);
    expect((await h.store.getBook(id)).status).toBe("post_pending");
  });

  it("says in one line that AI wrote and narrated it, on the description and on the Review", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);

    const description = (await h.store.getEpisode(id))!.description!;
    const review = (await h.store.getBook(id)).reviewText!;
    expect(description.split(AI_LINE)).toHaveLength(2);
    expect(review.split(AI_LINE)).toHaveLength(2);
  });
});

describe("publish gate (E01-REQ-17, INV-2)", () => {
  it("shows nothing on the Feed or the book page before the audio is even approved", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);

    expect(feedXml(h)).not.toContain("<item>");
    expect(bookPage(h, id)).toBeNull();
  });

  it("shows nothing while the Final post waits, however long and however often the worker runs", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);

    for (const hours of [1, 48, 24 * 30]) {
      setHoursLater(h, hours);
      await runWorker(h);
    }

    const xml = feedXml(h);
    expect(xml).not.toContain("<item>");
    expect(xml).not.toContain(EPISODE_TITLE);
    expect(xml).not.toContain("episode.mp3");
    expect(bookPage(h, id)).toBeNull();
    expect((await h.store.getBook(id)).status).toBe("post_pending");
    expect((await h.store.getEpisode(id))!.audioUrl).toBeNull();
    expect(countSubjects(h, PUBLISHED)).toBe(0);
  });

  it("shows nothing after a rejection of the Final post", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);
    await answerFinalPost(h, id, "rejected");
    await runWorker(h);

    expect(feedXml(h)).not.toContain("<item>");
    expect(bookPage(h, id)).toBeNull();
  });

  it("stops a Book that sits in post pending with no approved audio behind it", async () => {
    const h = makeHarness();
    const id = await bookWithAudioWaiting(h);
    await h.store.createApproval(id, "final_post", 1);
    const forged = await latestFinalPost(h, id);
    await h.store.markApprovalRequested(forged.id, h.now());
    await h.store.recordAnswer(forged.id, "approved", null, h.now());
    await h.store.updateBook(id, { status: "post_pending" });

    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("stopped");
    expect(feedXml(h)).not.toContain("<item>");
    expect(bookPage(h, id)).toBeNull();
  });

  it("does not show a Book whose state was set to published without its Episode being published", async () => {
    const h = makeHarness();
    const id = await bookWithFinalPostWaiting(h);
    await h.store.updateBook(id, { status: "published" });

    expect(feedXml(h)).not.toContain("<item>");
    expect(bookPage(h, id)).toBeNull();
  });
});

describe("Final post approved", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    id = await bookWithFinalPostWaiting(h);
    setHoursLater(h, 3);
    await answerFinalPost(h, id, "approved");
    await runWorker(h);
  });

  it("lists the Episode on the Book's Feed with a playable audio link (E01-REQ-12)", async () => {
    const xml = feedXml(h);
    const episode = (await h.store.getEpisode(id))!;

    expect(xml.match(/<item>/g)).toHaveLength(1);
    expect(xml).toContain(`<title>${EPISODE_TITLE}</title>`);
    expect(xml).toContain(
      `<enclosure url="https://storage.example.test/${episode.audioFinalKey}" length="${episode.fileSizeBytes}" type="audio/mpeg"/>`
    );
    expect(xml).toContain(`<itunes:duration>${episode.durationSecs}</itunes:duration>`);
    expect(xml).toContain(AI_LINE);
    expect(episode.status).toBe("published");
    expect((await h.store.getBook(id)).status).toBe("published");
  });

  it("shows the Review on the Book's page, and nothing private (E01-REQ-13)", async () => {
    const page = bookPage(h, id)!;

    expect(page.book.review_text).toContain(REVIEW);
    expect(page.book.review_text).toContain(AI_LINE);
    expect(page.chapters).toHaveLength(1);
    expect(page.chapters[0].chapter_title).toBe(EPISODE_TITLE);
    expect(page.chapters[0].audio_url).toContain("episode.mp3");
    expect(Object.keys(page.book)).not.toContain("script_text");
    expect(Object.keys(page.book)).not.toContain("total_cost_usd");
  });

  it("emails the owner one message with both links (E01-REQ-14)", async () => {
    const notices = h.email.sent.filter((m) => PUBLISHED.test(m.subject));

    expect(notices).toHaveLength(1);
    expect(notices[0].to).toBe("owner@example.test");
    expect(notices[0].text).toContain("https://site.example.test/api/rss/classics");
    expect(notices[0].text).toContain("https://site.example.test/books/1342");
  });

  it("publishes once and spends nothing, however often the worker runs afterwards", async () => {
    const cost = await h.store.bookCost(id);
    await runWorker(h);
    await runWorker(h);

    expect(countSubjects(h, PUBLISHED)).toBe(1);
    expect(feedXml(h).match(/<item>/g)).toHaveLength(1);
    expect(await h.store.bookCost(id)).toBe(cost);
  });

  it("logs the approval time and that no manual fix was needed (E01-REQ-24, E01-REQ-25)", async () => {
    const answered = h.store.events.filter((e) => e.type === "approval_answered").at(-1)!;
    expect(answered.meta).toMatchObject({ kind: "final_post", answer: "approved", seconds_to_answer: 3 * 3600 });

    const published = h.store.events.find((e) => e.type === "published")!;
    expect(published.meta).toMatchObject({ needed_manual_fix: false });
    expect((await h.store.getBook(id)).neededManualFix).toBe(false);
  });
});

describe("Final post approval rules shared with the audio approval", () => {
  let h: TestHarness;
  let id: string;
  beforeEach(async () => {
    h = makeHarness();
    id = await bookWithFinalPostWaiting(h);
  });

  it("keeps the first answer when the other button is pressed afterwards (E01-REQ-28)", async () => {
    const first = await answerFinalPost(h, id, "rejected", "Shorter title");
    const second = await answerFinalPost(h, id, "approved");
    await runWorker(h);

    expect(first.status).toBe("recorded");
    expect(second.status).toBe("already_answered");
    expect((await h.store.getBook(id)).status).toBe("post_pending");
    expect(feedXml(h)).not.toContain("<item>");
  });

  it("sends one reminder when the Final post is 2 days old, and never a second (E01-REQ-15)", async () => {
    setHoursLater(h, 47);
    await runWorker(h);
    expect(countSubjects(h, REMINDER)).toBe(0);

    for (const hours of [48, 72, 24 * 30]) {
      setHoursLater(h, hours);
      await runWorker(h);
    }

    const reminder = h.email.sent.find((m) => REMINDER.test(m.subject))!;
    expect(countSubjects(h, REMINDER)).toBe(1);
    expect(reminder.subject).toMatch(/final post/i);
    expect(reminder.text).toContain(`/admin/review/${(await latestFinalPost(h, id)).id}`);
  });

  it("still publishes, and says so in the log, when the published email cannot be sent", async () => {
    await answerFinalPost(h, id, "approved");
    h.email.failNext = 1;
    await runWorker(h);

    expect((await h.store.getBook(id)).status).toBe("published");
    expect(h.store.events.some((e) => e.type === "published_email_failed")).toBe(true);
  });
});
