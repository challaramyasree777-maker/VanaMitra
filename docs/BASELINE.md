# VanaMitra Baseline Results (Pre-Edit Snapshot)

Recorded before modifying any application source files on 2026-12-10.

## Environment & Tooling
- **OS**: Windows (PowerShell 5.1)
- **Node.js**: v24.20.0
- **npm**: 11.19.0
- **Python**: 3.11.9
- **Java**: 21.0.12.1 LTS
- **Firebase CLI**: Not installed globally (`firebase` command not found)
- **Git**: No `.git` repository existed in export
- **Free Disk Space (C:)**: 43.07 GB
- **`.env.local` Key Presence** (values omitted):
  - `GEMINI_API_KEY`: `<SET>`
  - `OWNER_EMAILS`: `<SET>`
  - `DATA_GOV_IN_API_KEY`: `<SET>`
  - `CEDA_API_KEY`: `<SET>`
  - `COPERNICUS_CLIENT_ID`: `<SET>`
  - `COPERNICUS_CLIENT_SECRET`: `<SET>`
  - `KAGGLE_API_TOKEN`: `<SET>`
  - `EMAIL_SMTP_USER`: `<EMPTY>`
  - `EMAIL_SMTP_APP_PASSWORD`: `<EMPTY>`

## Baseline Command Results

| Check | Command | Exit Code | Result & Notes |
| :--- | :--- | :---: | :--- |
| Install | `npm install` | 1 | **FAIL** (`ERESOLVE`): `typescript@7.0.2` conflicts with `typescript-eslint@8.75.0` (`peer typescript@">=4.8.4 <6.1.0"`). |
| Install (workaround) | `npm install --legacy-peer-deps` | 0 | **PASS** (added 805 packages, 812 audited). |
| Typecheck | `npm run typecheck` | 0 | **PASS** (`tsc --noEmit`). |
| Lint | `npm run lint` | 0 | **PASS** (`tsc --noEmit && eslint .`). |
| Unit Tests | `npm test` | 0 | **PASS** (31/31 tests across `src/domain/*.test.ts` and `src/voice/*.test.ts`). |
| i18n Parity | `npm run i18n:check` | 0 | **PASS** (1,473 keys across 8 locales). |
| Rules Test | `npm run rules:test` | 1 | **FAIL** (`spawnSync npx ENOENT` in `tests/rules.check.ts` on Windows; also uses POSIX `which java`). |
| Voice Golden | `npm run voice:golden` | 0 | **PASS** (45/45 = 100.0%). |
| Production Build | `npm run build` | 1 | **FAIL**: `[vite]: Rolldown failed to resolve import "react-is"` from `recharts/es6/util/ReactUtils.js`; also main chunk `index-*.js` is `2,701.07 kB`. |
| Dependency Audit | `npm audit --audit-level=moderate` | 1 | **FAIL**: 4 moderate vulnerabilities (`glob <=14.0.5`, `minimatch 7.0.0 - 11.0.7` via `vite-plugin-pwa -> workbox-build`). |

