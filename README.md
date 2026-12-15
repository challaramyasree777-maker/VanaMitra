<p align="center">
  <img src="public/icon.svg" alt="VanaMitra" width="76" />
</p>

<h1 align="center">VanaMitra</h1>

<p align="center">
  <strong>Your Land. Your Decisions. Better Farming.</strong><br/>
  A multilingual agricultural companion for farmers, landowners, and agro businesses across India.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-3178C6?logo=react&logoColor=white" alt="React and TypeScript" />
  <img src="https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933?logo=nodedotjs&logoColor=white" alt="Node and Express" />
  <img src="https://img.shields.io/badge/Database-Firebase%20Firestore-FFCA28?logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/AI-Gemini-4285F4?logo=googlegemini&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/App-Installable%20PWA-5A0FC8?logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/Languages-8-0F766E" alt="Eight languages" />
</p>

<p align="center">
  <img src="docs/evidence/en_1440.png" alt="VanaMitra desktop application" width="88%" />
</p>

<p align="center">
  <img src="docs/evidence/en_390.png" alt="VanaMitra mobile application" width="24%" />
</p>

---

## 01 · Overview

**VanaMitra** brings farm intelligence and agricultural land partnerships into one connected application. It is built around three distinct user workspaces: **Farmer**, **Landowner**, and **Agro Company**. Each workspace has its own navigation, workflows, and access boundaries, while shared services handle identity, data, AI assistance, and governance.

Farmers can manage parcels, explore crop suitability, review soil and weather information, compare market context, and maintain farm records. Landowners can list land with controlled visibility and review private offers. Agro businesses can discover owner-permitted land, submit offers, and manage procurement workflows.

The application is designed for mobile use, supports eight Indian languages, and includes an installable Progressive Web App (PWA) with selected offline workflows.

> **Data principle:** A number should not look authoritative just because it appears on a dashboard. VanaMitra labels information as `LIVE`, `CACHED`, `SAMPLE`, `AI ESTIMATE`, or `UNAVAILABLE` so users can understand its source and limitations.

## 02 · The problem VanaMitra addresses

Agricultural decisions often require information that is scattered across different services and difficult to interpret. At the same time, discovering land or buyers can require people to reveal sensitive details before they know whether an opportunity is genuine.

VanaMitra approaches these problems through three connected workflows:

| Challenge | Product response |
|---|---|
| Farm decisions need parcel context, understandable guidance, and market information | Parcel records, crop and soil tools, weather and mandi connectors, farm planning, and multilingual assistance |
| Landowners need to discover opportunities without publishing exact location and contact details | Private-by-default land information, visibility controls, approximate public location, and risk-gated offer workflows |
| Agro businesses need a structured way to discover permitted land and coordinate procurement | Requirement-based land matching, private offers, trust disclosures, procurement rates, and produce orders |

## 03 · The product workflow

~~~mermaid
flowchart TD
    A["Choose language and sign in"] --> B{"Select workspace"}
    B --> C["Farmer"]
    B --> D["Landowner"]
    B --> E["Agro Company"]
    C --> F["Manage parcels and farm records"]
    F --> G["Review soil, crops, weather and mandi context"]
    G --> H["Plan cultivation or discover permitted land"]
    D --> I["Create a land listing"]
    I --> J["Choose private, confidential or public visibility"]
    J --> K["Review and negotiate private offers"]
    E --> L["Discover owner-permitted parcels"]
    L --> M["Match requirements and submit offers"]
    M --> N["Manage procurement and produce orders"]
    H --> O["Shared data, identity and governance services"]
    K --> O
    N --> O
~~~

## 04 · Core capabilities

### 🌱 Farmer workspace

- **Parcel management and area conversion** — maintain farm parcel details and convert between acres, guntas, cents, and supported area units.
- **Soil intelligence** — keep photo-based AI observations, regional SoilGrids estimates, and Soil Health Card values in separate views rather than treating them as interchangeable measurements.
- **Crop viability and cultivation guidance** — evaluate crop suitability and explore a 12-stage cultivation guide.
- **Cost-to-profit planning** — use deterministic calculations for break-even and `P10 / P50 / P90` scenario ranges. AI is not used as the source of financial calculation values.
- **Weather and mandi context** — connect to parcel weather forecasts, Agmarknet market prices, and optional CEDA data.
- **Schemes and MSP references** — view sourced government scheme and minimum support price information with freshness context.
- **Crop health checks** — receive image-based possibilities labelled as `AI ESTIMATE`; the workflow avoids presenting an AI observation as a confirmed diagnosis.
- **Farm diary and expenses** — record activities and expenses, with an IndexedDB-backed offline draft workflow.
- **Land discovery** — review owner-permitted land, send Interest Cards, and create Land Wanted posts.

### 🏡 Landowner workspace

- **Five-step land offer wizard** — create a land listing through a guided workflow.
- **Visibility controls** — select `private`, `confidential`, or `public` listing visibility.
- **Location privacy preview** — compare exact private parcel information with an approximate public location (around a 3 km privacy radius).
- **Private offers inbox** — compare offers, counter, shortlist, and review risk disclosures before contact details are revealed.
- **Deal and dispute records** — freeze a disputed deal and create a downloadable text evidence pack from recorded deal events.

### 🏢 Agro Company workspace

- **Land discovery and matching** — find parcels that owners have permitted for discovery and match them against business requirements.
- **Private offers** — submit and manage offers while owner-sensitive information remains protected until the required risk acknowledgement.
- **Optional document checks** — structural GSTIN, PAN, and CIN checks plus document extraction can upgrade a company to the `system_checked` tier.
- **Procurement and orders** — publish procurement rates and manage produce-order workflows.

> **Trust-tier boundary:** `system_checked` means the platform's automated checks have run. It does **not** mean the company has been independently verified against a government registry.

### 🗣️ Voice Copilot and eight languages

The application interface supports Kannada (`kn`), Hindi (`hi`), Telugu (`te`), English (`en`), Tamil (`ta`), Marathi (`mr`), Bengali (`bn`), and Malayalam (`ml`).

The Voice Copilot has a layered fallback design:

1. Gemini Live for supported real-time voice sessions.
2. Gemini / optional Groq push-to-talk processing.
3. Browser speech recognition and speech synthesis where the browser supports them.
4. A deterministic offline command grid for supported actions.

Voice actions are scoped to the active role. Sensitive actions and fields require additional confirmation or must be completed on screen.

## 05 · Data honesty, privacy, and safety

### Data labels

| Label | Meaning | How to interpret it |
|---|---|---|
| `LIVE` | Retrieved from a connected source | Check the displayed source and retrieval time |
| `CACHED` | Previously retrieved value is being reused | The value may be older than a live reading |
| `SAMPLE` | Example or fallback data | Not a live observation; do not use as a current market or field reading |
| `AI ESTIMATE` | Model-generated observation | An estimate, not a lab result or confirmed diagnosis |
| `UNAVAILABLE` | No usable value could be retrieved | The application should not invent a replacement value |

### Land and account privacy

- Exact parcel information is separated from approximate location data used for discovery.
- Land listings have explicit visibility settings; private information is not intended to be publicly exposed by default.
- Offer and contact-reveal flows include permission and risk-acknowledgement boundaries.
- Company trust labels distinguish registration from automated document checks.
- System Owner controls are restricted to verified accounts allowed by `OWNER_EMAILS`.

### Application safeguards

- Firebase ID-token verification is applied to authenticated server workflows.
- Request bodies are validated with Zod schemas and route-aware size limits.
- The server configures security headers and restricted CORS.
- AI calls have rate-limit and daily budget controls, with an owner-controlled AI kill-switch.
- Guardian governance decisions and supported operational events are recorded for review.
- Demo workflows are isolated from authenticated AI endpoints and use local sample data.

## 06 · System architecture

The application separates the role-based user experience from server-side integrations and governance. Firebase provides identity, database, and storage services; the Express server coordinates protected application APIs, AI calls, and external data connectors.

~~~mermaid
flowchart TB
    USER["Farmer · Landowner · Agro Company"]
    subgraph CLIENT["Client · React 19 / TypeScript / Vite PWA"]
      UI["Role-specific workspaces"]
      I18N["8-language interface"]
      OFFLINE["IndexedDB · service worker"]
      MAP["Leaflet maps · Recharts"]
      UI --- I18N
      UI --- OFFLINE
      UI --- MAP
    end
    subgraph SERVER["Server · Node.js / Express"]
      API["Validated application APIs"]
      AUTH["Firebase token verification"]
      AI["Gemini services · optional Groq fallback"]
      CONNECTORS["Agricultural and geospatial connectors"]
      GUARDIAN["Guardian · quotas · governance"]
      API --- AUTH
      API --- AI
      API --- CONNECTORS
      API --- GUARDIAN
    end
    subgraph FIREBASE["Firebase services"]
      FIREAUTH["Authentication"]
      FIRESTORE[("Cloud Firestore")]
      STORAGE["Cloud Storage"]
    end
    USER --> CLIENT
    CLIENT <--> API
    CLIENT <--> FIREAUTH
    CLIENT <--> FIRESTORE
    CLIENT <--> STORAGE
    SERVER <--> FIRESTORE
~~~

### Main system components

| Component | Responsibility |
|---|---|
| **React client** | Role workspaces, routing, responsive UI, localization, maps, charts, and PWA behaviour |
| **Express server** | API routes, Firebase token verification, schema validation, security middleware, and server-side orchestration |
| **Firebase** | Authentication, Cloud Firestore persistence, and file storage |
| **AI services** | Ask Mitra, soil and crop image workflows, translation, agreement drafting, and voice features |
| **External connectors** | Weather, mandi prices, regional soil data, nearby facilities, and satellite NDVI |
| **Guardian** | Automated moderation and trust checks, deal protections, usage controls, and System Owner oversight |

## 07 · Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| UI and visualisation | Motion, Lucide React, Leaflet, Recharts |
| Localisation | i18next, react-i18next |
| PWA and local persistence | vite-plugin-pwa, Workbox, IndexedDB via `idb` |
| Backend | Node.js 22+, Express, WebSocket (`ws`) |
| Validation and security | Zod, Firebase Admin, Helmet, restricted CORS |
| Identity and data | Firebase Authentication, Cloud Firestore, Firebase Storage |
| AI | Google GenAI SDK; optional Groq integration |
| External data | Open-Meteo, Agmarknet / data.gov.in, CEDA (optional), ISRIC SoilGrids, OpenStreetMap Overpass, Copernicus Sentinel-2 |
| Containerisation | Docker |

## 08 · Repository structure

```text
VanaMitra/
├── data/
│   ├── curated/              # Curated crop information
│   └── manifest.json         # Dataset registry and checksums
├── docs/
│   ├── evidence/             # UI screenshots and verification evidence
│   ├── API.md                # Backend API reference
│   ├── FEATURE_MAP.md        # Feature-to-route map
│   ├── GOVERNANCE.md         # Guardian and trust architecture
│   ├── VOICE.md              # Voice Copilot design and limitations
│   ├── DATA_STATUS.md        # Connector and model status
│   ├── RUNBOOK.md            # Operations and verification commands
│   └── FINAL_REPORT.md       # Engineering verification report
├── public/                   # PWA icons and static assets
├── scripts/                  # Data utilities, i18n checks, ML pipeline
├── server/
│   ├── config/               # Runtime AI model discovery
│   ├── services/             # AI, voice, connectors, and shared stores
│   └── security.ts           # Server security middleware and schemas
├── src/
│   ├── components/           # Feature and shared UI components
│   ├── domain/               # Calculators, agronomy, validation, governance
│   ├── i18n/                 # Localisation setup and language resources
│   ├── roles/                # Farmer, landowner, and company workspaces
│   ├── services/             # API, Firebase, and offline services
│   ├── shared/               # Shared context, domain, and UI utilities
│   ├── system/               # System Owner console
│   └── voice/                # Voice context, actions, and language detection
├── tests/                    # Rules, voice, and end-to-end tests
├── server.ts                 # Express server and API routes
├── package.json
└── vite.config.ts
```

## 09 · Run locally

### Prerequisites

- Node.js **22 or later** and npm.
- A Firebase project configured for the authentication providers and services you intend to use.
- API credentials for optional integrations you want to enable.

### 1. Clone and install

```bash
git clone https://github.com/challaramyasree777-maker/VanaMitra.git
cd VanaMitra
npm install
```

### 2. Configure environment variables

Create a local environment file from the template:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Add the credentials required for your chosen integrations. Do not commit real secrets.

The Firebase web configuration is read from `firebase-applet-config.json`. For a separate Firebase project or fork, update it with the correct web-app configuration and Firestore database ID. Enable the authentication methods you plan to use and configure Firestore and Storage rules for that project.

### 3. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Build and run the production server locally

```bash
npm run build
npm run start
```

The Express server serves the production build. The default port is `3000`; set `PORT` to override it.

### Docker

A production Dockerfile is included:

```bash
docker build -t vanamitra .
docker run --rm -p 8080:8080 --env-file .env vanamitra
```

Then open [http://localhost:8080](http://localhost:8080). The container includes a health check against `/api/health`.

## 10 · Configuration reference

The complete template is in [`.env.example`](.env.example). Common variables include:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Gemini advisory, vision, translation, speech, and voice workflows |
| `GROQ_API_KEY` | Optional voice and soil-vision fallback workflows |
| `APP_URL` | Public app origin for CORS and scheduled-job audience checks |
| `OWNER_EMAILS` | Verified email allowlist for System Owner access |
| `DATA_GOV_IN_API_KEY` | Live Agmarknet mandi-price connector |
| `CEDA_API_KEY` | Optional CEDA market-history connector |
| `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` | Sentinel-2 data access |
| `JOB_SECRET` | Shared-secret option for scheduled job authentication |
| `EMAIL_SMTP_USER` / `EMAIL_SMTP_APP_PASSWORD` | Optional Gmail SMTP delivery |
| `RESEND_API_KEY` | Optional Resend email delivery fallback |
| `VITE_RECAPTCHA_SITE_KEY` | Optional Firebase App Check reCAPTCHA v3 key |
| `DAILY_GEMINI_CALL_CAP` | Daily Gemini request budget; defaults to `1500` |

Integrations that require credentials may show an unavailable or labelled fallback state until they are configured. Firebase client configuration is handled separately in `firebase-applet-config.json`.

## 11 · External data and model status

Connector availability depends on credentials, upstream services, and the time of the request. The following reflects the recorded status in [`docs/DATA_STATUS.md`](docs/DATA_STATUS.md), not a guarantee of current availability:

| Source / model | Recorded status | Fallback or limitation |
|---|---|---|
| Open-Meteo weather | Live connector observed | `LIVE → CACHED → UNAVAILABLE`; no sample weather values |
| Agmarknet / data.gov.in | Live Karnataka records observed with API key | Cached snapshots or clearly labelled sample data when required |
| Copernicus Sentinel-2 | Live NDVI connector observed with credentials | Real accounts use live, cached, or unavailable states; no fabricated satellite readings |
| OpenStreetMap / Leaflet | Live map and nearby-facility integration | Map tiles and nearby results depend on upstream availability |
| ISRIC SoilGrids | Upstream timeout / 503 in the recorded check | Unavailable state is shown rather than inventing a live result |
| Local crop-disease ML pipeline | `NOT_TRAINED` | Current crop-leaf visual workflow uses Gemini Vision and is labelled `AI ESTIMATE` |

The local training pipeline is present under `scripts/ml/`, but the repository's model card records that the local model has not been trained. This README does not claim a locally trained production disease model or measured prediction accuracy.

## 12 · Verification and quality checks

The results below are taken from [`docs/FINAL_REPORT.md`](docs/FINAL_REPORT.md). They are recorded engineering results, not a claim that a hosted CI workflow ran for every commit.

| Check | Recorded result | Notes |
|---|---|---|
| `npm run typecheck` | **PASS** | TypeScript check |
| `npm run lint` | **PASS** | TypeScript and ESLint |
| `npm test` | **PASS · 31/31** | Domain and voice unit tests |
| `npm run i18n:check` | **PASS** | 1,476 keys across each of 8 locales |
| `npm run rules:test` | **PASS · 8/8 + Storage** | Structural rules checks; Firebase emulator was not available in the recorded environment |
| `npm run voice:golden` | **PASS · 285/285** | Multilingual voice golden suite |
| `npm run voice:tts-roundtrip` | **WARN** | Configured TTS model unavailable; browser speech synthesis fallback was active |
| `npm run build` | **PASS** | Production PWA build completed |
| `npm run e2e:flows` | **PASS** | Main user flows and start paths |
| `npm run e2e:overflow` | **PASS** | Responsive layout and text-scale checks |
| `npm run offline:test` | **PASS** | PWA manifest, service worker, and offline diary workflow |
| `npm run e2e:a11y` | **PASS · 0 serious/critical** | Recorded axe-core audit |
| `npm run e2e:buttons` | **PASS · 68/68** | Visible button interaction audit |
| `npm run e2e:english-leak` | **FAIL** | Remaining proper nouns and OpenStreetMap attribution were detected by the check |

Some environment-level checks were not run in the recorded session because Docker and Firebase CLI tooling were unavailable. See the [Final Engineering Report](docs/FINAL_REPORT.md) and [Runbook](docs/RUNBOOK.md) for context.

### Useful commands

```bash
npm run typecheck
npm run lint
npm test
npm run i18n:check
npm run rules:test
npm run voice:golden
npm run voice:tts-roundtrip
npm run e2e:flows
npm run e2e:overflow
npm run e2e:english-leak
npm run e2e:a11y
npm run e2e:buttons
npm run offline:test
npm run build
```

## 13 · Known limitations and boundaries

- External data sources can time out, require credentials, or return cached values. The interface should be interpreted using its source and freshness labels.
- SoilGrids was unavailable in the recorded connector check because its upstream request timed out / returned 503.
- The standalone crop-disease ML training pipeline has not produced a trained model. Image-based crop-health output currently uses Gemini Vision as an `AI ESTIMATE`.
- The recorded TTS round-trip check reported that the configured TTS model was unavailable; browser speech synthesis is the fallback where supported.
- The English-leak end-to-end check still reports proper nouns and map attribution strings. It is listed as a failure rather than hidden as a pass.
- Automated company document checks do not establish independent government registry verification.
- AI-generated guidance is informational. Soil image observations are not laboratory tests, and crop-health image outputs are not a substitute for expert diagnosis.
- A passing structural Firestore rules test is not the same as a live production Firebase security assessment.

## 14 · Documentation

| Document | Description |
|---|---|
| [Feature Map](docs/FEATURE_MAP.md) | Feature-to-route map, workspaces, and data collections |
| [API Reference](docs/API.md) | Server endpoints, authentication tiers, and integrations |
| [Governance](docs/GOVERNANCE.md) | Guardian checks, trust tiers, moderation, and scheduled jobs |
| [Voice Architecture](docs/VOICE.md) | Voice transports, language detection, confirmations, and limitations |
| [Data Status](docs/DATA_STATUS.md) | Connector and model status |
| [Model Card](docs/MODEL_CARD.md) | Crop-disease ML pipeline and model status |
| [Runbook](docs/RUNBOOK.md) | Local operations, verification, and deployment notes |
| [Architecture Audit](docs/AUDIT.md) | Codebase audit and implementation notes |
| [Final Engineering Report](docs/FINAL_REPORT.md) | Completed work and recorded verification results |
| [License Notes](docs/LICENSES.md) | Third-party data and dependency license notes |

---

<p align="center">
  <strong>VanaMitra</strong><br/>
  <em>Make better-informed farm decisions. Build safer land partnerships.</em>
</p>