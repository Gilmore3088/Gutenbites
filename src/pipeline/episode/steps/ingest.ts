import { parseGutenbergMetadata } from "../../ingest";
import { spendLimitReached } from "../costs";
import { startNotice } from "../emails";
import { personasForBook, voicesForBook } from "../personas";
import { StopBookError } from "../types";
import type { Book, Deps, StepOutcome } from "../types";

const RIGHTS_PATTERN = /<dcterms:rights>([^<]*)<\/dcterms:rights>/i;
const PUBLIC_DOMAIN_USA = /^\s*public domain in the usa\b/i;
const START_NOTICE_EVENT = "start_notice_sent";
const BOOK_NAMED_EVENT = "book_named";

/** INV-3: true only when Project Gutenberg's own record says "Public domain in the USA". */
export function isPublicDomainUsa(rdf: string): boolean {
  const match = rdf.match(RIGHTS_PATTERN);
  return match !== null && PUBLIC_DOMAIN_USA.test(match[1]);
}

/** queued -> ingested: checks the Book may start, tells the owner, and saves the raw text. */
export async function ingestStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, storage, gutenberg, email, config } = deps;

  if (await spendLimitReached(deps)) return "held";

  const hosts = personasForBook(book, config);
  voicesForBook(book, config);

  const rdf = await gutenberg.fetchRdf(book.gutenbergId);
  if (!isPublicDomainUsa(rdf)) {
    throw new StopBookError(
      "Refused: Project Gutenberg does not list this Book as public domain in the USA"
    );
  }

  const metadata = parseGutenbergMetadata(rdf);
  const named: Book = {
    ...book,
    title: metadata.title || book.title,
    author: metadata.author || book.author,
  };

  // One start notice each time the owner names the Book, even if this step is retried.
  const timesNamed = await store.countEvents(book.id, BOOK_NAMED_EVENT);
  const noticesSent = await store.countEvents(book.id, START_NOTICE_EVENT);
  if (noticesSent < Math.max(timesNamed, 1)) {
    await email.send(startNotice(deps, named, hosts));
    await store.logEvent(book.id, START_NOTICE_EVENT, null, null, { persona: hosts[0].slug, persona_slugs: hosts.map((p) => p.slug) });
  }

  const text = await gutenberg.fetchText(book.gutenbergId);
  const rawKey = `texts/raw/${book.gutenbergId}.txt`;
  await storage.uploadText(rawKey, text);

  await store.transition(book.id, "queued", "ingested", {
    title: named.title,
    author: named.author,
    language: metadata.language || "en",
    rawKey,
  });
  return "advanced";
}
