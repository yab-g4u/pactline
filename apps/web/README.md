# BidBox Web Application (`apps/web`)

Full-stack Next.js 16 application for public procurement review teams. BidBox prepares cited review files for human evaluation committees—never awarding contracts, never ranking bidders for award, and never performing AI arithmetic or date comparisons.

## Key Features
- **PDF & CSV Upload + Instant Analysis**: Multi-file upload with automatic PII redaction, deterministic tender clause extraction, line-item arithmetic checks, and Median/MAD outlier detection.
- **Evidence-Backed Compliance Matrix**: Four statuses only (`Met`, `Not met`, `Missing`, `Unclear`) with verbatim page quotes checked in code.
- **Three Named-Person Gates & SHA-256 Audit Log**: Gate (a) lock requirements, Gate (b) approve clarifications, Gate (c) finalise report, and tamper-evident audit chain verification.
- **Recharts Price Distribution & PDF Export**: Outlier visualization and structured multi-section PDF 1.4 committee reports.
- **Zero-Key Procurement Search**: Scoped SearXNG search with open procurement & medicine registry fallbacks (World Bank, OpenFDA, Wikipedia) requiring no API key.
- **Optional Server AI**: Gemini (`GEMINI_API_KEY`) and Groq (`GROQ_API_KEY`) proxies with rate limiting and strict procurement policy filters.

## Quickstart
```bash
# From repository root
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Vercel Deployment
1. Push this repository to GitHub.
2. In Vercel Project Settings, set **Root Directory** to `apps/web` (or run `npm run build --workspace=apps/web` from root with Output Directory `apps/web/.next`).
3. Configure any optional server environment variables:
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY`
   - `SEARXNG_URL` (optional custom public SearXNG instance)
   - `BIDBOX_API_URL` (optional institutional backend)
   - `BIDBOX_SESSION_SECRET`
