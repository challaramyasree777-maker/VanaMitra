# VanaMitra Flow, Role Model, Navigation & Layout Audit

> Initial inspection completed prior to refactoring (`src/`, `server.ts`, `firestore.rules`, `firebase-blueprint.json`).
> Status: **Refactor completed across domain model, server routes, Firestore rules, routing, shell, onboarding, and all workspaces.**

---

## 1. Threat Summary Table (5 Agentic Threat Zones)

| Threat Zone | Identified Risk in Refactor | Countermeasure Implemented |
| :--- | :--- | :--- |
| **Input Surfaces** | Unvalidated `mode` or `startIntent` payloads; prompt injection or malformed parcel IDs submitted to `/api/modes/add` or route URLs. | Strict allowlist validation (`farmer \| landowner \| company`) rejecting `admin` client-side; `isValidId` regex on Firestore paths; route parser falls back safely to active mode home. |
| **Planning & Reasoning** | Client role confusion causing wrong workspace context sent to Ask Mitra or AI matching. | Ask Mitra receives canonical `activeMode` + `hasOperatedParcels` + active route screen label and only queries parcels where `operatorUid == me` or permitted visibility. |
| **Tool Execution** | Client bypassing server route to self-grant `modes[]`, `admin` claims, or company `verificationStatus`. | Dedicated server endpoint `POST /api/modes/add` verifies Firebase Bearer token (or explicit sandbox demo session), rejects `admin`, emits append-only audit entry; `firestore.rules` blocks client writes to `modes`, `isAdmin`, and `verificationStatus`. |
| **Memory & State** | Parcel leakage across roles (`p.ownerId === user?.uid \|\| p.isDemo` leaked Landowner parcels into Farmer My Farm); stale `lastMode` / orphaned duplicate context (`VanaMitraContext`). | Parcel as single source of truth (`ownerUid`, `operatorUid`, `usage`, `leasedAreaAcres`); derived `hasOperatedParcels`; removed all orphaned duplicate v0 files; strict mode-scoped state and History API sync. |
| **Inter-System Communication** | Unverified company accounts attempting bids/procurement; Helper Mode acting without farmer consent. | Company mode restricted to verification tracker + read-only preview until `verificationStatus === 'verified'`; Helper Mode requires farmer OTP consent confirmation and displays persistent `"Helping: <name> · Exit"` banner. |

---

## 2. What Was Wrong (Codebase Inspection Findings)

### A. Role & Mode Model Confusion
1. **Unrestricted workspace dropdown in `src/App.tsx`**:
   - `<select aria-label="Switch workspace role">` exposed `farmer_landed`, `farmer_landless`, `landowner`, `company_member`, `fpo_coordinator`, and `admin` to **all users**, including non-admin farmers and demo users.
   - `switchRole()` mutated `user.roles` and `user.activeRole` purely on the client with no server route (`/api/modes/add` was missing) and no audit log.
2. **Artificial split between landed & landless farmers**:
   - `farmer_landed` and `farmer_landless` were modeled as separate `UserRole` account types instead of a single `farmer` mode whose home & guidance adapt from parcel ownership/operation (`hasOperatedParcels`).
3. **Parcel ownership vs cultivation conflation**:
   - `LandParcel` only had `ownerId`, lacking `ownerUid`, `operatorUid`, `usage` (`self_cultivated | leased_out | partly_leased | idle`), and `leasedAreaAcres`.
   - `FarmerWorkspace.tsx` filtered `parcels.filter(p => p.ownerId === user?.uid || p.isDemo)`, causing Landowner demo plots (`Byahatti`, `Sira`) to leak into a Farmer's "My Farm".
   - Missing cross-mode workflows: no `"Lease out part of this land"` flow from Farmer parcel → Landowner listing, and no `"Farm it myself"` flow from Landowner parcel → Farmer My Farm.
4. **Admin & Helper exposure in `ProfilePrivacyPanel.tsx` and `OnboardingFlow.tsx`**:
   - `ProfilePrivacyPanel.tsx` displayed all 7 roles (including `Admin Console` and `Helper Mode`) as one-tap buttons for any signed-in user.
   - `OnboardingFlow.tsx` treated Helper Mode as a text input checkbox without farmer OTP verification or a persistent session exit banner.
5. **Unverified Company access in `CompanyPortal.tsx`**:
   - Companies with `verificationStatus !== 'verified'` (`not_submitted`, `submitted`, `under_review`) still had unrestricted access to Discover Land, Silent Bidding, and Procurement rather than a restricted Verification Tracker + Read-Only Preview.

### B. Onboarding & Navigation Flow Bugs
1. **Wrong onboarding sequence**:
   - `OnboardingFlow.tsx` went `Language → Role → Auth → Profile` with no auto-detected device language, no skippable 3-card intro, and no distinction between new users (`"What do you want to do first?"` + ≤3-step first-run checklist) and returning users (straight to `lastMode` home).
2. **Missing URL routing & route guards**:
   - Navigation relied solely on local `activeTab` / `section` state with no `/farmer/*`, `/owner/*`, `/company/*`, `/admin/*` URL paths, no browser `popstate` support, and no route guards (`"Add this mode?"` prompt, offline cached indicator).
3. **Inconsistent mode navigation & leaked features**:
   - Farmer bottom bar had `Home · My Farm · Ask Mitra · Market · Me` — missing **Find Land** inside the 5-tab bar while duplicating Ask Mitra in both the bottom bar and the floating mic button.
   - Landowner bottom bar showed `My Land · Audit · Ask Mitra · Bids · Me` instead of `Home · My Land · Offers & Deals · Messages · Me`, splitting `bids` and `deals` and hiding `Home`.
   - Company portal had 8 sidebar items instead of 6 (`Overview · Discover Land · Bids & Deals · Procurement · Messages · Team & Verification`) and lacked mobile navigation.
   - Notifications were buried inside `ProfilePrivacyPanel` with no header bell access.
4. **Orphaned duplicate v0 codebase**:
   - 19 unused files (`src/context/VanaMitraContext.tsx`, `src/types/domain.ts`, `src/components/farmer/FarmerHomeView.tsx`, `src/components/land/FindLandView.tsx`, etc.) remained in `src/` referencing non-existent modules.

### C. Layout, Overflow & Indic Typography Defects
1. **Indic `<html lang>` never synced**: `index.html` hardcoded `lang="en"`, preventing `:lang(kn|hi|te)` typography rules from applying.
2. **Base font size & line height too tight for Indic scripts**: `src/index.css` set `16px` and `line-height: 1.5` instead of `18px` (`20px` for `kn/hi/te`) in `rem` with `>= 1.6` body and `>= 1.35` heading line-height.
3. **External-only Google Fonts**: Offline PWA usage risked tofu boxes because `@fontsource/*` fonts were not bundled locally.
4. **Clipping & overflow risks**:
   - `max-w-[132px] ... truncate` on the header workspace selector in `src/App.tsx` clipped labels.
   - `whitespace-nowrap` on full-width company sidebar buttons (`CompanyPortal.tsx`) and buttons without `min-h-[56px]` / multi-line wrap support.
   - Missing `min-width: 0` and `overflow-wrap: anywhere` on flex/grid containers and raw MSP `<table>` on narrow mobile screens (`FarmerWorkspace.tsx`).
   - No shared `src/components/ui/` primitives (`Screen`, `Card`, `Button`, `Chip`, `Field`, `Sheet`, `Stat`, `EmptyState`).

---

## 3. Changes Made (Verified Refactor Summary)

1. **Core Model & Parcel Ownership (`src/domain/types.ts`, `src/domain/seedData.ts`, `src/domain/modeState.ts`)**:
   - Unified roles into `AppMode = 'farmer' | 'landowner' | 'company'`, `StartIntent`, and `ParcelUsage`.
   - Added `ownerUid`, `operatorUid`, `usage`, `leasedAreaAcres`, and `leasedFromMaskedLabel` on parcels and derived `hasOperatedParcels` so landed vs landless is a data-driven Farmer state.
2. **Server Mode Addition & Security (`server.ts`, `src/services/apiClient.ts`, `firestore.rules`, `firebase-blueprint.json`, `firestore.rules.test.ts`, `src/domain/rules.test.ts`)**:
   - Added `POST /api/modes/add` and `GET /api/modes/audit` with auth check, `admin` rejection, and append-only audit logging.
   - Updated `firestore.rules` to prevent client writes to `modes`, `isAdmin`/claims, and `verificationStatus`, and allow `operatorUid` reads for leased-in parcels.
3. **Routing, Guards & Mode-Specific Shell (`src/domain/routing.ts`, `src/App.tsx`, `src/context/AppContext.tsx`)**:
   - Implemented History API routes (`/farmer/*`, `/owner/*`, `/company/*`, `/admin`), route guards (`"Add this mode?"`, unverified company lock, admin gate), header Mode Chip + Bottom Sheet switcher (never showing Admin), Language Sheet, Notification Sheet, Helping banner, offline timestamp notice, and strict mode-scoped navigation.
4. **Onboarding, UI Primitives & All Workspaces (`src/main.tsx`, `src/index.css`, `src/components/ui/*`, `OnboardingFlow.tsx`, `FarmerWorkspace.tsx`, `LandSeekerPanel.tsx`, `LandownerWorkspace.tsx`, `CompanyPortal.tsx`, `AdminConsole.tsx`, `ProfilePrivacyPanel.tsx`, `Phase3Modules.tsx`, `AgronomyVisuals.tsx`, `LeafletParcelMap.tsx`)**:
   - Bundled self-hosted `@fontsource/*` fonts and Indic `<html lang>` typography (`18px`/`20px`, `line-height: 1.65`, `overflow-wrap: anywhere`).
   - Refactored 5-step onboarding (auto language → skippable 3-card intro → OTP/Google + Helper OTP toggle → 4 goal cards → village profile + DPDP consent) and ≤3-step first-run checklist.
   - Implemented `"Lease out part of this land"` explainer sheet (Farmer → Landowner w/ `"Back to my farm"` banner), `"Farm it myself"` (Landowner → Farmer), proposal acceptance linking `operatorUid`, mobile MSP card stacks, and `z-[1200]` sheets above Leaflet maps.
5. **Cleanup & Docs (`docs/FEATURE_MAP.md`, `docs/FLOW_AUDIT.md`)**:
   - Removed 19 orphaned duplicate legacy files and created `docs/FEATURE_MAP.md`.

---

## 4. Automated Governance Layer Audit (`Guardian` — `G01`–`G08`)

| Check ID | Scope | Implemented Verification & Safeguard |
| :--- | :--- | :--- |
| **G01** | **Company Tier Gate & Disclaimer** | Companies begin at `registered` (`Self-declared`). Automated GSTIN Mod-36 checksum, embedded PAN, state match, CIN/LLPIN parse, duplicate block, and Gemini document extraction promote to `system_checked` (`Documents checked by system · not independently verified`) while explicitly stating checks do NOT confirm GSTN/MCA register existence. |
| **G02** | **3-Bid Cap & Owner Risk Warning** | `system_checked` companies are capped at 3 active bids. Every bid shows landowners `not independently verified`; contact reveal and agreement drafting remain blocked until the owner accepts the risk warning sheet (`POST /api/deals/:id/accept-risk`). |
| **G03** | **Multilingual Moderation & PII Masking** | Public messages, parcels, produce lots, and interest cards pass deterministic + Gemini moderation across `en`/`kn`/`hi`/`te`: phones/emails auto-mask, scam/advance-fee/off-platform payment patterns auto-hide (`risk >= 0.7`), and repeat strikes rate-limit then restrict. |
| **G04** | **N=3 Independent Reports** | 3 independent reports temporarily suspend only the listing (`accountSuspended: false`) or downgrade company trust tier, logged with `"Ask for review"` appeal access. |
| **G05** | **Dispute Freeze & Evidence Pack** | `POST /api/deals/:id/dispute` freezes deal state transitions, shares an identical `DisputeEvidencePack` + `.txt` export, lists Local Revenue & DLSA (`15100`) guidance, and queues `needs_human_review`. |
| **G06** | **Crop Tier & 30-Day Freshness Policy** | `needs_review`/`ai_draft` crops hide numeric cost/yield ranges; `auto_checked` crops show official ICAR/SAU/KVK URLs with `"indicative"` badges. Schemes and MSP hide numeric amounts if fetched `>= 30` days ago. |
| **G07** | **High-Risk Escalation Triage** | Expert tickets about pesticide doses, legal tenure, or financial fraud automatically attach official helplines (`1800-180-1551` / `15100` / `1930`) and set `needs_human_review`. |
| **G08** | **System Console & Dormant Human Roles** | `/system` displays append-only `guardianDecisions`, job runs, connector degraded banner, and typed-confirmation emergency suspend/restore (`SUSPEND <id>` / `RESTORE <id>`), while human roles stay dormant under `HUMAN_REVIEW_ENABLED=false`. |

