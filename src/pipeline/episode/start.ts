import { MAX_HOSTS, findPersona, hostListProblem } from "./personas";
import { PUBLISHED_STATE, STOPPED_STATE } from "./states";
import type { Book, Deps } from "./types";

export interface StartBookInput {
  gutenbergId: number;
  feedSlug: string;
  personaSlugs: string[];
  /** How many hosts the owner asked for; only needed to get the default pair without naming it. */
  hosts?: number;
}

export type StartBookResult = { ok: true; book: Book } | { ok: false; reason: string };

function refuse(reason: string): StartBookResult {
  return { ok: false, reason };
}

/** The Personas named, or the default one (or the default pair when two hosts are asked for). */
function chooseHosts(input: StartBookInput, config: Deps["config"]): string[] | string {
  const { personaSlugs: named, hosts } = input;
  if (hosts !== undefined && (!Number.isInteger(hosts) || hosts < 1 || hosts > MAX_HOSTS)) {
    return "An Episode has one or two Personas";
  }
  if (named.length === 0) return hosts === MAX_HOSTS ? [...config.defaultPair] : [config.defaultPersona];
  if (hosts !== undefined && hosts !== named.length) {
    return `${hosts} host(s) were asked for but ${named.length} Persona(s) were named`;
  }
  return named;
}

/** E01-REQ-01, E01-REQ-31: the owner names a Book, its Feed and one or two Personas; the Book joins the queue. */
export async function startBook(
  input: StartBookInput, deps: Pick<Deps, "store" | "config">
): Promise<StartBookResult> {
  const { store, config } = deps;
  const chosen = chooseHosts(input, config);
  if (typeof chosen === "string") return refuse(chosen);
  const personaSlugs = chosen;

  if (!Number.isInteger(input.gutenbergId) || input.gutenbergId <= 0) {
    return refuse("The Book id must be a positive Project Gutenberg number");
  }
  const problem = hostListProblem(personaSlugs);
  if (problem) return refuse(problem);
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
    const book = await store.createBook({ gutenbergId: input.gutenbergId, feedSlug: input.feedSlug, personaSlugs });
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
