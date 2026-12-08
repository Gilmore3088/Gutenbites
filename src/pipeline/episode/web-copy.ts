import { paidCompletion } from "./costs";
import { personasForBook } from "./personas";
import { personaSystemPrompt, webCopyPrompt } from "./prompts";
import type { Approval, Book, Deps } from "./types";

/** The one line every Episode description and every Review carries (decision of 2026-12-08). */
export const AI_LINE = "GutenBites episodes and reviews are written and narrated by AI.";

const WEB_COPY_MAX_TOKENS = 2500;
const MAX_TITLE_CHARS = 120;
const LAYOUT = /^\s*TITLE:(.*?)^\s*DESCRIPTION:(.*?)^\s*REVIEW:(.*)$/ims;

export interface WebCopy {
  title: string;
  description: string;
  review: string;
}

/** Adds the AI line exactly once, as the last line. */
export function withAiLine(text: string): string {
  const body = text.split(AI_LINE).join("").trim();
  return `${body}\n\n${AI_LINE}`;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function paragraphs(text: string): string {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).join("\n\n");
}

/** Reads the writer's reply; a missing part is an error so the step is retried. */
export function parseWebCopy(reply: string): WebCopy {
  const match = LAYOUT.exec(reply);
  const title = oneLine(match?.[1] ?? "").replace(/^["“”']+|["“”']+$/g, "").slice(0, MAX_TITLE_CHARS);
  const description = oneLine((match?.[2] ?? "").split(AI_LINE).join(""));
  const review = paragraphs((match?.[3] ?? "").split(AI_LINE).join(""));

  const missing = [!title && "title", !description && "description", !review && "Review"].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`The web copy came back without its ${missing.join(", ")}`);
  }
  return { title, description: withAiLine(description), review: withAiLine(review) };
}

export function rejectedCopyKey(book: Book, attempt: number): string {
  return `web-copy/${book.gutenbergId}/rejected-${attempt}.txt`;
}

/** Keeps the rejected web copy so the next one can be written against it. */
export async function saveRejectedCopy(book: Book, approval: Approval, deps: Deps): Promise<void> {
  const episode = await deps.store.getEpisode(book.id);
  const copy = [
    `TITLE: ${episode?.title ?? ""}`, `DESCRIPTION: ${episode?.description ?? ""}`, "REVIEW:", book.reviewText ?? "",
  ].join("\n");
  await deps.storage.uploadText(rejectedCopyKey(book, approval.attempt), copy);
}

async function rejectionFeedback(book: Book, deps: Deps) {
  const latest = await deps.store.latestApproval(book.id, "final_post");
  if (latest?.answer !== "rejected") return null;
  return {
    note: latest.reason,
    rejectedCopy: await deps.storage.tryDownloadText(rejectedCopyKey(book, latest.attempt)),
  };
}

/**
 * Writes the Episode title, the Episode description and the Review if any of
 * them is missing, and saves them. Costs one writing call; never touches the audio.
 */
export async function ensureWebCopy(book: Book, step: string, deps: Deps): Promise<void> {
  const { store, config } = deps;
  const episode = await store.getEpisode(book.id);
  if (book.reviewText && episode?.description && episode.title) return;
  if (!book.scriptText) throw new Error(`Book ${book.id} has no script to write the web copy from`);

  // The Review stays in one voice: the first Persona the owner named (decision of 2026-12-08).
  const [persona, coHost] = personasForBook(book, config);
  const response = await paidCompletion(book, step, {
    model: config.models.review,
    system: personaSystemPrompt(persona),
    prompt: webCopyPrompt({
      bookTitle: book.title, author: book.author, script: book.scriptText, coHostName: coHost?.name ?? null,
      rejection: await rejectionFeedback(book, deps),
    }),
    maxTokens: WEB_COPY_MAX_TOKENS,
  }, deps);

  const copy = parseWebCopy(response.text);
  await store.saveEpisode(book.id, { title: copy.title, description: copy.description });
  await store.updateBook(book.id, { reviewText: copy.review });
}
