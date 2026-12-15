# VanaMitra — Trusted Rural Land & Crop Companion

> **Your Land. Your Decisions. Better Farming.**

VanaMitra is a multilingual, offline-tolerant, installable Progressive Web App (PWA) built for **Indian farmers, small landowners, and agro companies** on **Google Cloud Run, Firebase (Auth, Cloud Firestore, Cloud Storage), Express.js, React 19, Vite, and the `@google/genai` SDK**.

---

## 1. Problem Definition & Users Served

Rural agricultural stakeholders in India face three disconnected gaps:
1. **Fragmented, jargon-heavy advisory**: Farmers lack parcel-specific crop viability, deterministic cost-to-profit sensitivity (`P10 / P50 / P90` & rain-failure risk), honest soil separation (visual vs. 250m satellite vs. lab SHC), live mandi spreads (`₹/qtl` & `₹/kg`), and multilingual voice guidance.
2. **Privacy risk in land leasing**: Small landowners fear exposing exact survey numbers, GPS coordinates, and phone numbers publicly just to discover lease or contract-farming offers.
3. **High-friction B2B discovery & verification**: Genuine agro companies, FPOs, and processors need a fast way to discover permitted land (~3 km privacy radius), submit confidential offers, and publish transparent crop procurement rates without exposing unverified actors without clear risk disclosures.

VanaMitra solves this through **strictly separated role workspaces** across **8 Indian languages** (`kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`), voice-first navigation, and **G1 Data Honesty** badges (`LIVE`, `CACHED`, `SAMPLE`, `AI ESTIMATE`, `UNAVAILABLE`) on every number.

---

## 2. Core Features by Role

- **Farmer (`/farmer/*`)**:
  - **Parcel Management & Area Converter**: Acres, guntas (40/ac), and cents (100/ac) with private exact vault vs. ~3 km public rounding.
  - **3-Card Soil Intelligence**: Strictly separates `ai_visual` (photo observation—never invents NPK/pH), `regional_dataset` (ISRIC SoilGrids 250m), and `lab_shc` (Soil Health Card).
  - **Crop Viability & 3-Tab Ledger**: Two-way crop suitability across 32+ ICAR/CACP curated crops ([crops.2026.json](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/data/curated/crops.2026.json)), 12-stage cultivation guide with **Listen** audio, deterministic `P10 / P50 / P90` & break-even calculator, and offline IndexedDB farm diary.
  - **Live Weather, Mandi & Sentinel-2 NDVI**: Open-Meteo 48h/7d forecasts & alerts, Agmarknet (`data.gov.in`) + optional CEDA mandi prices, Copernicus Sentinel-2 L2A 10m NDVI (cloud masked), and auto-refreshed government schemes/MSP.
  - **Crop Leaf Inspection**: Visual check badged `AI ESTIMATE` with zero fabricated pesticide dosages and KVK helpline (`1800-180-1551`) escalation.
  - **Land Seeker**: Fit scoring on owner-permitted plots, caretaker toggle, Interest Cards, and Land Wanted posts.
- **Landowner (`/landowner/*`)**:
  - **5-Step "Put My Land on Offer" Wizard**: Guided listing setup with 1-tap `private` / `confidential` / `public` visibility toggle.
  - **Exact vs ~3 km Privacy Preview & Photo Vault**: Side-by-side preview plus up to 8 client-compressed (`<300 KB`) JPEG photos with EXIF/GPS stripped.
  - **Plain-Language Private Offers Inbox**: Compare offers, counter, shortlist, risk-gated contact reveal, bilingual agreement summaries, and freeze/dispute `.txt` evidence packs.
- **Agro Company (`/company/*`)**:
  - **Frictionless Access**: Immediate `registered` browsing and Private Offers (`"Not verified. Check before sharing details"`), with optional GSTIN/PAN/CIN automated check to upgrade to `system_checked`.
  - **AI Land Match, Procurement & Orders**: Natural-language land matching, gross `Price Spread` vs. Mandi modal rates, and produce order tracking.
- **Voice Copilot & Offline PWA**:
  - **4-Tier Automatic Fallback Ladder**: `Gemini Live` -> `Gemini / Groq PTT` (`whisper-large-v3-turbo` + `llama-3.3-70b-versatile`) -> `Browser SpeechRecognition + speechSynthesis` -> `Offline Deterministic Grid` (65 registered actions).
  - Per-utterance Unicode script & Romanized code-mix detection ([languageDetect.ts](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/src/voice/languageDetect.ts)).
- **System Owner Console (`/system`)**:
  - Restricted to `OWNER_EMAILS`: append-only `guardianDecisions`, scheduled job health, active Gemini model IDs, voice usage caps, AI kill-switch (`/api/governance/ai-kill-switch`), Owner Inbox with AI-drafted replies, and typed-confirmation emergency suspend/restore.

---

## 3. Architecture & Project Structure

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + `react-i18next` + Leaflet/OpenStreetMap + Recharts + `idb` + `vite-plugin-pwa`.
- **Backend (`server.ts`, `server/`)**: Express.js serving Vite in dev / `dist/` in production, startup Gemini model discovery (`ai.models.list()`), Firestore/L1 persistent quotas & Guardian logs (`sharedStore.ts`), Firebase Admin ID token verification, Gemini + Groq fallback services, and open-data proxies.
- **Database & Storage**: Cloud Firestore (`ai-studio-remixremixremixv-90ce178a-4734-45c4-bd80-41582dbe4c74`) and Firebase Storage protected by [firestore.rules](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/firestore.rules) and [storage.rules](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/storage.rules).

```text
├── server.ts                  # Express API + Vite/dist server + WebSocket Live proxy + 12h schemes refresh
├── server/
│   ├── config/aiModels.ts     # Runtime Gemini model discovery via ai.models.list()
│   ├── security.ts            # Helmet CSP, CORS, body limits, Zod schemas, filename sanitization
│   └── services/              # geminiService, groqVoiceFallback, externalConnectors, sharedStore, guardianStore
├── src/
│   ├── roles/                 # Isolated role shells & stores (farmer, landowner, company)
│   ├── system/                # System Owner console shell (/system)
│   ├── shared/                # RoleHeader, DataSourcesPanel, SwitchRoleModal, config/demoGuard, context/domain/ui
│   ├── components/            # Feature workspaces (auth, farmer, landowner, company, admin, ai, phase3, ui)
│   ├── domain/                # Deterministic calculators, validators, agronomyEngine, guardianEngine, seedData
│   ├── voice/                 # VoiceContext, actions.ts (65 actions), search.ts, languageDetect.ts
│   └── i18n/locales/          # 8 complete locales (kn, hi, te, en, ta, mr, bn, ml — 1,476 keys each)
├── data/
│   ├── manifest.json          # Verified open-license Kaggle dataset registry + SHA-256 checksums
│   └── curated/crops.2026.json# 32 curated Indian crops (ICAR / CACP 2025–26 MSP references)
├── scripts/
│   ├── check-i18n.mjs         # 8-locale key parity validator
│   ├── data/                  # fetch_kaggle.mjs & report_kaggle.mjs
│   └── ml/                    # train_crop_disease.py (reproducible MobileNetV2 pipeline)
├── tests/                     # rules.check.ts, voice.golden.ts (285 cases), voice.tts-roundtrip.ts, e2e/run.mjs
└── docs/                      # Architecture, API, Governance, Voice, Runbook, Reports & visual evidence
```

---

## 4. Local Setup & Verification Commands

### Prerequisites
- Node.js `v24+` (`npm`), Python `3.11+` (optional for ML script), Java `21+` (detected by `rules:test`).

### Quick Start
```bash
npm install
cp .env.example .env.local   # Fill GEMINI_API_KEY and optional connector keys
npm run dev                  # Local dev server on http://localhost:3000
```

### Production Build & Start
```bash
npm run build                # Outputs optimized code-split PWA bundle into dist/
npm run start                # Starts Express production server (tsx server.ts --prod)
```

### Production vs Development Separation (`IS_DEMO_ENABLED`)
- Demo shortcuts (`Try Demo`, `Explore Demo`, `?autostart=1`, and Step 3 Demo Sandbox) are gated by [demoGuard.ts](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/src/shared/config/demoGuard.ts): `import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === 'true'`.
- Production builds (`npm run build`) statically evaluate `import.meta.env.DEV` to `false`, stripping all demo UI and entry points from `dist/`.
- Local E2E suites explicitly pass `VITE_ENABLE_DEMO=true` only in dev mode, while `npm run offline:test` verifies zero demo controls exist in `dist/`.

### Automated Quality & Security Gates
```bash
npm run typecheck            # TypeScript strict check
npm run lint                 # TypeScript + ESLint
npm test                     # 31 unit tests (domain calculators, validators, Guardian, voice search)
npm run i18n:check           # 8-locale parity check (1,476 keys each)
npm run rules:test           # Firestore Dirty Dozen & Guardian rules + Storage rules check
npm run voice:golden         # 285-case multilingual Voice Copilot golden suite (8 langs x 3 roles)
npm run e2e:flows            # Playwright Flows 1-6 + 4 start paths
npm run e2e:overflow         # Playwright 320-1440px x 4 languages x 150% font scale audit
npm run e2e:a11y             # Playwright axe-core serious/critical accessibility audit
npm run e2e:buttons          # Playwright dead-click audit across all visible route buttons
npm run offline:test         # Production dist/ PWA manifest, SW & zero-demo verification
```

---

## 5. Threat Summary Table (Agentic Threat Modeling)

| Threat Zone | Identified Risk | Implemented Countermeasure |
| --- | --- | --- |
| **Input Surfaces** | Prompt injection via user questions, voice transcripts, or image metadata; malformed GSTIN/CIN/PAN; `undefined` payload crashes | Strict schema & regex/mod-36 checksum validation (`src/domain/validators.ts`), `sanitizePromptInput`, `sanitizeForDatabase` stripping `undefined` before DB calls, `<300 KB` client JPEG re-encoding |
| **Planning & Reasoning** | Hallucinated soil NPK/pH from photos; fabricated pesticide dosages; prompt override attempts | Strict system instructions & schema-enforced Gemini outputs (`server/services/geminiService.ts`), startup model discovery via `ai.models.list()` (`server/config/aiModels.ts`), truthfulness separation (`ai_visual` vs `regional_dataset` vs `lab_shc` vs `user_entered`) |
| **Tool Execution** | Privilege escalation on `/system` or verification endpoints; unauthenticated AI quota drain; offline replay of financial bids | Strict server-side Firebase ID token verification (`verifyFirebaseBearer`) on all AI/voice/write endpoints & WS upgrades; dev-only `IS_DEMO_ENABLED` guard; persistent Firestore rate limits & voice daily caps; client-side block against queuing bids offline |
| **Memory & State** | Cross-user parcel GPS leak; sealed bid leakage across competing companies; client-forged trust scores or company verification | Split `landParcels` (rounded ~3 km coordinates) vs owner-only `parcelPrivateDetails`; hardened `firestore.rules` restricting `landBids` to owner+bidder; immutable `dealEvents` & `guardianDecisions`; server-computed `trustSignals` |
| **Inter-System Communication** | API key leakage to browser; external connector outages crashing UI | All keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `DATA_GOV_IN_API_KEY`, `COPERNICUS_CLIENT_SECRET`) remain server-side in Express `/api/*` proxy routes with G1 data honesty badges |

---

## 6. Production Setup & Configuration Checklist

1. **Firebase Project & Blaze Plan (Phone Auth SMS)**
   - Ensure Firebase project `prefab-drive-cdrm3` is on **Blaze** for India SMS OTP quotas.
   - In Firebase Console → **Authentication → Sign-in method**: enable **Phone**, **Google**, and **Email/Password + Email Link**, and add your production Cloud Run domain to **Authorized domains**.
   - Enable SMS region policy for **India (+91)** and disable unrestricted global SMS regions.
2. **Firebase App Check**
   - Register a reCAPTCHA v3 site key in Google Cloud / Firebase App Check and set `VITE_RECAPTCHA_SITE_KEY` if App Check enforcement is enabled.
3. **Security Rules & Composite Indexes**
   ```bash
   firebase deploy --only firestore:rules,storage,firestore:indexes
   ```
4. **Environment Variables & Secret Manager (see [.env.example](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/.env.example))**
   - `GEMINI_API_KEY` (AI advisory, Soil/Leaf Vision, Translation, Bilingual Drafts, TTS, Voice Live/Turn, System Inbox).
   - `GROQ_API_KEY` (Optional free fast Voice STT/Chat & Soil Vision fallback from `console.groq.com`).
   - `APP_URL` (Public Cloud Run origin used for CORS / OIDC audience checks).
   - `OWNER_EMAILS` (Comma-separated verified Google emails granted `/system` access).
   - `DATA_GOV_IN_API_KEY` / `CEDA_API_KEY` / `COPERNICUS_CLIENT_ID` & `COPERNICUS_CLIENT_SECRET` (Open agri & satellite connectors).
   - `JOB_SECRET` / `EMAIL_SMTP_USER` & `EMAIL_SMTP_APP_PASSWORD` / `RESEND_API_KEY` / `DAILY_GEMINI_CALL_CAP`.
5. **Automated Governance (Guardian) & Scheduled Jobs (`/api/jobs/*`)**
   - See [GOVERNANCE.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/GOVERNANCE.md) for company trust tiers (`registered` → `system_checked`), multilingual moderation, dispute freezes, 30-day freshness on Schemes/MSP, and Google Cloud Scheduler jobs.

---

## 7. Google Cloud Run Deployment & Secret Manager Flow

### A. Firestore Security Rules Reference
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/interactions/{interactionId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```
*(Full multi-collection ruleset is stored and deployed in [firestore.rules](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/firestore.rules).)*

### B. Secret Manager Bindings & IAM
```bash
gcloud services enable run.googleapis.com secretmanager.googleapis.com firestore.googleapis.com cloudbuild.googleapis.com

gcloud secrets create GEMINI_API_KEY --replication-policy="automatic"
echo -n "YOUR_API_KEY" | gcloud secrets versions add GEMINI_API_KEY --data-file=-

gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

# Grant Cloud Run runtime service account Firestore persistence access
gcloud projects add-iam-policy-binding prefab-drive-cdrm3 \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/datastore.user"
```

### C. Deploy to Cloud Run
```bash
gcloud run deploy vanamitra-app \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 3 \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest"

# Optional verification label
gcloud run services update vanamitra-app \
  --update-labels=dev-tutorial=cloud-run-ai-challenge \
  --region=asia-south1
```

---

## 8. Functional Walkthrough & Acceptance Test Cases

| Test Case | User Flow / Process | Verification Steps & Expected Result |
| --- | --- | --- |
| **TC-01** | **Language & Role Onboarding** | Open `/`. Select language (`kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`), toggle Helper Mode if assisting a farmer, view 4 role cards with Listen audio, and verify via Phone OTP, Email Link, Email/Password, or Google Sign-In (`Try Demo` appears only in dev when `VITE_ENABLE_DEMO=true`). |
| **TC-02** | **Add Parcel & Area Converter** | In Farmer `My Farm` → `Add Land Parcel`, enter `40` `gunta`. Verify live conversion shows `1 acres`. Tap Leaflet map pin, save parcel. Verify exact survey number stays private while public coords round ~3 km. |
| **TC-03** | **Soil Intelligence Separation** | Open `Soil Intelligence`. Upload a soil photo (`<300 KB` compressed) or enter Soil Health Card values and tick confirmation. Verify `ai_visual`, `regional_dataset` (250 m), and `lab_shc` appear in distinct cards and photos never invent NPK/pH. |
| **TC-04** | **Two-Way Crop Viability & Redirection** | In `Crop Viability`, choose a `rainfed` parcel, select `Sugarcane`. Verify verdict shows `Not recommended for current parcel conditions` and suggests safer alternatives (`Ragi`, `Tur`, `Jowar`) + alternate land uses. |
| **TC-05** | **12-Stage Guide & Cost→Profit Visualiser** | Select any crop to inspect all 12 stages with `Listen` button. Open `Cost → Profit Visualiser`, edit inputs, toggle `What if rain fails?` and confirm yield drops 35% with updated break-even price/yield and `P10/P50/P90`. |
| **TC-06** | **Crop Disease Check & Escalation** | Open `Crop Disease Check`. Upload leaf photo; confirm possibilities-only output with zero pesticide dosages and Kisan Call Centre (`1800-180-1551`) guidance. Tap `Escalate to Expert` for automated triage & helpline routing. |
| **TC-07** | **Offline Diary & Expense Draft Queue** | In `Diary & Expenses`, enter `"spent 2000 on urea"` (or voice input). Offline mode queues safe drafts in IndexedDB and syncs on reconnect while disabling bids/payments. |
| **TC-08** | **Ask Mitra Voice & Confirmation** | Tap floating Mic or `Ask Mitra`. Toggle `Speak simpler`, type or speak a query, inspect grounded answer + sources/limitations, and test `Save to Farm Diary` confirmation dialog. |
| **TC-09** | **Land-Seeker Fit & Interest Cards** | Switch role to `Find Land`. Check fit scores on owner-permitted plots, toggle `Available as Caretaker`, send an Interest Card (including Group Application option), or publish a `Land Wanted` post. |
| **TC-10** | **Landowner Risk Warning, Audit & Disputes** | Switch role to `Landowner`. Use `Put my land on offer` 5-step wizard, toggle visibility, run `Remote Land Audit`, open `Private Offers` (confirm unverified bidder risk warning screen), freeze a deal into `Disputed` with downloadable `.txt` evidence pack, and send PII-masked translated chat. |
| **TC-11** | **Company Portal (Frictionless Access & Optional Badge)** | Switch role to `Agro Company`. Sign in and enter company name/contact to unlock browsing & Private Offers immediately. Optionally submit GSTIN `29AABCU9603R1ZJ` + PAN + state + `@gmail.com` email → upgrades badge to `Documents checked by system`. |
| **TC-12** | **Procurement Spread & Orders** | Compare company procurement rate vs Mandi modal price (labeled gross `Price Spread`, not profit). Place a Produce Order and confirm both-party manual bank/UPI payment receipt. |
| **TC-13** | **Sentinel-2 NDVI & FPO Collective** | Open `Satellite & FPO`. Inspect Sentinel-2 NDVI chart + crop-stage context (or `"Satellite data not available"` when unconfigured) and register an FPO group. |
| **TC-14** | **Guardian System Console (`/system`)** | Switch to `System Owner` (`Me → Open System Console`). Inspect append-only `guardianDecisions`, trust tier distributions, scheduled job runs, Owner Inbox, AI daily budget guard/kill-switch, and typed-confirmation emergency suspend/restore (`SUSPEND <id>`). |

---

## 9. Documentation Index

- **API & Architecture**: [API.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/API.md), [AUDIT.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/AUDIT.md), [FEATURE_MAP.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/FEATURE_MAP.md), [FLOW_AUDIT.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/FLOW_AUDIT.md)
- **Voice & Governance**: [VOICE.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/VOICE.md), [ACTION_CATALOGUE.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/ACTION_CATALOGUE.md), [GOVERNANCE.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/GOVERNANCE.md), [security_spec.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/security_spec.md)
- **Data, ML & Licenses**: [DATA_STATUS.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/DATA_STATUS.md), [KAGGLE_REPORT.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/KAGGLE_REPORT.md), [MODEL_CARD.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/MODEL_CARD.md), [LICENSES.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/LICENSES.md)
- **Operations & Execution**: [RUNBOOK.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/RUNBOOK.md), [DECISIONS.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/DECISIONS.md), [PROGRESS.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/PROGRESS.md), [FINAL_REPORT.md](file:///c:/Users/chall/Downloads/remix-remix-remix-vanamitra/docs/FINAL_REPORT.md)
