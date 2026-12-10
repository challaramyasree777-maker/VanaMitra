# VanaMitra Phase 0.1 Codebase Audit

Generated during Phase 0.1 full-repository read pass across `src/`, `server/`, `server.ts`, `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase-blueprint.json`, `tests/`, and `scripts/`.

---

## 1. What Exists & Works Today

### Frontend & Domain
- **React 19 + Vite + TypeScript + Tailwind CSS v4 SPA** with PWA manifest/Workbox (`vite-plugin-pwa`, `src/hooks/usePWA.ts`, `src/services/offlineStore.ts` IndexedDB queue).
- **Deterministic Agronomic & Financial Calculators** (`src/domain/calculators.ts`, `src/domain/agronomyEngine.ts`, `src/domain/marketplaceEngine.ts`, `src/domain/validators.ts`):
  - Area conversion (`acre`, `gunta`, `cent`, `hectare`), INR formatting, 12-category cost-yield-profit breakdown + rain-shock sensitivity, gross mandi-to-company price spread (explicitly not company profit), privacy coordinate rounding (`roundCoordinatesForPrivacy`), geohash encoding.
  - Two-way crop suitability scorer (`scoreCropSuitability`, `evaluateTwoWayFeasibility`) with 32 seeded Indian crops (`SEED_CROPS`) localized across all 8 languages (`kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`).
  - GSTIN Mod-36 checksum, CIN/LLPIN, PAN, Indian E.164 phone validators, prompt injection sanitizer.
- **Guardian Automated Governance Engine** (`src/domain/guardianEngine.ts`):
  - Deterministic company document/checksum/duplicate/OCR validation (`runDeterministicCompanyChecks`), multilingual scam & PII moderation (`moderateContentDeterministic`), N=3 independent report suspension/downgrade rules, dispute evidence pack builder (`buildDisputeEvidencePack`), crop display policy, 30-day scheme/MSP freshness helper, and automated expert ticket triage.
- **i18n Coverage**: All 8 locales (`en`, `kn`, `hi`, `te`, `ta`, `mr`, `bn`, `ml`) synced via `scripts/check-i18n.mjs`.
- **Leaflet Parcel Map** (`src/components/common/LeafletParcelMap.tsx`) using OpenStreetMap tiles and ~2–3 km privacy radius circles.

### Backend (`server.ts`, `server/*`)
- Express server mounting Vite middleware in dev and serving static `dist/` in prod on port 3000.
- External connectors (`server/services/externalConnectors.ts`) with real HTTP calls for Open-Meteo (forecast), ISRIC SoilGrids 250m, Overpass OSM nearby facilities, and `data.gov.in` Agmarknet mandi API (with static fallback when key missing or upstream times out).
- Gemini integration (`server/services/geminiService.ts`) using `@google/genai` for Ask Mitra, visual soil check, SHC OCR, crop disease visual possibilities, AI land match, bilingual agreement draft, translation, TTS, STT, moderation, and Live API ephemeral tokens.

---

## 2. Stubs to Remove (Phase 0.3)

| Feature | Files / Locations | Action |
| :--- | :--- | :--- |
| **WhatsApp / SMS / IVR channels** | `server.ts` (`/api/phase3/channels/status`), `src/components/phase3/Phase3Modules.tsx`, `src/services/apiClient.ts`, `server/services/guardianStore.ts`, `src/i18n/locales/*.json`, `.env.example` (`WHATSAPP_PROVIDER_TOKEN`, `SMS_PROVIDER_TOKEN`, `IVR_PROVIDER_TOKEN`) | Remove completely |
| **E-Sign Hook Stub** | `server.ts` (`/api/phase3/esign/initiate`), `src/components/landowner/LandownerWorkspace.tsx`, `src/services/apiClient.ts`, `src/domain/types.ts` (`eSignStatus`), `src/i18n/locales/*.json`, `.env.example` (`ESIGN_WEBHOOK_SECRET`) | Remove completely (keep offline stamped agreement confirmation) |
| **Payment Gateway Sandbox** | `server.ts` (`/api/phase3/payments/sandbox`), `src/components/company/CompanyPortal.tsx`, `src/services/apiClient.ts`, `src/i18n/locales/*.json`, `.env.example` (`PAYMENT_PROVIDER_*`), `firestore.rules` / `firebase-blueprint.json` (`paymentRecords` sandbox references) | Remove sandbox gateway hooks (keep manual two-sided payment confirmation on orders) |
| **Paid KYB Adapter Stub** | `src/domain/guardianEngine.ts` (`verifyBusiness`), `src/domain/guardian.test.ts`, `.env.example` (`KYB_PROVIDER_API_KEY`, `KYB_PROVIDER_BASE_URL`) | Remove completely |
| **IoT Sensor Ingest Stub** | `server.ts` (`/api/phase3/iot/ingest`, `/api/phase3/iot/readings`), `server/services/guardianStore.ts` (`inMemoryIotReadings`), `src/components/phase3/Phase3Modules.tsx`, `src/context/AppContext.tsx` (`iotReadings`, `refreshIotReadings`), `firestore.rules` (`sensorDevices`, `sensorReadings`), `firebase-blueprint.json`, `src/i18n/locales/*.json`, `.env.example` (`IOT_INGEST_HMAC_SECRET`) | Remove completely (keep Copernicus Sentinel-2 NDVI and manual farmer soil-feel check) |
| **Human-Review Queue & Dormant Human Governance Roles** | `src/components/admin/AdminConsole.tsx` (`humanReviewQueue`), `src/components/common/TransparencyAppealSheet.tsx` (`submitAppeal`), `src/context/AppContext.tsx`, `server.ts` (`/api/governance/appeal`, `/api/governance/human-review/decide`, `/api/jobs/stale-review`), `firestore.rules` (`humanReviewQueue`, `governanceRoles`, `verifier`, `agronomist`, `moderator`), `firebase-blueprint.json`, `src/domain/types.ts`, `src/domain/guardianEngine.ts`, `.env.example` (`HUMAN_REVIEW_ENABLED`, `ADMIN_BOOTSTRAP_ALLOWLIST`, `OWNER_PHONES`), `DEMO_USERS.demo_admin` | Remove completely; keep automated Guardian decisions + System Owner `/system` console (`OWNER_EMAILS` only) |

---

## 3. Security & Reliability Issues Found (Phase 0.2)

1. **`isDemo` / Arbitrary `uid` Bypass in `server.ts`**:
   - `resolveActorUid` accepts `req.body.isDemo === true` and arbitrary `req.body.uid` without checking a Firebase ID token.
   - Paid AI endpoints (`/api/ai/ask-mitra`, `/api/ai/soil-analyze`, `/api/ai/crop-health`, `/api/ai/translate`, `/api/ai/translate-batch`, `/api/ai/agreement-draft`, `/api/ai/tts`, `/api/ai/transcribe`, `/api/ai/match-land`, `/api/company/verify-check`, `/api/moderation/check`, `/api/expert-tickets/auto`) do **not** enforce verified Firebase authentication, letting unauthenticated callers or demo sessions burn `GEMINI_API_KEY` quota.
   - `/api/voice/live` WebSocket upgrade accepts an unverified `?uid=` query parameter instead of verifying a Firebase ID token.
2. **In-Memory Volatile State on Cloud Run**:
   - `aiRateLimiter`, `voiceDailyUsage`, `modeAuditLogs`, and `guardianStore` (`guardianDecisions`, `companies`, `strikes`, `reports`, `activeBidsByCompany`, `ownerRiskAcceptedBids`, `suspendedTargets`) are stored solely in Node.js process memory and are lost across Cloud Run cold starts / multiple instances.
3. **`JOB_SECRET`-Only Cron Auth**:
   - `/api/jobs/*` accepts static `X-Job-Secret` only; must also support Cloud Scheduler OIDC Bearer JWT verification (`AUDIENCE` = `APP_URL`, issuer `accounts.google.com`) with `JOB_SECRET` retained as fallback.
4. **Unverified Hardcoded Gemini Model IDs (Violates G5)**:
   - `server/config/aiModels.ts` and `src/config/aiModels.ts` hardcode unverified identifiers (`gemini-4-hydrogen`, `gemini-3.8-flash-lite-tts`, `gemini-3.5-transcribe`, `gemini-3.8-live`) instead of querying `ai.models.list()` at startup.
5. **Firebase Rules & Storage Rules Sync**:
   - `DRAFT_firestore.rules` vs `firestore.rules` include removed collections (`sensorDevices`, `sensorReadings`, `humanReviewQueue`, `governanceRoles`, `paymentRecords`).
   - Hardcoded owner emails in rules should stay restricted to `OWNER_EMAILS` (`email_verified == true`) and match `firebase-blueprint.json`.

---

## 4. Broken, Incomplete, or Mixed-Role Screens (Phases 1–6)

1. **Architecture / Directory Layout**: UI lives under flat `src/components/{farmer,landowner,company,admin}` rather than strictly isolated `src/roles/farmer`, `src/roles/landowner`, `src/roles/company`, `src/system`, and `src/shared`.
2. **Mixed Features / Navigation Drift**:
   - **Landowner**: Uses `/owner/*` routes instead of `/landowner/*`; bottom nav has 5 tabs (`Messages` separated) instead of 4 (`Home · My Land · Offers · Me`). Remote Audit shares `Phase3Modules` concept / satellite references with Farmer; needs strict separation with zero farming tools, ledger, or mandi board (only a small lease-rate benchmark card).
   - **Farmer**: Bottom nav currently `Home · My Farm · Find Land · Market · Me`; target nav is `Home · My Farm · Ledger · Land Offers · Me`, with a dedicated **3-tab Ledger** (`What should I grow?` | `My crop plan` [12-stage calendar + cost-to-profit + live mandi link] | `My books`), and Tools (`Soil`, `Weather`, `Mandi`, `Crop Disease`, `Satellite`, `Schemes`) cleanly reachable from Home & My Farm.
   - **Company**: Uses `/company/{overview,discover,deals,procurement,messages,verification}` instead of clean 5-tab `Home · Find Land · My Offers · Orders · Company Profile`, enforces a read-only verification lock + 3-bid cap instead of frictionless entry, and hides "Contact VanaMitra" owner inbox flow.
3. **Demo Isolation**:
   - "Try Demo" currently shares `AppContext` flows and can hit `/api/*` endpoints that consume Gemini quota. Must run inside an isolated client IndexedDB + deterministic `SAMPLE` sandbox with zero quota consumption.
4. **Weather / Mandi / Soil / Sentinel-2 Gaps**:
   - Weather lacks 48h hourly + 7d daily view, rain alerts, `"updated N minutes ago"`, and dynamic non-frozen fallback dates; home card showed stale/hardcoded seed values unless fetched.
   - Sentinel-2 NDVI (`fetchSentinelNdvi` in `externalConnectors.ts`) is an empty placeholder returning `{ available: false, reason: 'COPERNICUS_CREDENTIALS_MISSING' }` and `server.ts` defaults missing `parcelId` to `'parcel_byahatti_02'`.
   - Mandi snapshots lack Cloud Run scheduled sync to Firestore, `₹/qtl` vs `₹/kg` toggle, `%` delta, 30-day sparkline, MSP overlay, and nearest mandis list.
   - Soil cards need the explicit 3-card separation (`SoilGrids 250m` + district fallback vs `Photo` visual-only AI estimate vs `User SHC` lab entry) plus plain-language crop impact.
   - No `LIVE` / `CACHED` / `SAMPLE` / `AI ESTIMATE` / `Unavailable` status badges with source + `"as of"` dates on every numeric card (G1 violation).
5. **Voice Copilot Language Mismatch**:
   - `VoiceContext` locks transcription/TTS to `user.preferredLanguage` rather than detecting the actual spoken/typed utterance language (including code-mixed Kannada/Hindi/Telugu-English) and replying + synthesizing TTS in that same utterance language. `actions.ts` has legacy routes (`/owner/*`, `admin.*`, `phase3.*`, `market`) and lacks 10 golden utterances × 8 languages × 3 roles coverage.
6. **Landowner Listing & Photo Gallery Gaps**:
   - Missing 5-step "Put my land on offer" wizard, 1-tap Private/Public toggle, side-by-side Exact vs ~3 km map preview, and 8-photo `<300 KB` EXIF-stripped parcel gallery + Storage rules.
7. **Crop Disease ML Pipeline**:
   - Missing Kaggle dataset documentation, runnable training/export scripts (`scripts/data/*`, `scripts/ml/*`), held-out benchmark pipeline, and `docs/MODEL_CARD.md`.
8. **Owner Inbox**:
   - Missing Company "Contact VanaMitra" → `/system` Inbox with AI summary, translated draft reply, Send/Edit/Dismiss email integration, and daily digest.

---

## 5. Complete Route & Endpoint Auth Table

### Frontend Routes (`src/domain/routing.ts`, `src/App.tsx`)

| Route | Role / Access | Auth Required? | Notes / Redirects |
| :--- | :--- | :--- | :--- |
| `/` | Pre-auth Onboarding / Demo entry | No (shows Onboarding when signed out) | Signed-in users auto-route to active role home |
| `/farmer/home` | `farmer` | Yes (or isolated Demo sandbox) | Landed dashboard or Landless "Find land" home |
| `/farmer/farm` | `farmer` | Yes (or isolated Demo sandbox) | Parcels + tools (`?tool=soil|crops|health|schemes|phase3`) |
| `/farmer/ledger` | `farmer` | Yes (or isolated Demo sandbox) | 3-tab Ledger (`?tab=grow|plan|books`) |
| `/farmer/offers` | `farmer` | Yes (or isolated Demo sandbox) | Browse land offers, Caretaker toggle, Land Wanted |
| `/farmer/me` | `farmer` | Yes (or isolated Demo sandbox) | Profile, PIN, DPDP export/delete, Data & Sources |
| `/farmer/market`, `/farmer/find-land`, `/farmer/land-offers`, `/farmer/tools` | `farmer` | Yes | Canonical aliases normalizing into `/farmer/ledger`, `/farmer/offers`, `/farmer/farm` |
| `/landowner/home` | `landowner` | Yes (or isolated Demo sandbox) | Minimal summary + local comparable lease benchmark |
| `/landowner/land` | `landowner` | Yes (or isolated Demo sandbox) | 5-step offer wizard, visibility toggle, ~3 km preview, photo gallery |
| `/landowner/offers` | `landowner` | Yes (or isolated Demo sandbox) | Private Offers inbox, compare table, deal flow, dispute freeze |
| `/landowner/me` | `landowner` | Yes (or isolated Demo sandbox) | Profile, PIN, DPDP, switch role |
| `/owner/*` | `landowner` | Yes | Legacy prefix auto-normalized to `/landowner/*` |
| `/company/home` | `company` | Yes (or isolated Demo sandbox) | Company overview & optional document check status |
| `/company/find-land` | `company` | Yes (or isolated Demo sandbox) | Browse permitted parcels (~3 km masked), deterministic match |
| `/company/offers` | `company` | Yes (or isolated Demo sandbox) | Confidential offers & partnership deals |
| `/company/orders` | `company` | Yes (or isolated Demo sandbox) | Procurement rates, open requests, produce orders |
| `/company/profile` | `company` | Yes (or isolated Demo sandbox) | Profile, optional KYB badge checks, Contact VanaMitra |
| `/system` (alias `/admin`) | System Owner (`OWNER_EMAILS`) | Yes (`emailVerified` + `OWNER_EMAILS` or `owner` claim) | Hidden from non-owners; returns guard screen |

### Backend Express API Routes (`server.ts`)

| Method & Path | Purpose | Auth Required? | Body Limit & Validation |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Runtime health check | Public (non-sensitive) | N/A |
| `GET /api/data/sources` | Public connector & model status summary | Public | N/A |
| `GET /api/data/mandi-prices` | Agmarknet (`data.gov.in`) / CACHED / SAMPLE mandi prices | Public (server-cached) | Query params |
| `GET /api/data/weather` | Open-Meteo 48h & 7-day forecast | Public (server-cached) | Query params |
| `GET /api/data/soilgrids` | ISRIC SoilGrids 250 m estimate | Public (server-cached) | Query params |
| `GET /api/data/facilities` | OSM Overpass nearby markets/roads | Public | Query params |
| `GET /api/phase3/sentinel-ndvi` | Copernicus Sentinel-2 L2A SCL-masked NDVI | **Firebase Bearer** + rate limit | Query params (`parcelId` required) |
| `POST /api/auth/resolve-session` | Resolve UID, verified email, and `isOwner` | **Firebase Bearer** | 512 KB |
| `POST /api/modes/add` | Add role (`farmer` / `landowner` / `company`) + audit log | **Firebase Bearer** | 512 KB, Zod `addMode` |
| `GET /api/modes/audit` | Read mode audit entries | **Firebase Bearer** | N/A |
| `POST /api/ai/ask-mitra` | Grounded agronomy Q&A | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `askMitra` |
| `POST /api/ai/soil-analyze` | Visual soil photo / SHC OCR | **Firebase Bearer** + rate limit + budget guard | 6 MB, Zod `soilAnalyze` |
| `POST /api/ai/crop-health` | Visual leaf possibilities (no doses) | **Firebase Bearer** + rate limit + budget guard | 6 MB, Zod `cropHealth` |
| `POST /api/ai/translate` | Agricultural translation | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `translate` |
| `POST /api/ai/translate-batch` | Batch UI/card translation | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `translateBatch` |
| `POST /api/ai/agreement-draft` | Bilingual lease/contract draft | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `agreementDraft` |
| `POST /api/ai/tts` | Gemini TTS synthesis | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `tts` |
| `POST /api/ai/transcribe` | Gemini STT transcription | **Firebase Bearer** + rate limit + budget guard | 6 MB, Zod `transcribe` |
| `POST /api/voice/token` | Ephemeral Gemini Live API token | **Firebase Bearer** + daily cap + budget guard | 512 KB, Zod `voiceToken` |
| `POST /api/voice/turn` | PTT audio/text voice turn with tool calling | **Firebase Bearer** + daily cap + budget guard | 6 MB, Zod `voiceTurn` |
| `WS /api/voice/live` | Bidirectional Voice Live relay | **Firebase Bearer** (`?token=` or header) + daily cap | WS JSON frames |
| `POST /api/ai/match-land` | Deterministic parcel matching | **Firebase Bearer** | 512 KB, Zod `matchLand` |
| `POST /api/company/verify-check` | Deterministic + optional doc consistency check | **Firebase Bearer** + budget guard (if doc) | 6 MB, Zod `companyVerify` |
| `POST /api/company/verify-submit` | Submit optional company documents for badge | **Firebase Bearer** + budget guard (if doc) | 6 MB, Zod `companyVerify` |
| `POST /api/bids/submit` | Submit confidential offer + Guardian audit log | **Firebase Bearer** + rate limit | 512 KB, Zod `bidSubmit` |
| `POST /api/deals/accept-risk` | Landowner explicit risk acknowledgement | **Firebase Bearer** | 512 KB, Zod `acceptRisk` |
| `POST /api/deals/:dealId/dispute` | Freeze deal + generate identical evidence pack | **Firebase Bearer** | 512 KB, Zod `disputeDeal` |
| `POST /api/moderation/check` | Multilingual scam/PII moderation | **Firebase Bearer** | 512 KB, Zod `moderationCheck` |
| `POST /api/reports/submit` | Independent report counter (N=3 auto-hide/downgrade) | **Firebase Bearer** | 512 KB, Zod `reportSubmit` |
| `GET /api/governance/why/:targetType/:targetId` | Read Guardian decision explanation | **Firebase Bearer** | N/A |
| `POST /api/expert-tickets/auto` | Grounded agronomy triage + KVK escalation | **Firebase Bearer** + rate limit + budget guard | 512 KB, Zod `expertTicketAuto` |
| `POST /api/owner-inbox` | Company "Contact VanaMitra" enquiry | **Firebase Bearer** + rate limit | 512 KB, Zod `ownerInboxPost` |
| `GET /api/owner-inbox/mine` | Sender's own inbox threads | **Firebase Bearer** | N/A |
| `GET /api/owner-inbox` | Owner Inbox list | **Firebase Bearer + `isOwner`** | N/A |
| `POST /api/owner-inbox/:id/reply` | Reply (+ optional email) | **Firebase Bearer + `isOwner`** | 512 KB, Zod `ownerInboxReply` |
| `POST /api/owner-inbox/:id/dismiss` | Dismiss inbox item | **Firebase Bearer + `isOwner`** | 512 KB |
| `GET /api/governance/summary` | System Console telemetry & Guardian logs | **Firebase Bearer + `isOwner`** | N/A |
| `POST /api/governance/ai-kill-switch` | Pause/resume Gemini endpoints & set daily cap | **Firebase Bearer + `isOwner`** | 512 KB, Zod `aiKillSwitch` |
| `POST /api/governance/emergency` | Typed-confirmation suspend/restore | **Firebase Bearer + `isOwner`** | 512 KB, Zod `governanceEmergency` |
| `POST /api/trust/compute` | Server-side TrustSignal computation | **Firebase Bearer** | 512 KB, Zod `trustCompute` |
| `POST /api/jobs/*` | Scheduled mandi/knowledge/schemes/health/digest jobs | **Cloud Scheduler OIDC or `X-Job-Secret`** | 512 KB |

---

## 6. Phase 1 Relocations & Role Isolation Changes
- **State Split**: `src/context/AppContext.tsx` (3,416 lines) split into `src/shared/context/AppContextTypes.ts`, `src/shared/context/AuthSessionContext.tsx`, `src/shared/context/MarketplaceSharedContext.tsx`, `src/roles/farmer/FarmerStore.tsx`, `src/roles/landowner/LandownerStore.tsx`, `src/roles/company/CompanyStore.tsx`, with `src/context/AppContext.tsx` as a slim ~180-line composer.
- **Shared Barrel Modules**: `src/shared/domain/index.ts`, `src/shared/services/index.ts`, `src/shared/ui/index.ts`.
- **Landowner Isolation**: Removed `Phase3Modules` (Satellite NDVI & FPO Collective) from `src/components/landowner/LandownerWorkspace.tsx`; replaced hardcoded SAMPLE lease benchmark with an in-app comparable-offers calculator showing `"Not enough data yet"` when `< 5` offers exist.
- **G1 Guard (d) Enforcement**: Restricted the connector-degraded notice in `src/shared/RoleHeader.tsx` to `user.isOwner || user.isAdmin` only.

