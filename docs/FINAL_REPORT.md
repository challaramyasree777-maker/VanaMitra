# VanaMitra Final Engineering Report (Phases 0–7)

## 1. Completed Phases & Key Deliverables
- **Phase 0 (Security & Baseline)**: Recorded pre-edit baseline (`docs/BASELINE.md`) and auth matrix (`docs/AUDIT.md`); added `server/security.ts` (`helmet` CSP with zero `unsafe-inline` scripts, restricted `cors`, Zod validation, filename sanitization), `requireGeminiBudget` + `/api/governance/ai-kill-switch`, `verifyFirebaseBearer`, Firestore/L1 `sharedStore`, G1 `LIVE -> CACHED -> UNAVAILABLE` enforcement, `.env.example`, `Dockerfile`, `firebase.json`, `.firebaserc`.
- **Phase 1 (Role Shells & Context Split)**: Split `AppContext` into `AuthSessionContext`, `MarketplaceSharedContext`, `FarmerStore`, `LandownerStore`, `CompanyStore`; enforced strict single-role shells (`src/roles/*`) and `src/shared/domain|services|ui`; removed farming tools from Landowner and added `<5` comparable-offers benchmark guard.
- **Phase 2 (Open Auth & Frictionless Company Access)**: Added Email Link, Email/Password + reset, Google, and Phone OTP with zero domain allowlist/blocklist; removed 3-bid cap and mandatory document gate for `registered` companies (`"Not verified. Check before sharing details"`); updated `firestore.rules` & `firestore.rules.test.ts`.
- **Phase 3 (Voice Copilot)**: Added `src/voice/languageDetect.ts` (per-utterance Unicode script + Romanized code-mix detection), manual language toggle in `VoiceCopilotDrawer.tsx`, `dataProvenance` + `activeTransport` in `CopilotContextSnapshot`, `docs/ACTION_CATALOGUE.md` (65 actions), `docs/VOICE.md`, expanded `tests/voice.golden.ts` (285 cases), and `tests/voice.tts-roundtrip.ts`.
- **Phase 4 (Farmer Data, Kaggle & ML)**: Downloaded 4 open-license Kaggle datasets (`npm run data:fetch`) into `data/manifest.json` + `docs/KAGGLE_REPORT.md`; created `scripts/ml/train_crop_disease.py` + `docs/MODEL_CARD.md` (`NOT_TRAINED` locally); added `data/curated/crops.2026.json` (32 crops), `calculateProfitPercentiles` (P10/P50/P90 + risk band), Mandi `₹/qtl` & `₹/kg` toggle, `src/shared/DataSourcesPanel.tsx`, and `docs/LICENSES.md`.
- **Phase 5 (Landowner Interface)**: Replaced `"Silent Bids"` UI copy with `"Private Offers"`; built 5-step `LandOfferWizard.tsx` ("Put my land on offer"), side-by-side Exact vs ~3 km privacy preview, and 8-photo `<300 KB` EXIF-stripped gallery.
- **Phase 6 (System Console)**: Added AI kill-switch toggle, active Voice Copilot transport display, Data-Source Fallback Levels, and Kaggle manifest + ML status (`NOT_TRAINED`) to `/system` (`AdminConsole.tsx`).
- **Phase 7 (QA, Bundle Split, Evidence)**: Added `vite.config.ts` `manualChunks` (`index-*.js` reduced to `508.97 kB` / `147.35 kB` gzip; removed inline `<script>` to `public/vite-ws-guard.js`), captured 6 screenshots (`390px` & `1440px` in `en`, `kn`, `hi`) + `docs/evidence/api_abuse_csp.txt`, and wrote `docs/RUNBOOK.md`.

## 2. Observed Verification Results
| Check | Result | Notes |
|---|---|---|
| `npm run typecheck` & `npm run lint` | **PASS** (exit 0) | Clean TypeScript & ESLint |
| `npm test` | **PASS** (31/31) | All domain & voice unit tests |
| `npm run i18n:check` | **PASS** (1,476 keys × 8 locales) | Zero missing/extra keys across `kn, hi, te, en, ta, mr, bn, ml` |
| `npm run rules:test` | **PASS** (8/8 + Storage) | Java 21 detected; structural rules verified (Firebase CLI not installed for live emulator) |
| `npm run voice:golden` | **PASS** (285/285, 100.0%) | 8 languages × 3 roles × 10+ intents |
| `npm run voice:tts-roundtrip` | **NON-FATAL WARN** | `TTS_MODEL_NOT_AVAILABLE` on current key; browser `speechSynthesis` fallback active |
| `npm run build` | **PASS** (`dist/sw.js` + `206` precache entries) | `index-*.js`: `508.97 kB` (`147.35 kB` gzip) |
| `npm run e2e:flows` | **PASS** | 4 start paths + Flows 1–6 + 390px/1440px zero console/WS/CSP errors |
| `npm run e2e:overflow` | **PASS** | Zero overflow across routes × `en/kn/hi/te` × `320..1440px` × `150%` font scale |
| `npm run offline:test` | **PASS** | PWA manifest, SW, offline banner, IndexedDB diary sync verified |
| `npm run e2e:a11y` | **PASS** (0 violations) | Zero serious or critical axe-core violations across all routes & viewports (`390px`, `1440px`) |
| `npm run e2e:english-leak` | **FAIL** (exit 1) | Seed data proper nouns/descriptions & OSM attribution (`Besagarahalli`, `Sahyadri`, `Arvind`, `contributors`) |
| `npm run e2e:buttons` | **PASS** (68/68) | All 68 visible non-exempt buttons produced visible UI/route/scroll changes with 0 errors |
| Docker / Firebase CLI / Lighthouse | **NOT INSTALLED** | `docker` and `firebase` CLIs not installed on host; `Dockerfile` ready |
| API Abuse & CSP (`docs/evidence/api_abuse_csp.txt`) | **VERIFIED** | `GET /api/health -> 200`, strict CSP header present, `POST /api/governance/ai-kill-switch -> 401` |

## 3. Environment Keys Status (`.env.local`)
- **Present (`<SET>`)**: `GEMINI_API_KEY`, `OWNER_EMAILS`, `DATA_GOV_IN_API_KEY`, `CEDA_API_KEY`, `COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET`, `KAGGLE_API_TOKEN`
- **Empty / Missing**: `GROQ_API_KEY`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_APP_PASSWORD`, `RESEND_API_KEY`, `JOB_SECRET`, `VITE_RECAPTCHA_SITE_KEY`

## 4. Post-Phase 7 Production-Readiness Updates (`8ab63eb` & `c7f4355`)
- **Groq & Browser Voice Fallbacks**: Added `server/services/groqVoiceFallback.ts` (`whisper-large-v3-turbo`, `llama-3.3-70b-versatile`, `llama-4-scout-17b-16e-instruct`), browser `SpeechRecognition` + `speechSynthesis` fallback, and 12h automatic schemes/MSP refresh (`GET /api/schemes`).
- **Production Demo Guard (`IS_DEMO_ENABLED`)**: Added `src/shared/config/demoGuard.ts` (`import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === 'true'`) stripping all demo buttons, `?autostart`, and `onboarding.try_demo` from production `dist/` builds; verified via `npm run offline:test` (zero demo UI in `dist/`) and `npm run e2e:flows` (all 6 dev E2E flows passing).

