import { NextRequest, NextResponse } from "next/server";
import { isApprovalId } from "@/app/admin/review/[approvalId]/load";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabase, verifyAdmin } from "@/lib/supabase";
import { SupabaseStore } from "@/pipeline/episode/adapters/supabase-store";
import { answerApproval } from "@/pipeline/episode/answer";
import type { ApprovalAnswer } from "@/pipeline/episode/types";

const ANSWERS: ApprovalAnswer[] = ["approved", "rejected"];

function fail(status: number, error: string): NextResponse {
  return NextResponse.json({ error }, { status });
}

/**
 * Records the owner's Approve or Reject for one approval email. Only the
 * logged-in owner is accepted (E01-REQ-26); the first answer stands (E01-REQ-28).
 */
export async function POST(request: NextRequest, { params }: { params: { approvalId: string } }) {
  const auth = await verifyAdmin(request.headers.get("authorization"), request.cookies.get("sb-access-token")?.value);
  if (!auth.valid) return fail(401, auth.error ?? "Please log in");

  if (!isSupabaseConfigured()) return fail(503, "The database is not configured in this environment");
  if (!isApprovalId(params.approvalId)) return fail(404, "This approval was not found");

  const body = (await request.json().catch(() => null)) as { answer?: unknown; note?: unknown } | null;
  const answer = ANSWERS.find((value) => value === body?.answer);
  if (!answer) return fail(400, "The answer must be approved or rejected");
  const note = typeof body?.note === "string" ? body.note : null;

  const store = new SupabaseStore(getSupabase());
  const result = await answerApproval(params.approvalId, { answer, note }, { store, now: () => new Date() });

  if (result.status === "not_found") return fail(404, "This approval was not found");
  if (result.status === "closed") return fail(409, "This Book is no longer waiting for an answer");
  return NextResponse.json({
    status: result.status,
    answer: result.approval.answer,
    answered_at: result.approval.answeredAt,
  });
}
