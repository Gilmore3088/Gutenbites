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

The orchestrator (`src/pipeline/orchestrator.ts`) moves each title through these states and can
run on a schedule through a protected cron endpoint.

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
| `STORAGE_BUCKET` | Audio storage bucket |
| `CRON_SECRET` | Protects the scheduled pipeline endpoint |

Set `MOCK_TTS=true` to run the pipeline without paying for narration.

`TTS_PROVIDER=openai` uses `tts-1`, which OpenAI
[shuts down on 2027-01-06](https://developers.openai.com/api/docs/deprecations).

Product requirements: [`gutenbites-prd.md`](gutenbites-prd.md).
