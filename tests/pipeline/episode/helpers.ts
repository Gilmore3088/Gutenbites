import { answerApproval, type AnswerResult } from "../../../src/pipeline/episode/answer";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";
import type { TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import type { Approval, ApprovalAnswer } from "../../../src/pipeline/episode/types";
import { publicBookView, publishedFeedEntries, type PublicBookView } from "../../../src/lib/public-view";
import type { Feed } from "../../../src/lib/supabase";
import { generateRssXml } from "../../../src/rss/generate";

export const BOOK = { gutenbergId: 1342, feedSlug: "classics", personaSlugs: ["margo-vale"] };
export const START_TIME = "2026-12-08T12:00:00Z";

const MS_PER_HOUR = 3_600_000;

export async function queueBook(h: TestHarness): Promise<string> {
  const result = await startBook(BOOK, h);
  if (!result.ok) throw new Error(result.reason);
  return result.book.id;
}

/** Names a Book and runs the worker until the audio email is out. */
export async function bookWithAudioWaiting(h: TestHarness): Promise<string> {
  const id = await queueBook(h);
  await runWorker(h);
  return id;
}

export function subjects(h: TestHarness): string[] {
  return h.email.sent.map((m) => m.subject);
}

export function countSubjects(h: TestHarness, pattern: RegExp): number {
  return subjects(h).filter((s) => pattern.test(s)).length;
}

/** Moves the injected clock to a number of hours after the start time. */
export function setHoursLater(h: TestHarness, hours: number): void {
  const at = new Date(Date.parse(START_TIME) + hours * MS_PER_HOUR);
  h.now = () => at;
  h.store.clock = h.now;
}

export async function latestAudioApproval(h: TestHarness, bookId: string): Promise<Approval> {
  const approval = await h.store.latestApproval(bookId, "audio");
  if (!approval) throw new Error("No audio approval exists");
  return approval;
}

/** The owner's answer to the audio that is waiting, as the logged-in page records it. */
export async function answerLatest(
  h: TestHarness, bookId: string, answer: ApprovalAnswer, note?: string
): Promise<AnswerResult> {
  const approval = await latestAudioApproval(h, bookId);
  return answerApproval(approval.id, { answer, note }, h);
}

/** Runs a Book until its Final post email is out and waiting for the owner. */
export async function bookWithFinalPostWaiting(h: TestHarness): Promise<string> {
  const id = await bookWithAudioWaiting(h);
  await answerLatest(h, id, "approved");
  await runWorker(h);
  return id;
}

export async function latestFinalPost(h: TestHarness, bookId: string): Promise<Approval> {
  const approval = await h.store.latestApproval(bookId, "final_post");
  if (!approval) throw new Error("No Final post approval exists");
  return approval;
}

/** The owner's answer to the Final post that is waiting. */
export async function answerFinalPost(
  h: TestHarness, bookId: string, answer: ApprovalAnswer, note?: string
): Promise<AnswerResult> {
  const approval = await latestFinalPost(h, bookId);
  return answerApproval(approval.id, { answer, note }, h);
}

const TEST_FEED: Feed = {
  slug: BOOK.feedSlug, name: "GutenBites Classics", description: "Classic books in half an hour.",
  voice_id: "voice", intro_music_r2: null, outro_music_r2: null,
  rss_url: "https://site.example.test/api/rss/classics", created_at: START_TIME,
};

/** The Feed exactly as the public would get it, built from the rows the database holds. */
export function feedXml(h: TestHarness): string {
  const titles = h.store.books.map((b) => h.store.titleRow(b.id));
  const chapters = h.store.books.flatMap((b) => h.store.chapterRows(b.id));
  return generateRssXml(TEST_FEED, publishedFeedEntries(titles, chapters));
}

/** The public book page's data, or null when the page would say "not found". */
export function bookPage(h: TestHarness, bookId: string): PublicBookView | null {
  return publicBookView(h.store.titleRow(bookId), h.store.chapterRows(bookId), TEST_FEED.name);
}
