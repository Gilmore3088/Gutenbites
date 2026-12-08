import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeHarness, type TestHarness } from "../../../src/pipeline/episode/testing/fakes";
import { runWorker } from "../../../src/pipeline/episode/runner";
import { startBook } from "../../../src/pipeline/episode/start";

const APPROVAL_ID = "0b3a473d-1410-4961-817e-5fc86cc9028b";

const mocks = vi.hoisted(() => ({
  auth: { valid: true, userId: "owner-1" as string | null, error: null as string | null },
  store: null as unknown,
  getSupabase: vi.fn(() => ({})),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("@/lib/supabase", () => ({
  verifyAdmin: vi.fn(async () => mocks.auth),
  getSupabase: mocks.getSupabase,
}));
vi.mock("@/lib/config", async (original) => ({
  ...(await original<typeof import("@/lib/config")>()),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/pipeline/episode/adapters/supabase-store", () => ({
  SupabaseStore: function SupabaseStore() {
    return mocks.store;
  },
}));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { POST } from "@/app/api/admin/approvals/[approvalId]/answer/route";
import { requireOwner } from "@/app/admin/review/[approvalId]/auth";

function post(body: unknown, approvalId = APPROVAL_ID) {
  const request = new NextRequest(`https://site.example.test/api/admin/approvals/${approvalId}/answer`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return POST(request, { params: { approvalId } });
}

describe("approval answer route", () => {
  let h: TestHarness;
  let bookId: string;

  beforeEach(async () => {
    h = makeHarness();
    const started = await startBook({ gutenbergId: 1342, feedSlug: "classics", personaSlugs: [] }, h);
    if (!started.ok) throw new Error(started.reason);
    bookId = started.book.id;
    await runWorker(h);
    h.store.approvals[0].id = APPROVAL_ID;
    mocks.store = h.store;
    mocks.auth = { valid: true, userId: "owner-1", error: null };
    mocks.getSupabase.mockClear();
    mocks.redirect.mockClear();
  });

  it("ignores an answer from anyone who is not the logged-in owner (E01-REQ-26)", async () => {
    mocks.auth = { valid: false, userId: null, error: "Missing authorization" };

    const response = await post({ answer: "approved" });

    expect(response.status).toBe(401);
    expect(h.store.approvals[0].answer).toBeNull();
    expect(h.store.events.some((e) => e.type === "approval_answered")).toBe(false);
    expect(mocks.getSupabase).not.toHaveBeenCalled();
  });

  it("ignores a logged-in user who is not an admin", async () => {
    mocks.auth = { valid: false, userId: "someone-else", error: "Not an admin" };

    expect((await post({ answer: "rejected", note: "no" })).status).toBe(401);
    expect(h.store.approvals[0].answer).toBeNull();
  });

  it("sends a visitor who is not logged in from the approval page to the login page", async () => {
    mocks.auth = { valid: false, userId: null, error: "Missing authorization" };

    await expect(requireOwner()).rejects.toThrow("REDIRECT:/admin/login");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/login");
  });

  it("lets the logged-in owner through to the approval page", async () => {
    await expect(requireOwner()).resolves.toBeUndefined();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("records the owner's approval", async () => {
    const response = await post({ answer: "approved" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "recorded", answer: "approved" });
    expect(h.store.approvals[0].answer).toBe("approved");
  });

  it("records a rejection with its note", async () => {
    await post({ answer: "rejected", note: "  Slower, please.  " });

    expect(h.store.approvals[0]).toMatchObject({ answer: "rejected", reason: "Slower, please." });
  });

  it("answers a second press with the first answer and changes nothing (E01-REQ-28)", async () => {
    await post({ answer: "approved" });
    const second = await post({ answer: "rejected", note: "changed my mind" });

    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ status: "already_answered", answer: "approved" });
    expect(h.store.approvals[0]).toMatchObject({ answer: "approved", reason: null });
    await runWorker(h);
    expect((await h.store.getBook(bookId)).status).toBe("post_pending");
  });

  it.each([
    ["an unknown answer", { answer: "maybe" }, APPROVAL_ID, 400],
    ["a body that is not JSON-shaped", "approved", APPROVAL_ID, 400],
    ["a malformed approval id", { answer: "approved" }, "not-a-uuid", 404],
    ["an approval that does not exist", { answer: "approved" }, "11111111-2222-3333-4444-555555555555", 404],
  ])("refuses %s and records nothing", async (_label, body, approvalId, status) => {
    expect((await post(body, approvalId)).status).toBe(status);
    expect(h.store.approvals[0].answer).toBeNull();
  });

  it("refuses an answer once the Book has stopped waiting", async () => {
    await h.store.updateBook(bookId, { status: "stopped" });

    expect((await post({ answer: "approved" })).status).toBe(409);
    expect(h.store.approvals[0].answer).toBeNull();
  });

  describe("Final post answers", () => {
    const POST_ID = "22222222-3333-4444-5555-666666666666";
    beforeEach(async () => {
      await post({ answer: "approved" });
      await runWorker(h);
      h.store.approvals.find((a) => a.kind === "final_post")!.id = POST_ID;
    });

    it("ignores a Final post answer from anyone who is not the logged-in owner (E01-REQ-26)", async () => {
      mocks.auth = { valid: false, userId: null, error: "Missing authorization" };

      expect((await post({ answer: "approved" }, POST_ID)).status).toBe(401);
      await runWorker(h);
      expect((await h.store.getBook(bookId)).status).toBe("post_pending");
    });

    it("records the owner's approval of the Final post, and the worker then publishes", async () => {
      const response = await post({ answer: "approved" }, POST_ID);
      expect(await response.json()).toMatchObject({ status: "recorded", answer: "approved" });
      expect((await h.store.getBook(bookId)).status).toBe("post_pending");

      await runWorker(h);
      expect((await h.store.getBook(bookId)).status).toBe("published");
    });

    it("records a rejection of the Final post with its note", async () => {
      await post({ answer: "rejected", note: " Plainer title. " }, POST_ID);

      expect(h.store.approvals.find((a) => a.id === POST_ID)).toMatchObject({
        answer: "rejected", reason: "Plainer title.",
      });
    });
  });
});
