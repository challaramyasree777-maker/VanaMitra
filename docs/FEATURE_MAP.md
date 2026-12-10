# VanaMitra Feature Map (`feature → mode → route → nav location → Firestore collections`)

> Every feature has **one canonical home**. Governance runs automatically via **Guardian**. Only the System Owner (`OWNER_EMAILS`) accesses `/system`.

| Feature | Mode | Canonical Route | Nav Location | Firestore Collections / Endpoints |
| :--- | :--- | :--- | :--- | :--- |
| **Onboarding & Open Auth (Google, Email Link, Email/Password, Phone OTP, Try Demo Sandbox)** | Pre-auth | `/` (when signed out) | Full-screen wizard | `users`, `/api/auth/resolve-session`, IndexedDB demo sandbox |
| **Farmer Home (Landed Dashboard / Landless "Find land to farm")** | `farmer` | `/farmer/home` | Bottom Tab 1 (`Home`) | `users`, `landParcels` (`operatorUid == me`), `mandiPrices` |
| **My Farm Plots, Add Parcel, Lease Out Flow** | `farmer` | `/farmer/farm` | Bottom Tab 2 (`My Farm`) | `landParcels`, `parcelPrivateDetails`, `POST /api/modes/add` |
| **Soil Intelligence (AI Visual vs SoilGrids vs SHC Lab)** | `farmer` | `/farmer/farm?tool=soil` | My Farm → `Soil Intelligence` | `soilAnalyses`, `/api/ai/soil`, `/api/geo/soilgrids` |
| **Two-Way Crop Viability & 12-Stage Calendar** | `farmer` | `/farmer/farm?tool=crops` | My Farm → `Crop Viability & 12 Stages` | `crops` (`ai_draft` / `auto_checked` / `needs_review`) |
| **Crop Health Visual Check & Automated KVK Escalation** | `farmer` | `/farmer/farm?tool=health` | My Farm → `Crop Disease Check` | `cropHealthReports`, `expertTickets`, `/api/tickets/triage` |
| **Farmer 3-Tab Ledger (Plan · Crop Plan · Books) & Mandi** | `farmer` | `/farmer/ledger` | Bottom Tab 3 (`Ledger`) | `farmActivities`, `mandiPrices`, IndexedDB offline queue |
| **Government Schemes & CACP MSP Reference (30-Day Freshness)** | `farmer` | `/farmer/farm?tool=schemes` | My Farm → `Schemes & MSP` | `schemes`, `mspReference` |
| **Sentinel-2 NDVI & FPO Collectives** | `farmer` | `/farmer/farm?tool=phase3` | My Farm → `Satellite & FPO` | `/api/phase3/ndvi`, `fpoGroups` |
| **Land Offers, Find Land, Caretaker Profile & Land Wanted** | `farmer` | `/farmer/offers` | Bottom Tab 4 (`Land Offers`) | `landParcels` (`visibility != 'private'`), `landProposals`, `landWantedPosts` |
| **Multilingual Voice Copilot & Ask Mitra Drawer** | `farmer` / `landowner` / `company` | Drawer overlay | Header button + floating mic | `/api/ai/ask-mitra`, `/api/voice/live-ws` |
| **Landowner Home & Lease Rates Reference** | `landowner` | `/landowner/home` | Bottom Tab 1 (`Home`) | `landParcels` (`ownerUid == me`), `bids`, `deals` |
| **My Land 5-Step Offer Wizard, Private Vault, Visibility & Exact vs ~3 km Preview** | `landowner` | `/landowner/land` | Bottom Tab 2 (`My Land`) | `landParcels`, `parcelPrivateDetails`, Firebase Storage `/parcels/*/photos/*` |
| **Landowner Offers & AI-Translated Deal Threads** | `landowner` | `/landowner/offers` | Bottom Tab 3 (`Offers`) | `landBids`, `deals`, `messages`, `/api/deals/:id/accept-risk`, `/api/deals/:id/dispute` |
| **Company Home & Trust Banner** | `company` | `/company/home` | Bottom Tab 1 (`Home`) | `companies`, `trustSignals` |
| **Company Find Land & AI Matching** | `company` | `/company/find-land` | Bottom Tab 2 (`Find Land`) | `landParcels`, `/api/ai/match-land` |
| **Company My Offers (Silent Bids & Deals)** | `company` | `/company/offers` | Bottom Tab 3 (`My Offers`) | `landBids`, `deals`, `/api/bids/submit`, `/api/deals/:id/dispute` |
| **Company Orders & Procurement** | `company` | `/company/orders` | Bottom Tab 4 (`Orders`) | `procurementRates`, `produceListings`, `produceOrders` |
| **Company Profile, Optional Document Checks & Contact VanaMitra** | `company` | `/company/profile` | Bottom Tab 5 (`Company Profile`) | `companies`, `/api/companies/verify`, `/api/owner-inbox` |
| **Explicit Role Switcher, Language, PIN & DPDP** | `farmer` / `landowner` / `company` | `/*/me` | `Me` / Profile | `users`, `POST /api/modes/add`, `notifications` |
| **Guardian System Owner Console** | System Owner (`OWNER_EMAILS`) | `/system` | `Me → Open System Console` | `guardianDecisions`, `jobRuns`, `ownerInboxMessages`, `/api/governance/*` |
