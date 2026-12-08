---
title: "E01: Production line"
template: prd-epic
label: "Epic PRD"
status: draft
created: "2026-12-07"
updated: "2026-12-07"
sources:
  - ../../../prd-content-engine/prd-content-engine.md
  - ../../../../../src/pipeline
  - ../../../../../.impeccable.md
---

# E01: Production line

## Table of Contents

- [Context](#context): objective, what is out, what binds this epic
- [Invariants](#invariants): none added here
- [Journeys and flows](#journeys-and-flows): one book from named to published
- [Requirements](#requirements): 31 numbered rules for builders
- [Rules, edge cases and failure modes](#rules-edge-cases-and-failure-modes): rejections, silence, failures
- [Instrumentation](#instrumentation): what proves each OKR
- [Seams](#seams): outside services and sibling epics
- [Product specifics](#product-specifics): what the AI writing must and must not do
- [Changes to the parent](#changes-to-the-parent): two parent questions answered
- [Chunky story slice map](#chunky-story-slice-map): four stories and full coverage
- [Open questions](#open-questions): eleven questions with owners

## Context

**Parent:** [GutenBites content engine](../../../prd-content-engine/prd-content-engine.md), epic E01.

**Objective:** one approved Book becomes a 10 to 30 minute Episode and a written Review, published after both owner approvals.

**Done when (owner's words):** "one book end to end."

**Owns:** write script and review (CAP-1), narrate the episode (CAP-2), cost control (CAP-4), and the email approvals of owner approvals (CAP-3).

**OKRs moved:** monthly profit (OKR-1), owner time (OKR-3) and hands-off books (OKR-4). This epic does not reach a band; it makes each one measurable.

**Binding invariants:** audio approval (INV-1), post approval (INV-2), public domain only (INV-3), spend limit (INV-4), one per book (INV-5).

**Out for this epic:** running 7 Books a week unattended; proposing Books (E02); the weekly review place (E03); Spotify, Apple Podcasts and search (E04); ads (E05).

**Saved from the parent (owner's words):**

- "If I reject it regenerates."
- "I want to know when the pipeline starts."
- "Once each audio is ready, I get it via email and I can listen."
- "I'd like 4-6 personas. Each with a distinct personality and voice. Sometimes they have solo episodes, sometimes 2." The owner then agreed: one Persona first, two-host Episodes as a fourth story.

## Invariants

This epic adds no invariant. The five parent invariants bind it.

## Journeys and flows

**E01-UJ-1 — The owner gets one book published.** The owner starts with one Book in mind and an empty inbox.

1. The owner names a Book, for example *Pride and Prejudice*. The engine checks the Book and emails a start notice. (E01-REQ-01, E01-REQ-02, E01-REQ-03)
2. The engine writes the episode script and the Review. (E01-REQ-04, E01-REQ-05)
3. The engine narrates the script and emails the audio. The owner listens to about 20 minutes. (E01-REQ-06, E01-REQ-07)
4. The owner approves the audio. The engine sends the Final post: the audio and the web copy. (E01-REQ-08, E01-REQ-10)
5. The owner approves the Final post. The Episode and the Review go live, and the engine emails both links. (E01-REQ-12, E01-REQ-13, E01-REQ-14)

**Alternate flows:**

- The owner rejects the audio. The engine regenerates the audio and emails it again. (E01-REQ-09)
- The owner rejects the Final post. The engine regenerates the web copy and sends the Final post again. (E01-REQ-11)
- The owner does not answer. The engine sends a reminder. (E01-REQ-15)

```mermaid
stateDiagram-v2
    [*] --> Named
    Named --> InProduction: public domain check passes
    Named --> Refused: check fails
    InProduction --> AudioAwaitingApproval: audio emailed
    AudioAwaitingApproval --> InProduction: owner rejects audio
    AudioAwaitingApproval --> PostAwaitingApproval: owner approves audio
    PostAwaitingApproval --> PostAwaitingApproval: owner rejects, web copy regenerated
    PostAwaitingApproval --> Published: owner approves final post
    InProduction --> Stopped: step fails 3 times
    AudioAwaitingApproval --> Stopped: rejected 3 times
    PostAwaitingApproval --> Stopped: rejected 3 times
    Published --> [*]
```

## Requirements

Requirements 03, 07, 08, 09, 11, 15, 16 and 17 come from the owner's words. [ASSUMPTION: John proposed every other requirement, and every number in them except the 30 minute maximum. The 10 minute minimum is the owner's first figure, kept by John.]

**Starting a book**

- **E01-REQ-01 — Start a book:** WHEN the owner names a Book, its Feed and its Personas, the engine shall start production of that Book.
- **E01-REQ-02 — Public domain check:** IF Project Gutenberg does not list the Book as public domain in the USA, THEN the engine shall refuse the Book.
- **E01-REQ-03 — Start notice:** WHEN production of a Book starts, the engine shall email the owner a start notice.

**Writing and narrating**

- **E01-REQ-04 — Script:** The engine shall write one episode script that summarizes the whole Book.
- **E01-REQ-05 — Review:** The engine shall write one Review of the Book.
- **E01-REQ-29 — Persona script:** The engine shall write each script in the personality of the Episode's Persona.
- **E01-REQ-30 — Persona voice:** The engine shall narrate each Persona's lines in that Persona's own voice.
- **E01-REQ-31 — Two hosts:** WHERE an Episode has two Personas, the engine shall write the script as a conversation between both Personas.
- **E01-REQ-06 — Episode length:** The engine shall produce Episode audio between 10 and 30 minutes long.
- **E01-REQ-27 — Length check:** IF the Episode audio is shorter than 10 minutes or longer than 30 minutes, THEN the engine shall regenerate the Episode before emailing the owner.

**Audio approval**

- **E01-REQ-07 — Audio email:** WHEN the Episode audio is ready, the engine shall email the owner a way to listen to the audio.
- **E01-REQ-08 — Audio approved:** WHEN the owner approves the audio, the engine shall send the owner the Final post.
- **E01-REQ-09 — Audio rejected:** IF the owner rejects the audio, THEN the engine shall regenerate the audio.
- **E01-REQ-16 — Audio gate:** IF the owner has not approved the audio, THEN the engine shall not send the Final post.

**Final post approval and publishing**

- **E01-REQ-10 — Final post content:** The engine shall include the approved audio and the final web copy in the Final post.
- **E01-REQ-11 — Post rejected:** IF the owner rejects the Final post, THEN the engine shall regenerate the web copy.
- **E01-REQ-12 — Publish episode:** WHEN the owner approves the Final post, the engine shall publish the Episode to the Book's Feed.
- **E01-REQ-13 — Publish review:** WHEN the owner approves the Final post, the engine shall publish the Review on the Book's page.
- **E01-REQ-14 — Published notice:** WHEN the engine has published the Episode and the Review, the engine shall email the owner both links.
- **E01-REQ-17 — Publish gate:** IF the owner has not approved the Final post, THEN the engine shall not publish the Episode or the Review.

**Silence, repeats and failures**

- **E01-REQ-15 — Reminder:** IF the owner has not answered an approval email within 2 days, THEN the engine shall email the owner a reminder.
- **E01-REQ-20 — Rejection limit:** IF the owner rejects the same item 3 times, THEN the engine shall stop that Book and email the owner.
- **E01-REQ-26 — Owner only:** IF an approval answer does not come from the owner, THEN the engine shall ignore that answer.
- **E01-REQ-28 — First answer counts:** IF the owner answers one approval email twice, THEN the engine shall keep the first answer.
- **E01-REQ-19 — Resume:** IF a production step fails, THEN the engine shall retry that step without repeating completed steps.
- **E01-REQ-18 — Failure notice:** IF a production step fails 3 times, THEN the engine shall stop that Book and email the owner the failure.
- **E01-REQ-23 — One per book:** IF a Book already has a published Episode, THEN the engine shall refuse to start that Book again.

**Cost and measurement**

- **E01-REQ-21 (OKR-1) — Book cost:** The engine shall record the money spent on each Book.
- **E01-REQ-22 — Spend limit:** IF the month's spend reaches the spend limit, THEN the engine shall start no new Book that month.
- **E01-REQ-24 (OKR-4) — Manual fix record:** The engine shall record whether each published Book needed a manual fix.
- **E01-REQ-25 (OKR-3) — Approval time:** The engine shall record the time between each approval email and the owner's answer.

## Rules, edge cases and failure modes

| Case | What the engine does | Requirement |
|---|---|---|
| The owner rejects an audio | Regenerates the audio (owner: "if I reject it regenerates") | E01-REQ-09 |
| The owner rejects a Final post | Regenerates the web copy (owner: "regenerate the copy") | E01-REQ-11 |
| The owner does not answer an approval email | Reminds the owner (owner: "remind me") | E01-REQ-15 |
| The owner rejects the same item 3 times | Stops that Book and emails the owner | E01-REQ-20 |
| Someone other than the owner answers | Ignores the answer | E01-REQ-26 |
| The owner answers the same email twice | Keeps the first answer | E01-REQ-28 |
| The Book is not public domain in the USA | Refuses the Book | E01-REQ-02 |
| The Book already has a published Episode | Refuses to start it again | E01-REQ-23 |
| The audio is outside 10 to 30 minutes | Regenerates before emailing | E01-REQ-27 |
| An outside service fails or times out | Retries that step only; after 3 failures stops and emails the owner | E01-REQ-19, E01-REQ-18 |
| The month's spend reaches the spend limit | Starts no new Book that month | E01-REQ-22 |

## Instrumentation

| OKR | What is recorded | Where it is read | By whom |
|---|---|---|---|
| Monthly profit (OKR-1) | Money spent on each Book (E01-REQ-21) | Pipeline log, until E03 shows it | Owner, weekly |
| Hands-off books (OKR-4) | Whether each published Book needed a manual fix (E01-REQ-24) | Pipeline log, until E03 shows it | Owner, weekly |
| Owner time (OKR-3) | Time from each approval email to the answer (E01-REQ-25) | Pipeline log, until E03 shows it | Owner, weekly |

## Seams

| Other side | What this epic needs or offers | Who owns it | When it is unavailable |
|---|---|---|---|
| Project Gutenberg | Needs the Book's text and its public domain status | Project Gutenberg | Retry, then stop and email the owner |
| Claude (Anthropic) | Sends the Book's text; needs the script and the Review | Anthropic | Retry, then stop and email the owner |
| Narration service | Sends the script; needs the audio | OpenAI or ElevenLabs | Retry, then stop and email the owner |
| Email service | Sends notices and approval emails; needs the owner's answers | Resend (E01-OQ-6) | The Book waits; nothing publishes |
| Existing site and Feed | Offers the published Episode and Review | This product | The Book waits at the publish step |
| E02 Book supply | Will offer approved Books in place of the owner naming them | E02 | The owner names Books |
| E03 Weekly review desk | Offers Book cost, approval times and pending Approvals | E03 | The pipeline log holds them |
| E04 Reach | Offers published Episodes and Reviews | E04 | No effect on this epic |

## Product specifics

### AI-written script and review

**A good episode (owner's words):** "fun, educational, good story, something you can listen to and feel smarter but manage to repeat."

John reads "manage to repeat" as: the listener can retell the Book's main points afterwards.

[ASSUMPTION: the owner has not said what an episode must never do. John proposed the voice, the must-never list and the quality bar below.]

- **Voice:** warm, literary, refined, as [`.impeccable.md`](../../../../../.impeccable.md) sets out for the brand.
- **Must never:** state as fact something the Book does not contain; give medical, legal or financial advice; present the narrator as a human.
- **Quality bar for this epic:** the owner's two approvals. No automatic score decides what ships.
- **On refusal, timeout or failure:** the engine retries the step, then stops the Book and emails the owner (E01-REQ-18, E01-REQ-19).

## Changes to the parent

Both changes are applied in the parent document.

- No answer (OQ-2) is answered: the engine reminds the owner.
- Rejected final post (OQ-3) is answered: the engine regenerates the web copy.

## Chunky story slice map

[ASSUMPTION: John proposed this split.]

- **Story 1 — Name a book, get its audio by email.** The owner names a Book and receives a start notice, then a 10 to 30 minute audio. Delivers E01-UJ-1 beats 1 to 3.
- **Story 2 — Approve or reject the audio.** The owner's answer moves the Book on or regenerates the audio; silence brings a reminder. Delivers E01-UJ-1 beat 4 and the first and third alternate flows.
- **Story 4 — A two-host episode.** The owner names a Book with two Personas and hears a conversation in two voices. Repeats E01-UJ-1 with two Personas. Built last.
- **Story 3 — Approve the final post and see it live.** The owner approves the Final post and finds the Episode and Review published. Delivers E01-UJ-1 beat 5 and the second alternate flow.

**100% REQ Coverage Matrix**

| Item | Story |
|---|---|
| E01-REQ-01, E01-REQ-02, E01-REQ-03 | Story 1 |
| E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-27 | Story 1 |
| E01-REQ-07 | Story 1 |
| E01-REQ-29, E01-REQ-30 | Story 1 |
| E01-REQ-31 | Story 4 |
| E01-REQ-18, E01-REQ-19 | Story 1 |
| E01-REQ-21 (OKR-1), E01-REQ-22, E01-REQ-23 | Story 1 |
| E01-REQ-08, E01-REQ-09, E01-REQ-16 | Story 2 |
| E01-REQ-15, E01-REQ-20, E01-REQ-26, E01-REQ-28 | Story 2 |
| E01-REQ-25 (OKR-3) | Story 2 |
| E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-17 | Story 3 |
| E01-REQ-24 (OKR-4) | Story 3 |
| Audio approval (INV-1) | Story 2 |
| Post approval (INV-2) | Story 3 |
| Public domain only (INV-3), spend limit (INV-4), one per book (INV-5) | Story 1 |

Uncovered items: none.

## Open questions

| ID | Question | Owner | Needed by | Blocks |
|---|---|---|---|---|
| **E01-OQ-1 — Episode quality** | Partly answered; see Product specifics. Still open: what must an episode never do? | Owner | Before Story 3 publishes | E01-REQ-04 |
| **E01-OQ-2 — Rejection reason** | Does the owner give a reason with a rejection, so the engine can fix that problem? | Owner | Before Story 2 | E01-REQ-09, E01-REQ-11 |
| **E01-OQ-3 — Reminder timing** | Is 2 days the right wait before a reminder, and does the engine remind more than once? | Owner | Before Story 2 | E01-REQ-15 |
| **E01-OQ-4 — Spend limit amount** | The owner has no figure. John proposes $25 a month until Story 1 shows the real cost of one Book. | Owner | Before Story 1 runs with paid services | E01-REQ-22 |
| **E01-OQ-5 — Where audio work runs** | Proposed in the [technical design](../arch-epic-production-line/arch-epic-production-line.md): a scheduled GitHub Actions worker. Approved by the owner. | Owner | Answered | E01-REQ-06 |
| **E01-OQ-6 — Email service** | Proposed in the [technical design](../arch-epic-production-line/arch-epic-production-line.md): Resend sends links; the owner answers on a logged-in page. Approved by the owner. | Owner | Answered | E01-REQ-03, E01-REQ-07 |
| **E01-OQ-7 — Review shape** | The owner said "max 30 minutes". The owner then said the Episode can run up to 30 minutes. The Review's length and contents are not yet stated; John proposes 600 to 900 words: what the Book is about, why it matters, and who will enjoy it. | Owner | Before Story 1 writes a Review | E01-REQ-05, E01-REQ-06 |
| **E01-OQ-8 — Narration rights** | Do the narration service's terms allow ad-funded episodes? Same as the parent's question (OQ-5). | Owner | Before Story 3 publishes | E01-REQ-12 |
| **E01-OQ-10 — The cast** | John drafted six Personas in the [cast](../../../prd-content-engine/cast.md). The owner has not yet reacted, and no narration voice is chosen. | Owner | Before Story 1 writes a script | E01-REQ-29, E01-REQ-30 |
| **E01-OQ-11 — Two-host episodes** | Answered by the owner: one Persona first; two-host Episodes are Story 4. | Owner | Answered | E01-REQ-31 |
| **E01-OQ-9 — AI label** | Must each Episode and Review say that AI wrote and narrated it? Linked to the parent's AI content rules (OQ-6). | Owner | Before Story 3 publishes | E01-REQ-12, E01-REQ-13 |
