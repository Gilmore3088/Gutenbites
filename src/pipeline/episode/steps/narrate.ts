import { chunkTextBySentence } from "../../../lib/tts";
import { assertUnderBookCeiling, paidNarration } from "../costs";
import { personasForBook, voicesForBook } from "../personas";
import { countWords, parseScript } from "../script-format";
import type { Book, Deps, StepOutcome } from "../types";

const STEP = "narrate";

/** scripted -> narrated: each script line is spoken in its Persona's configured voice (AD-8). */
export async function narrateStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, storage, config } = deps;
  if (!book.scriptText) throw new Error(`Book ${book.id} has no script saved`);

  const voices = voicesForBook(book, config);
  await assertUnderBookCeiling(book, deps);

  const lines = parseScript(book.scriptText, personasForBook(book, config));
  const audioParts: Buffer[] = [];
  let charCount = 0;

  for (const line of lines) {
    for (const chunk of chunkTextBySentence(line.text)) {
      audioParts.push(await paidNarration(book, STEP, chunk, voices[line.persona], deps));
      charCount += chunk.length;
    }
  }

  const audioRawKey = `audio/raw/${book.gutenbergId}/episode.mp3`;
  await storage.uploadBuffer(audioRawKey, Buffer.concat(audioParts), "audio/mpeg");
  await store.saveEpisode(book.id, {
    title: book.title,
    wordCount: countWords(lines),
    audioRawKey,
    ttsCharCount: charCount,
    status: "narrated",
  });

  await store.transition(book.id, "scripted", "narrated");
  return "advanced";
}
