import { normalizeWhitespace, stripGutenbergBoilerplate } from "../../clean";
import type { Book, Deps, StepOutcome } from "../types";

/** ingested -> cleaned: strips Project Gutenberg boilerplate; reuses the existing cleaner. */
export async function cleanStep(book: Book, deps: Deps): Promise<StepOutcome> {
  if (!book.rawKey) throw new Error(`Book ${book.id} has no raw text saved`);

  const raw = await deps.storage.downloadText(book.rawKey);
  const cleaned = normalizeWhitespace(stripGutenbergBoilerplate(raw)).trim();
  if (cleaned === "") throw new Error("The Book text is empty after cleaning");

  const cleanKey = `texts/clean/${book.gutenbergId}.txt`;
  await deps.storage.uploadText(cleanKey, cleaned);
  await deps.store.transition(book.id, "ingested", "cleaned", { cleanKey });
  return "advanced";
}
