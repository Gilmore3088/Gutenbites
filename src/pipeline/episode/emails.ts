import { hostNames } from "./personas";
import type { Approval, Book, Deps, EmailMessage, Episode, Persona } from "./types";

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

export function startNotice(deps: Deps, book: Book, hosts: Persona[]): EmailMessage {
  return build(deps, `Started: ${book.title}`, [
    `Production has started on "${book.title}" by ${book.author} (Project Gutenberg #${book.gutenbergId}).`,
    `${hosts.length > 1 ? "Hosts" : "Host"}: ${hostNames(hosts)}. Feed: ${book.feedSlug}.`,
    "You will get another email with a link to listen when the audio is ready.",
  ]);
}

export function audioReady(
  deps: Deps, book: Book, hosts: Persona[], approvalId: string, durationSecs: number, costUsd: number,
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
      `${opening}: about ${minutes} minutes, hosted by ${hostNames(hosts)}.`,
      `Spent on this Book so far: $${costUsd.toFixed(2)}.`,
      "The link opens a page with a player and the Approve and Reject buttons. You need to be logged in to the admin area.",
    ],
    { url: reviewUrl(deps, approvalId), label: "Listen to the audio" }
  );
}

const REMINDER_WORDING = {
  audio: { thing: "audio", waiting: "The episode", label: "Listen and answer" },
  final_post: { thing: "Final post", waiting: "The Final post", label: "Open the Final post and answer" },
};

/** The one reminder an unanswered approval email gets (E01-REQ-15), for either kind of approval. */
export function approvalReminder(deps: Deps, book: Book, approval: Approval, daysWaiting: number): EmailMessage {
  const wording = REMINDER_WORDING[approval.kind];
  return build(
    deps,
    `Reminder: the ${wording.thing} for ${book.title} is waiting`,
    [
      `${wording.waiting} for "${book.title}" has waited ${daysWaiting} days for your answer.`,
      `Nothing moves until you approve or reject it. This is the only reminder you will get for this ${wording.thing}.`,
    ],
    { url: reviewUrl(deps, approval.id), label: wording.label }
  );
}

function splitParagraphs(text: string | null): string[] {
  return (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** The Final post: the web copy in full and a link to the approved audio (E01-REQ-10). */
export function finalPost(
  deps: Deps, book: Book, hosts: Persona[], episode: Episode,
  details: { approvalId: string; costUsd: number; isReplacement: boolean }
): EmailMessage {
  const minutes = Math.round((episode.durationSecs ?? 0) / SECONDS_PER_MINUTE);
  const opening = details.isReplacement
    ? `Here is a new Final post for "${book.title}", replacing the one you rejected. The audio is the one you approved`
    : `You approved the audio for "${book.title}". Here is the Final post`;
  return build(
    deps,
    `${details.isReplacement ? "New Final post" : "Final post"}: ${book.title}`,
    [
      `${opening}: the episode (about ${minutes} minutes, hosted by ${hostNames(hosts)}) and its web copy below.`,
      `Episode title: ${episode.title}`,
      "Episode description:",
      ...splitParagraphs(episode.description),
      "The Review:",
      ...splitParagraphs(book.reviewText),
      `Spent on this Book so far: $${details.costUsd.toFixed(2)}.`,
      "Nothing is published yet. The link opens the audio and the web copy with the Approve and Reject buttons. You need to be logged in to the admin area.",
    ],
    { url: reviewUrl(deps, details.approvalId), label: "Open the Final post" }
  );
}

/** E01-REQ-14: one email with both links once the Episode and the Review are live. */
export function publishedNotice(
  deps: Deps, book: Book, episodeTitle: string, episodeUrl: string, reviewUrl: string
): EmailMessage {
  const paragraphs = [
    `"${book.title}" is live. You approved the Final post, so the Episode and the Review are now public.`,
    `The Episode, "${episodeTitle}", is on the Feed: ${episodeUrl}`,
    `The Review is on the Book's page: ${reviewUrl}`,
    "The Feed can take up to 15 minutes to show a new Episode.",
  ];
  const message = build(deps, `Published: ${book.title}`, paragraphs);
  const links = [
    `<p><a href="${escapeHtml(episodeUrl)}">Open the Feed</a></p>`,
    `<p><a href="${escapeHtml(reviewUrl)}">Open the Book's page</a></p>`,
  ].join("");
  return { ...message, html: message.html.replace(/<\/div>$/, `${links}</div>`) };
}

export function failureNotice(deps: Deps, book: Book, stateWhenStopped: string, reason: string): EmailMessage {
  return build(deps, `Stopped: ${book.title}`, [
    `Production of "${book.title}" (Project Gutenberg #${book.gutenbergId}) has stopped.`,
    `Where it stopped: ${stateWhenStopped}.`,
    `Reason: ${reason}`,
    "Nothing was published. Name the Book again to restart it from the beginning.",
  ]);
}
