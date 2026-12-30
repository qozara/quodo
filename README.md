# Quodo (`@quodo/*`)

> ⚠️ **Qozara Canary Environment — Experimental & Unstable by Design**
> `Quodo` is Qozara Lab's permanent **Canary & Reference Progressive Web App** (`app.quodo.qozara.org`). Cross-cutting Qozara capabilities (`@qozara/pwa-agent-bridge`, `@qozara/cloud-sync-google`, `@qozara/google-auth`, `@qozara/ai-client`, `@qozara/pwa-update`) are dogfooded and validated here before graduating to production applications (`Quozen` and `Quomida`). It is not intended for mission-critical end-user task storage.

---

## Architecture & Workspace Packages

| Workspace | Description |
| :--- | :--- |
| **`packages/domain-core`** | Task & List domain models, RxDB JSON Schemas, deterministic `TaskQuickParser`, and accent-insensitive Levenshtein `ListMatcher` / `OpenTaskMatcher`. |
| **`packages/i18n-locales`** | Complete English (`en`) and Spanish (`es`) locale dictionaries with strict TypeScript key parity. |
| **`packages/cloud-providers`** | `QuodoGoogleCloudSyncProvider` built on `@qozara/cloud-sync-google` (`tasks` & `lists` in a `Quodo Tasks` Google Sheet + `user_settings` in `appDataFolder/settings.json`). |
| **`packages/ai-services`** | Smart AI Quick-Add & Task Breakdown built on `@qozara/ai-client` (`createGenAiToolResolver` + `createCompositeAiResolver`). |
| **`apps/webapp`** | Local-first React 19 + RxDB 17 + Tailwind v4 PWA integrating `@qozara/google-auth`, `@qozara/pwa-update`, and `@qozara/pwa-agent-bridge` (`add_tasks`, `complete_task`). |

---

## Development & Verification

```bash
npm install
npm run check                  # Workspace TypeScript checks
npm test                       # Vitest unit, domain, sync, and UI tests
npm run test:web:e2e           # Playwright E2E browser suite
npm run build                  # Production monorepo + PWA bundle build
npm audit --audit-level=high   # Zero high/critical vulnerabilities
```

---

## Infrastructure & Deployment

Infrastructure for this project (Vercel project, custom domains, environment variable schema, and Cloudflare DNS) is managed declaratively in [`qozara/infra`](https://github.com/qozara/infra) under `stacks/quodo/` (powered by `modules/qozara-app`).

- **Domains:** `app.quodo.qozara.org` (preview: `preview.app.quodo.qozara.org`).
- **Env var values:** OpenTofu tracks variable names and targets only; set or rotate secret values via `vercel env add`.
- **Preview & production flow:** Push an open PR branch to `staging` (`git push --force-with-lease origin HEAD:refs/heads/staging`) to test on `preview.*`, merge to `main` after CI passes for production deployment, and use `vercel rollback` if a release needs to be reverted.
