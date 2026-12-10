# VanaMitra — Trusted Rural Land & Crop Companion

> **Your Land. Your Decisions. Better Farming.**

VanaMitra is a multilingual, offline-tolerant, installable Progressive Web App (PWA) built on **Google Cloud Run, Firebase (Auth, Cloud Firestore, Cloud Storage), Express.js, React 19, Vite, and the `@google/genai` SDK**.

---

## 1. Threat Summary Table (Agentic Threat Modeling)

| Threat Zone | Identified Risk | Implemented Countermeasure |
| --- | --- | --- |
| **Input Surfaces** | Prompt injection via user questions, voice transcripts, or image metadata; malformed GSTIN/CIN/PAN; `undefined` payload crashes | Strict schema & regex/mod-36 checksum validation (`src/domain/validators.ts`), `sanitizePromptInput`, `sanitizeForDatabase` stripping `undefined` before DB calls, `<300 KB` client JPEG re-encoding |
| **Planning & Reasoning** | Hallucinated soil NPK/pH from photos; fabricated pesticide dosages; prompt override attempts | Strict system instructions & schema-enforced Gemini outputs (`server/services/geminiService.ts`), startup model discovery via `ai.models.list()` (`server/config/aiModels.ts`), truthfulness separation (`ai_visual` vs `regional_dataset` vs `lab_shc` vs `user_entered`) |
| **Tool Execution** | Privilege escalation on `/system` or verification endpoints; unauthenticated AI quota drain; offline replay of financial bids | Strict server-side Firebase ID token verification (`verifyFirebaseBearer`) on all AI/voice/write endpoints & WS upgrades; isolated IndexedDB Demo sandbox; persistent Firestore rate limits & voice daily caps; client-side block against queuing bids offline |
| **Memory & State** | Cross-user parcel GPS leak; sealed bid leakage across competing companies; client-forged trust scores or company verification | Split `landParcels` (rounded ~3 km coordinates) vs owner-only `parcelPrivateDetails`; hardened `firestore.rules` restricting `landBids` to owner+bidder; immutable `dealEvents` & `guardianDecisions`; server-computed `trustSignals` |
| **Inter-System Communication** | API key leakage to browser; external connector outages crashing UI | All keys (`GEMINI_API_KEY`, `DATA_GOV_IN_API_KEY`, `COPERNICUS_CLIENT_SECRET`) remain server-side in Express `/api/*` proxy routes with `LIVE → CACHED → SAMPLE` G1 data honesty badges |

---

## 2. Architecture Overview

- **Frontend (`/src`)**: React 19 + TypeScript + Tailwind CSS v4 + `react-i18next` (8 Indian languages: `kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`) + Leaflet/OpenStreetMap + Recharts + IndexedDB offline snapshot & demo sandbox (`idb`) + `vite-plugin-pwa`. Separate role shells under `src/roles/farmer`, `src/roles/landowner`, `src/roles/company`, and `src/system`.
- **Backend (`/server.ts`, `/server/*`)**: Express.js serving Vite in dev / `dist/` in production, startup Gemini model discovery (`ai.models.list()`), Firestore-backed persistent quotas & Guardian logs (`sharedStore.ts`), Firebase Admin ID token verification, Gemini API multimodal/TTS/Live routes, and external open-data proxies (Open-Meteo, ISRIC SoilGrids, OSM Overpass, Agmarknet/`data.gov.in`, Copernicus Sentinel-2).
- **Database & Storage**: Cloud Firestore (`ai-studio-remixremixremixv-90ce178a-4734-45c4-bd80-41582dbe4c74`) and Firebase Storage protected by hardened `firestore.rules` and `storage.rules`.

---

## 3. Production Setup & Configuration Checklist

Complete these items before public production launch:

1. **Firebase Project & Blaze Plan (Phone Auth SMS)**
   - Ensure the Firebase project (`prefab-drive-cdrm3`) is on the **Blaze** plan for India SMS OTP quotas.
   - In Firebase Console → **Authentication → Sign-in method**: enable **Phone**, **Google**, and **Email/Password + Email Link**, and add your production Cloud Run domain to **Authorized domains**.
   - Enable SMS region policy for **India (+91)** and disable unrestricted global SMS regions.
2. **Firebase App Check**
   - Register a reCAPTCHA v3 site key in Google Cloud / Firebase App Check and set `VITE_RECAPTCHA_SITE_KEY` in build env if App Check enforcement is enabled.
3. **Security Rules & Composite Indexes**
   - Deploy rules and indexes:
     ```bash
     firebase deploy --only firestore:rules,storage,firestore:indexes
     ```
4. **Secret Manager & Environment Variables (see `.env.example`)**
   - `GEMINI_API_KEY` (Required for Ask Mitra, Vision Soil/Leaf checks, Translation, Bilingual Agreement Drafts, TTS, Voice Copilot, and System Owner Inbox summaries/drafts).
   - `APP_URL` (Public Cloud Run origin used for CORS / OIDC audience checks).
   - `OWNER_EMAILS` (Comma-separated verified Google emails granted System Owner `/system` access).
   - `DATA_GOV_IN_API_KEY` (Optional — enables live Agmarknet mandi prices; falls back to cached/labelled `SAMPLE` data).
   - `CEDA_API_KEY` (Optional — enables long-term monthly mandi seasonality and volatility charts).
   - `COPERNICUS_CLIENT_ID` & `COPERNICUS_CLIENT_SECRET` (Optional — enables live Sentinel-2 L2A NDVI checks).
   - `JOB_SECRET` (Optional if Google Cloud Scheduler OIDC bearer verification is configured on `/api/jobs/*`).
   - `EMAIL_SMTP_USER` & `EMAIL_SMTP_APP_PASSWORD` (Optional — Gmail App Password SMTP for `/system` Inbox replies and daily digests; `RESEND_API_KEY` supported as alternative).
   - `DAILY_GEMINI_CALL_CAP` (Optional — daily Gemini budget guard threshold, defaults to `1500`).
5. **Automated Governance (Guardian) & Scheduled Jobs (`/api/jobs/*`)**
   - See `docs/GOVERNANCE.md` for details on company trust tiers (`registered` → `system_checked`), multilingual moderation, dispute freezes, 30-day freshness on Schemes/MSP, and **Google Cloud Scheduler** jobs (`POST /api/jobs/mandi-sync`, `/knowledge-check`, `/schemes-freshness`, `/data-health`, `/owner-digest`).
   - All lease/contract summaries display the state-law warning banner; VanaMitra is a discovery and workflow tool, not legal counsel.

---

## 4. Google Cloud Run Deployment & Secret Manager Flow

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
*(Full multi-collection ruleset is stored and deployed in `/firestore.rules`.)*

### B. Secret Manager Bindings

```bash
# Enable required Google Cloud APIs
gcloud services enable run.googleapis.com secretmanager.googleapis.com firestore.googleapis.com

# Create and populate GEMINI_API_KEY secret
gcloud secrets create GEMINI_API_KEY --replication-policy="automatic"
echo -n "YOUR_API_KEY" | gcloud secrets versions add GEMINI_API_KEY --data-file=-

# Grant the Cloud Run runtime service account access to read the secret
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### C. Deploy to Cloud Run & Apply Campaign Verification Label

```bash
gcloud run deploy vanamitra \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest"

# Required verification label
gcloud run services update vanamitra \
  --update-labels=dev-tutorial=cloud-run-ai-challenge \
  --region=asia-south1
```

---

## 5. Functional Walkthrough & Acceptance Test Cases

Run the automated domain, Guardian, i18n parity, and security rules suites anytime:
```bash
npm test && npm run i18n:check && npx tsx --test firestore.rules.test.ts
```

| Test Case | User Flow / Process | Verification Steps & Expected Result |
| --- | --- | --- |
| **TC-01** | **Language & Role Onboarding** | Open `/`. Select language (`kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`), toggle Helper Mode if assisting a farmer, view 4 role cards with Listen audio, verify Phone OTP or Google Sign-In, or click `Try Demo`. |
| **TC-02** | **Add Parcel & Area Converter** | In Farmer `My Farm` → `Add Land Parcel`, enter `40` `gunta`. Verify live conversion shows `1 acres`. Tap Leaflet map pin, save parcel. Verify exact survey number stays private while public coords round ~3 km. |
| **TC-03** | **Soil Intelligence Separation** | Open `Soil Intelligence`. Upload a soil photo (`<300 KB` compressed) or enter Soil Health Card values and tick confirmation. Verify `ai_visual`, `regional_dataset` (250 m), and `lab_shc` appear in distinct cards and photos never invent NPK/pH. |
| **TC-04** | **Two-Way Crop Viability & Redirection** | In `Crop Viability`, choose a `rainfed` parcel, select `Sugarcane`. Verify verdict shows `Not recommended for current parcel conditions` and suggests safer alternatives (`Ragi`, `Tur`, `Jowar`) + alternate land uses. |
| **TC-05** | **12-Stage Guide & Cost→Profit Visualiser** | Select any crop to inspect all 12 stages with `Listen` button. Open `Cost → Profit Visualiser`, edit inputs, toggle `What if rain fails?` and confirm yield drops 35% with updated break-even price/yield. |
| **TC-06** | **Crop Disease Check & Escalation** | Open `Crop Disease Check`. Upload leaf photo; confirm possibilities-only output with zero pesticide dosages and Kisan Call Centre (`1800-180-1551`) guidance. Tap `Escalate to Expert` for automated triage & helpline routing. |
| **TC-07** | **Offline Diary & Expense Draft Queue** | In `Diary & Expenses`, enter `"spent 2000 on urea"` (or voice input). Offline mode queues safe drafts in IndexedDB and syncs on reconnect while disabling bids/payments. |
| **TC-08** | **Ask Mitra Voice & Confirmation** | Tap floating Mic or `Ask Mitra`. Toggle `Speak simpler`, type or speak a query, inspect grounded answer + sources/limitations, and test `Save to Farm Diary` confirmation dialog. |
| **TC-09** | **Land-Seeker Fit & Interest Cards** | Switch role to `Find Land`. Check fit scores on owner-permitted plots, toggle `Available as Caretaker`, send an Interest Card (including Group Application option), or publish a `Land Wanted` post. |
| **TC-10** | **Landowner Risk Warning, Audit & Disputes** | Switch role to `Landowner`. Toggle visibility, run `Remote Land Audit`, open `Silent Bids` (confirm unverified bidder risk warning screen), freeze a deal into `Disputed` with downloadable `.txt` evidence pack, and send PII-masked translated chat. |
| **TC-11** | **Company Portal (Frictionless Access & Optional Badge)** | Switch role to `Agro Company`. Sign in and enter company name/contact to unlock browsing & offers immediately. Optionally submit GSTIN `29AABCU9603R1ZJ` + PAN + state + `@gmail.com` email → upgrades badge to `Documents checked by system · not independently verified`. |
| **TC-12** | **Procurement Spread & Orders** | Compare company procurement rate vs Mandi modal price (labeled gross `Price Spread`, not profit). Place a Produce Order and confirm both-party manual bank/UPI payment receipt. |
| **TC-13** | **Sentinel-2 NDVI & FPO Collective** | Open `Satellite & FPO`. Inspect Sentinel-2 NDVI chart + crop-stage context (or `"Satellite data not available"` when unconfigured) and register an FPO group. |
| **TC-14** | **Guardian System Console (`/system`)** | Switch to `System Owner` (`Me → Open System Console`). Inspect append-only `guardianDecisions`, trust tier distributions, scheduled job runs, Owner Inbox, AI daily budget guard/kill-switch, and typed-confirmation emergency suspend/restore (`SUSPEND <id>`). |

