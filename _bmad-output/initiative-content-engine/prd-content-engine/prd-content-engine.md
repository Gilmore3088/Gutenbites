---
title: "GutenBites content engine"
template: prd
label: "Initiative PRD"
version: 1.5.0
status: draft
created: "2026-12-07"
updated: "2026-12-07"
sources:
  - ../../../src/pipeline
  - ../../../supabase/migrations/001_initial_schema.sql
  - ../../../gutenbites-prd.md
---

# GutenBites content engine

## Table of Contents

- [Problem and users](#problem-and-users): goal, product, who pays, owner's role
- [OKRs](#okrs): profit, downloads, owner time, books per week
- [Scope and non-goals](#scope-and-non-goals): in now, later, never, what changes in the existing product
- [Invariants](#invariants): approval gates and other rules every epic obeys
- [Shared nouns and seams](#shared-nouns-and-seams): book, episode, review, approval, outside services
- [Journeys](#journeys): planning the books, one book to published, the listener
- [Capabilities Matrix](#capabilities-matrix): capabilities mapped to epics and OKRs
- [Epic map](#epic-map): five epics, order, first epic
- [Deferred decisions and risks](#deferred-decisions-and-risks): open questions and risks

## Problem and users

**Readers:** the owner, and the architects and coding agents who build each epic. **Inputs:** the owner's answers on 2026-12-07, the pipeline code in [`src/pipeline`](../../../src/pipeline), and the April 2026 [`gutenbites-prd.md`](../../../gutenbites-prd.md), which this document replaces where they differ.

**Goal (owner's words):** turn GutenBites "into a 500/mo business": $500 per month profit after costs.

**What it is (owner's words):** "We are not narrating a whole book. We are creating podcasts and book reviews for each Gutenberg book."

**Per book (owner's words):** "10-15 min episode summarizing the book, written review on the site." Later: "episode can run up to 30 minutes."

**Why now (owner's words):** "I believe we have the skillset now."

**Who pays:** advertisers, for the attention of podcast listeners (podcast ads) and website visitors (website ads). No premium subscription.

**Who it serves:** [ASSUMPTION: people who want the substance of a classic book in 10 to 30 minutes, or who search the web for a review of one. The owner has not described the listener.]

**Owner's role:** one to two hours a week to review, update, and approve. Everything else runs without the owner.

**Where it stands today:** the code fetches and cleans a Gutenberg book, then narrates every chapter. No step writes a summary episode or a review. No approval reaches the owner by email.

## OKRs

**Objective (owner's words):** "$500/mo profit within 6 months", so by June 2027.

The owner set the OKR-1 Good band and the OKR-4 Passable band ("7 books/wk is the passable once the system is automated. We will have hundreds of books"). [ASSUMPTION: every other band is John's proposal, shown to the owner and not yet confirmed.]

| ID | Measure | Today | Passable | Good | Excellent | How it is measured | Epics that move it |
|---|---|---|---|---|---|---|---|
| **OKR-1 — Monthly profit** | Ad income minus all costs, per month | $0 | $0 (covers its costs) | $500 (owner) | $1,500 | Ad payout statements minus bills, read monthly | E05, E01 |
| **OKR-2 — Monthly downloads** | Episode downloads per month | 0 | 20,000 | 60,000 | 150,000 | Podcast host statistics, read weekly | E04, E02 |
| **OKR-3 — Owner time** | Owner hours per week | not measured | 3 | 2 | 1 | The owner notes it at each weekly review | E03, E01 |
| **OKR-4 — Hands-off books** | Books per week whose episode and review publish with no manual fix | 0 | 7 (owner) | 14 | 30 | Pipeline event log, read weekly | E01, E02 |

[ASSUMPTION: about $10 of ad income per 1,000 downloads; about $1 to $8 per book to write and narrate one episode; so 7 books a week costs about $30 to $240 a month plus hosting, and $500 profit needs roughly 55,000 to 80,000 downloads a month. None of these figures is verified. See ad income per download (OQ-8).]

**Counter-metrics:** [ASSUMPTION: both proposed by John.]

- Cost per published book keeps hands-off books (OKR-4) honest.
- Share of each episode that listeners finish keeps monthly downloads (OKR-2) honest.

## Scope and non-goals

**In now:**

- One summary episode of 10 to 30 minutes and one written review for each book.
- The five epics in the [Epic map](#epic-map).
- Four to six Personas host the Episodes. Owner: "each with a distinct personality and voice. Sometimes they have solo episodes, sometimes 2."
- [ASSUMPTION: English-language books only, because the existing feeds and voices are English.]

**Later:**

- Premium subscription (ad-free and early access). Owner: "I don't think there is a premium sub here." [ASSUMPTION: deferred, not ruled out; it returns only if the owner asks for it after ad income is proven.]

**Never:**

- Narrating a whole book.

**Changes to the existing product:** [ASSUMPTION: John's reading of the code and the owner's answers; the owner has not reviewed this table.]

| | What |
|---|---|
| Stays | Fetching and cleaning a book from Project Gutenberg; the database and file storage; themed podcast feeds; the public site and its design; the admin login |
| Changes | The pipeline produces one summary episode for a book, not audio for every chapter; the automatic quality pass gives way to owner approvals; a book's page shows its review |
| Added | Writing the episode script and the review; approval emails; the four-week book list; cost tracking; ads |
| Must not change | The brand and design rules in [`.impeccable.md`](../../../.impeccable.md) |

## Invariants

- **INV-1 — Audio approval:** IF the owner has not approved an episode's audio, THEN the engine shall not continue to the final post for that episode.
- **INV-2 — Post approval:** IF the owner has not approved a book's final post, THEN the engine shall not publish that book's episode or review.
- **INV-3 — Public domain only:** The engine shall accept only books that Project Gutenberg lists as public domain in the USA. [ASSUMPTION: proposed by John.]
- **INV-4 — Spend limit:** IF the month's spend reaches the spend limit, THEN the engine shall start no new book that month.
- **INV-5 — One per book:** The engine shall publish at most one episode and one review for each book. [ASSUMPTION: proposed by John.]

[ASSUMPTION: the spend limit rule (INV-4) is proposed by John. Its amount is the spend limit question (OQ-4).]

## Shared nouns and seams

[ASSUMPTION: John drafted this table from the conversation and the existing data model; the owner has not reviewed it.]

| Noun | What it is | Major states | Where its record lives |
|---|---|---|---|
| **Book** | One Project Gutenberg title | proposed, approved, in production, published | Database (`titles`) |
| **Book list** | The plan for four weeks: this week, next week, next 2 weeks | proposed, approved | Database |
| **Episode** | One 10 to 30 minute audio summary of a book | generated, audio approved, rejected, published | Database; audio in file storage |
| **Persona** | One of four to six hosts, each with a distinct personality and voice; an Episode has one or two | defined, retired | Database |
| **Review** | The written review of a book, shown on the site | drafted, published | Database |
| **Final post** | The episode and the final web copy, sent to the owner together | awaiting approval, approved, rejected, published | Database |
| **Approval** | One owner decision on a book list, an audio, or a final post | requested, approved, rejected | Database |
| **Feed** | One themed podcast feed that podcast apps read | live | Database (`feeds`) |
| **Book cost** | Money spent to produce one book | running, final | Pipeline log |

```mermaid
erDiagram
    BOOK_LIST ||--o{ BOOK : schedules
    BOOK ||--o| EPISODE : "summarized by"
    BOOK ||--o| REVIEW : "reviewed in"
    EPISODE ||--|| FINAL_POST : "part of"
    REVIEW ||--|| FINAL_POST : "part of"
    FEED ||--o{ EPISODE : carries
    BOOK_LIST ||--o{ APPROVAL : needs
    EPISODE ||--o{ APPROVAL : needs
    FINAL_POST ||--o{ APPROVAL : needs
    BOOK ||--|| BOOK_COST : has
```

**Seams:**

| Outside system | What crosses | Who owns the other side |
|---|---|---|
| Project Gutenberg | Book text and details come in | Project Gutenberg |
| Claude (Anthropic) | Book text goes out; script and review come back | Anthropic |
| Narration service (OpenAI or ElevenLabs) | Script goes out; audio comes back | The service; see narration rights (OQ-5) |
| Email service | Approval emails go out; the owner's decisions come back | Not chosen; E01 chooses |
| Podcast apps (Spotify, Apple Podcasts) | They read each Feed | The apps; see AI content rules (OQ-6) |
| Podcast ad network | Ads go into episodes; payouts come back | Not chosen; E05 chooses |
| Website ad network | Ads go onto pages; payouts come back | Not chosen; E05 chooses |
| Hosting (Vercel) | Runs the site and the schedule | Vercel; see where audio work runs (OQ-7) |

```mermaid
flowchart LR
    PG[Project Gutenberg] -->|book text| ENG[Content engine]
    ENG -->|book text| CL[Claude]
    CL -->|script and review| ENG
    ENG -->|script| NAR[Narration service]
    NAR -->|audio| ENG
    ENG -->|approval emails| OWN[Owner]
    OWN -->|approve or reject| ENG
    ENG -->|feeds| APPS[Podcast apps]
    ENG -->|review pages| WEB[Website visitors]
    ADS[Ad networks] -->|payouts| OWN
    APPS --> ADS
    WEB --> ADS
```

## Journeys

**UJ-1 — Plan the books (owner).** From the owner's telling.

1. The engine proposes books for four weeks: this week, next week, next 2 weeks. (E02)
2. The owner approves the Book list. (E03)

**UJ-2 — One book to published (owner).** From the owner's telling.

1. The engine tells the owner when the pipeline starts. (E01)
2. The engine emails each audio to the owner when the audio is ready. The owner listens. (E01)
3. The owner approves and the pipeline continues, or the owner rejects and the engine regenerates the audio. (E01)
4. The engine sends the Final post: the audio and the final web copy. The owner approves the Final post. (E01)
5. The engine publishes the Episode and the Review. (E01, E04)

```mermaid
flowchart TD
    A[Pipeline starts: owner is told] --> B[Audio ready: emailed to owner]
    B --> C{Owner approves audio?}
    C -->|No| D[Engine regenerates audio]
    D --> B
    C -->|Yes| E[Final post sent: audio and web copy]
    E --> F{Owner approves final post?}
    F -->|Yes| G[Episode and review publish]
    F -->|No| H[Engine regenerates the web copy]
    H --> E
```

**UJ-3 — Listen or read (listener).** [ASSUMPTION: John's draft; the owner has not narrated this journey.]

1. A person finds an Episode in a podcast app, or a Review through web search. (E04)
2. The person listens or reads. An ad plays or shows. (E05)

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| **CAP-1 — Write script and review** | Turn one Book into an episode script and a Review | E01 | OKR-4, OKR-1 |
| **CAP-2 — Narrate the episode** | Turn the script into finished 10 to 30 minute audio | E01 | OKR-4 |
| **CAP-3 — Owner approvals** | Ask the owner by email; act on approve or reject | E01, E03 | OKR-3 |
| **CAP-4 — Cost control** | Record Book cost; stop at the spend limit | E01 | OKR-1 |
| **CAP-5 — Propose books** | Propose and schedule Books for four weeks | E02 | OKR-4, OKR-2 |
| **CAP-6 — Weekly summary** | Show last week's results, costs, and pending Approvals in one place | E03 | OKR-3, OKR-1 |
| **CAP-7 — Podcast distribution** | Get each Episode into podcast apps | E04 | OKR-2 |
| **CAP-8 — Findable reviews** | Publish each Review on a page that search engines can find | E04 | OKR-2 |
| **CAP-9 — Ad income** | Earn from ads in Episodes and on pages | E05 | OKR-1 |

## Epic map

The owner confirmed the five epics and chose E01 first. [ASSUMPTION: the order after E01 is John's recommendation, not yet confirmed.]

**Order:** E01, then E04, E02, E03, E05. **First: E01.** Nothing else has value until one Book becomes an approved Episode and Review. E01 also yields the real cost of a book and the real time an approval takes, which answers review time (OQ-1). E04 comes second because the audience takes the longest to grow.

### E01: Production line

- Owns CAP-1, CAP-2, CAP-4, and the email approvals of CAP-3.
- Delivers, for the owner: one approved Book becomes an Episode and a Review, with both approval gates, published on the existing site and Feed.
- Check when done: the owner names one Book, approves its audio and its Final post by email, and finds both live.
- Moves OKR-4, OKR-1, OKR-3. Needs nothing from another epic; until E02 the owner names the Books.

Saved for this epic:

- "If I reject it regenerates."
- "I want to know when the pipeline starts."
- "Once each audio is ready, I get it via email and I can listen."

### E02: Book supply

- Owns CAP-5.
- Delivers, for the owner: a proposed Book list for four weeks.
- Check when done: a four-week Book list appears with no input from the owner.
- Moves OKR-4, OKR-2. Needs E01 to produce the Books it schedules.

Saved for this epic:

- "This week, next week, next 2 weeks."

### E03: Weekly review desk

- Owns CAP-6 and the Book list approval of CAP-3.
- Delivers, for the owner: one place for the weekly hour.
- Check when done: the owner finishes a weekly review in that one place within two hours.
- Moves OKR-3, OKR-1. Needs E01 for results and costs, and E02 for the Book list.

Saved for this epic:

- "Review, update, approve next week."

### E04: Reach

- Owns CAP-7, CAP-8.
- Delivers, for listeners and readers: Episodes in Spotify and Apple Podcasts; a Review page that search engines can find.
- Check when done: a new Episode appears in both apps, and a search engine lists a Review page.
- Moves OKR-2. Needs published Episodes and Reviews from E01.

### E05: Income

- Owns CAP-9.
- Delivers, for the owner: ad payouts from Episodes and pages.
- Check when done: the first payout arrives from each of the two ad sources.
- Moves OKR-1. Needs the audience that E04 builds.

## Deferred decisions and risks

| ID | Decision or question | Who settles it | Needed by |
|---|---|---|---|
| **OQ-1 — Review time** | Two approvals per Book at 7 Books a week is 14 approvals and 70 to 210 minutes of listening. Does that fit one to two hours (OKR-3)? | Owner | Before E03 starts |
| **OQ-2 — No answer** | Answered by the owner: the engine reminds the owner. Details sit in the E01 document. | Owner | Answered |
| **OQ-3 — Rejected final post** | Answered by the owner: the engine regenerates the web copy. Details sit in the E01 document. | Owner | Answered |
| **OQ-4 — Spend limit** | What is the monthly spend limit for the spend limit rule (INV-4)? | Owner | Before E01 runs unattended |
| **OQ-5 — Narration rights** | Do the narration service's terms allow ad-funded episodes? The April document lists this as a blocker. | Owner | Before the first public Episode |
| **OQ-6 — AI content rules** | What do podcast apps and ad networks require of AI-written, AI-narrated shows, and what audience do ad networks require? | E04, E05 | E04 start |
| **OQ-7 — Where audio work runs** | Proposed in the E01 technical design: a scheduled GitHub Actions worker. Approved by the owner. | Owner | Answered |
| **OQ-8 — Ad income per download** | What does a 10 to 30 minute episode earn per 1,000 downloads? | E05 | Before E05 starts |
| **OQ-9 — Date or profit** | If downloads fall short in month six, does the owner hold the date or the $500? | Owner | Month three review |
| **OQ-11 — The cast** | John drafted six Personas in the [cast](cast.md); the owner has not yet reacted. Who chooses the Persona or pair for each Book once E02 proposes Books? | Owner | Before E01 writes a script |
| **OQ-10 — Older documents** | The April document and the README describe whole-book narration. Who updates or retires them? | Owner | E01 start |

**Risks to the whole:** [ASSUMPTION: John's assessment.]

| Risk | What is being done |
|---|---|
| **Audience.** $500 needs tens of thousands of downloads a month, from zero, in six months. | E04 runs second; monthly downloads (OKR-2) is read weekly; date or profit (OQ-9) is set early. |
| **Sameness.** Summaries of classic books are common, and apps or search engines may rank mass-produced AI content low. | Both owner approvals; the listened-share counter-metric; AI content rules (OQ-6). |
| **Owner as bottleneck.** Nothing publishes without the owner, so output stops when the owner is away. | No answer (OQ-2) and review time (OQ-1). |
| **Platform or terms change.** A narration service, app, or ad network changes its rules. | Narration rights (OQ-5); the pipeline already supports two narration services. |
