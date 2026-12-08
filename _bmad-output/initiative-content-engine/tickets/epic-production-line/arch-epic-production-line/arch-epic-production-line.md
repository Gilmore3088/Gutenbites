---
title: "E01: Production line — technical design"
template: arch-epic
label: "Epic Tech Design"
status: final
created: "2026-12-07"
updated: "2026-12-07"
sources:
  - ../epic-production-line.md
  - ../prd-epic-production-line/prd-epic-production-line.md
  - ../../../prd-content-engine/prd-content-engine.md
  - ../../../../../src/pipeline
  - ../../../../../supabase/migrations/001_initial_schema.sql
---

# E01: Production line — technical design

## Table of Contents

- [Context and inherited spine](#context-and-inherited-spine): what this design serves
- [Codebase grounding](#codebase-grounding): what the code does today
- [Story seam contracts](#story-seam-contracts): what the three stories share
- [Data schema and migrations](#data-schema-and-migrations): new tables and columns
- [Component and state flows](#component-and-state-flows): who does what, in order
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries): limits on the AI writing
- [Invariants and decisions](#invariants-and-decisions): seven approved decisions, AD-1 to AD-7, and one proposed, AD-8
- [Stack](#stack): one new dependency
- [Spine impact and deferred](#spine-impact-and-deferred): what is left to the build
- [Open questions](#open-questions): four, all for the owner

## Context and inherited spine

**Serves:** the [Production line epic](../epic-production-line.md) and its [requirements](../prd-epic-production-line/prd-epic-production-line.md), under the [content engine plan](../../../prd-content-engine/prd-content-engine.md).

**Answers:** where audio work runs (E01-OQ-5) and which email service (E01-OQ-6).

**Drives:** all 31 requirements, E01-REQ-01 to E01-REQ-31. **Binds:** audio approval (INV-1), post approval (INV-2), public domain only (INV-3), spend limit (INV-4), one per book (INV-5).

**No parent architecture document exists.** Inline, in brief:

- **Paradigm:** a scheduled worker moves each Book through recorded states, one step at a time.
- **Boundary:** the website shows pages and takes the owner's answers; the worker does all production.
- **Telemetry:** the existing pipeline log table records every state change, cost and failure.

The owner approved all seven decisions, AD-1 to AD-7, on 2026-12-07.

## Codebase grounding

Read on 2026-12-07 in [`src/pipeline`](../../../../../src/pipeline) and [`src/lib`](../../../../../src/lib).

| Fact in the code today | Consequence for this epic |
|---|---|
| A state machine moves a title through named states and retries failed states with backoff (`states.ts`, `orchestrator.ts`). | Keep it; add states (AD-3). |
| Audio finishing calls the `ffmpeg` program (`postprocess.ts`). | The step needs a machine that has `ffmpeg` (AD-1). |
| A daily Vercel schedule calls one web request that runs every step for a whole book (`vercel.json`, `api/cron/pipeline`). | Replace it with the worker (AD-1). |
| The narration step makes all audio for a book, then saves it; a failure repeats paid work (`synthesize.ts`). | Save each step's output before the next step (AD-2). |
| The quality step passes every chapter without checking (`qa.ts`). | Retire it on this path; the owner's approvals replace it. |
| Claude and narration model names are written into the code (`claude.ts`, `enrich.ts`, `tts.ts`). | Move them to configuration (AD-6). |
| Claude calls return token counts, and narration returns character counts. | Book cost can be computed with no new service (AD-7). |
| The repo has scripts that run the pipeline outside the website (`scripts/run-orchestrator.ts`). | The worker reuses that entry point. |
| Files are stored in Supabase Storage; `.env.local.example` still lists Cloudflare R2 and omits the OpenAI key. | Correct the example file during the build. |
| The repo has no email code and no GitHub workflow. | Both are new. |
| The admin area already has a login (`middleware.ts`, `admin/login`). | Approval pages reuse it (AD-5). |

## Story seam contracts

All three stories share these. Field and file names are left to the build.

| Contract | What it fixes | Used by |
|---|---|---|
| **Book state list** | The ordered states in [Component and state flows](#component-and-state-flows) | Stories 1, 2, 3 |
| **Approval record** | One row per request: the Book, the kind (audio or final post), the answer, the reason, the attempt number, and the request, reminder and answer times | Stories 2, 3; later E03 |
| **Approval page** | One page per Approval record on the website: a player or the web copy, an Approve button, a Reject button, and a reason box | Stories 2, 3 |
| **Cost record** | One row per paid call: the Book, the step, the service, the units used, and the cost | Story 1; later E03 |
| **Owner email** | Four kinds: start notice, audio ready, final post ready, published; plus reminder and failure | Stories 1, 2, 3 |

## Data schema and migrations

One additive migration. It adds tables and optional columns and removes nothing, so undoing it loses no existing data.

| Table | Change | Purpose |
|---|---|---|
| `titles` | New optional columns for the script, the Review text, total cost, and the manual-fix mark | E01-REQ-04, E01-REQ-05, E01-REQ-21, E01-REQ-24 |
| `chapters` | No change. An Episode is the single chapter row of its Book. | The existing Feed, book page and player keep working (AD-4) |
| `approvals` (new) | The Approval record above | E01-REQ-07 to E01-REQ-17, E01-REQ-25 |
| `book_costs` (new) | The Cost record above | E01-REQ-21, E01-REQ-22 |
| `settings` (new) | The monthly spend limit | E01-REQ-22 |

```mermaid
erDiagram
    TITLES ||--o| CHAPTERS : "one episode row"
    TITLES ||--o{ APPROVALS : has
    TITLES ||--o{ BOOK_COSTS : has
    FEEDS ||--o{ TITLES : carries
```

## Component and state flows

**States:** queued, ingested, cleaned, scripted, narrated, audio pending, audio approved, post pending, published; and stopped. The chapter-splitting, intro-writing and automatic-quality states leave this path.

```mermaid
sequenceDiagram
    participant O as Owner
    participant S as Website (Vercel)
    participant D as Database and storage (Supabase)
    participant W as Worker (GitHub Actions)
    participant AI as Claude and narration service
    participant M as Email service (Resend)
    O->>S: names a Book
    S->>D: Book queued
    W->>D: picks up the Book
    W->>M: start notice
    W->>AI: book text
    AI-->>W: script and Review
    W->>AI: script
    AI-->>W: audio
    W->>D: saves audio, sets audio pending
    W->>M: audio ready, with link
    O->>S: opens Approval page, listens, approves
    S->>D: records the answer
    W->>D: sees approval, sets post pending
    W->>M: final post ready, with link
    O->>S: approves the Final post
    S->>D: records the answer
    W->>D: publishes Episode and Review
    W->>M: published, with both links
```

**Failure paths:** a failed step stays at its state and the worker retries that step on a later run. After 3 failures the worker sets the Book to stopped and sends a failure email. A rejection sends the Book back one step: audio rejected returns to scripted; Final post rejected regenerates the web copy and returns to post pending.

## AI and probabilistic boundaries

| Concern | Design |
|---|---|
| **What the model does** | Writes the script and the Review. Code does everything else: fetching, checks, state changes, emails, publishing. |
| **Models and voices** | Named in configuration (AD-6). |
| **Long books** | A Book that fits the model's input goes in whole. A longer Book is summarized part by part first, then the script is written from those summaries. |
| **Checks before narration** | The script must be 1,500 to 4,500 words, which is about 10 to 30 minutes of speech. A script outside that range is rewritten before any audio is paid for. |
| **Checks after narration** | The audio length is measured; outside 10 to 30 minutes it is regenerated (E01-REQ-27). |
| **Untrusted text** | Book text is data. The model has no tools and takes no actions, so text inside a Book cannot make the engine do anything. |
| **Quality gate** | The owner's two approvals. No automatic score ships or blocks an Episode. |
| **Circuit breakers** | 3 tries for each step; 3 regenerations for each item; the monthly spend limit; a spend ceiling for one Book. |

[ASSUMPTION: the word range assumes about 150 spoken words a minute, and the ceiling for one Book is $5. Neither is measured.]

## Invariants and decisions

### AD-1 — Production runs on a scheduled GitHub Actions worker

- **Binds:** E01-REQ-06, E01-REQ-18, E01-REQ-19, E01-REQ-27; answers E01-OQ-5.
- **Prevents:** audio work failing or timing out inside a website request.
- **Rule:** The worker shall run every production step. The website shall run no production step.
- **Why:** audio finishing needs `ffmpeg` and several minutes; the repo is already on GitHub and already has a script entry point.

| Option | What it costs | Verdict |
|---|---|---|
| GitHub Actions worker on a schedule | Steps wait for the next run, up to about 15 minutes; uses the plan's included minutes | **Chosen** |
| Bundle `ffmpeg` into a Vercel function | Bound by the function's time and size limits; one request still does a whole book | Rejected |
| Drop `ffmpeg` | Loses even loudness and intro or outro music | Rejected |
| A separate always-on server | A monthly bill and upkeep for a job that runs minutes a day | Rejected |

### AD-2 — Each step saves its output before the next step starts

- **Binds:** E01-REQ-19, E01-REQ-21.
- **Prevents:** paying twice for writing or narration after a later failure.
- **Rule:** The worker shall save a step's output and record the new state before starting the next step.

### AD-3 — Approvals are new states in the existing state machine

- **Binds:** E01-REQ-08, E01-REQ-09, E01-REQ-11, E01-REQ-16, E01-REQ-17; audio approval (INV-1), post approval (INV-2).
- **Prevents:** a second workflow system, and any path to publishing that skips an approval.
- **Rule:** The worker shall publish a Book only from the post pending state with an approved Final post.

### AD-4 — An Episode is the single chapter row of its Book

- **Binds:** E01-REQ-12, E01-REQ-13.
- **Prevents:** rewriting the Feed, the book page and the player in this epic.
- **Rule:** The worker shall store each Episode as the one chapter row of its Book.
- **Why:** the existing publishing step already works on chapter rows. Verify the Feed generator against one row during Story 3.

### AD-5 — Emails carry links; answers happen on a logged-in page

- **Binds:** E01-REQ-03, E01-REQ-07, E01-REQ-14, E01-REQ-15, E01-REQ-26, E01-REQ-28; answers E01-OQ-6.
- **Prevents:** large audio attachments, guessing at email replies, and approvals by anyone holding a forwarded email.
- **Rule:** The website shall accept an approval answer only from the logged-in owner. The first answer for an Approval record stands.
- **Why:** a 30 minute audio is about 28 MB. A page gives a player, two buttons and a reason box. Resend sends the emails.

### AD-6 — Model and voice names live in configuration

- **Binds:** E01-REQ-04, E01-REQ-05, E01-REQ-06.
- **Prevents:** a code change for every model or voice change, and silent use of retired models.
- **Rule:** The worker shall read every model name and voice name from configuration.

### AD-7 — Cost is computed from usage and checked before a Book starts

- **Binds:** E01-REQ-21, E01-REQ-22; spend limit (INV-4).
- **Prevents:** unnoticed spend.
- **Rule:** The worker shall record a Cost record for every paid call. The worker shall compare the month's total with the spend limit before starting a Book.

### AD-8 — Each Persona has a voice in configuration; audio is built line by line

- **Binds:** E01-REQ-29, E01-REQ-30, E01-REQ-31.
- **Prevents:** two Personas sounding alike, and a rebuild when Story 4 adds a second host.
- **Rule:** The worker shall narrate each script line in the configured voice of that line's Persona.
- **Why:** a script marked by speaker works for one host and for two. Today the code holds one voice for each Feed.

[ASSUMPTION: Winston proposed AD-8 after the owner asked for Personas. The owner has not approved it.]

## Stack

| Name | Version |
|---|---|
| `resend` (email) | 6.42.0 |

Everything else is already in the project. The worker installs `ffmpeg` on the GitHub runner at the start of each run.

## Spine impact and deferred

**Spine impact:** none; no parent architecture document exists.

**Deferred to the build:**

- File, column and route names.
- Whether an approval also starts the worker at once, to remove the wait in AD-1.
- Removing the old chapter-narration steps and the Vercel schedule.
- Correcting `.env.local.example`.

## Open questions

| Question | Who answers | Blocks |
|---|---|---|
| Which address do the emails come from? The owner deferred this. Story 1 can use the email service's test sender. | Owner | Before E02; not Story 1 |
| Answered: the owner's own email address, held in configuration and not written in this repository. | Owner | Answered |
| The worker needs the service keys stored as GitHub secrets. The owner must add them. | Owner | Story 1 |
| Does the GitHub plan's included minutes cover a private repository's worker runs? | Owner | Story 1 at volume, not for one book |
