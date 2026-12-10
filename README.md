# GutenBites

Turns public-domain books from Project Gutenberg into narrated podcast episodes, end to end:
pick a title, and an automated pipeline cleans the text, splits it into episodes, narrates it,
checks it and publishes it to themed RSS feeds.

## How the pipeline works

```
ingest -> clean -> segment -> enrich -> synthesize -> postprocess -> qa -> publish
```

| Stage | What it does |
|---|---|
| `ingest` | Downloads a Gutenberg title and records it |
| `clean` | Strips Gutenberg boilerplate and normalizes the text |
| `segment` | Splits the book into episode-sized chapters |
| `enrich` | Uses Claude to write episode titles, summaries and show notes |
| `synthesize` | Text-to-speech through ElevenLabs (or a mock for tests) |
| `postprocess` | Assembles audio and uploads it to object storage (S3-compatible / R2) |
| `qa` | Automated checks plus an admin approval queue |
| `publish` | Adds approved episodes to the podcast RSS feeds |

The orchestrator (`src/pipeline/orchestrator.ts`) moves each title through these states. This
is the older whole-book path; it no longer runs on a schedule.

## Content engine: one summary episode per book

The newer path turns one book into one 10 to 30 minute summary episode, hosted by one of six
AI personas (`config/personas.json`), plus a written review. Nothing publishes without the
owner's approval.

```
queued -> ingested -> cleaned -> scripted -> narrated -> audio pending
```

| Step | What it does |
|---|---|
| `ingest` | Checks the spend limit and that Project Gutenberg lists the book as public domain in the USA, emails a start notice, saves the text |
| `clean` | Strips Gutenberg boilerplate |
| `write` | Claude writes the persona's script (1,500 to 4,500 words) and a review |
| `narrate` | Each script line is spoken in that persona's configured voice |
| `finish` | ffmpeg levels the audio; a length outside 10 to 30 minutes sends the book back for a rewrite |
| `announce` | Emails the owner a link to a logged-in page with a player |

Each step saves its work before the next begins, so a failed step is retried alone. After three
failures the book is stopped and the owner is emailed. Every paid call is recorded in
`book_costs`, and no new book starts once the month's spend reaches the limit in `settings`
(default $25). Approve and reject buttons, publishing and two-host episodes are later stories.

### Production worker

Production runs in GitHub Actions (`.github/workflows/production-worker.yml`), not on Vercel,
because finishing audio needs ffmpeg. It runs every 15 minutes and can be started by hand from
the Actions tab, where you can also name a new book.

Repository **secrets**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`,
`ELEVENLABS_API_KEY`, `RESEND_API_KEY`, `OWNER_EMAIL`.

Repository **variables**: `SITE_URL`, `PERSONA_VOICE_MARGO_VALE` (one per persona you use), and
optionally `TTS_PROVIDER`, `EMAIL_FROM`, `STORAGE_BUCKET`.

Before the first run, apply `supabase/migrations/002_content_engine.sql`, `003_audio_approval.sql`,
`004_final_post.sql` and `005_lock_public_tables.sql` to the database, in that order.

Nothing is public until the owner approves the Final post: the Feed and the book page show only
published Books. The storage bucket must be public for listeners to play a published Episode.

```bash
npm run worker:mock                                   # one book end to end, no accounts or cost (needs ffmpeg)
npm run book:start -- --book 1342 --feed classics     # name a book (default persona: margo-vale)
npm run book:start -- --book 1342 --feed classics --persona margo-vale --persona dee-marlow   # two hosts in conversation
npm run book:start -- --book 1342 --feed classics --hosts 2                                   # two hosts, default pair
npm run worker:mock:duo                               # a two-host episode up to "audio pending", no accounts or cost
npm run worker                                        # run the worker once against real services
npm run book:manual-fix -- --book 1342 --what "..."    # note that a Book was changed by hand
```

Model names, prices and limits live in `config/engine.json`; they are not written into code.

## Web app

- **Browse and listen**: public catalog with a page per book
- **RSS**: one feed per theme at `/api/rss/[slug]`
- **Admin**: title management, the pipeline queue and chapter-by-chapter QA approval

## Stack

Next.js · React · TypeScript · Supabase · Anthropic Claude · ElevenLabs TTS ·
S3-compatible storage · Vitest · Vercel

## Running locally

```bash
npm install
cp .env.local.example .env.local   # then fill in the values below
npm run seed                 # create the themed feeds
npm run pipeline -- <gutenberg-id>
npm run dev
npm test
```

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase |
| `ANTHROPIC_API_KEY` | Claude, for episode metadata and QA |
| `TTS_PROVIDER` | `elevenlabs` (default), `mock` or `openai` (see below) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | ElevenLabs narration |
| `OPENAI_API_KEY`, `OPENAI_TTS_VOICE` | Only for `TTS_PROVIDER=openai` |
| `STORAGE_BUCKET` | Supabase Storage bucket for text and audio |
| `RESEND_API_KEY`, `OWNER_EMAIL`, `EMAIL_FROM`, `SITE_URL` | Owner emails and the links in them |
| `PERSONA_VOICE_<PERSONA>` | Narration voice for each host persona |

Set `MOCK_TTS=true` to run the pipeline without paying for narration.

`TTS_PROVIDER=openai` uses `tts-1` (and needs `OPENAI_API_KEY`), which OpenAI
[shuts down on 2027-01-06](https://developers.openai.com/api/docs/deprecations).

Product requirements: [`gutenbites-prd.md`](gutenbites-prd.md).
