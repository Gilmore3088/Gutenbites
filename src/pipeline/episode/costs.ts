import { claudeCostUsd, ttsCostUsd } from "../../lib/engine-config";
import { StopBookError } from "./types";
import type { Book, Deps, LlmRequest, LlmResponse } from "./types";

const CLAUDE_SERVICE = "anthropic";

/** Makes one Claude call and records what it cost (AD-7). */
export async function paidCompletion(
  book: Book, step: string, request: LlmRequest, deps: Deps
): Promise<LlmResponse> {
  // Fail before paying if the cost of this model could not be recorded afterwards.
  claudeCostUsd(deps.config, request.model, 0, 0);

  const response = await deps.llm.complete(request);
  const cost = claudeCostUsd(deps.config, request.model, response.inputTokens, response.outputTokens);
  const service = `${CLAUDE_SERVICE}:${request.model}`;

  await deps.store.addCost({
    titleId: book.id, step, service, units: response.inputTokens, unitKind: "input_tokens", costUsd: cost.input,
  });
  await deps.store.addCost({
    titleId: book.id, step, service, units: response.outputTokens, unitKind: "output_tokens", costUsd: cost.output,
  });
  return response;
}

/** Makes one narration call and records what it cost (AD-7). */
export async function paidNarration(
  book: Book, step: string, text: string, voice: string, deps: Deps
): Promise<Buffer> {
  ttsCostUsd(deps.config, 0);

  const { audio, charCount } = await deps.tts.synthesize(text, voice);
  await deps.store.addCost({
    titleId: book.id,
    step,
    service: `${deps.config.ttsProvider}:${deps.config.models.tts}`,
    units: charCount,
    unitKind: "characters",
    costUsd: ttsCostUsd(deps.config, charCount),
  });
  return audio;
}

/** INV-4: true when this month's spend has reached the limit, so no new Book may start. */
export async function spendLimitReached(deps: Deps): Promise<boolean> {
  const limit = (await deps.store.getSpendLimit()) ?? deps.config.limits.defaultMonthlyLimitUsd;
  const spent = await deps.store.monthSpend(deps.now());
  return spent >= limit;
}

/** Circuit breaker: one Book may not spend past its ceiling. */
export async function assertUnderBookCeiling(book: Book, deps: Deps): Promise<void> {
  const spent = await deps.store.bookCost(book.id);
  const ceiling = deps.config.limits.bookCeilingUsd;
  if (spent >= ceiling) {
    throw new StopBookError(
      `This Book has cost $${spent.toFixed(2)}, which reaches the $${ceiling.toFixed(2)} ceiling for one Book`
    );
  }
}
