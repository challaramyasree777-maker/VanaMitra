# VanaMitra Agent Rules

- **Full Spec**: Always follow `docs/MASTER_SPEC.md` (source of truth for Phases 0–7, global rules G1–G10, and reporting).
- **Autonomy**: Execute end-to-end without stopping or asking for confirmation. Record ambiguities/choices in `docs/DECISIONS.md`, track checklist in `docs/PROGRESS.md`, and commit after every phase.
- **Secrets & Safety**: Read `.env.local` for key presence only; NEVER print, log, or commit secret values. No `sudo`, no system-package installs, no `gcloud`/`firebase deploy`, no pushing to remotes, no force-push.
- **Data Honesty & Determinism**: Badge every user-facing number (`LIVE`, `CACHED`, `SAMPLE`, `AI ESTIMATE`, `UNAVAILABLE`) with source and date. Deterministic math in `src/shared/domain` (never let LLMs invent numbers).
- **Evidence**: Never claim PASS without running checks/tests; save evidence under `docs/evidence/`. No fabricated dataset/model claims—everything must match `data/manifest.json`.
- **UI & i18n**: Mobile-first (`>=56px` tap targets, Listen button), 8 locales (`kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml`) with `npm run i18n:check` passing, no hardcoded UI strings.
- **Code & Concurrency**: Use `npm` only. Keep `AppContext`, huge workspaces, and `server.ts` edits sequential; use parallel subagents only for independent folders (`scripts/data`, `scripts/ml`, `docs`, `i18n`).

