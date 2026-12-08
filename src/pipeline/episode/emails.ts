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

export function startNotice(deps: Deps, book: Book, persona: Persona): EmailMessage {
  return build(deps, `Started: ${book.title}`, [
    `Production has started on "${book.title}" by ${book.author} (Project Gutenberg #${book.gutenbergId}).`,
    `Host: ${persona.name}. Feed: ${book.feedSlug}.`,
    "You will get another email with a link to listen when the audio is ready.",
  ]);
}

export function audioReady(
  deps: Deps, book: Book, persona: Persona, approvalId: string, durationSecs: number, costUsd: number
): EmailMessage {
  const minutes = Math.round(durationSecs / SECONDS_PER_MINUTE);
  return build(
    deps,
    `Audio is ready: ${book.title}`,
    [
      `The episode for "${book.title}" is ready to hear: about ${minutes} minutes, hosted by ${persona.name}.`,
      `Spent on this Book so far: $${costUsd.toFixed(2)}.`,
      "The link opens a page with a player. You need to be logged in to the admin area.",
    ],
    { url: `${deps.config.siteUrl}/admin/review/${approvalId}`, label: "Listen to the audio" }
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
