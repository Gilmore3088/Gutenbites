---
id: 4
type: story
title: "A two-host episode"
parent: epic-production-line
covers: [E01-REQ-31]
okrs: []
invariants: []
context: [_bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md, _bmad-output/initiative-content-engine/tickets/epic-production-line/prd-epic-production-line/prd-epic-production-line.md, _bmad-output/initiative-content-engine/prd-content-engine/cast.md]
after: [3]
refined: true
hitl: false
risk: low
---

# A two-host episode

## Description

The owner names a Book with two Personas and hears a conversation in two voices.

## Requirements

- **E01-REQ-31 — Two hosts:** WHERE an Episode has two Personas, the engine shall write the script as a conversation between both Personas.

## Invariants & Boundaries

- Binding invariants: none new. The invariants of Stories 1 to 3 still hold.
- Must not change: one-Persona Episodes, both approvals, and publishing.
- Out of this story: three or more Personas; choosing pairs automatically (E02).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-31 | The owner names a Book with two Personas | The script marks each line with one of the two Personas, and both speak | Automated test |
| E01-REQ-31 | The same script is narrated | Each line plays in its own Persona's configured voice | Automated test with a mock narration; then the owner listens |
| E01-REQ-31 | The owner names a Book with one Persona | The Episode is produced as before | Automated test |
| E01-REQ-31 | The owner names a Book with three Personas | The engine refuses the Book; no paid call is made | Automated test |
| E01-REQ-31 | The two-host audio is shorter than 10 minutes or longer than 30 minutes | The engine regenerates before any email is sent | Automated test |

Verify: The owner names one Book with two Personas and receives an audio in which both voices speak in turn.

## References

- parent — _bmad-output/initiative-content-engine/tickets/epic-production-line/epic-production-line.md, section Requirements
- architecture — _bmad-output/initiative-content-engine/tickets/epic-production-line/arch-epic-production-line/arch-epic-production-line.md (AD-8)
- cast — _bmad-output/initiative-content-engine/prd-content-engine/cast.md

## Notes

- Decision (2026-12-08): the owner approved this story as written.
- Stories 1 to 3 are merged to main (pull requests 1, 3 and 4).
- Person step: the owner picks a narration voice for the second Persona from samples.
- Decision (2026-12-08): the first two-host Episode pairs Margo Vale with Dee Marlow unless the owner names another pair.
- Decision (2026-12-08): an Episode has one or two Personas. The engine refuses three or more.
- Decision (2026-12-08): the Review stays in one voice, that of the first Persona the owner names.
- Decision (2026-12-08): the owner may name any two Personas. The cast's three suggested pairs are advice, not a rule.
