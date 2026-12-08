---
type: epic
title: "Production line"
parent: initiative-content-engine
covers: [E01, CAP-1, CAP-2, CAP-3, CAP-4]
okrs: [OKR-1, OKR-3, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5]
sources: [_bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, _bmad-output/initiative-content-engine/prd-content-engine/prd-content-engine.md]
companions: [_bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md, _bmad-output/initiative-content-engine/prd-content-engine/cast.md]
after: []
refined: true
risk: high
---

# Production line

## Description

One approved Book becomes an Episode of 10 to 30 minutes and a written Review. Both publish only after the owner approves the audio and then the Final post. Derived from the epic's requirements document and the content engine plan.

## Outcome

The owner names one Book and, after two approvals by email, finds its Episode and Review live.

## OKRs

This epic makes each measure readable. It does not aim for a band.

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Ad income minus all costs, per month | $0 | $0 (covers its costs) | $500 (owner) | $1,500 | Ad payout statements minus bills, read monthly | S1 |
| OKR-3 | Owner hours per week | not measured | 3 | 2 | 1 | The owner notes it at each weekly review | S2 |
| OKR-4 | Books per week whose episode and review publish with no manual fix | 0 | 7 (owner) | 14 | 30 | Pipeline event log, read weekly | S3 |

## Invariants

- **INV-1 — Audio approval:** IF the owner has not approved an episode's audio, THEN the engine shall not continue to the final post for that episode.
- **INV-2 — Post approval:** IF the owner has not approved a book's final post, THEN the engine shall not publish that book's episode or review.
- **INV-3 — Public domain only:** The engine shall accept only books that Project Gutenberg lists as public domain in the USA.
- **INV-4 — Spend limit:** IF the month's spend reaches the spend limit, THEN the engine shall start no new book that month.
- **INV-5 — One per book:** The engine shall publish at most one episode and one review for each book.

## Requirements

- **E01-REQ-01 — Start a book:** WHEN the owner names a Book, its Feed and its Personas, the engine shall start production of that Book.
- **E01-REQ-02 — Public domain check:** IF Project Gutenberg does not list the Book as public domain in the USA, THEN the engine shall refuse the Book.
- **E01-REQ-03 — Start notice:** WHEN production of a Book starts, the engine shall email the owner a start notice.
- **E01-REQ-04 — Script:** The engine shall write one episode script that summarizes the whole Book.
- **E01-REQ-05 — Review:** The engine shall write one Review of the Book.
- **E01-REQ-06 — Episode length:** The engine shall produce Episode audio between 10 and 30 minutes long.
- **E01-REQ-07 — Audio email:** WHEN the Episode audio is ready, the engine shall email the owner a way to listen to the audio.
- **E01-REQ-08 — Audio approved:** WHEN the owner approves the audio, the engine shall send the owner the Final post.
- **E01-REQ-09 — Audio rejected:** IF the owner rejects the audio, THEN the engine shall regenerate the audio.
- **E01-REQ-10 — Final post content:** The engine shall include the approved audio and the final web copy in the Final post.
- **E01-REQ-11 — Post rejected:** IF the owner rejects the Final post, THEN the engine shall regenerate the web copy.
- **E01-REQ-12 — Publish episode:** WHEN the owner approves the Final post, the engine shall publish the Episode to the Book's Feed.
- **E01-REQ-13 — Publish review:** WHEN the owner approves the Final post, the engine shall publish the Review on the Book's page.
- **E01-REQ-14 — Published notice:** WHEN the engine has published the Episode and the Review, the engine shall email the owner both links.
- **E01-REQ-15 — Reminder:** IF the owner has not answered an approval email within 2 days, THEN the engine shall email the owner a reminder.
- **E01-REQ-16 — Audio gate:** IF the owner has not approved the audio, THEN the engine shall not send the Final post.
- **E01-REQ-17 — Publish gate:** IF the owner has not approved the Final post, THEN the engine shall not publish the Episode or the Review.
- **E01-REQ-18 — Failure notice:** IF a production step fails 3 times, THEN the engine shall stop that Book and email the owner the failure.
- **E01-REQ-19 — Resume:** IF a production step fails, THEN the engine shall retry that step without repeating completed steps.
- **E01-REQ-20 — Rejection limit:** IF the owner rejects the same item 3 times, THEN the engine shall stop that Book and email the owner.
- **E01-REQ-21 (OKR-1) — Book cost:** The engine shall record the money spent on each Book.
- **E01-REQ-22 — Spend limit:** IF the month's spend reaches the spend limit, THEN the engine shall start no new Book that month.
- **E01-REQ-23 — One per book:** IF a Book already has a published Episode, THEN the engine shall refuse to start that Book again.
- **E01-REQ-24 (OKR-4) — Manual fix record:** The engine shall record whether each published Book needed a manual fix.
- **E01-REQ-25 (OKR-3) — Approval time:** The engine shall record the time between each approval email and the owner's answer.
- **E01-REQ-26 — Owner only:** IF an approval answer does not come from the owner, THEN the engine shall ignore that answer.
- **E01-REQ-27 — Length check:** IF the Episode audio is shorter than 10 minutes or longer than 30 minutes, THEN the engine shall regenerate the Episode before emailing the owner.
- **E01-REQ-28 — First answer counts:** IF the owner answers one approval email twice, THEN the engine shall keep the first answer.
- **E01-REQ-29 — Persona script:** The engine shall write each script in the personality of the Episode's Persona.
- **E01-REQ-30 — Persona voice:** The engine shall narrate each Persona's lines in that Persona's own voice.
- **E01-REQ-31 — Two hosts:** WHERE an Episode has two Personas, the engine shall write the script as a conversation between both Personas.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Name a book, get its audio by email | E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-18, E01-REQ-19, E01-REQ-21, E01-REQ-22, E01-REQ-23, E01-REQ-27, E01-REQ-29, E01-REQ-30 | INV-3, INV-4, INV-5 | OKR-1 |
| **S2** | Approve or reject the audio | E01-REQ-08, E01-REQ-09, E01-REQ-15, E01-REQ-16, E01-REQ-20, E01-REQ-25, E01-REQ-26, E01-REQ-28 | INV-1 | OKR-3 |
| **S3** | Approve the final post and see it live | E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-17, E01-REQ-24 | INV-2 | OKR-4 |
| **S4** | A two-host episode | E01-REQ-31 | none | none |

## Done when

- The owner names one Book, approves its audio and its Final post by email, and finds the Episode and the Review live.
- No Episode or Review publishes without both approvals (INV-1, INV-2).
- The pipeline log shows the Book's cost (OKR-1), its approval times (OKR-3) and its manual-fix mark (OKR-4).
- A Book named with two Personas yields an audio with two voices.

## Boundaries

- Non-goal: running 7 Books a week unattended.
- Non-goal: proposing Books (E02), the weekly review place (E03), podcast apps and search (E04), ads (E05).
- Touch point: existing site, Feed and admin login — reused as they are.

## References

- parent — _bmad-output/initiative-content-engine/prd-content-engine/prd-content-engine.md, section Epic map
- prd — _bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, section Requirements
- architecture — _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md (AD-1 to AD-8)
- cast — _bmad-output/initiative-content-engine/prd-content-engine/cast.md

## Notes

- Decision (2026-12-07): the owner chose this epic first and set its end at one Book end to end.
- Decision (2026-12-07): the owner approved AD-1 to AD-7.
- Decision (2026-12-07): one Persona first; two-host Episodes are Story 4.
- Decision (2026-12-07): the owner approved AD-8, one configured voice for each Persona with audio built line by line, with Story 1.
- Decision (2026-12-07): the monthly spend limit is $25 until Story 1 shows the cost of one Book.
- Open question: what must an Episode never do? Owner; before Story 3 publishes.
- Open question: is the draft cast accepted, and which narration voice does each Persona use? Owner; before Story 1 writes a script.
- Open question: do the narration service's terms allow ad-funded Episodes? Owner; before Story 3 publishes.
- Open question: must each Episode and Review carry an AI label? Owner; before Story 3 publishes.
- Open question: does the owner give a reason with a rejection? Owner; before Story 2.
