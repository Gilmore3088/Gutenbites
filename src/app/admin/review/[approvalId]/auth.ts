import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/supabase";

/** Sends anyone who is not the logged-in owner to the login page (AD-5, E01-REQ-26). */
export async function requireOwner(): Promise<void> {
  const auth = await verifyAdmin(null, cookies().get("sb-access-token")?.value);
  if (!auth.valid) redirect("/admin/login");
}
