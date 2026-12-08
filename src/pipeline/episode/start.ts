import { findPersona } from "./personas";
import { PUBLISHED_STATE, STOPPED_STATE } from "./states";
import type { Book, Deps } from "./types";

export interface StartBookInput {
  gutenbergId: number;
  feedSlug: string;
  personaSlugs: string[];
}

export type StartBookResult = { ok: true; book: Book } | { ok: false; reason: string };

const MAX_PERSONAS = 1; // Two-host episodes are story 4.

function refuse(reason: string): StartBookResult {
  return { ok: false, reason };
}

/** E01-REQ-01: the owner names a Book, its Feed and its Persona; the Book joins the queue. */
export async function startBook(
  input: StartBookInput, deps: Pick<Deps, "store" | "config">
): Promise<StartBookResult> {
  const { store, config } = deps;
  const personaSlugs = input.personaSlugs.length > 0 ? input.personaSlugs : [config.defaultPersona];

  if (!Number.isInteger(input.gutenbergId) || input.gutenbergId <= 0) {
    return refuse("The Book id must be a positive Project Gutenberg number");
  }
  if (personaSlugs.length > MAX_PERSONAS) {
    return refuse("Only one Persona per Episode is supported so far");
  }
  for (const slug of personaSlugs) {
    if (!findPersona(config, slug)) {
      const known = config.personas.map((p) => p.slug).join(", ");
      return refuse(`Unknown Persona "${slug}". Choose one of: ${known}`);
    }
  }
  if (!(await store.getFeed(input.feedSlug))) {
    return refuse(`Feed "${input.feedSlug}" was not found`);
  }

  const existing = await store.findBookByGutenbergId(input.gutenbergId);
  if (!existing) {
    const book = await store.createBook({ ...input, personaSlugs });
    await store.logEvent(book.id, "book_named", null, "queued", { persona_slugs: personaSlugs });
    return { ok: true, book };
  }

  if (existing.status === PUBLISHED_STATE) {
    return refuse(`Book ${input.gutenbergId} already has a published Episode (one per Book)`);
  }
  if (existing.status !== STOPPED_STATE) {
    return refuse(`Book ${input.gutenbergId} is already in production (state: ${existing.status})`);
  }

  await store.updateBook(existing.id, {
    status: "queued", feedSlug: input.feedSlug, personaSlugs,
    retryCount: 0, errorMsg: null, regenCount: 0, rejectCount: 0, postRejectCount: 0,
    scriptText: null, reviewText: null, scriptTargetWords: null,
  });
  await store.logEvent(existing.id, "book_named", STOPPED_STATE, "queued", { persona_slugs: personaSlugs });
  return { ok: true, book: await store.getBook(existing.id) };
}
