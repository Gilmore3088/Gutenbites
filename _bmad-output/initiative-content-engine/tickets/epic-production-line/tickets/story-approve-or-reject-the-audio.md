---
id: 2
type: story
title: "Approve or reject the audio"
parent: epic-production-line
covers: [E01-REQ-08, E01-REQ-09, E01-REQ-15, E01-REQ-16, E01-REQ-20, E01-REQ-25, E01-REQ-26, E01-REQ-28]
okrs: [OKR-3]
invariants: [INV-1]
context: [_bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md, _bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, .impeccable.md]
after: [1]
refined: true
hitl: false
risk: medium
---

# Approve or reject the audio

## Description

The owner's answer on the approval page moves the Book on or regenerates the audio; silence brings a reminder.

## Requirements

- **E01-REQ-08 — Audio approved:** WHEN the owner approves the audio, the engine shall send the owner the Final post.
- **E01-REQ-09 — Audio rejected:** IF the owner rejects the audio, THEN the engine shall regenerate the audio.
- **E01-REQ-16 — Audio gate:** IF the owner has not approved the audio, THEN the engine shall not send the Final post.
- **E01-REQ-15 — Reminder:** IF the owner has not answered an approval email within 2 days, THEN the engine shall email the owner a reminder.
- **E01-REQ-20 — Rejection limit:** IF the owner rejects the same item 3 times, THEN the engine shall stop that Book and email the owner.
- **E01-REQ-26 — Owner only:** IF an approval answer does not come from the owner, THEN the engine shall ignore that answer.
- **E01-REQ-28 — First answer counts:** IF the owner answers one approval email twice, THEN the engine shall keep the first answer.
- **E01-REQ-25 (OKR-3) — Approval time:** The engine shall record the time between each approval email and the owner's answer.

## Invariants & Boundaries

- Binding invariant: `INV-1` (audio approval).
- Must not change: the public site, the existing Feeds, the admin login, and the Story 1 production steps.
- Out of this story: the Approve and Reject buttons on the Final post, publishing, and regenerating the web copy (Story 3); a second Persona (Story 4).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-08 | The owner presses Approve on the audio page | A Final post email arrives with the audio and the Review | Automated test; then a real run |
| E01-REQ-16 (INV-1) | An audio is waiting and no answer is given | No Final post email is sent | Automated test |
| E01-REQ-09 | The owner presses Reject | A new audio email arrives; the first audio is replaced | Automated test; then a real run |
| E01-REQ-20 | The owner rejects the same audio 3 times | The Book is stopped and a stop email arrives; no fourth audio is made | Automated test |
| E01-REQ-15 | An approval email is 2 days old with no answer | One reminder email arrives | Automated test with a set clock |
| E01-REQ-26 | A person who is not logged in as the owner opens the approval link | The page asks for login; no answer is recorded | Automated test |
| E01-REQ-28 | The owner presses Approve, then Reject on the same email | The Book stays approved; the page shows the first answer | Automated test |
| E01-REQ-25 (OKR-3) | The owner answers one approval email | The pipeline log shows the time from email to answer | Read the log |

Verify: The owner rejects an audio and receives a new one, approves it and receives the Final post, and gets a reminder after ignoring an email.

## References

- parent — _bmad-output/initiative-content-engine/tickets/epic-production-line/epic-production-line.md, section Requirements
- architecture — _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md (AD-3, AD-5)
- design — .impeccable.md

## Notes

- Decision (2026-12-08): the owner approved this story as written.
- Story 1 is merged to main (pull request 1). Its player page gains the Approve and Reject buttons in this story.
- Decision (2026-12-08): a rejection can carry an optional short note. The engine uses the note when it regenerates. Answers E01-OQ-2.
- Decision (2026-12-08): a rejection regenerates the script and the narration, not the narration alone. A new reading of the same script rarely fixes a rejected audio.
- Decision (2026-12-08): the engine sends one reminder after 2 days and no more. The Book then waits for the owner. Answers E01-OQ-3.
- Decision (2026-12-08): in this story the Final post email shows the audio and the Review as written in Story 1. Its own Approve and Reject buttons arrive in Story 3.
- Decision (2026-12-08): each regeneration counts toward the Book cost and the monthly spend limit.
