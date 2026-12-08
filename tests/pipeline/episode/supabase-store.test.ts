import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseStore } from "../../../src/pipeline/episode/adapters/supabase-store";
import { loadReviewAudio } from "../../../src/app/admin/review/[approvalId]/load";

interface Call {
  table: string;
  method: string;
  args: unknown[];
}

type Reply = { data?: unknown; error?: { message: string } | null; count?: number };

/** Records every query-builder call and answers each table from a canned reply. */
function fakeDb(replies: Record<string, Reply> = {}) {
  const calls: Call[] = [];
  const builder = (table: string): unknown =>
    new Proxy({}, {
      get(_target, method: string) {
        if (method === "then") {
          const reply = { data: null, error: null, ...replies[table] };
          return (resolve: (value: Reply) => void) => resolve(reply);
        }
        return (...args: unknown[]) => {
          calls.push({ table, method, args });
          return builder(table);
        };
      },
    });
  const db = {
    from: (table: string) => builder(table),
    storage: {
      from: () => ({
        createSignedUrl: async (key: string, seconds: number) => {
          calls.push({ table: "storage", method: "createSignedUrl", args: [key, seconds] });
          return { data: { signedUrl: `https://signed.example.test/${key}` }, error: null };
        },
      }),
    },
  } as unknown as SupabaseClient;
  return { db, calls };
}

function find(calls: Call[], table: string, method: string): Call | undefined {
  return calls.find((c) => c.table === table && c.method === method);
}

describe("SupabaseStore", () => {
  it("stores the Episode as chapter 1 of its Book (AD-4)", async () => {
    const { db, calls } = fakeDb();
    await new SupabaseStore(db).saveEpisode("title-1", { audioRawKey: "audio/raw/1/episode.mp3", wordCount: 3000 });

    const upsert = find(calls, "chapters", "upsert")!;
    expect(upsert.args[0]).toEqual({
      title_id: "title-1", chapter_num: 1, audio_raw_r2_key: "audio/raw/1/episode.mp3", word_count: 3000,
    });
    expect(upsert.args[1]).toEqual({ onConflict: "title_id,chapter_num" });
  });

  it("changes state only from the expected state and clears the failure count", async () => {
    const { db, calls } = fakeDb({ titles: { data: [{ id: "title-1" }] } });
    await new SupabaseStore(db).transition("title-1", "cleaned", "scripted", { scriptText: "x" });

    expect(find(calls, "titles", "update")!.args[0]).toEqual({
      script_text: "x", status: "scripted", retry_count: 0, error_msg: null,
    });
    const filters = calls.filter((c) => c.table === "titles" && c.method === "eq").map((c) => c.args);
    expect(filters).toEqual([["id", "title-1"], ["status", "cleaned"]]);
    expect(find(calls, "pipeline_logs", "insert")!.args[0]).toMatchObject({
      event_type: "state_transition", from_status: "cleaned", to_status: "scripted",
    });
  });

  it("refuses a state change when the Book is not in the expected state", async () => {
    const { db } = fakeDb({ titles: { data: [] } });
    await expect(new SupabaseStore(db).transition("title-1", "cleaned", "scripted")).rejects.toThrow(/not in state cleaned/);
  });

  it("lists only content-engine Books in states the worker acts on", async () => {
    const { db, calls } = fakeDb({ titles: { data: [] } });
    await new SupabaseStore(db).listActiveBooks();

    expect(find(calls, "titles", "not")!.args).toEqual(["persona_slugs", "is", null]);
    expect(find(calls, "titles", "in")!.args).toEqual([
      "status",
      ["queued", "ingested", "cleaned", "scripted", "narrated", "audio_pending", "audio_approved", "post_pending"],
    ]);
  });

  it("adds up this month's spend from the first of the month, UTC", async () => {
    const { db, calls } = fakeDb({ book_costs: { data: [{ cost_usd: "1.25" }, { cost_usd: 2 }] } });
    const spent = await new SupabaseStore(db).monthSpend(new Date("2026-12-08T12:00:00Z"));

    expect(spent).toBeCloseTo(3.25, 8);
    expect(find(calls, "book_costs", "gte")!.args).toEqual(["created_at", "2026-12-01T00:00:00.000Z"]);
  });

  it("reads the spend limit from settings, and reports none when the row is missing", async () => {
    expect(await new SupabaseStore(fakeDb({ settings: { data: { value: 25 } } }).db).getSpendLimit()).toBe(25);
    expect(await new SupabaseStore(fakeDb().db).getSpendLimit()).toBeNull();
  });

  it("saves an answer only where none exists, so the first answer stands (E01-REQ-28)", async () => {
    const at = new Date("2026-12-08T12:00:00Z");
    const first = fakeDb({ approvals: { data: [{ id: "a-1" }] } });
    expect(await new SupabaseStore(first.db).recordAnswer("a-1", "rejected", "too fast", at)).toBe(true);

    expect(find(first.calls, "approvals", "update")!.args[0]).toEqual({
      answer: "rejected", reason: "too fast", answered_at: "2026-12-08T12:00:00.000Z",
    });
    expect(find(first.calls, "approvals", "is")!.args).toEqual(["answer", null]);
    expect(find(first.calls, "approvals", "eq")!.args).toEqual(["id", "a-1"]);

    const second = fakeDb({ approvals: { data: [] } });
    expect(await new SupabaseStore(second.db).recordAnswer("a-1", "approved", null, at)).toBe(false);
  });

  it("reads an approval with its answer, note and times, and marks a reminder", async () => {
    const row = {
      id: "a-1", title_id: "title-1", kind: "audio", attempt: 2, answer: "rejected", reason: "too fast",
      requested_at: "2026-12-06T12:00:00Z", reminded_at: null, answered_at: "2026-12-07T12:00:00Z",
    };
    const { db, calls } = fakeDb({ approvals: { data: row } });
    const store = new SupabaseStore(db);

    expect(await store.getApproval("a-1")).toEqual({
      id: "a-1", titleId: "title-1", kind: "audio", attempt: 2, answer: "rejected", reason: "too fast",
      requestedAt: "2026-12-06T12:00:00Z", remindedAt: null, answeredAt: "2026-12-07T12:00:00Z",
    });

    await store.markApprovalReminded("a-1", new Date("2026-12-08T12:00:00Z"));
    expect(find(calls, "approvals", "update")!.args[0]).toEqual({ reminded_at: "2026-12-08T12:00:00.000Z" });
  });

  it("stores the rejection count in its own column", async () => {
    const { db, calls } = fakeDb();
    await new SupabaseStore(db).updateBook("title-1", { rejectCount: 2 });
    expect(find(calls, "titles", "update")!.args[0]).toEqual({ audio_reject_count: 2 });
  });

  it("surfaces database errors instead of failing silently", async () => {
    const { db } = fakeDb({ book_costs: { error: { message: "permission denied" } } });
    await expect(new SupabaseStore(db).bookCost("title-1")).rejects.toThrow(/permission denied/);
  });
});

describe("loadReviewAudio", () => {
  const APPROVAL_ID = "0b3a473d-1410-4961-817e-5fc86cc9028b";
  const TITLE = { title: "Pride and Prejudice", author: "Austen, Jane", persona_slugs: ["margo-vale"] };
  const EPISODE = { audio_final_r2_key: "audio/final/1342/episode.mp3", duration_secs: 1200 };

  it("returns nothing for a malformed id without querying", async () => {
    const { db, calls } = fakeDb();
    expect(await loadReviewAudio(db, "not-a-uuid")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("returns nothing when the approval does not exist", async () => {
    expect(await loadReviewAudio(fakeDb().db, APPROVAL_ID)).toBeNull();
  });

  it("gives the player a short-lived signed link, never a public one", async () => {
    const { db, calls } = fakeDb({
      approvals: { data: { title_id: "title-1", kind: "audio", answer: null, requested_at: "2026-12-08T12:00:00Z" } },
      titles: { data: { ...TITLE, status: "audio_pending" } },
      chapters: { data: EPISODE },
    });
    const review = await loadReviewAudio(db, APPROVAL_ID);

    expect(review).toEqual({
      approvalId: APPROVAL_ID, kind: "audio",
      title: "Pride and Prejudice", author: "Austen, Jane", personas: ["Margo Vale"],
      durationSecs: 1200, audioUrl: "https://signed.example.test/audio/final/1342/episode.mp3",
      answer: null, note: null, answeredAt: null, canAnswer: true,
      episodeTitle: null, episodeDescription: null, reviewText: null,
    });
    expect(find(calls, "storage", "createSignedUrl")!.args).toEqual(["audio/final/1342/episode.mp3", 3600]);
  });

  it("shows the first answer and hides the buttons once the audio is answered", async () => {
    const { db } = fakeDb({
      approvals: { data: {
        title_id: "title-1", kind: "audio", answer: "rejected", reason: "too fast",
        requested_at: "2026-12-08T12:00:00Z", answered_at: "2026-12-08T13:00:00Z",
      } },
      titles: { data: { ...TITLE, status: "cleaned" } },
      chapters: { data: EPISODE },
    });

    expect(await loadReviewAudio(db, APPROVAL_ID)).toMatchObject({
      answer: "rejected", note: "too fast", answeredAt: "2026-12-08T13:00:00Z", canAnswer: false,
    });
  });

  it("hides the buttons when the Book is not waiting on this audio", async () => {
    const { db } = fakeDb({
      approvals: { data: { title_id: "title-1", kind: "audio", answer: null, requested_at: "2026-12-08T12:00:00Z" } },
      titles: { data: { ...TITLE, status: "stopped" } },
      chapters: { data: EPISODE },
    });

    expect((await loadReviewAudio(db, APPROVAL_ID))!.canAnswer).toBe(false);
  });

  const FINAL_POST = { title_id: "title-1", kind: "final_post", answer: null, requested_at: "2026-12-08T12:00:00Z" };
  const COPY = { chapter_title: "Pride and Prejudice in half an hour", description: "What the episode covers." };

  it("shows the Final post: the audio, the Episode title, the Episode description, the Review and the buttons (E01-REQ-10)", async () => {
    const { db } = fakeDb({
      approvals: { data: FINAL_POST },
      titles: { data: { ...TITLE, status: "post_pending", review_text: "A warm review." } },
      chapters: { data: { ...EPISODE, ...COPY } },
    });

    expect(await loadReviewAudio(db, APPROVAL_ID)).toMatchObject({
      kind: "final_post",
      audioUrl: "https://signed.example.test/audio/final/1342/episode.mp3",
      episodeTitle: "Pride and Prejudice in half an hour",
      episodeDescription: "What the episode covers.",
      reviewText: "A warm review.",
      canAnswer: true,
    });
  });

  it("hides the Final post buttons once it is answered or the Book has moved on", async () => {
    const answered = fakeDb({
      approvals: { data: { ...FINAL_POST, answer: "approved", answered_at: "2026-12-08T13:00:00Z" } },
      titles: { data: { ...TITLE, status: "post_pending" } },
      chapters: { data: { ...EPISODE, ...COPY } },
    });
    const movedOn = fakeDb({
      approvals: { data: FINAL_POST },
      titles: { data: { ...TITLE, status: "published" } },
      chapters: { data: { ...EPISODE, ...COPY } },
    });

    expect((await loadReviewAudio(answered.db, APPROVAL_ID))!.canAnswer).toBe(false);
    expect((await loadReviewAudio(movedOn.db, APPROVAL_ID))!.canAnswer).toBe(false);
  });
});
