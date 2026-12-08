---
id: 3
type: story
title: "Approve the final post and see it live"
parent: epic-production-line
covers: [E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-17, E01-REQ-24]
okrs: [OKR-4]
invariants: [INV-2]
context: [_bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md, _bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, .impeccable.md]
after: [2]
refined: true
hitl: false
risk: high
---

# Approve the final post and see it live

## Description

The owner approves the Final post and finds the Episode on the Feed and the Review on the Book's page; a rejection regenerates the web copy.

## Requirements

- **E01-REQ-10 — Final post content:** The engine shall include the approved audio and the final web copy in the Final post.
- **E01-REQ-11 — Post rejected:** IF the owner rejects the Final post, THEN the engine shall regenerate the web copy.
- **E01-REQ-12 — Publish episode:** WHEN the owner approves the Final post, the engine shall publish the Episode to the Book's Feed.
- **E01-REQ-13 — Publish review:** WHEN the owner approves the Final post, the engine shall publish the Review on the Book's page.
- **E01-REQ-14 — Published notice:** WHEN the engine has published the Episode and the Review, the engine shall email the owner both links.
- **E01-REQ-17 — Publish gate:** IF the owner has not approved the Final post, THEN the engine shall not publish the Episode or the Review.
- **E01-REQ-24 (OKR-4) — Manual fix record:** The engine shall record whether each published Book needed a manual fix.

## Invariants & Boundaries

- Binding invariant: `INV-2` (post approval).
- Must not change: the existing Feeds' addresses, the admin login, and the Story 1 and Story 2 steps.
- Out of this story: a second Persona (Story 4); the weekly review desk (E03); listing the Feed in podcast directories (E04).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-10 | The owner approves an audio | The Final post page shows the audio, the Episode title, the Episode description and the Review | Automated test; then a real run |
| E01-REQ-17 (INV-2) | A Final post is waiting and no answer is given | The Feed and the Book's page do not show the Episode or the Review | Automated test |
| E01-REQ-11 | The owner presses Reject on the Final post | A new Final post email arrives with new web copy and the same audio; no narration cost is recorded | Automated test |
| E01-REQ-12 | The owner presses Approve on the Final post | The Book's Feed lists the Episode with a playable audio link | Automated test on the Feed output; then a real run |
| E01-REQ-13 | The same approval | The Book's page shows the Review | Automated test; then a real run |
| E01-REQ-14 | The Episode and the Review are published | One email arrives with both links | Automated test; then the owner opens both links |
| E01-REQ-24 (OKR-4) | One published Book | The pipeline log shows whether the Book needed a manual fix | Read the log |

Verify: The owner approves a Final post and opens both emailed links to the live Episode and Review.

## References

- parent — _bmad-output/initiative-content-engine/tickets/epic-production-line/epic-production-line.md, section Requirements
- architecture — _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md (AD-3, AD-4)
- design — .impeccable.md

## Notes

- Decision (2026-12-08): the owner approved this story as written.
- Stories 1 and 2 are merged to main (pull requests 1 and 3).
- This story is the first to publish to the public. Its risk is high for that reason.
- Decision (2026-12-08): the web copy is the Episode title, the Episode description and the Review. A rejection regenerates all three and keeps the audio.
- Decision (2026-12-08): a rejection of the Final post can carry an optional short note, as in Story 2. Three rejections stop the Book.
- Decision (2026-12-08): each Episode description and each Review carries one line that says AI wrote and narrated it. Answers E01-OQ-9.
- Decision (2026-12-08): the must-never list in the Epic PRD stands: no invented facts, no advice, no human pretence. Answers E01-OQ-1.
- Decision (2026-12-08): a manual fix means the owner or a developer changed the Book's text, audio or state by hand. A rejection is not a manual fix.
- Decision (2026-12-08): the owner checks the narration service's terms for ad-funded use before the first real Episode goes public. The build does not wait for this. See E01-OQ-8.
