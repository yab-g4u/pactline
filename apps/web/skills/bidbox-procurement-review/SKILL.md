---
name: bidbox-procurement-review
description: Work with BidBox public procurement review endpoints, deterministic math checks, verbatim evidence guards, zero-key SearXNG procurement search, and SHA-256 audit logs.
compatibility: Node.js >=20.9, Next.js 16, React 19
---

# BidBox Public Procurement Review Skill

Use this skill when integrating with or extending BidBox, an AI assistant for public procurement review committees.

## Hard Governance Rules

- **Evidence or nothing**: Every finding must cite document, page number, and exact verbatim quote verified via `verifyQuoteOnPage`.
- **No AI arithmetic or date logic**: Line totals, `qty × unitPrice`, currency checks, expiry vs bid deadline, and Median/MAD outlier flags run purely in TypeScript (`src/lib/bidbox/math.ts`).
- **Locked criteria before evaluation**: Requirements are extracted strictly from the tender document and locked by a named officer at **Gate (a)**.
- **Strict 4 statuses**: `Met`, `Not met`, `Missing`, and `Unclear`.
- **Neutral non-award language**: Never rank bidders for award, name a winner, or use accusatory language. List bidders in submission order.

## Available API Endpoints

- `GET /api/health` — Service status, Sandbox mode, key availability, and rate-limit configuration.
- `POST /api/bidbox/ai` — Optional Gemini extraction proxy (`GEMINI_API_KEY`; returns HTTP `503` when unset).
- `GET/POST /api/bidbox/groq` — Optional procurement-scoped Explainable AI briefs (`GROQ_API_KEY`; rate limited at 20 req/min).
- `GET/POST /api/bidbox/search` — Zero-API-key procurement-scoped SearXNG search with open registry fallback (rate limited at 25 req/min).
- `GET/POST /api/bidbox/backend` — Optional institutional `BIDBOX_API_URL` proxy.
- `GET /api/auth/session` — Reviewer session lookup (`bidbox_session`).
