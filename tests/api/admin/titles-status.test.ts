import { describe, it, expect } from "vitest";
import { engineOverrideRule, validateStatusOverride } from "@/app/api/admin/titles/[id]/status/validate";

describe("validateStatusOverride", () => {
  it("accepts valid pipeline states", () => {
    const validStates = ["queued", "ingested", "cleaned", "segmented", "enriched", "qa_passed", "synthesized", "processed", "published"];
    for (const state of validStates) {
      const result = validateStatusOverride(state);
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    }
  });

  it("accepts error states", () => {
    const errorStates = ["error_ingest", "error_clean", "error_segment", "error_anything"];
    for (const state of errorStates) {
      const result = validateStatusOverride(state);
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    }
  });

  it("rejects empty string", () => {
    const result = validateStatusOverride("");
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("rejects unknown status", () => {
    const result = validateStatusOverride("flying");
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });
});

describe("engineOverrideRule (INV-2, E01-REQ-24)", () => {
  it("never lets a hand-made change publish a content-engine Book", () => {
    const rule = engineOverrideRule(true, "published");
    expect(rule.allowed).toBe(false);
    expect(rule.error).toMatch(/approving its Final post/);
  });

  it("allows other hand-made changes to a content-engine Book and counts them as a manual fix", () => {
    expect(engineOverrideRule(true, "queued")).toEqual({ allowed: true, error: null, isManualFix: true });
  });

  it("leaves the older chapter-narration Books as they were", () => {
    expect(engineOverrideRule(false, "published")).toEqual({ allowed: true, error: null, isManualFix: false });
  });
});
