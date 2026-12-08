import { NextRequest, NextResponse } from "next/server";
import { getSupabase, verifyAdmin, logPipelineEvent } from "@/lib/supabase";
import { isSupabaseConfigured } from "@/lib/config";
import { engineOverrideRule, validateStatusOverride } from "./validate";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const auth = await verifyAdmin(request.headers.get("authorization"), request.cookies.get("sb-access-token")?.value);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let body: { status: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validation = validateStatusOverride(body.status);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      id,
      previous_status: "unknown",
      new_status: body.status,
      dev_mode: true,
    });
  }

  const supabase = getSupabase();

  const { data: current, error: fetchError } = await supabase
    .from("titles")
    .select("id, status, persona_slugs")
    .eq("id", id)
    .single();

  if (fetchError || !current) {
    return NextResponse.json({ error: `Title '${id}' not found` }, { status: 404 });
  }

  const previousStatus = current.status;

  // A content-engine Book is published only by approving its Final post (INV-2).
  const rule = engineOverrideRule(Array.isArray(current.persona_slugs), body.status);
  if (!rule.allowed) {
    return NextResponse.json({ error: rule.error }, { status: 409 });
  }

  const { error: updateError } = await supabase
    .from("titles")
    .update({ status: body.status })
    .eq("id", id);

  if (updateError) {
    return NextResponse.json({ error: "Failed to update status" }, { status: 500 });
  }

  await logPipelineEvent(id, "admin_override", previousStatus, body.status, {
    admin_user_id: auth.userId,
  });

  // E01-REQ-24: a state changed by hand is a manual fix, kept in the pipeline log.
  if (rule.isManualFix) {
    await logPipelineEvent(id, "manual_fix", previousStatus, body.status, {
      what: `State changed by hand from ${previousStatus} to ${body.status}`,
    });
    if (previousStatus === "published") {
      await supabase.from("titles").update({ needed_manual_fix: true }).eq("id", id);
    }
  }

  return NextResponse.json({
    id,
    previous_status: previousStatus,
    new_status: body.status,
  });
}
