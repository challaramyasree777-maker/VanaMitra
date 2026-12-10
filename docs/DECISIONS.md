# VanaMitra Architecture & Implementation Decisions

## D01 — Firestore Persistence & Cloud Run Shared Store Strategy
- **Context**: Cloud Run restarts and multi-instance scaling lose in-memory rate limits, voice daily caps, and Guardian governance logs (`aiRateLimiter`, `voiceDailyUsage`, `guardianStore`). However, in AI Studio / Google-hosted Starter Tier Firebase projects, `firebase-admin/firestore` may lack IAM `roles/datastore.user` unless provisioned/configured on the service account.
- **Decision**: Implement `server/services/sharedStore.ts` backed by Firestore (`adminFirestore`) as the primary shared store when `adminApp` can read/write Firestore (`guardianState`, `rateLimits`, `voiceUsage`, `ownerInbox`, `marketPriceSnapshots`), with an automatic authenticated user-Bearer Firestore REST fallback for user-scoped quota docs if Admin Firestore IAM returns `PERMISSION_DENIED`, and a synchronized process cache so local tests and unconfigured environments stay operational without silent failures. Log degraded persistence clearly in `/system` and `docs/RUNBOOK.md`.

## D02 — Demo Sandbox Isolation (Zero API Quota Burn)
- **Context**: "Try Demo" previously sent requests that could reach `/api/*` paid Gemini endpoints or bypass auth via `isDemo: true` in `resolveActorUid`.
- **Decision**: Remove `isDemo` and arbitrary `uid` bypasses completely from `server.ts`. Signed-out demo sessions execute strictly client-side in an isolated IndexedDB store (`vanamitra-demo-sandbox`) populated with localized `SAMPLE` records and deterministic local helpers. Any `/api/ai/*` or `/api/voice/*` request requires a verified Firebase ID token; demo mode uses local `SAMPLE` / deterministic guidance and never consumes `GEMINI_API_KEY`.

## D03 — Gemini Model Discovery via `models.list()` (G5)
- **Context**: `server/config/aiModels.ts` and `src/config/aiModels.ts` hardcoded unverified names like `gemini-4-hydrogen`, `gemini-3.8-flash-lite-tts`, `gemini-3.5-transcribe`, and `gemini-3.8-live`.
- **Decision**: Remove client-side model lists. At server start (and lazily on first call if startup hasn't completed), `server/config/aiModels.ts` calls `ai.models.list()` for the configured `GEMINI_API_KEY` and ranks available models matching capabilities (`text`, `tts`, `live`, `transcribe`), caching the discovered mapping in `/system` and selecting safe fallback aliases from `@google/genai` only if `models.list()` cannot run (e.g., missing key). All capabilities return honest unavailable/fallback markers when `GEMINI_API_KEY` is absent.

## D04 — Landowner Navigation & Route Prefix (`/landowner/*` + `/owner/*` Alias)
- **Context**: Existing code and tests reference `/owner/*` (`OwnerSection`), whereas Phase 1 specifies `/landowner/*` (`Home · My Land · Offers · Me`).
- **Decision**: Canonicalize Landowner routes on `/landowner/home`, `/landowner/land`, `/landowner/offers`, `/landowner/me`, and `/landowner/offer-wizard`, with automatic client-side normalization redirecting legacy `/owner/*` URLs to `/landowner/*` so bookmarks don't break while enforcing the clean 4-tab Landowner shell (`Home · My Land · Offers · Me`). In-offer/deal translated messaging moves inside the Offer/Deal detail sheet under `Offers`.

## D05 — Farmer Navigation & 3-Tab Ledger
- **Context**: Existing Farmer nav had `Home · My Farm · Find Land · Market · Me`. Phase 1 specifies `Home · My Farm · Ledger · Land Offers · Me` with a 3-tab Ledger (`What should I grow?` | `My crop plan` | `My books`), and Tools (`Soil`, `Weather`, `Mandi`, `Crop Disease`, `Satellite`, `Schemes`) reachable from `Home` and `My Farm`.
- **Decision**: Align bottom navigation strictly to 5 items (`Home`, `My Farm`, `Ledger`, `Land Offers`, `Me`). Expose `Soil`, `Weather`, `Mandi`, `Crop Disease`, `Satellite`, and `Schemes` via `Home` quick actions and `My Farm` tools, plus dedicated `/farmer/tools/:tool` & `/farmer/market` sub-routes mapped cleanly inside the Farmer shell (highlighting `My Farm` or `Ledger` appropriately), while `/farmer/land-offers` (with `/farmer/find-land` redirected cleanly) hosts browsing landowner parcels, sending interest cards, and posting Land Wanted. Produce selling & procurement comparison remain cleanly accessible from `Ledger → My crop plan` (live mandi link) and `Home / My Farm → Mandi`.

## D06 — Frictionless Company Onboarding & Risk-Gated Disclosure
- **Context**: Previously companies were locked to a verification screen until GSTIN/PAN/doc checks passed and capped at 3 active bids.
- **Decision**: Entering a company name and contact unlocks `/company/*` immediately (`registered` / Self-declared). Optional GSTIN, PAN, CIN/LLPIN, and certificate upload upgrade the badge to `'Documents checked by system'`. Unchecked companies can still browse approximate (~3 km masked) land and submit offers without a 3-bid block, **but** landowners see an explicit `Unverified · Documents not checked` badge/warning and exact parcel coordinates/survey/owner contact remain hidden until the landowner explicitly accepts the offer and confirms risk acknowledgement.

## D07 — Owner Inbox Email Delivery Provider
- **Context**: Phase 6 needs an owner-inbox email sending key (e.g., Resend or SMTP HTTP API) to deliver approved replies and daily digests to `OWNER_EMAILS` without unverified third-party packages.
- **Decision**: Use Resend HTTP REST API (`https://api.resend.com/emails`) via native `fetch` gated by `RESEND_API_KEY` (and optional `RESEND_FROM_EMAIL`, defaulting to `VanaMitra <onboarding@resend.dev>`), logged in `/system`. Without `RESEND_API_KEY`, replies are still saved in the `/system` Inbox thread and visible to the company in-app, with email delivery explicitly marked `Not configured (RESEND_API_KEY missing)`.

## D08 — Cloud Scheduler OIDC + `JOB_SECRET` Dual Verification
- **Context**: `/api/jobs/*` needs Cloud Scheduler OIDC Bearer token verification when feasible alongside `JOB_SECRET`.
- **Decision**: Verify incoming `Authorization: Bearer <jwt>` against Google's OAuth2 tokeninfo / `OAuth2Client` / RS256 JWKS (`https://www.googleapis.com/oauth2/v3/certs`) when `APP_URL` is set (`iss` = `https://accounts.google.com`, `aud` matches `APP_URL`, `email_verified` true), falling back to constant-time `JOB_SECRET` header verification (`X-Job-Secret` or `Authorization: Bearer <JOB_SECRET>`).

## D09 — Owner Emails Consistency in Rules & Server
- **Context**: `OWNER_EMAILS` is configured in `.env`; `firestore.rules` cannot read Node env vars at runtime.
- **Decision**: Server checks `process.env.OWNER_EMAILS` (comma-separated lowercase emails) alongside `token.email_verified === true` and `token.owner === true` custom claims. `firestore.rules` keeps `isSystemOwner()` checking `request.auth.token.owner == true || (request.auth.token.email_verified == true && request.auth.token.email in ['challaramyasree777@gmail.com', 'challadevendra111968@gmail.com'])`. Document updating `firestore.rules` if `OWNER_EMAILS` changes in `docs/RUNBOOK.md`.

## D10 — Toolchain Alignment, Zod Validation & Gmail SMTP + Resend Dual Email
- **Context**: Baseline `npm install` failed `ERESOLVE` (`typescript@^7.0.2` vs `typescript-eslint`), `vite build` failed due to missing `react-is`, `tests/rules.check.ts` failed on Windows (`spawnSync npx ENOENT`), and `.env.local` has `EMAIL_SMTP_USER`/`EMAIL_SMTP_APP_PASSWORD` while existing server code used `RESEND_API_KEY`.
- **Decision**: Align `typescript` to `~5.8.3`, add `react-is@^19.0.1`, upgrade `zod@^4.6.7` and `nodemailer@^10.6.6` (zero high/critical audit issues), make `tests/rules.check.ts` cross-platform, add `helmet` CSP + restricted `cors` + route-aware body limits (`512kb` default, `6mb` media) + daily Gemini budget guard in `server/security.ts`, and support Gmail SMTP via `nodemailer` with `RESEND_API_KEY` as fallback.
