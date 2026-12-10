# VanaMitra Execution Progress Checklist

- [x] **Phase 0.1** Read entire repository and write `docs/AUDIT.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`
- [x] **Phase 0.2** Security fixes: remove `isDemo`/`uid` auth bypasses, require Firebase ID tokens on all paid/write `/api/*` routes & WS, isolate Demo sandbox to IndexedDB, move rate limits/voice caps/Guardian state to Firestore-backed shared store, add Cloud Scheduler OIDC check
- [x] **Phase 0.3** Remove stubs completely (WhatsApp/SMS/IVR, e-sign, payment gateway sandbox, paid KYB adapter, IoT ingest, human-review queue & dormant human roles, `ADMIN_BOOTSTRAP_ALLOWLIST`, `OWNER_PHONES`, `HUMAN_REVIEW_ENABLED`), rewrite `.env.example`
- [x] **Phase 0.4** Update `README.md`, `docs/`, `security_spec.md`, `firestore.rules`, `DRAFT_firestore.rules`, `storage.rules`, `firebase-blueprint.json`, `firestore.rules.test.ts`
- [x] **Phase 1** Three completely separate role shells (`src/roles/farmer`, `src/roles/landowner`, `src/roles/company`, `src/system`, `src/shared`), route guards, distinct navs & accents, 3-tab Farmer Ledger, explicit role switcher
- [ ] **Phase 2** Open Auth (Google, Email Link, Email/Password, Phone OTP) & Frictionless Company Onboarding (GSTIN/PAN/docs optional for badge, unverified warning + hidden owner location/contact until risk-accepted deal)
- [ ] **Phase 3** G5 Gemini model discovery via `ai.models.list()` + Multilingual Voice Copilot (`actionRegistry.ts`, per-utterance language/code-mix detection, G1 spoken provenance, `Live → PTT → Web Speech` transport, expanded `voice.golden.ts`)
- [ ] **Phase 4** Data Honesty (G1 badges everywhere), Open-Meteo 48h/7d + alerts, Soil 3-card split, Agmarknet scheduled sync + sparklines + `₹/kg` toggle, Offline OSM map + GPS + ~3km rounding, Versioned >=30 crops & scheme freshness tiers, Real Copernicus Sentinel-2 NDVI (SCL masked), Kaggle/ML crop disease scripts + `docs/MODEL_CARD.md`, 3-tab Ledger, Land Offers & Wanted
- [ ] **Phase 5** Landowner 5-step Offer Wizard, 1-tap Private/Public toggle, side-by-side Exact vs ~3 km map preview, 8-photo EXIF-stripped gallery + moderation, Plain-language Private Offers inbox
- [ ] **Phase 6** Guardian server persistence, `/system` Owner Console (inbox, AI summaries, translated draft replies, daily digest, connector/voice transport status, spend/caps, emergency `SUSPEND`/`RESTORE`)
- [ ] **Phase 7** Code splitting & lazy loading, rules/indexes/blueprint sync (`0` ESLint security warnings), full E2E (`360px`, `390px`, `1440px`, English-leak, a11y, buttons, offline), live browser inspection & fixes
- [ ] **Report Phase & Final Phase** Write `docs/RUNBOOK.md` and `docs/DATA_STATUS.md`, present final summary + prioritized env key checklist, and ask for the first unconfigured key
