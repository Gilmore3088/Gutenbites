import { failureNotice } from "./emails";
import { STEP_FOR_STATE, STOPPED_STATE } from "./states";
import { awaitAudioStep } from "./steps/await-audio";
import { awaitPostStep } from "./steps/await-post";
import { cleanStep } from "./steps/clean";
import { finishStep } from "./steps/finish";
import { ingestStep } from "./steps/ingest";
import { narrateStep } from "./steps/narrate";
import { postStep } from "./steps/post";
import { writeStep } from "./steps/write";
import { StopBookError } from "./types";
import type { Book, Deps, Step } from "./types";

const STEPS: Record<string, Step> = {
  ingest: ingestStep,
  clean: cleanStep,
  write: writeStep,
  narrate: narrateStep,
  finish: finishStep,
  await_audio: awaitAudioStep,
  post: postStep,
  await_post: awaitPostStep,
};

export interface BookRunResult {
  titleId: string;
  title: string;
  fromStatus: string;
  toStatus: string;
  steps: string[];
  outcome: "waiting" | "held" | "failed" | "stopped";
  error: string | null;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** E01-REQ-18: the Book is stopped and the owner is told why. */
async function stopBook(book: Book, reason: string, deps: Deps): Promise<void> {
  const { store, email } = deps;
  await store.updateBook(book.id, { status: STOPPED_STATE, errorMsg: reason });
  await store.logEvent(book.id, "stopped", book.status, STOPPED_STATE, {
    reason, cost_usd: await store.bookCost(book.id),
  });
  try {
    await email.send(failureNotice(deps, book, book.status, reason));
  } catch (err) {
    await store.logEvent(book.id, "failure_email_failed", null, null, { error: errorMessage(err) });
  }
}

/** E01-REQ-19: a failed step stays at its state and is retried alone on a later run. */
async function handleFailure(book: Book, stepName: string, err: unknown, deps: Deps): Promise<"failed" | "stopped"> {
  const message = errorMessage(err);
  if (err instanceof StopBookError) {
    await stopBook(book, message, deps);
    return "stopped";
  }

  const failures = book.retryCount + 1;
  await deps.store.updateBook(book.id, { retryCount: failures, errorMsg: message });
  await deps.store.logEvent(book.id, "error", book.status, book.status, {
    step: stepName, error: message, failures,
  });

  const maxFailures = deps.config.limits.maxStepFailures;
  if (failures >= maxFailures) {
    await stopBook(book, `The ${stepName} step failed ${maxFailures} times. Last error: ${message}`, deps);
    return "stopped";
  }
  return "failed";
}

/** Moves one Book forward, one saved step at a time (AD-2), until it waits, holds or fails. */
export async function advanceBook(bookId: string, deps: Deps): Promise<BookRunResult> {
  let book = await deps.store.getBook(bookId);
  const result: BookRunResult = {
    titleId: book.id, title: book.title, fromStatus: book.status, toStatus: book.status,
    steps: [], outcome: "waiting", error: null,
  };

  for (;;) {
    const stepName = STEP_FOR_STATE[book.status];
    if (!stepName) break;

    try {
      const outcome = await STEPS[stepName](book, deps);
      if (outcome === "held") {
        result.outcome = "held";
        break;
      }
      result.steps.push(stepName);
      if (outcome === "waiting") break;
    } catch (err) {
      result.outcome = await handleFailure(book, stepName, err, deps);
      result.error = errorMessage(err);
      break;
    }
    book = await deps.store.getBook(bookId);
  }

  const final = await deps.store.getBook(bookId);
  result.title = final.title;
  result.toStatus = final.status;
  return result;
}

/** One worker run: every Book in production is advanced as far as it can go. */
export async function runWorker(deps: Deps): Promise<BookRunResult[]> {
  const results: BookRunResult[] = [];
  for (const book of await deps.store.listActiveBooks()) {
    results.push(await advanceBook(book.id, deps));
  }
  return results;
}
