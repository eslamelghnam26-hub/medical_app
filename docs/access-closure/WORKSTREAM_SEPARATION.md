# Workstream Separation Record

Date: 2026-12-08
Repository: `clinic_saas`
Git status at review time: dirty working tree, `HEAD = 0b870b4`, nothing staged,
nothing committed.

This record classifies the uncommitted changes into the two independent
workstreams and describes how the few shared files must be split if the owner
later decides to commit them. **No commit, push, tag, deploy, or history rewrite
was performed. Nothing was staged. No existing work was reverted or deleted.**

## 1. Security Remediation (pre-existing, separate)

These files belong to the earlier focused security remediation. They were not
authored by the Access Closure work and must not be mixed into an Access Closure
commit.

| File | Change |
| --- | --- |
| `backend/src/config/trustProxy.ts` | New strict `TRUST_PROXY` parser (refuses blanket trust). |
| `backend/src/lib/redactUrl.ts` | New query-string stripping helper. |
| `backend/src/app.ts` | Request-log serializer that never logs query strings; strict trust-proxy wiring. |
| `backend/src/plugins/securityHeaders.ts` | Hosted security headers/CSP. |
| `backend/src/config/env.ts` | `TRUST_PROXY` validation. |
| `backend/.env.example` | `TRUST_PROXY` documentation. |
| `backend/tests/api/logRedaction.test.ts` | Log-redaction coverage. |
| `backend/tests/api/securityHeaders.test.ts` | Header coverage. |
| `backend/tests/unit/trustProxy.test.ts` | Trust-proxy parser coverage. |
| `backend/tests/unit/env.test.ts` | Env validation coverage. |
| `scripts/check-built-csp.mjs` | Build-time CSP parity check. |
| `scripts/check-hosted-headers.mjs` | Live hosted-header check. |
| `scripts/write-static-headers.mjs` | Emits `dist/_headers`. |
| `src/lib/staticSecurityHeaders.ts` | Static-host header definitions. |
| `tests/frontendCsp.test.ts` | Frontend CSP parity test. |
| `package.json` (root) | `security:headers:check`, `launch:preflight` scripts. |
| `render.yaml` | Strict proxy trust for the Render blueprint. |
| `Staticfile` (untracked) | Wasmer static-host template. |
| `settings/` (untracked) | Wasmer static-host configuration. |
| `docs/FOCUSED_SECURITY_REMEDIATION.md` | Prior remediation record. |
| `docs/ops/POST_DEPLOYMENT_SECURITY_OPERATIONS_REPORT.md` (untracked) | Hosted security verification record. |
| `docs/ops/CREDENTIAL_ROTATION_CHECKLIST.md` (untracked) | Rotation checklist. |

## 2. Access Closure (this workstream)

| Area | Files |
| --- | --- |
| Migration | `backend/migrations/0015_access_closure.sql` |
| Auth/RBAC | `backend/src/auth/permissions.ts`, `backend/src/auth/service.ts`, `backend/src/auth/store.ts`, `backend/src/auth/tenantPermissions.ts` |
| Clinic/platform API | `backend/src/routes/clinic.ts`, `backend/src/routes/clinical.ts`, `backend/src/routes/platform.ts`, `backend/src/schemas/platform.ts`, `backend/src/schemas/tenant.ts`, `backend/src/services/clinic.ts`, `backend/src/services/clinical.ts`, `backend/src/services/platform.ts` |
| Backend tests | `backend/tests/integration/accessClosure.test.ts` (new), `authFlow.test.ts`, `clinicManagement.test.ts`, `clinicalCore.test.ts`, `clinicalHardening.test.ts`, `migrations.test.ts`, `platformOwnerMfa.test.ts`, `rlsCoverage.test.ts`, `tenantIsolation.test.ts`, `backend/tests/unit/authPrimitives.test.ts` |
| Frontend auth/routing | `src/App.tsx`, `src/appRoutes.ts`, `src/auth/AuthContext.tsx`, `src/auth/access.ts`, `src/auth/authContextStore.ts`, `src/auth/types.ts`, `src/hooks/useClinicIdentity.ts` |
| Frontend UI | `src/components/layout/AppShell.tsx`, `src/components/layout/OwnerShell.tsx`, `src/lib/clinicApi.ts`, `src/pages/ClinicSettingsPage.tsx`, `src/pages/ClinicSelectorPage.tsx`, `src/pages/BillingUnavailablePage.tsx`, `src/pages/DoctorWorkspacePage.tsx`, `src/pages/LabsPage.tsx`, `src/pages/PatientFilePage.tsx`, `src/pages/PatientsPage.tsx`, `src/pages/PlatformOwnerDashboardPage.tsx`, `src/pages/PrescriptionsPage.tsx`, `src/pages/ReceptionWorkspacePage.tsx` |
| Frontend tests | `tests/access.test.ts`, `tests/ClinicSettingsPage.test.tsx` |
| Live/rehearsal harness | `backend/scripts/rehearse-access-closure.ts` (new), `backend/scripts/e2e-live-server.ts` (new), `backend/package.json` (two scripts), `playwright.live.config.ts` (new), `e2e-live/` (new) |
| Docs | `docs/ACCESS_CLOSURE_REPORT.md` (new), `docs/LOCAL_TEST_CREDENTIALS.md`, `docs/MIGRATIONS.md`, `docs/access-closure/*` (new) |

## 3. Shared files that need a hunk-level split

### `docs/DEPLOYMENT.md`

This file carries both workstreams. Splitting by file is **incorrect**; split by
hunk:

| Hunk | Workstream |
| --- | --- |
| `TRUST_PROXY` row rewrite (line ~35) | Security Remediation |
| “Frontend HTTP security headers” section (after line ~112) | Security Remediation |
| `admin.alpha@synthetic.example` → `owner.alpha@synthetic.example` | Access Closure |
| “Provision the local password outside Git” note | Access Closure |

Any other deployment edits must be classified individually before staging.

### `backend/package.json`

Both new scripts (`rehearse:access-closure`, `e2e:live-server`) are Access
Closure. The file is otherwise shared build configuration; stage only the added
script lines.

### `docs/LOCAL_TEST_CREDENTIALS.md`

Contains the Access Closure sanitization (passwords removed). If the Security
Remediation didn't touch it, it can go with Access Closure, but re-check the diff
before staging.

## 4. Recommended staging order (only if the owner later authorizes commits)

1. Security Remediation as its own commit set, including the two `DEPLOYMENT.md`
   security hunks and `package.json` security scripts.
2. Access Closure as a second commit set, including `0015`, RBAC code, tests,
   the two `DEPLOYMENT.md` access hunks, and the rehearsal/live harness.
3. Never amend or rewrite `0b870b4`; treat any history cleanup as a separate,
   explicitly authorized future operation.

## 5. Verification that nothing escaped

- `git status` shows modified and untracked files only; `git diff --cached` is
  empty (nothing staged).
- No branch, tag, or remote was changed.
- No migration was applied outside disposable embedded PostgreSQL.
- No demo or production database was written to.
- `0015` and the live-E2E scripts contain no real credentials.
