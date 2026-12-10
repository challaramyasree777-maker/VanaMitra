# VanaMitra Guardian — Automated Governance Architecture

VanaMitra operates with **automated Guardian governance** plus direct System Owner oversight (`/system`) with zero third-party human moderators or review queues. Company verification, marketplace moderation, dispute evidence packaging, agronomy knowledge checks, and scheduled data-health maintenance run server-side and persist to Firestore (`guardianDecisions`, `jobRuns`, `serverRuntimeQuotas`, `ownerInboxMessages`).

---

## 1. Core Principles
1. **Every automated decision is logged**: All rule and Gemini classifier outcomes write `{ reason, reasonCode, ruleId, inputSummary, modelId, reversible, timestamp }` to `guardianDecisions` (persisted via `server/services/sharedStore.ts`).
2. **Honesty invariant**: VanaMitra never claims `"verified by admin"`, `"verified by expert"`, or `"confirmed on GSTN/MCA"` unless an official verification API actually performed the check.
3. **Restrict rather than guess**: Unverified or suspicious items remain restricted (`registered` / `auto_hidden` / `disputed`) with a transparent `"Why?"` breakdown.
4. **System Owner Inbox**: Users needing help or clarification can message VanaMitra via `"Contact VanaMitra"`, routed directly to the System Owner Console (`/system`).

---

## 2. Trust Tiers & Permissions

### Company Tiers
- **`registered` (`Unverified · Documents not checked`)**: Instant onboarding with legal name and contact; can browse public/confidential land and submit offers while clearly displaying the unverified warning. Exact landowner contact/location stay locked until deal risk-acceptance.
- **`system_checked` (`System-checked · Not independently verified`)**: Optional GSTIN/PAN/CIN structural checks and Gemini document extraction checks completed; displays `"not independently verified"` to landowners.
- **`independently_verified`**: Reserved for real external registry API verification when configured.

### Crop Knowledge Tiers
- **`ai_draft` / `needs_review`**: Numeric cost/yield/revenue ranges are hidden from farmers; qualitative advice + *"ask your KVK"* is shown instead.
- **`auto_checked` (`Auto-checked with sources`)**: Grounded against official sources (ICAR, State Agricultural Universities, KVK, CACP) with source URLs and fetch date attached; every figure keeps an explicit `"indicative"` badge.

---

## 3. Automated Checks, Moderation & Disputes
- **Company Verification (`POST /api/companies/verify`)**: Deterministic checks for GSTIN Mod-36 checksum, embedded PAN (chars 3–12) vs entered PAN, GSTIN state code vs registered address state, CIN/LLPIN structural plausibility, corporate domain badge only (Gmail accepted with zero penalty), plus Gemini document image/text extraction check for unreadability or mismatches. Always displays the explicit disclaimer that automated checks do **not** confirm GSTN or MCA register existence.
- **Moderation & Reports (`/api/moderation/check`, `/api/moderation/report`)**: Combines deterministic rules and Gemini safety classification across all 8 languages (advance-fee scams, off-platform cash demands, abuse, automatic phone/email PII masking). Auto-hides at risk >= 0.7; **N=3 independent reports** suspend the listing or downgrade company trust tier.
- **Disputes (`/api/deals/:id/dispute`)**: Freezes the deal (`status: 'disputed'`, `frozen: true`), attaches an identical `DisputeEvidencePack` built from `dealEvents` with `.txt` download for both parties, and provides Local Revenue / Tehsildar & DLSA (`15100`) guidance.
- **Schemes, MSP & Expert Tickets**: Numeric values in schemes and MSP show only when paired with a verified official URL and `fetchedAt` under **30 days** old (otherwise portal link only).

---

## 4. Scheduled Jobs (`/api/jobs/*`) & System Console (`/system`)

All job endpoints require either a Google Cloud Scheduler OIDC bearer token OR `X-Job-Secret` matching `process.env.JOB_SECRET`:
- `POST /api/jobs/mandi-sync` — syncs Agmarknet (`data.gov.in`) market snapshots into Firestore.
- `POST /api/jobs/knowledge-check` — audits crop guides against ICAR/SAU/KVK sources.
- `POST /api/jobs/schemes-freshness` — checks scheme & CACP MSP fetch dates (`< 30 days`).
- `POST /api/jobs/data-health` — probes external connectors (Open-Meteo, SoilGrids, OSM Overpass, Agmarknet/`data.gov.in`, Copernicus Sentinel-2).
- `POST /api/jobs/owner-digest` — summarizes open Owner Inbox messages & quota/connector status for `/system`.

The System Owner console at `/system` (protected by Firebase ID token + `OWNER_EMAILS` with verified email) displays AI model discovery status (`ai.models.list()`), voice/rate-limit quota telemetry, connector health, Owner Inbox with Gemini summaries & 8-language draft replies, and typed-confirmation emergency override (`SUSPEND <id>` / `RESTORE <id>`).
