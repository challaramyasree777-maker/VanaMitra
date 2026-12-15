# VanaMitra Backend API Reference

All endpoints are served by Express in [server.ts](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/server.ts) with `helmet` CSP headers, restricted CORS (`APP_URL`), route-aware JSON body limits (`512kb` default, `6mb` media routes), and Zod request validation ([server/security.ts](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/server/security.ts)).

## Authentication Tiers
- **Public**: No bearer token required (health checks, open agricultural data proxies, schemes feed).
- **`verifyFirebaseBearer`**: Requires `Authorization: Bearer <Firebase ID Token>`.
- **Owner-only (`verifyFirebaseBearer` + `OWNER_EMAILS`)**: Restricted to verified System Owner emails.
- **Scheduler (`requireScheduledJobAuth`)**: Requires `x-job-secret: <JOB_SECRET>` or verified Cloud Scheduler OIDC token.

---

## 1. Health, Auth & Modes
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server liveness, shared store backend (`firestore` / `memory_fallback`), AI model readiness |
| `POST` | `/api/auth/resolve-session` | Bearer | Resolves authenticated user role/mode state |
| `POST` | `/api/modes/add` | Bearer | Adds a role (`farmer`, `landowner`, `company`) to the signed-in account with audit log |
| `GET` | `/api/modes/audit` | Bearer | Lists mode-switch audit entries for the signed-in user |

## 2. Open Agricultural & Satellite Data Proxies
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/data/sources` | Public | Returns live/fallback health status of external connectors |
| `GET` | `/api/data/mandi-prices` | Public | Agmarknet (`data.gov.in`) + optional CEDA monthly baselines (`LIVE -> CACHED -> SAMPLE`) |
| `GET` | `/api/data/weather` | Public | Open-Meteo 48h hourly & 7d daily parcel forecast + alerts (`LIVE -> CACHED -> UNAVAILABLE`) |
| `GET` | `/api/data/soilgrids` | Public | ISRIC SoilGrids v2.0 250m regional soil properties (`LIVE -> CACHED -> UNAVAILABLE`) |
| `GET` | `/api/data/facilities` | Public | OpenStreetMap Overpass nearby mandis, KVKs, and soil labs |
| `GET` | `/api/schemes` | Public | Returns current schemes, MSP table, and `checkedAt` timestamp |
| `GET` | `/api/phase3/sentinel-ndvi` | Bearer | Copernicus Sentinel-2 L2A 10m NDVI + SCL cloud mask (`LIVE -> CACHED -> UNAVAILABLE`) |

## 3. AI Advisory, Vision, Translation & Voice Copilot
All AI endpoints enforce `requireGeminiBudget` (daily budget cap + `/system` AI kill-switch) and per-user rate limits.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/ai/ask-mitra` | Bearer | Grounded multilingual agronomy Q&A with sources & KVK escalation |
| `POST` | `/api/ai/soil-analyze` | Bearer | Soil photo / SHC extraction (Gemini Vision with Groq Vision fallback) |
| `POST` | `/api/ai/crop-health` | Bearer | Leaf disease visual inspection (`AI ESTIMATE`, zero dosage invention, KVK fallback) |
| `POST` | `/api/ai/translate` | Bearer | Agricultural text translation across 8 locales |
| `POST` | `/api/ai/translate-batch` | Bearer | Batch UI/message translation |
| `POST` | `/api/ai/agreement-draft` | Bearer | Bilingual lease/contract draft summary with state-law disclaimer |
| `POST` | `/api/ai/tts` | Bearer | Server TTS synthesis (falls back cleanly to browser `speechSynthesis`) |
| `POST` | `/api/ai/transcribe` | Bearer | Audio transcription (Gemini STT with Groq `whisper-large-v3-turbo` fallback) |
| `POST` | `/api/voice/token` | Bearer | Mints short-lived Gemini Live ephemeral token |
| `POST` | `/api/voice/turn` | Bearer | Push-to-talk / typed Voice Copilot turn (Gemini with Groq `llama-3.3-70b-versatile` fallback) |
| `WS` | `/api/voice/live` | Bearer | Authenticated WebSocket proxy for Gemini Live bidirectional audio |
| `POST` | `/api/ai/match-land` | Bearer | Matches company land requirements against permitted ~3 km parcels |

## 4. Marketplace, Company Verification & Guardian Governance
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/company/verify-check` | Bearer | Validates GSTIN/PAN/CIN checksums & state codes |
| `POST` | `/api/company/verify-submit` | Bearer | Automated company document extraction & `registered` -> `system_checked` upgrade |
| `POST` | `/api/bids/submit` | Bearer | Validates & submits confidential Private Offer on a permitted parcel |
| `POST` | `/api/deals/accept-risk` | Bearer | Records owner risk acceptance before contact/agreement reveal |
| `POST` | `/api/deals/:dealId/dispute` | Bearer | Freezes deal and generates dispute evidence pack |
| `POST` | `/api/moderation/check` | Bearer | Multilingual scam/abuse/PII moderation check |
| `POST` | `/api/reports/submit` | Bearer | Records user report (`N=3` independent reports suspend listing only) |
| `GET` | `/api/governance/why/:targetType/:targetId` | Bearer | Returns append-only Guardian decision explanation ("Why?") |
| `POST` | `/api/expert-tickets/auto` | Bearer | Automated ticket triage & KVK helpline escalation |
| `POST` | `/api/trust/compute` | Bearer | Recomputes server-side `trustSignals` |

## 5. System Owner Console (`/system`) & Scheduled Jobs
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/owner-inbox` | Bearer | Submits company/user inquiry to Owner Inbox |
| `GET` | `/api/owner-inbox/mine` | Bearer | Lists inquiries submitted by the signed-in user |
| `GET` | `/api/owner-inbox` | Owner-only | Lists all Owner Inbox items with AI summary & draft reply |
| `POST` | `/api/owner-inbox/:id/reply` | Owner-only | Sends reply via Gmail SMTP (`nodemailer`) or Resend |
| `POST` | `/api/owner-inbox/:id/dismiss` | Owner-only | Marks Owner Inbox item dismissed |
| `GET` | `/api/governance/summary` | Owner-only | Returns job runs, AI model IDs, voice usage, and budget telemetry |
| `POST` | `/api/governance/ai-kill-switch` | Owner-only | Enables/disables Gemini AI calls globally |
| `POST` | `/api/governance/emergency` | Owner-only | Emergency suspend/restore with typed confirmation |
| `POST` | `/api/jobs/mandi-sync` | Scheduler | Syncs Agmarknet mandi snapshots |
| `POST` | `/api/jobs/knowledge-check` | Scheduler | Runs search-grounded verification on crop guides |
| `POST` | `/api/jobs/schemes-freshness` | Scheduler | Audits 30-day freshness on government schemes & MSP |
| `POST` | `/api/jobs/data-health` | Scheduler | Probes external agricultural connectors |
| `POST` | `/api/jobs/owner-digest` | Scheduler | Sends daily Owner Inbox digest when unread > 0 |

