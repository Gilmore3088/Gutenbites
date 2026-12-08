import type { Book, Deps, EmailMessage, Persona } from "./types";

const SECONDS_PER_MINUTE = 60;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toHtml(paragraphs: string[], link?: { url: string; label: string }): string {
  const body = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
  const button = link ? `<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a></p>` : "";
  return `<div style="font-family: Georgia, serif; color: #1a1a18; line-height: 1.5;">${body}${button}</div>`;
}

function build(
  deps: Deps, subject: string, paragraphs: string[], link?: { url: string; label: string }
): EmailMessage {
  const textParts = link ? [...paragraphs, `${link.label}: ${link.url}`] : paragraphs;
  return {
    to: deps.config.email.owner,
    from: deps.config.email.from,
    subject,
    text: textParts.join("\n\n"),
    html: toHtml(paragraphs, link),
  };
}

function reviewUrl(deps: Deps, approvalId: string): string {
  return `${deps.config.siteUrl}/admin/review/${approvalId}`;
}

export function startNotice(deps: Deps, book: Book, persona: Persona): EmailMessage {
  return build(deps, `Started: ${book.title}`, [
    `Production has started on "${book.title}" by ${book.author} (Project Gutenberg #${book.gutenbergId}).`,
    `Host: ${persona.name}. Feed: ${book.feedSlug}.`,
    "You will get another email with a link to listen when the audio is ready.",
  ]);
}

export function audioReady(
  deps: Deps, book: Book, persona: Persona, approvalId: string, durationSecs: number, costUsd: number,
  isReplacement = false
): EmailMessage {
  const minutes = Math.round(durationSecs / SECONDS_PER_MINUTE);
  const opening = isReplacement
    ? `A new episode for "${book.title}" replaces the one you rejected`
    : `The episode for "${book.title}" is ready to hear`;
  return build(
    deps,
    `${isReplacement ? "New audio" : "Audio"} is ready: ${book.title}`,
    [
      `${opening}: about ${minutes} minutes, hosted by ${persona.name}.`,
      `Spent on this Book so far: $${costUsd.toFixed(2)}.`,
      "The link opens a page with a player and the Approve and Reject buttons. You need to be logged in to the admin area.",
    ],
    { url: reviewUrl(deps, approvalId), label: "Listen to the audio" }
  );
}

export function audioReminder(deps: Deps, book: Book, approvalId: string, daysWaiting: number): EmailMessage {
  return build(
    deps,
    `Reminder: the audio for ${book.title} is waiting`,
    [
      `The episode for "${book.title}" has waited ${daysWaiting} days for your answer.`,
      "Nothing moves until you approve or reject it. This is the only reminder you will get for this audio.",
    ],
    { url: reviewUrl(deps, approvalId), label: "Listen and answer" }
  );
}

/** The Final post as story 1 wrote it: the Review in full and a link to the approved audio. */
export function finalPost(
  deps: Deps, book: Book, persona: Persona, approvalId: string, durationSecs: number, costUsd: number
): EmailMessage {
  const minutes = Math.round(durationSecs / SECONDS_PER_MINUTE);
  const review = (book.reviewText ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return build(
    deps,
    `Final post: ${book.title}`,
    [
      `You approved the audio for "${book.title}". Here is the Final post: the episode (about ${minutes} minutes, hosted by ${persona.name}) and the Review below.`,
      "The Review:",
      ...review,
      `Spent on this Book so far: $${costUsd.toFixed(2)}.`,
      "Nothing is published yet. The link opens the audio and the Review together.",
    ],
    { url: reviewUrl(deps, approvalId), label: "Open the Final post" }
  );
}

export function failureNotice(deps: Deps, book: Book, stateWhenStopped: string, reason: string): EmailMessage {
  return build(deps, `Stopped: ${book.title}`, [
    `Production of "${book.title}" (Project Gutenberg #${book.gutenbergId}) has stopped.`,
    `Where it stopped: ${stateWhenStopped}.`,
    `Reason: ${reason}`,
    "Nothing was published. Name the Book again to restart it from the beginning.",
  ]);
}
