import { assertUnderBookCeiling, paidCompletion } from "../costs";
import { hostNames, personasForBook } from "../personas";
import {
  revisePrompt, scriptPrompt, scriptSystemPrompt, summaryPrompt, SUMMARY_SYSTEM_PROMPT,
} from "../prompts";
import { rejectionFeedback } from "../rejection";
import { countWords, formatScript, parseScript } from "../script-format";
import type { Book, Deps, Persona, ScriptLine, StepOutcome } from "../types";
import { ensureWebCopy } from "../web-copy";

const STEP = "write";
const SUMMARY_MAX_TOKENS = 1500;

export function draftKey(book: Book, regenCount: number): string {
  return `scripts/${book.gutenbergId}/draft-${regenCount}.txt`;
}

function splitIntoParts(text: string, partChars: number): string[] {
  const parts: string[] = [];
  for (let start = 0; start < text.length; start += partChars) {
    parts.push(text.slice(start, start + partChars));
  }
  return parts;
}

/** A Book that fits the model goes in whole; a longer one is summarized part by part first. */
async function loadSource(book: Book, deps: Deps): Promise<{ source: string; isDigest: boolean }> {
  const { storage, config } = deps;
  if (!book.cleanKey) throw new Error(`Book ${book.id} has no cleaned text saved`);

  const text = await storage.downloadText(book.cleanKey);
  if (text.length <= config.script.maxInputChars) return { source: text, isDigest: false };

  const digestKey = `texts/digest/${book.gutenbergId}.txt`;
  const saved = await storage.tryDownloadText(digestKey);
  if (saved) return { source: saved, isDigest: true };

  const parts = splitIntoParts(text, config.script.summaryPartChars);
  const summaries: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const response = await paidCompletion(book, STEP, {
      model: config.models.summary,
      system: SUMMARY_SYSTEM_PROMPT,
      prompt: summaryPrompt(book.title, i + 1, parts.length, parts[i]),
      maxTokens: SUMMARY_MAX_TOKENS,
    }, deps);
    summaries.push(`Part ${i + 1} of ${parts.length}:\n${response.text.trim()}`);
  }

  const digest = summaries.join("\n\n");
  await storage.uploadText(digestKey, digest);
  return { source: digest, isDigest: true };
}

function silentHosts(lines: ScriptLine[], personas: Persona[]): Persona[] {
  return personas.filter((persona) => !lines.some((line) => line.persona === persona.slug));
}

async function firstDraft(book: Book, personas: Persona[], targetWords: number, deps: Deps): Promise<string> {
  const { config, storage } = deps;
  const { minWords, maxWords, maxOutputTokens } = config.script;
  const system = scriptSystemPrompt(personas);

  // After an audio-length regeneration, revise the earlier draft instead of re-reading the Book.
  const earlier = book.regenCount > 0 ? await storage.tryDownloadText(draftKey(book, book.regenCount - 1)) : null;
  if (earlier) {
    const draftWords = countWords(parseScript(earlier, personas));
    const prompt = revisePrompt({ personas, draft: earlier, draftWords, targetWords, minWords, maxWords });
    return (await paidCompletion(book, STEP, { model: config.models.script, system, prompt, maxTokens: maxOutputTokens }, deps)).text;
  }

  const { source, isDigest } = await loadSource(book, deps);
  const prompt = scriptPrompt({
    personas, bookTitle: book.title, author: book.author, source, sourceIsDigest: isDigest,
    targetWords, minWords, maxWords, rejection: await rejectionFeedback(book, deps),
  });
  return (await paidCompletion(book, STEP, { model: config.models.script, system, prompt, maxTokens: maxOutputTokens }, deps)).text;
}

/**
 * Writes the script and rewrites it until it is 1,500 to 4,500 words and, for
 * a two-host Episode, both hosts speak; all before any audio is paid for.
 */
async function writeScript(book: Book, personas: Persona[], deps: Deps): Promise<string> {
  const { config } = deps;
  const { minWords, maxWords, maxRewrites, maxOutputTokens } = config.script;
  const targetWords = book.scriptTargetWords ?? config.script.targetWords;

  let draft = await firstDraft(book, personas, targetWords, deps);
  for (let rewrite = 0; ; rewrite++) {
    const lines = parseScript(draft, personas);
    const words = countWords(lines);
    const silent = silentHosts(lines, personas);
    const rightLength = words >= minWords && words <= maxWords;
    if (rightLength && silent.length === 0) return formatScript(lines, personas);
    if (rewrite >= maxRewrites) {
      throw new Error(rightLength
        ? `${hostNames(silent)} never speaks in the script after ${maxRewrites} rewrites; both hosts must speak`
        : `The script was ${words} words after ${maxRewrites} rewrites; it must be ${minWords} to ${maxWords}`);
    }
    const prompt = revisePrompt({
      personas, silentHosts: silent, draft, draftWords: words, targetWords, minWords, maxWords,
    });
    draft = (await paidCompletion(book, STEP, {
      model: config.models.script, system: scriptSystemPrompt(personas), prompt, maxTokens: maxOutputTokens,
    }, deps)).text;
  }
}

/** cleaned -> scripted: one script, by one host or two in conversation, and the web copy, each saved as soon as it exists. */
export async function writeStep(book: Book, deps: Deps): Promise<StepOutcome> {
  const { store, config } = deps;
  await assertUnderBookCeiling(book, deps);
  const personas = personasForBook(book, config);

  let scriptText = book.scriptText;
  if (!scriptText) {
    scriptText = await writeScript(book, personas, deps);
    await store.updateBook(book.id, { scriptText });
  }

  // The web copy (Episode title, Episode description, Review) is written here, before any audio is paid for.
  await ensureWebCopy({ ...book, scriptText }, STEP, deps);

  await store.transition(book.id, "cleaned", "scripted");
  return "advanced";
}
