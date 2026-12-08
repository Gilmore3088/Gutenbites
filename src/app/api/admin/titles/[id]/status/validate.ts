import { PIPELINE_STATES } from "@/pipeline/states";

export interface ValidationResult {
  valid: boolean;
  error: string | null;
}

export function validateStatusOverride(status: string): ValidationResult {
  if (!status) {
    return { valid: false, error: "status is required" };
  }

  if (status.startsWith("error_")) {
    return { valid: true, error: null };
  }

  if ((PIPELINE_STATES as readonly string[]).includes(status)) {
    return { valid: true, error: null };
  }

  return {
    valid: false,
    error: `Unknown status '${status}'. Must be a valid pipeline state or error_<state>`,
  };
}

export interface OverrideRule {
  allowed: boolean;
  error: string | null;
  /** True when the change must be noted as a manual fix (E01-REQ-24). */
  isManualFix: boolean;
}

/**
 * What a hand-made state change may do to a content-engine Book. It may never
 * publish one: only an approved Final post does that (INV-2). Any other change
 * is allowed and counts as a manual fix.
 */
export function engineOverrideRule(isEngineBook: boolean, status: string): OverrideRule {
  if (!isEngineBook) return { allowed: true, error: null, isManualFix: false };
  if (status === "published") {
    return {
      allowed: false,
      error: "This Book is published only by approving its Final post",
      isManualFix: false,
    };
  }
  return { allowed: true, error: null, isManualFix: true };
}
