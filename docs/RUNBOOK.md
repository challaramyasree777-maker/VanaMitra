# VanaMitra Operations & Deployment Runbook

## 1. Local Development & Production Start
```bash
npm install
npm run build
npm run start   # starts server.ts --prod on PORT (default 3000)
```

## 2. Verification & Quality Gates
- `npm run typecheck` — TypeScript strict check
- `npm run lint` — TypeScript + ESLint
- `npm test` — 31 unit tests (`src/domain/*.test.ts`, `src/voice/*.test.ts`)
- `npm run i18n:check` — 8-locale parity check (1,476 keys across `kn, hi, te, en, ta, mr, bn, ml`)
- `npm run rules:test` — Firestore Dirty Dozen & Guardian rules structural verification (Java 21 detected)
- `npm run voice:golden` — 285-case multilingual Voice Copilot golden suite (100% pass)
- `npm run data:fetch` / `npm run data:report` — Kaggle open-license dataset sync & `docs/KAGGLE_REPORT.md`
- `npm run e2e:flows` — Playwright E2E flows (4 start paths + Flows 1–6)
- `npm run e2e:overflow` — Playwright 320–1440px × 4 languages × 150% font scale overflow audit
- `npm run offline:test` — PWA manifest, service worker & offline IndexedDB diary sync check

## 3. Incident Response & Emergency Controls
1. **AI Cost Spike / Abuse**: Sign in as `OWNER_EMAILS` admin, open `/system` -> `AI & Inbox` -> click **Trip AI Kill-Switch** (calls `POST /api/governance/ai-kill-switch`).
2. **Listing / Company Abuse**: In `/system` -> `Emergency Override`, suspend target listing or company (`N=3` independent reports also auto-suspend listings only).
3. **Scheduled Jobs**: Configure Cloud Scheduler with `JOB_SECRET` header (`x-job-secret`) hitting `/api/jobs/data-health`, `/api/jobs/mandi-sync`, `/api/jobs/owner-digest`.
4. **Container Build**:
   ```bash
   docker build -t vanamitra-app .
   docker run -p 8080:8080 --env-file .env.local vanamitra-app
   ```

