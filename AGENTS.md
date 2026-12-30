# AGENTS.md — AI Coding Agent Guidelines & Repository Invariants

This document defines operational guidelines, architectural constraints, and non-negotiable invariants for AI coding agents working in this repository.

---

## Critical Repository Invariants (Do Not Break)

1. **Security-First Priority & Zero-Vulnerability Policy (NON-NEGOTIABLE)**:
   - Run `npm audit --audit-level=high`, `gitleaks`, and `semgrep` (via `verify-gates.sh`) before committing, pushing, or declaring a task complete.
   - Never hardcode API keys, tokens, or secrets; never stage `.env` files (use `.env.example` / `.env.sample` with placeholder values only).

2. **Package & Architectural Boundaries**:
   - Keep pure domain packages isomorphic (no DOM APIs, UI frameworks, or environment-specific drivers unless explicitly scoped).
   - Respect explicit adapter/port boundaries between core logic, transport/storage providers, and UI layers.

3. **Test-Driven Development (`Red -> Green -> Refactor`)**:
   - Write failing unit/integration tests *before* modifying production logic.
   - Never delete, skip (`.skip`), or weaken assertions in existing tests to force a passing suite.

4. **GitFlow Branching & Protected `main` Policy**:
   - `main` (and `master`) is a protected branch. Direct commits or pushes to `main` are forbidden.
   - Implement all changes on dedicated branches (`feature/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`) and open a Pull Request.
   - **Staging Pointer Invariant:** `staging` is an ephemeral Vercel `preview.*` pointer—push PR commits for UAT via `git push --force-with-lease origin HEAD:refs/heads/staging` (never commit directly to or open PRs against `staging`), and let `.github/workflows/sync-staging.yml` unconditionally reset `origin/staging` to `origin/main` on every merge to `main`.

5. **No Ephemeral Plans or Generated Data in Git**:
   - Do not commit `implementation_plan.md`, `.DS_Store`, or generated data/database artifacts (`.sqlite`, `.sqlite3`, `.ndjson`, `.db`).
   - Official documentation belongs in `docs/`, Architectural Decision Records in `docs/adr/`, and Tier A living specs in `openspec/`.

6. **Zero Workstation Path / PII Leakage (NON-NEGOTIABLE)**:
   - Tracked files (code, tests, docs, ADRs, scripts) MUST NEVER contain absolute local workstation paths (OS user home directories or `file:///` absolute URIs) or personal PII.
   - Always use repository-relative paths (`./...`) or environment variables (`$HOME`).

7. **Accessibility & Localization (when UI is present)**:
   - Maintain WCAG 2.2 compliance (semantic HTML, keyboard focus visibility, `44x44px` touch targets, `aria-live="polite"` status updates).
   - Keep localization dictionaries (`en`/`es` if present) 100% synchronized.

---

## Tiered Delivery Workflow

- **Tier B (Standard features / bug fixes):** Concise inline plan -> TDD (`Red -> Green -> Refactor`) -> `verify-gates.sh`.
- **Tier A (Multi-package, schema, or cross-repo changes):** OpenSpec (`/openspec-propose` -> `/openspec-apply-change` -> `/openspec-verify-change` -> `/openspec-archive-change`) + Git worktree isolation for parallel streams + independent fresh-context review before PR.

---

## Verification Command Registry

```bash
# Run deterministic SDLC quality gates (branch, leaks, gitleaks, typecheck, lint, audit, semgrep, tests, build)
~/.config/agent-harness/core/scripts/verify-gates.sh "$(pwd)"

# Run deterministic non-breaking dependency & strict npm audit maintenance (use --all .. for multi-repo)
~/.config/agent-harness/core/scripts/deps-maintain.sh --repo "$(pwd)"

# Project checks (customize per repository)
npm run check
npm run lint
npm test
npm run build
```

---

## Key File Map

| System Component | File Path |
| :--- | :--- |
| Domain Models, Schemas, Parser & Matchers (`@quodo/domain-core`) | `packages/domain-core/` |
| English & Spanish Dictionaries (`@quodo/i18n-locales`) | `packages/i18n-locales/` |
| Google Drive / Sheets Sync Adapter (`@quodo/cloud-providers`) | `packages/cloud-providers/` |
| In-App AI Task Breakdown (`@quodo/ai-services`) | `packages/ai-services/` |
| Canary PWA & External Agent Bridge (`@quodo/webapp`) | `apps/webapp/` |
| Package Manifest & Scripts | `package.json` |

---

## Infrastructure & Deployment (`qozara/infra`)

- **Zero ClickOps:** Do not manually edit Cloudflare DNS/R2/TLS or Vercel project/domain/env schemas in web dashboards. Manage all infra declaratively via PR in `qozara/infra/stacks/quodo/` (using `modules/qozara-app`). Isolated state: `apps/quodo/terraform.tfstate`.
- **Domains:** `app.quodo.qozara.org` (preview: `preview.app.quodo.qozara.org`).
- **Secrets & Env Values:** OpenTofu manages env var **names and targets only** (`lifecycle { ignore_changes = [value] }`). Set or rotate actual secret values with `vercel env add` or the Vercel dashboard—never commit them.
- **Release & Rollback:** Push PR commits to `staging` (`git push --force-with-lease origin HEAD:refs/heads/staging`) to smoke-test `preview.*`, pass `verify-gates.sh` + CI before merging to `main` (production deploy), and keep `vercel rollback` ready for instant rollback.
