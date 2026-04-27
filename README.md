# DiscoveryCoach

Per-user SaaS sales coach. Practice discovery calls against an AI prospect, get coached live during real calls, get scored after every call.

**Status:** v0 — pre-launch, customer #0 dogfooding.

**Working name** — will be renamed before public launch.

## Three modes, one engine

The 4-phase playbook + signal taxonomy + scoring rubric is shared across all modes. Only the transcript source changes.

| Mode | Prospect | Transcript from |
|---|---|---|
| Practice | AI persona | Retell |
| Live coach | Real prospect | Recall.ai bot |
| Recap-only | Real prospect | Recall.ai bot |

## Stack

- Next.js 16 (App Router) + Tailwind + TypeScript
- Supabase (auth + database)
- Anthropic SDK — Claude Sonnet (live sidebar) + Claude Opus (post-call scoring)
- Retell — sim prospect voice
- Recall.ai — meeting bot for Zoom / Meet / Teams
- Stripe — billing

## Local setup

1. Copy env file and fill in keys:

   ```bash
   cp .env.example .env.local
   ```

2. Install deps:

   ```bash
   npm install
   ```

3. Run dev server:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

## Build phases

- **Phase 1 — Practice (Days 1-5):** auth, playbook setup, persona library, voice sim with live sidebar, post-call scoring, history.
- **Phase 2 — Live + Recap (Days 6-9):** Recall.ai bot integration, consent UX.
- **Phase 3 — Billing (Day 10):** Stripe checkout, free trial gate.

Full spec: `claude-obsidian/projects/discoverycoach/references/v0-spec.md`
