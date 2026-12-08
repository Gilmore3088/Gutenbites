import { loadLocalEnv } from "./load-env";

loadLocalEnv();

/** The production worker (AD-1). Run on a schedule by .github/workflows/production-worker.yml. */
async function main(): Promise<void> {
  const { buildDeps } = await import("../src/pipeline/episode/adapters/deps");
  const { runWorker } = await import("../src/pipeline/episode/runner");

  const results = await runWorker(buildDeps());
  if (results.length === 0) {
    console.log("No Books in production. Nothing to do.");
    return;
  }

  for (const result of results) {
    const steps = result.steps.length > 0 ? result.steps.join(" -> ") : "none";
    console.log(`${result.title}: ${result.fromStatus} -> ${result.toStatus} (${result.outcome}; steps: ${steps})`);
    if (result.error) console.log(`  problem: ${result.error}`);
  }

  // A failed or stopped Book is already recorded and emailed; fail the run too so it shows red in GitHub.
  if (results.some((r) => r.outcome === "failed" || r.outcome === "stopped")) process.exit(1);
}

main().catch((err) => {
  console.error("Worker error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
