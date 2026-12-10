# VANAMITRA: FULLY AUTONOMOUS MASTER BUILD SPEC

## 0. YOUR JOB AND HOW YOU WORK

You are the lead engineer for VanaMitra, a societal-impact app for Indian farmers, landowners and agro companies. The project was exported from Google AI Studio (React 19 + Vite + Express + Firebase + @google/genai). Do NOT restart or rewrite from scratch. Read the whole repo, keep what works, fix what does not, and finish it into a working, tested, deployable product with a working frontend, backend and every feature below. You have a terminal, editor, browser and web search: verify by running things, never by assuming. Nothing in this spec has been executed before; treat every phase as not started.

### Autonomy (most important)
- A1. Work completely autonomously. Do NOT ask me for permission, approval, confirmation or clarification for anything inside this project folder. No plan-approval step. If something is ambiguous, choose the safest reasonable option, record it in docs/DECISIONS.md and continue.
- A2. Do not stop between phases. Run Phase 0 through Phase 7, then the REPORT PHASE, in one continuous run. Commit after every phase.
- A3. Keys: at the start read `.env.local` (never print, log or commit values). Detect which keys exist. A missing key is NOT a reason to stop or ask: the feature runs on its labelled fallback, and the key goes on the "what I still need to provide" list in the final report. If `.env.local` is missing, create `.env.local.example` and continue.
- A4. Hard limits that stay in force even though you do not ask permission: never print or commit secrets; no `sudo`, no system-package installs, no deleting anything outside the project folder; no cloud deploy, billing, IAM or `gcloud`/`firebase deploy` commands (prepare exact commands instead); no pushing to any remote; no force-push. Before any download over 2 GB, check free disk space and skip the download (mark it NOT_FETCHED) if space is short.
- A5. If something cannot run here, mark it BLOCKED with the exact missing piece and move on. Never mark anything PASS without running it. Never delete, skip or weaken a test to make it pass.
- A6. Evidence over claims. Every "done" needs a command output, test result or screenshot saved under docs/evidence/. Use the browser tool to click through every flow at 390px and 1440px widths.
- A7. Before changing anything, run install, typecheck, lint, tests and build, and save results to docs/BASELINE.md.
- A8. Resilience: keep docs/PROGRESS.md (checklist with tick marks) and docs/DECISIONS.md current after every task, and commit after each phase, so a new session can resume from the first unfinished item.
- A9. Parallel agents only for independent folders (scripts/data, scripts/ml, docs, i18n). Do core UI/server work sequentially, because AppContext.tsx, FarmerWorkspace.tsx and server.ts are huge and conflict.
- First action: write these rules (short form) to `.agents/AGENTS.md` and add a one-line `GEMINI.md` pointing to it. Keep AGENTS.md short; the full detail stays in docs/MASTER_SPEC.md.

## 1. WHAT THE EXPORT CONTAINS (re-verify by reading it)

- Stack: React 19, Vite, Tailwind 4, Express (`server.ts`, `server/`), Firebase Auth/Firestore/Storage, @google/genai, Leaflet, Recharts, IndexedDB offline store, 8 locales (kn, hi, te, en, ta, mr, bn, ml).
- Huge files: `src/context/AppContext.tsx` (~3.5k lines), `src/components/farmer/FarmerWorkspace.tsx` (~2.7k), `server.ts` (~1.6k), `src/voice/VoiceContext.tsx` (~1.6k), `src/components/company/CompanyPortal.tsx` (~1.5k), `src/components/landowner/LandownerWorkspace.tsx` (~1.4k).
- Routes `/farmer/*`, `/owner/*`, `/company/*`, `/admin` live inside one `App.tsx` shell with a shared context. Roles are mixed.
- Known security gaps: `/api/ai/*` routes have no auth (only an in-memory IP rate limit); `resolveActorUid` accepts `isDemo` plus any uid; rate limits and voice caps are in-memory Maps; `/api/phase3/*` stub routes (IoT, payment, e-sign) are open; `/api/phase3/sentinel-ndvi` has a hardcoded default parcel id; the global JSON limit is 15 MB.
- No `firebase.json`, `.firebaserc`, `Dockerfile` or git history. The Firestore database has a NON-default id (see `firebase-applet-config.json`), so `firebase.json` must name that database.
- No Ledger section exists. No Kaggle, dataset or ML code exists. Mandi uses a data.gov.in resource with a DEMO fallback. Model IDs in `.env.example` and `server/config/aiModels.ts` (for example `gemini-4-hydrogen`, `gemini-3.8-live`) are unverified.
- AI Studio leftovers: `.aistudio/`, `metadata.json`, `public/assets/aistudio/`, `dev-dist/`, `bun.lock`.

## 2. GLOBAL RULES (apply to everything)

G1. DATA HONESTY WITH BADGES. Every number shown to a user (price, weather, soil, NDVI, cost, MSP, scheme info) carries its source, an "as of" date and one badge:
- LIVE: fetched from the real source within its normal refresh window.
- CACHED: the last real value, shown with its date because the source is down or slow.
- SAMPLE: a built-in fallback estimate. Different badge colour plus an icon, text "Sample data — not live" in the user's language.
- AI ESTIMATE: produced by a model from an image or text, with its limits stated.
- UNAVAILABLE.
Fallback ladders:
- Mandi prices, soil card 1 (SoilGrids regional estimate) and crop knowledge: LIVE → CACHED → SAMPLE (clearly labelled) → UNAVAILABLE. Mandi SAMPLE comes from a small seeded file. Soil card 1 SAMPLE is district-level typical values. Crop knowledge goes: current-year official figures → previous-year figures shown with their year → numbers hidden with "being updated".
- Weather has no SAMPLE level: LIVE → CACHED → UNAVAILABLE.
- Schemes: see 4.6.
Guards: (a) SAMPLE appears only when no LIVE or CACHED value exists. (b) Any Ledger result built from SAMPLE or previous-year inputs says so on its card. (c) Satellite crop health never shows SAMPLE or illustration charts to real accounts: real data or "Satellite data not available". Sample charts exist only in the Demo sandbox. (d) The "connect live prices" note is visible to the owner only. (e) The voice assistant says "this is sample data" or "this value is N days old" whenever it reads such a value. Every fallback in the app is listed in the final report.

G2. All estimates (profit, yield, cost, ranking) are computed by deterministic code from sourced inputs. LLMs may only explain, translate, summarise, extract from documents and classify. Never let an LLM invent a number.

G3. Every user-facing string exists in all 8 languages, with no hardcoded English in the UI. Keep `npm run i18n:check` passing. Machine translations are marked `reviewStatus: "machine"` in `locales/_meta.json`. Never claim human review.

G4. Mobile-first and low-literacy friendly: tap targets of 56 px or more, icon plus short label, a Listen button on every major card, no jargon. Nothing overflows or is cut off at 320–390 px, in any language or at 150% text scale.

G5. Gemini model IDs: at server start call the models list endpoint for the configured key, pick the best available text / TTS / transcribe / Live models (the Live model must support Kannada, Hindi, Telugu and English-India per current docs), keep IDs in one config file with fallbacks, and show the chosen IDs in the System Console. Never hardcode names the API does not return. If no Gemini key exists, AI features show a clear "AI not connected" state and the rest of the app still works.

G6. Keep lint, typecheck, unit tests, i18n check and Firestore rules tests passing. Add or update tests for everything you change.

G7. No human in the loop except end users (farmers, landowners, companies) and me (the system owner). Everything else is automated.

G8. NO FABRICATED CLAIMS. Never state in code, docs, UI or chat that a dataset, model or API was used unless the code actually loaded it and a record exists in `data/manifest.json`. Every accuracy or coverage figure comes from a script you ran, and the script and its output are saved in the repo.

G9. LICENCES AND ATTRIBUTION. For every data source (OpenStreetMap, Open-Meteo, SoilGrids, Copernicus Sentinel, data.gov.in, CEDA, each Kaggle dataset, fonts, libraries) check its CURRENT terms from the source itself, record them in docs/LICENSES.md, and show required credits in the in-app "Data & Sources" page. Verify rather than assume: for example, free Open-Meteo access is non-commercial, CEDA requires a credit, and OSM public tile servers forbid bulk prefetching. Flag in the final report any source whose free terms would not allow paid or commercial use.

G10. COST AND ABUSE CONTROL. Every route that spends money (Gemini, voice, TTS, translate) or writes data requires a verified Firebase ID token and per-user quotas stored in Firestore. Add a daily Gemini budget guard with an owner kill-switch.

## PHASE 0: AUDIT, CLEANUP, SECURITY, ENVIRONMENT

0.1 Run the baseline (A7). Read everything under src/, server/, server.ts, rules files, firebase-blueprint.json, tests/, scripts/. Write docs/AUDIT.md: what exists, what is a stub, what is demo-only, what is broken, which screens mix roles, and a table of every route and whether it needs auth.

0.2 Security fixes:
- Remove the `isDemo`/arbitrary-uid bypass. "Try Demo" stays for showing the UI, but runs on an isolated local sandbox (IndexedDB plus seeded SAMPLE data, canned labelled AI replies) and cannot call any paid endpoint.
- Require a verified ID token on all costly or writing routes. Move rate limits, voice daily caps and Guardian state to Firestore.
- Validate every request body with a schema library (for example zod), set per-route body limits (images at most about 6 MB), add helmet-style headers and a strict CSP, restrict CORS, and sanitise uploaded filenames.
- Replace `JOB_SECRET` with Cloud Scheduler OIDC verification if feasible; otherwise keep JOB_SECRET (generate a random one for local use).
- Run `npm audit` and a secret scan of the whole tree, and fix findings. The web keys in `firebase-applet-config.json` are public by design; nothing else may be hardcoded.

0.3 Remove stubs that need keys I do not have, including their UI, routes, env vars, i18n keys and tests: WhatsApp/SMS/IVR channels, e-sign, payment sandbox, paid KYB adapter, the human-review queue and human governance roles, ADMIN_BOOTSTRAP_ALLOWLIST, OWNER_PHONES, HUMAN_REVIEW_ENABLED. IoT ingest: remove it unless it works with no extra paid key and has a clear farmer use; if kept, every device authenticates with its own token and nothing in it is open. Remove the AI Studio leftovers (`.aistudio/`, `metadata.json`, `public/assets/aistudio/`, `dev-dist/`, `bun.lock`). Use npm as the package manager.

0.4 Rewrite `.env.example` to contain ONLY keys that a shipped feature uses: GEMINI_API_KEY, APP_URL, OWNER_EMAILS, DATA_GOV_IN_API_KEY, CEDA_API_KEY (optional), COPERNICUS_CLIENT_ID/SECRET, JOB_SECRET (if OIDC is unused), email credentials (Phase 6), VITE_RECAPTCHA_SITE_KEY (if App Check is kept). Kaggle credentials are build-time only and never enter the deployed app. Each key has a one-line comment saying what runs on fallback without it.

0.5 Create deployment files: a multi-stage `Dockerfile` and `.dockerignore`; `firebase.json` and `.firebaserc` configured for the NON-default Firestore database id in `firebase-applet-config.json` (rules plus indexes) and for Storage rules; npm scripts for build and start. Do not deploy.

0.6 Update README.md, docs/, security_spec.md and rules tests to match what remains.

## PHASE 1: THREE SEPARATE INTERFACES (no merging of features)

Build three separate app shells with their own route trees (`/farmer/*`, `/landowner/*`, `/company/*`), bottom navigation, home screen, accent colour and folder (`src/roles/farmer`, `src/roles/landowner`, `src/roles/company`). Shared code lives only in `src/shared` (UI kit, domain logic, services). A screen belongs to exactly one role. Route guards, Firestore rules and server routes all enforce this. Split the giant files you touch in small steps, with typecheck and tests green after each split, and split AppContext into shared auth/session plus per-role stores.
- FARMER (active farmer; includes farmers WITH land and farmers WITHOUT land: a landless farmer is a Farmer with zero parcels, so his home leads with "Find land"). He can manage his own parcels, make offers on other people's listed land, and use every farming tool. Nav (max 5): Home · My Farm · Ledger · Land Offers · Me. Tools (Soil, Weather, Mandi & Sell, Crop Disease, Satellite, Schemes) are reachable from Home and My Farm.
- LANDOWNER (passive farmer). Simple and minimal. Nav (max 4): Home · My Land · Offers · Me. No farming tools, no ledger, no mandi board. One small "typical lease rates near you" card built ONLY from in-app comparable offers ("not enough data yet" if fewer than 5).
- COMPANY (agro company/buyer). Nav (max 5): Home · Find Land · My Offers · Orders/Procurement · Company Profile. No farmer tools.
- One account may hold several roles, but switching is an explicit "Switch role" action that fully swaps the shell, resets navigation and never shows mixed menus. Each shell shows a role badge. Keep the parcel model (`ownerUid`, `operatorUid`, `usage`) so a parcel appears in the right shell. Keep Helper Mode only if it works and requires the farmer's OTP consent with a persistent exit banner.
- `/system` (System Console) is only for OWNER_EMAILS and hidden from everyone else.
- Delete or relocate every screen that mixes roles. List what moved in docs/AUDIT.md.

## PHASE 2: AUTH AND COMPANY ACCESS (remove restrictions)

2.1 Sign-in for everyone: Google, Email link (passwordless), Email + password, and Phone OTP (farmers and landowners). NO email-domain allowlist or blocklist anywhere. Company staff can use their company email (email link or password works for any domain), Google, or Gmail.
2.2 I will test as a company using my BMSIT college email. It must work with no special casing at all.
2.3 Company onboarding: sign in → company name and contact → immediately inside the Company shell. GSTIN, PAN, CIN and documents are OPTIONAL and unlock a visible badge ("Documents checked by system"). They are never a gate to log in, browse or make offers. Keep the offline format checks (GSTIN checksum, PAN-in-GSTIN, state match, CIN parse, duplicate detection) as badge logic only.
2.4 Remove the 3-bid cap and the business-domain requirement. Unverified companies are shown to landowners with a plain label ("Not verified. Check before sharing details"). KEEP landowner protection: exact location and identity are revealed only after the owner accepts (and acknowledges the label for unverified bidders).
2.5 Update firestore.rules and tests so none of this is blocked, while clients still cannot forge trust badges, verification status, trustSignals, roles or isOwner.

## PHASE 3: VOICE COPILOT THAT RUNS THE WHOLE APP

Goal: a farmer speaks in any supported language; the app detects it, answers in the same language, and operates the app ("ledger" opens the Ledger; "tomato price in Kolar" speaks the price). Extend the existing registry (`src/voice/actions.ts`, `search.ts`, `VoiceContext.tsx`, `VoiceCopilotDrawer.tsx`); audit and fix it for the three-shell structure and the Ledger.

3.1 Language per utterance. Gemini Live audio models detect the spoken language automatically, so instruct them to reply in the language of each turn, including code-mixed speech (Telugu/Kannada with English words like "ledger", "bid", "mandi") and mid-conversation switches. Typed input uses script detection. The browser SpeechRecognition fallback cannot auto-detect, so it uses the last detected or UI language with a visible language toggle; state this limitation in docs/VOICE.md. Offer a manual override. For languages outside the 8 UI languages, answer if the model supports them, with a UI fallback.

3.2 Action registry: one typed catalogue per role listing every screen and action: navigate, open an item (parcel, offer, crop), fill and submit forms (add expense, diary note, parcel), read aloud, back/home, switch language, "what can I say". Each entry has multilingual synonyms for all 8 languages (for example "ledger" → ಲೆಕ್ಕ / ಲೆಕ್ಕಪತ್ರ, లెక్కలు / ఖాతా, लेखा / खाता / हिसाब). Generate docs/ACTION_CATALOGUE.md. Every nav item and primary button has an action id or a documented exemption.

3.3 Gemini function-calling over the registry. The model sees only actions allowed for the CURRENT role, and the client re-validates every call. Navigation runs immediately. Anything that spends money, sends an offer, deletes or changes data needs on-screen confirmation in the user's language, and a spoken "yes" counts only if it matches the input transcription of the user's own audio. Voice must NEVER place an offer or accept an offer in one step. If the user asks for something that is not in the app, say so honestly and offer the 3 closest real options as speech and tappable chips.

3.4 Data questions are answered from the data services with source, date and badge spoken ("₹X per quintal at Kolar on <date>"). Cached values say how old they are; sample says "sample data"; unavailable says so. Never guess.

3.5 Transport ladder: Gemini Live via ephemeral token (the server mints a single-use token locked to the model and config; the key never reaches the browser; session resumption and context compression; reconnect before the ~10-minute limit) → push-to-talk via `/api/voice/turn` (audio to Gemini with function declarations) → browser SpeechRecognition + speechSynthesis with the right locale (te-IN, kn-IN, hi-IN, ta-IN, ml-IN, mr-IN, bn-IN, en-IN). Floating tap-to-talk mic on every screen, live transcript and a "what I understood" chip so a farmer can correct it. No always-listening. The active transport level shows in the System Console.

3.6 Tests: at least 10 phrases per language per role in `tests/voice.golden.ts` covering navigation, data questions, form filling, confirmation, language switch, not-in-app requests, and a prompt-injection attempt inside a listing. Also a SYNTHETIC-SPEECH test: generate audio for test phrases with Gemini TTS in each language, send it through the audio pipeline, and check the detected language and chosen action (BLOCKED if no Gemini key). Report pass rates in docs/PROGRESS.md and state clearly that synthetic speech is not real farmer speech with noise.

## PHASE 4: FARMER INTERFACE: DATA, LEDGER, TOOLS

4.1 Map: Leaflet/OSM with correct attribution, "use my location", village search, draw or pin a parcel. Cache only tiles the user actually viewed and respect cache headers; no bulk prefetching (OSM policy). Never crash if geolocation is denied. Public projection rounds coordinates (about 3 km); exact location stays private. Note in the final report if expected usage would need a paid tile provider.

4.2 Weather: Open-Meteo for the parcel coordinates: current, hourly 48h, 7-day, rainfall totals, farm alerts (heavy rain, heat, dry spell), and "updated N minutes ago". Ladder LIVE → CACHED → UNAVAILABLE.

4.3 Soil: three separate cards. (1) Regional estimate from SoilGrids (250 m) with its uncertainty and the words "estimate, not a lab test"; cache by grid cell; handle its slowness and outages; ladder LIVE → CACHED → district-level typical values (SAMPLE) → UNAVAILABLE. (2) Photo observation (AI ESTIMATE, visual only, never invents NPK/pH). (3) User-entered Soil Health Card values (lab). Add plain-language "what this means for my crops". If a suitable licensed Indian soil-type image dataset exists on Kaggle, evaluate it as a second opinion for soil CLASS only; adopt it only if held-out accuracy is good, and report honestly.

4.4 Mandi prices like a stock board. Source: Agmarknet via data.gov.in (verify the current daily-price resource id and field names live). A server job refreshes every few hours into Firestore `marketPriceSnapshots`; the client reads the cache. Per commodity: modal, min, max, ₹/quintal and ₹/kg, last-reported date, change vs previous report (▲▼ and %), nearest mandis by distance, and the MSP line where applicable. Normalise units and varieties, drop outliers, show each mandi's own last-reported date, and mark data older than 3 days as Stale (many mandis do not report daily, and the source updates daily, not by the second, so say so). The 30-day sparkline is built from our own stored daily snapshots, so show "history building: N of 30 days" until full. For long-term seasonality and volatility use CEDA monthly data only if the API is available and a key is present, with the required CEDA credit; show which source each chart used. Price alerts as in-app notifications. Ladder: live data.gov.in → last cached real snapshot (with its date) → clearly labelled SAMPLE prices from a small seeded file → UNAVAILABLE. If DATA_GOV_IN_API_KEY is missing, the board works with SAMPLE badges.

4.5 Curated crop knowledge, versioned: collection `cropKnowledge` and a reviewable file `data/curated/crops.<year>.json` with `dataYear`, `season`, `sources[]` and `lastVerifiedAt`. Every numeric field has `{value or range, unit, source, sourceUrl, year, lastVerifiedAt, confidence}`; fields without a source are hidden from farmers ("being updated"). Cost of cultivation and MSP come from official sources for the current year (CACP, ICAR, state agricultural universities, KVK), found with web search and fetch. Yield history by district comes from open government data on data.gov.in (crop production statistics) and the ICRISAT district database where usable. Cover at least the top 30 crops of Karnataka and the neighbouring southern states first, then expand. A scheduled job re-checks MSP and cost sources each season. It publishes automatically ONLY if the source is an official .gov.in / .nic.in / ICAR / state agricultural university domain, the value is parseable, a second independent official source agrees, and the change passes plausibility bounds against last year. Otherwise it keeps last year's figure labelled with its year and adds a one-tap "approve update" item to my owner inbox. Ladder: current-year official figures → previous-year figures shown with their year → numbers hidden with "being updated".

4.6 Schemes: official sources only (PM-KISAN, PMFBY, KCC, state schemes, subsidies), each with plain-language eligibility, official link and `lastVerifiedAt`. A weekly job checks the official pages (Gemini grounding allowed for extraction only). Verified within 30 days: show normally. 30 to 90 days: "last verified <date>, may have changed". Older than 90 days: hide the details and keep only the official link. Filter by state and farmer type (land-owning, tenant, landless).

4.7 KAGGLE AND OPEN DATASETS: YOU FETCH THEM AND YOU REPORT THEM.
a) Fetch datasets yourself, without asking me. Order: (1) `kagglehub` or the Kaggle CLI from this machine, trying anonymous public download first; (2) if Kaggle needs credentials, use `KAGGLE_API_TOKEN` from `.env.local` if present; (3) any direct public mirror whose licence allows it; (4) otherwise write the scripts, mark the dataset NOT_FETCHED, and list it in the final report. Never pretend a dataset was loaded.
b) Verify exact slug, owner, licence, size and last-updated date on Kaggle before using anything. Candidates: Crop Recommendation Dataset; Crop Production in India; PlantVillage; New Plant Diseases Dataset (augmented PlantVillage); PlantDoc (field images); plus any Indian rainfall, soil health, fertilizer use or yield dataset that genuinely improves a feature and has a permissive licence. Reject datasets that are unlicensed, synthetic without saying so, duplicated or irrelevant to Indian crops.
c) Scripts live in `scripts/data/` and run with one command (`npm run data:fetch`). Never download inside the deployed app. Raw files are git-ignored; small processed artefacts the app needs are committed.
d) Every fetch writes `data/manifest.json`: name, Kaggle URL and slug, owner, licence, download date, file list and sizes, SHA-256, row or image counts, status (FETCHED / NOT_FETCHED / REJECTED) and reason. Code that uses a dataset reads its manifest entry. A dataset with no manifest entry counts as not used.
e) Kaggle data is not authoritative for this year's costs, prices or MSP. Use it for disease-classifier training and evaluation, a crop-suitability sanity check against the rule-based filter (a cross-check, never the main engine), and district yield and rainfall baselines. Say in the UI where an output was learned from a dataset.
f) A script (`scripts/data/report_kaggle.*`) generates `docs/KAGGLE_REPORT.md` from the manifest plus saved training/evaluation outputs. For each dataset: name and link; FETCHED / NOT_FETCHED / REJECTED and why; licence; rows or images actually used; which feature and which file loads it; preprocessing and train/validation/test split; metrics from the saved evaluation script; known weaknesses (for example PlantVillage images have clean lab backgrounds and generalise poorly to field photos); what was NOT done. End with two lists: "Datasets used" and "Datasets considered but not used (with reason)".
g) Add a public in-app "Data & Sources" page (8 languages, role-neutral) listing every dataset and API in use with badge level, link, licence and last-updated date in plain language.

4.8 CROP DISEASE. Preferred pipeline: (a) a small on-device classifier (MobileNet/EfficientNet-lite class, exported to TF.js or ONNX, under about 10 MB if possible) trained on the datasets from 4.7 using transfer learning on a class-balanced subset. Time-box training to about 2 hours; check for a GPU first. If there is no usable GPU or training cannot finish, write the reproducible training notebook (for Google Colab) and script in `scripts/ml/`, mark the model NOT_TRAINED, and continue with option (b). (b) Gemini vision as a second opinion (AI ESTIMATE). (c) Top-3 possibilities with confidence, abstaining below a threshold, plus expert escalation. Ladder: on-device model → Gemini vision "possibilities" → Kisan Call Centre (1800-180-1551) / KVK guidance. Show which level answered. Evaluate on a held-out set and, if PlantDoc was fetched, a separate field-like test set. Write real numbers into `docs/MODEL_CARD.md` from the saved evaluation output. If field accuracy is poor, ship the Gemini-vision version and say so. Never give pesticide doses or a single definitive diagnosis.

4.9 SATELLITE CROP HEALTH. Use Copernicus Data Space (Sentinel-2 L2A) for the parcel polygon: cloud-mask with the SCL band, compute NDVI, show the date of the last CLEAR scene, a time-series chart, and a comparison with the parcel's own history. Interpret by crop stage (low NDVI at sowing is normal). If there is no clear scene in 15 days, say so. Ladder: LIVE → last real cached scene (with date) → "Satellite data not available". No SAMPLE or illustration chart for real accounts (G1 guard c). Remove the hardcoded default parcel id. If real data cannot be made reliable after you test it (or no credentials exist), keep the screen showing "Satellite data not available" with the reason, and report it.

4.10 THE LEDGER: a separate top-level section in the Farmer shell with three tabs.
1. "What should I grow?" for a chosen parcel. First filter crops by suitability (soil, water/irrigation, season, rainfall, parcel conditions), then rank the suitable crops by estimated net profit per acre = (expected yield × expected price) − cost of cultivation. Show P10 / P50 / P90 net profit per acre, derived from historical yield and price distributions with a plain explanation of how, plus MSP floor, break-even price and yield, price volatility, and a risk label. Top 5 as cards ("why this crop"), then "see all". Every input is editable by the farmer, with source, year and badge shown. If inputs are SAMPLE or previous-year, the card says so. Deterministic code in `src/shared/domain` with unit tests.
2. "My crop plan". Choosing a crop opens full details: 12-stage guide with Listen buttons, calendar, input and labour budget, expected cost and profit, applicable schemes, and where to sell. It creates a plan linked to the parcel.
3. "My books". Actual expenses, income, diary and activities (voice or text, "spent 2000 on urea"), planned vs actual, season profit. Drafts queue offline (IndexedDB). The offline queue never includes offers or payments.

4.11 Land Offers (farmer side): browse listed land (approximate location, photos, captions, fit score), make an offer with the Phase 5 offer form, and track status. Landless farmers can publish a "Land Wanted" post.

## PHASE 5: LANDOWNER INTERFACE: CLEAR OFFERS, CLEAR LOCATION, PHOTOS

Replace the confusing "Silent Bids" experience with plain language. Call it "Private Offers"; never show internal words like "silent", "tier" or "system_checked".

5.1 "Put my land on offer" wizard (max 5 short steps, each voice-readable): (1) where: map pin, village/taluk/district, survey number (private), area with unit converter; (2) photos; (3) what I want: lease for money, share of crop, or caretaker, with minimum rent or share, duration, water source, road access; (4) who can see what, with a preview "how seekers see it"; (5) publish. A visible/hidden toggle is always one tap away.
5.2 Location clarity: the owner sees the exact pin plus a plain explanation: "Others see only the area near your village. The exact place is shared only after you accept an offer." Show a side-by-side preview of what seekers see vs what you see.
5.3 Photos and captions: up to 8 per parcel; client-side compression (under 300 KB each); strip EXIF GPS; cover photo; reorder; caption each photo in the owner's language (voice allowed) with auto-translation for viewers; optional tags (borewell, fence, road, soil, crop standing). Storage rules limit uploads to the owner and to image types and sizes. An automated moderation check runs before publishing. Show a neat gallery on the listing.
5.4 Offers inbox: one card per offer with who (Farmer or Company with a plain trust label), what (₹ per acre per year or crop share %, duration, advance, what they plan to grow) and when. A "Compare offers" table. Always show, in the owner's language: "Other bidders cannot see your offers or each other." and "Accepting here does not sign anything. It only starts talking." Three big buttons: Accept to talk · Ask a question · Decline (with a reason list). Status tracker: Offer received → Talking → Agreement draft → Done / Disputed, with "What happens next" under each.
5.5 Keep the deal flow (accept in principle, bilingual agreement draft with the state-law warning banner, dispute freeze with evidence pack), written in plain words. Test the whole flow end to end with two test accounts.

## PHASE 6: AUTOMATION: NO HUMAN EXCEPT USERS AND ME

6.1 Guardian automation handles moderation, reports, appeals, expert triage, company document checks and scheme freshness. Every decision goes to the append-only `guardianDecisions` log with a plain "why". When unsure, take the SAFE action (hide, or ask the user for more info), never a queue for humans.
6.2 Owner inbox (me only, minimal work): company enquiries, "approve update" items and anything automation cannot settle go to System Console → Inbox. For each item show a one-line summary, a drafted reply in the sender's language, and one-tap actions (Send / Edit / Dismiss). Send a daily digest email to the OWNER only when something needs a decision; otherwise send nothing. Legal or safety items are rare and flagged clearly. Add a "Contact VanaMitra" form for companies that delivers here. Use the simplest email route that needs no domain (Gmail SMTP with an app password via nodemailer; Resend as the alternative). Without credentials, inbox items still appear in the console and no email is sent.
6.3 System Console shows only: job health, data-source health with the current fallback level of each (mandi, weather, soil, satellite, voice transport), dataset manifest status, AI spend and voice usage caps with the kill-switch, chosen Gemini model IDs, and emergency suspend/restore of an entity (typed confirmation).

## PHASE 7: RULES, TESTS, QUALITY (run everything; fix root causes)

7.1 Update firestore.rules, storage.rules, firestore.indexes.json, firebase-blueprint.json and security_spec.md. Keep append-only logs, private parcel details, trust-signal lock and per-role access. Run the rules tests against the Firebase emulator if it can run here.
7.2 Run and fix: lint, typecheck, unit tests, i18n check, rules tests, voice golden and synthetic-speech tests. Rebuild the Playwright e2e for the three shells: flows (one per role, plus landless farmer → offer → owner accepts), overflow (every route × 8 languages × widths 320/360/390/768/1024/1440 × 150% text scale), english-leak, axe accessibility (zero serious or critical), click-every-button, offline. Add tests that every data screen shows the right badge for LIVE, CACHED, SAMPLE and UNAVAILABLE, and a test that fails if any dataset is referenced in code without a FETCHED entry in `data/manifest.json`.
7.3 Extras only you can do here: Lighthouse (performance, PWA, accessibility) at 3G-like throttling with lazy-loaded role shells and ML model; bundle analysis; API abuse tests (every costly route returns 401 without a token, and quotas trip); dependency audit; CSP check; Docker image build and run; saved browser recordings and screenshots at 390 px and 1440 px of each role's home in 3 languages.
7.4 Write docs/RUNBOOK.md: how to deploy (exact commands, not run), which Cloud Scheduler jobs to create (cron and commands), how to run `npm run data:fetch` and retrain the model, and how to rotate keys.

## REPORT PHASE: WHAT IS REAL, WHAT IS FALLBACK, WHAT WAS USED

Write three files, then show their contents to me in chat:
- docs/DATA_STATUS.md: one row per feature (map, weather, soil ×3, mandi prices and history, crop knowledge and costs, MSP, schemes, Ledger ranking, disease check, satellite, voice per transport level and language tested, TTS, translation, moderation, company checks, owner inbox/email): roles that use it; primary source actually used; fallback levels in order; CURRENT level in this environment (LIVE / CACHED / SAMPLE / UNAVAILABLE) and why; the key that would move it to LIVE; refresh frequency and staleness display; known accuracy limits. Also list every SAMPLE dataset and seeded value that ships in code, with file path.
- docs/KAGGLE_REPORT.md generated from the manifest, ending with the two lists "Datasets used" and "Datasets considered but not used (with reason)".
- docs/FINAL_REPORT.md, written for a non-engineer: (1) what you changed, phase by phase; (2) what the app uses (every API, dataset, model, library) with versions; (3) every test run with its real result (PASS, FAIL, BLOCKED); (4) what is still on fallback and why; (5) known limits (voice with real noisy speech, disease accuracy on field photos, satellite coverage, mandi data lag, licence limits); (6) what I still need to provide.

## FINAL MESSAGE TO ME (the only time you address me)

When everything is done, end with ONE final chat message containing:
1. A short summary of what you built and what works.
2. The Kaggle section: which datasets you used (from the manifest), what each was used for, the measured results, and which datasets you considered but did not use and why.
3. The fallback section: every feature currently on CACHED, SAMPLE or UNAVAILABLE, and why.
4. Test results: what passed, failed or is BLOCKED.
5. "What I still need to provide": a numbered list of missing keys or inputs, and for each: what it is, which feature it upgrades, whether it is free, and exact current steps to get it (verify them from the provider's own docs), plus the exact line to add to `.env.local`. Typical items: GEMINI_API_KEY (aistudio.google.com → Get API key); DATA_GOV_IN_API_KEY (data.gov.in account); CEDA_API_KEY (api.ceda.ashoka.edu.in, optional); COPERNICUS_CLIENT_ID/SECRET (Copernicus Data Space account → Sentinel Hub dashboard → User settings → OAuth clients, Client Credentials flow, secret shown once); email credentials (Gmail app password or Resend key); KAGGLE_API_TOKEN (Kaggle → Settings → API) only for datasets marked NOT_FETCHED; Firebase Console steps (enable Google, Email link, Email/password and Phone sign-in; Phone SMS needs the Blaze plan; add the Cloud Run domain to Authorized domains; deploy rules and indexes).
6. The exact deploy commands and a 10-minute demo script with one flow per role for showing companies. Do not run any deploy command.
Tell me to add the missing keys to `.env.local` and send the RESUME message, and say that you will then wire each key, test that feature, and regenerate the three reports.

BEGIN NOW: write .agents/AGENTS.md and GEMINI.md, run the baseline, and execute Phase 0 through the final message without stopping.