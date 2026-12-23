# BidBox

AI assistant for public procurement review teams (procurement officers, evaluation committee members, and internal auditors). BidBox prepares a cited, auditable review file so human committees decide.

> **Hard Governance Rule:** BidBox never awards a contract, never ranks bidders for award, never names a winner, and never performs AI arithmetic or date logic.

## What's Inside

- **`apps/web`** — The full-stack Next.js 16 BidBox web application:
  - `/` — Product overview and safeguards
  - `/app` — Overview desk with drag-and-drop PDF & CSV quick analyzer
  - `/app/cases` — Active tender and post-award review cases (Ethiopia `ETB` & Kenya `KES` samples)
  - `/app/cases/[caseId]` — Full case workspace (Upload & Pages, Requirements & Gate a, Compliance Matrix, Math & Price Chart, Search, Clarifications & Gate b, Report PDF Export & Gate c)
  - `/app/audit` — SHA-256 hash-chained audit log & tamper verification
  - `/app/integrations` — Live vs Sandbox vs Planned integration matrix
  - `/app/glossary` — Plain-language procurement glossary
  - `/docs` — Full documentation
  - `/embed/review` — Embeddable committee review panel

## Quickstart

```bash
bun install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Environment Variables (Optional)

Copy `.env.example` to `.env.local`. All core deterministic checks, PDF/CSV analysis, PDF export, and zero-key procurement search work without any API keys.

- `GEMINI_API_KEY` — Enables optional Gemini tender/bid reading (`/api/bidbox/ai`)
- `GROQ_API_KEY` — Enables optional Groq explainable-AI briefs (`/api/bidbox/groq`)
- `SEARXNG_URL` — Optional custom public SearXNG instance URL (falls back to open registries with no key required)
- `BIDBOX_API_URL` — Optional institutional backend URL (`/api/bidbox/backend`)
- `BIDBOX_SESSION_SECRET` — Session signing secret for production deployments

## Deploying to Vercel via GitHub

1. Push the updated repository to your connected GitHub branch.
2. In your Vercel project **Settings → General**, set **Root Directory** to `apps/web` and **Framework Preset** to `Next.js`.
3. Add any desired environment variables from `.env.example` in **Settings → Environment Variables**.
4. Trigger a deploy — Vercel will build and serve the BidBox Next.js application from `apps/web`.
