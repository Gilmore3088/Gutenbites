---
id: 1
type: story
title: "Name a book, get its audio by email"
parent: epic-production-line
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-18, E01-REQ-19, E01-REQ-21, E01-REQ-22, E01-REQ-23, E01-REQ-27, E01-REQ-29, E01-REQ-30]
okrs: [OKR-1]
invariants: [INV-3, INV-4, INV-5]
context: [_bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md, _bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, _bmad-output/initiative-content-engine/prd-content-engine/cast.md, .impeccable.md]
after: []
refined: true
hitl: true
risk: medium
---

# Name a book, get its audio by email

## Description

The owner names a Book and a Persona, receives a start notice, then an email linking to an audio of 10 to 30 minutes in that Persona's voice. The owner first adds the service keys as GitHub secrets and picks the Persona's narration voice.

## Requirements

- **E01-REQ-01 — Start a book:** WHEN the owner names a Book, its Feed and its Personas, the engine shall start production of that Book.
- **E01-REQ-02 — Public domain check:** IF Project Gutenberg does not list the Book as public domain in the USA, THEN the engine shall refuse the Book.
- **E01-REQ-03 — Start notice:** WHEN production of a Book starts, the engine shall email the owner a start notice.
- **E01-REQ-04 — Script:** The engine shall write one episode script that summarizes the whole Book.
- **E01-REQ-05 — Review:** The engine shall write one Review of the Book.
- **E01-REQ-06 — Episode length:** The engine shall produce Episode audio between 10 and 30 minutes long.
- **E01-REQ-07 — Audio email:** WHEN the Episode audio is ready, the engine shall email the owner a way to listen to the audio.
- **E01-REQ-18 — Failure notice:** IF a production step fails 3 times, THEN the engine shall stop that Book and email the owner the failure.
- **E01-REQ-19 — Resume:** IF a production step fails, THEN the engine shall retry that step without repeating completed steps.
- **E01-REQ-21 (OKR-1) — Book cost:** The engine shall record the money spent on each Book.
- **E01-REQ-22 — Spend limit:** IF the month's spend reaches the spend limit, THEN the engine shall start no new Book that month.
- **E01-REQ-23 — One per book:** IF a Book already has a published Episode, THEN the engine shall refuse to start that Book again.
- **E01-REQ-27 — Length check:** IF the Episode audio is shorter than 10 minutes or longer than 30 minutes, THEN the engine shall regenerate the Episode before emailing the owner.
- **E01-REQ-29 — Persona script:** The engine shall write each script in the personality of the Episode's Persona.
- **E01-REQ-30 — Persona voice:** The engine shall narrate each Persona's lines in that Persona's own voice.

## Invariants & Boundaries

- Binding invariants: `INV-3` (public domain only), `INV-4` (spend limit), `INV-5` (one per book)
- Must not change: the public site, the existing Feeds, and the admin login.
- Out of this story: the Approve and Reject buttons (Story 2); publishing (Story 3); a second Persona (Story 4).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, E01-REQ-03 | The owner names a public domain Book, a Feed and one Persona | A start notice email arrives | Run with a real Book; check the inbox |
| E01-REQ-02 | A Book that Project Gutenberg does not list as public domain in the USA | The engine refuses the Book; no paid call is made | Automated test |
| E01-REQ-23 | A Book that already has a published Episode | The engine refuses to start it | Automated test |
| E01-REQ-04, E01-REQ-29 | The script for the chosen Persona | The script summarizes the whole Book in that Persona's personality | The owner reads the script |
| E01-REQ-05 | The same Book | One Review is saved | Automated test; the owner reads it |
| E01-REQ-06, E01-REQ-27 | A script that would yield 8 or 35 minutes | The engine regenerates before any email is sent | Automated test with a mock narration |
| E01-REQ-07, E01-REQ-30 | Audio is ready | An email arrives whose link plays the audio in the Persona's configured voice | Run with a real Book; the owner listens |
| E01-REQ-19 | The narration step fails once | The engine retries narration only; no second writing cost is recorded | Automated test |
| E01-REQ-18 | A step fails 3 times | The Book is stopped and a failure email arrives | Automated test with a mock failure |
| E01-REQ-21 (OKR-1) | One finished Book | The pipeline log shows the money spent on that Book | Read the log |
| E01-REQ-22 | The month's spend equals the spend limit | The engine starts no new Book | Automated test |

Verify: The owner names one Book and one Persona, gets a start notice, then an email whose link plays a 10 to 30 minute audio in that Persona's voice.

## References

- parent — _bmad-output/initiative-content-engine/tickets/epic-production-line/epic-production-line.md, section Requirements
- architecture — _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md (AD-1, AD-2, AD-5, AD-6, AD-7, AD-8)
- cast — _bmad-output/initiative-content-engine/prd-content-engine/cast.md
- design — .impeccable.md

## Notes

- Person steps: the owner adds the service keys as GitHub secrets; the owner picks the narration voice for the first Persona from samples.
- Decision (2026-12-07): the owner approved this story as written.
- Decision (2026-12-07): the first Book uses Margo Vale unless the owner names another Persona.
- Decision (2026-12-07): the monthly spend limit is $25.
- Decision (2026-12-07): emails come from the email service's test sender and go to the owner's own address, held in configuration.
- Decision (2026-12-07): in this story the emailed link opens a logged-in page with a player only.
- Decision (2026-12-07): the owner approved AD-8 with this story.
