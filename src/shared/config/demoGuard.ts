/**
 * Demo / sandbox entry points are strictly disabled in all production builds.
 * Vite statically replaces `import.meta.env.DEV` with `false` at build time,
 * so even if `VITE_ENABLE_DEMO=true` were accidentally set in production,
 * `IS_DEMO_ENABLED` evaluates to `false` and demo UI is stripped from `dist/`.
 */
export const IS_DEMO_ENABLED = Boolean(
  import.meta.env?.DEV && import.meta.env?.VITE_ENABLE_DEMO === 'true'
);

