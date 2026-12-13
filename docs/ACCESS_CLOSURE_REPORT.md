# Access Closure Report (Phases A–I)

Date: 2026-12-08

Scope: local implementation and verification of the «عيادتي برو» access closure.
This is **not** a Production Ready or Commercial Ready claim. Nothing was
committed, pushed, tagged, deployed, or applied to a demo/production database.

## Constraint compliance

- Existing uncommitted Security Remediation work was preserved. No commit, push,
  pull request, tag, deploy, history rewrite, branch/remote deletion, or real
  credential rotation was performed.
- Migrations and API tests ran only against temporary embedded test databases.
- The demo database was migrated to `0015` on 2026-12-08 **after** a verified
  pre-migration backup and a successful scratch restore. The backup was taken
  first, restored into a temporary scratch database on the same Supabase
  cluster, compared, and the scratch database was dropped.
- No real patient data or real provider credentials were used.
- No passwords, activation tokens, TOTP secrets, recovery codes, or other
  secrets were added to this report or to tracked documentation.
- Three synthetic demo accounts (clinic owner, doctor, receptionist) were
  provisioned in the synthetic demo tenant on 2026-12-08 and role-checked
  (42/42 checks). Their activation links and tokens were delivered out of band
  and are **not** stored in this repository. The five final launch accounts
  remain planned only (`docs/access-closure/ACCOUNT_PROVISIONING.md`).

## Phase status

| Phase | Status | Local result |
| --- | --- | --- |
| A — auth audit, MFA, recovery, landing | COMPLETED | Login/MFA/logout/session/tenant-selection audit events, user-bound recovery-code consumption, owner MFA decision, and accountant landing are implemented and tested. |
| B — least-privilege patient directory | COMPLETED | Reception receives only name, MRN, phone, and status; clinical/demographic fields are redacted and sensitive demographic writes are blocked without broad patient read. |
| C — platform-admin invitation/activation | COMPLETED | Platform-owner-only invitations, hashed single-use 24-hour tokens, role persistence, inviter attribution, password-identity handling, audit, and Super Admin support-only permissions are implemented and tested. |
| D — appointment identification and clinical redaction | COMPLETED | Doctors can identify clinic-wide appointments; reason, notes, cancellation reason, and status-event reasons remain ownership- and permission-gated. Route guards are split accordingly. |
| E — Solo/Multi clinic mode | COMPLETED | Backend transition function, validation, history, settings exposure, conflict handling, and settings UI toggle are implemented. Existing owner-clinician tenants backfill to Solo; Multi disables owner clinical authority without deleting records. |
| F — synthetic multi-role activation | COMPLETED | Staff invitation/activation covers doctor, receptionist, and accountant roles in automated tests; multi-clinic membership names and safe switching are exercised. Local account documentation no longer contains passwords. |
| G — multi-membership and clinic selector | COMPLETED | `selectTenant`, membership names, no-active-tenant landing, clinic selector page, and active-membership role/branch resolution are implemented. |
| H — permission-filtered shell and billing state | COMPLETED | Navigation is permission-filtered, billing and clinic-selector routes exist, and the accountant billing page explicitly states that collection is unavailable pending a payment-provider decision. |
| I — safe verification and documentation | COMPLETED | Full safe backend/frontend suites, typechecks, lint, build, secret scan, OpenAPI check, migration tests, and documentation updates pass locally. |

Separate external readiness:

| Item | Status |
| --- | --- |
| Live UI demo verification and Playwright E2E | COMPLETED on a disposable environment; final-domain rerun pending |
| Demo backup and restore verification | COMPLETED 2026-12-08 — 51/51 tables, 14/14 migrations, 57 policies, 0 row/object differences; scratch DB dropped |
| Apply `0015_access_closure.sql` to the demo database | COMPLETED 2026-12-08 — applied through the normal runner after the verified backup |
| Apply `0015_access_closure.sql` to a production database | NOT DONE — production remains out of scope |
| Three-account synthetic demo (owner/doctor/receptionist) | COMPLETED 2026-12-08 — 42/42 role checks, links delivered out of band |
| Temporary public demo origin | ACTIVE — Cloudflare quick tunnel over the local stack (ephemeral, machine-bound) |
| Auth-event retention policy | BLOCKED — owner/legal/operational approval required |
| Pilot readiness | NOT COMPLETED |
| Production readiness | NOT COMPLETED |
| Commercial readiness | NOT COMPLETED |

## Main changed areas

### Backend

- `backend/migrations/0015_access_closure.sql` — forward-only additive migration:
  `auth_events`, `platform_admin_invitations`,
  `tenant_clinic_mode_history`, `tenants.clinic_mode`, validated
  `app.tenant_set_clinic_mode`, and narrowed granular role grants.
- `backend/src/auth/permissions.ts` — granular patient/appointment permission
  constants, receptionist directory-only grants, and Super Admin support/view
  grants without plan, subscription, payment, or invoice management.
- `backend/src/auth/service.ts` — auth audit events, MFA challenge/verify audit,
  user-bound recovery codes, logout/session/tenant-selection audit, membership
  names, and role landing behavior.
- `backend/src/auth/store.ts` — `auth_events` persistence and user-bound
  recovery-code consumption.
- `backend/src/auth/tenantPermissions.ts` — owner clinical authority requires
  Solo mode, active owner membership, active owner doctor profile, and the
  platform flag.
- `backend/src/services/clinical.ts` — patient directory redaction, sensitive
  demographic write blocking, clinic-wide doctor appointment identification,
  ownership-scoped clinical fields, event redaction, and an appointment-list
  count-query fix.
- `backend/src/services/platform.ts`, `backend/src/routes/platform.ts`,
  `backend/src/schemas/platform.ts` — platform-admin invitation and activation.
- `backend/src/services/clinic.ts`, `backend/src/routes/clinic.ts`,
  `backend/src/schemas/tenant.ts` — last-owner protection, clinic-mode
  transition, settings exposure, and audit.
- `backend/src/routes/clinical.ts` — split identification/clinical route guards.
- Tests: `accessClosure.test.ts` (new), migration tests, platform-owner MFA tests,
  clinic-management activation tests, clinical core/hardening tests, RLS
  coverage, tenant isolation, auth primitives, and auth-flow updates.

### Frontend

- `src/auth/AuthContext.tsx`, `src/auth/authContextStore.ts`,
  `src/auth/types.ts`, `src/auth/access.ts` — safe tenant selection, membership
  names, permission-derived landings, and clinic-selector access.
- `src/appRoutes.ts`, `src/App.tsx`, `src/pages/ClinicSelectorPage.tsx` — clinic
  selection route/page.
- `src/pages/ActivateAccountPage.tsx`, `src/appRoutes.ts`, `src/App.tsx` — public
  `#/activate` route for owner and staff invitation activation. It lets the
  invitation holder set their own password without an authenticated session and
  keeps the existing owner activation form as a fallback.
- `src/components/layout/AppShell.tsx` — permission-filtered navigation, billing
  link, clinic switcher, and a staff logout control (desktop and mobile).
- `src/components/layout/OwnerShell.tsx` and
  `src/pages/PlatformOwnerDashboardPage.tsx` — platform navigation is filtered by
  the signed-in admin's permissions, so a Super Admin never sees payments,
  subscriptions, or audit sections they cannot use.
- `src/lib/authApi.ts` — logout now clears the cached CSRF token; without this,
  the first login after logout in the same SPA session failed with
  `403 CSRF_INVALID` until a page reload.
- `src/pages/BillingUnavailablePage.tsx` — explicit unavailable billing state.
- `src/lib/clinicApi.ts`, `src/pages/ClinicSettingsPage.tsx` — clinic mode API
  and settings UI.
- `src/hooks/useClinicIdentity.ts` and clinical workspace pages — active
  membership role/branch instead of the first membership.
- Tests: `tests/access.test.ts`, `tests/ClinicSettingsPage.test.tsx`, and
  `tests/ActivateAccountPage.test.tsx`.

### Documentation

- `docs/LOCAL_TEST_CREDENTIALS.md` — removed plaintext passwords; documents
  account identifiers, out-of-band secret provisioning, and least-privilege role
  expectations.
- `docs/DEPLOYMENT.md` — corrected the synthetic owner identifier and removed
  password references from verification steps.
- `docs/MIGRATIONS.md` — documented `0014`, `0015`, the closure behavior, and
  the expanded verification.

## Migration

New migration: `backend/migrations/0015_access_closure.sql`.

- It is additive and forward-only; no earlier migration was edited.
- Existing tenants with `owner_clinician_enabled` are backfilled to `solo`.
- New tenants default to `multi`.
- Multi mode disables owner clinical authority but does not delete records,
  history, doctor profiles, or prior ownership.
- It was applied to temporary embedded PostgreSQL test databases and, on
  2026-12-08, to the **demo** database through the normal forward-only runner
  (`applied: [0015_access_closure.sql]`, `skipped: 0001–0014`). The production
  database was not touched.
- A 41-check rehearsal (`npm --prefix backend run rehearse:access-closure`)
  applies `0001`–`0014`, inserts synthetic tenants/users/doctors/patients/
  appointments/allergies/memberships, applies `0015`, and verifies schema,
  defaults, backfill, history, data preservation, permissions, constraints, RLS,
  and Solo/Multi transitions: **41 passed, 0 failed**. Evidence:
  `docs/access-closure/rehearsal-0015-result.json`.
- The rehearsal exposed one real gap: `tenant_clinic_mode_history` had a platform
  SELECT grant without a matching RLS policy. `0015` was amended with
  `platform_runtime_all` before any real database received it. Because the file
  was never applied outside temporary databases, no checksum conflict exists.
- It has been applied to the demo database (2026-12-08). It has **not** been
  applied to any production database. The backend must not be deployed ahead of
  this migration.
- Pre-migration backup and scratch restore verification for the demo database
  completed on 2026-12-08 without changing the demo database.
- Backup/apply/verify/restore steps: `docs/access-closure/MIGRATION_0015_RUNBOOK.md`.

## Backup and restore verification (2026-12-08)

A custom-format logical dump of the demo database `public` and `app` schemas was
taken at migration `0014` (335,667 bytes). The SHA-256 is stored in the local
operations log outside the repository, as required by the runbook.

The dump was restored into a temporary scratch database on the same Supabase
cluster. All 51 tables, 14 migration rows (identical checksums), 57 RLS
policies, 80 functions, 63 triggers, and 183 indexes matched the source. There
were no row-count mismatches and no object-count differences. The scratch
database was then dropped, and the demo database remained at `0014` and
unmodified.

Scope limits: the dump excludes Supabase-managed `auth`/`storage` schemas because
the application uses its own `public` auth tables. Owners and grants were omitted
with `--no-owner --no-privileges`; a disaster restore must recreate roles and
grants through the migration/runbook process. Evidence:
`docs/access-closure/backup-restore-result-2026-12-08.json`.

## Verification performed

| Check | Result |
| --- | --- |
| Backend tests | 24 files, 162 tests passed |
| Frontend tests | 22 files, 120 tests passed |
| Migration tests | 14/14 passed |
| `0015` rehearsal | 41/41 checks passed |
| Demo backup/restore | 51/51 tables, 14/14 migrations, 0 differences |
| Demo migration `0015` | Applied via the normal runner; 15 migrations recorded, schema/backfill verified |
| Demo role verification | 42/42 checks across owner, doctor, and receptionist (`docs/access-closure/demo-account-verification-2026-12-08.json`) |
| Demo activation UI (browser) | Owner and staff activation pages render, prefill the token, and enforce the password policy without consuming the token |
| Backend typecheck | Passed |
| Frontend TypeScript project build | Passed |
| Frontend lint | Passed (no warnings) |
| Backend lint | Passed (no warnings) |
| Frontend production build | Passed |
| Secret scan | Passed (8 rules) |
| OpenAPI check | In sync |
| `git diff --check` | No whitespace errors |
| Playwright E2E | 6/6 on disposable embedded PostgreSQL (see `docs/access-closure/LIVE_E2E.md`) |
| Live UI login/activation | Synthetic role logins and denials exercised; hosted-domain rerun pending |

The tests cover the access-control behavior on a temporary database, including
receptionist redaction, doctor clinic-wide identification with ownership-scoped
clinical fields, clinic-mode transitions, last-owner protection, tenant names,
platform-admin invitation/activation, and multi-role staff activation.

## Untested or blocked

- The live role flows were exercised only against a **disposable** embedded
  PostgreSQL environment (`docs/access-closure/LIVE_E2E.md`), never the shared
  demo database. The same suite must be rerun against the final domain before
  demo sign-off.
- `0015` has been applied to the demo database after a verified backup and
  restore. It has **not** been applied to production.
- The three synthetic demo accounts exist and passed 42/42 role checks. Their
  passwords were never set by the operator: each account was activated with a
  temporary password for testing and then reset to an invited, passwordless
  state with a fresh single-use activation token for the owner.
- The five final launch accounts do not exist yet; provisioning and secure
  credential delivery are planned only (`docs/access-closure/ACCOUNT_PROVISIONING.md`).
- Forced first-login password change is not implemented. Mitigations and the gap
  are documented in the same provisioning plan.
- The current demo runtime uses the explicit `MFA_MODE=disabled` demo switch.
  The final hosted launch must set `MFA_MODE=required` and enroll privileged
  accounts.
- No final domain was purchased and no DNS/hosting change was made. RDAP
  availability evidence and the exact DNS/TLS/CORS/cookie/proxy/header plan are
  in `docs/access-closure/DOMAIN_HOSTING_PROPOSAL.md`.
- Hosted security-header verification, permanent backend hosting, real
  credential rotation, and any Wasmer redeploy require separate owner approval.
- `auth_events` retention duration is undecided and intentionally not invented.
- Patient Portal and OTP remain fully deferred and are not operable.
- Billing collection remains unavailable pending an independent payment-provider
  decision. The accountant page states this explicitly.
- Git history rewriting is prohibited for this task; treat it only as a separate
  future recommendation.

## Testable roles

Automated/temp-database coverage exists for:

- active clinic owner;
- solo owner-clinician with linked active doctor profile;
- clinic doctor and another doctor;
- receptionist;
- accountant;
- multi-membership owner;
- platform owner;
- support-only platform super admin.

Local UI role testing requires passwords to be provisioned outside Git. The
current demo switch disables MFA; the final hosted launch must require and enroll
privileged MFA. Do not put passwords, activation links, or TOTP secrets in the
repository, this report, or logs.

## Owner actions required

1. Review and separate the access-closure changes from the pre-existing Security
   Remediation work before staging or committing. The file-level and hunk-level
   split is recorded in `docs/access-closure/WORKSTREAM_SEPARATION.md`.
2. Review the applied demo migration state and deploy the matching backend to
   the permanent environment before any production use. The demo database was
   migrated on 2026-12-08 after a verified backup; follow
   `docs/access-closure/MIGRATION_0015_RUNBOOK.md`.
3. Approve the final domain, DNS, hosting plan, and budget
   (`docs/access-closure/DOMAIN_HOSTING_PROPOSAL.md`).
4. Approve provisioning the three-account synthetic demo now and the five final
   accounts later, including the secure delivery channel
   (`docs/access-closure/ACCOUNT_PROVISIONING.md`). Forced first-login password
   change is not implemented; invitation activation is the preferred path.
5. Approve an `auth_events` retention period with legal/operational input.
6. Approve and run the live role suite against the final domain; do not use the
   shared demo database for destructive tests.
7. Approve hosted header verification, permanent backend hosting, any credential
   rotation, and any Wasmer redeploy as separate security operations.
8. Make the independent payment-provider decision before enabling any billing
   collection.
9. Keep Patient Portal/OTP deferred until separately authorized.

The dependency-ordered list of approvals, with a blank decision record, is in
`docs/access-closure/APPROVAL_CHECKLIST.md`.

## Security Remediation status

The pre-existing, unpublished Security Remediation remains in the working tree.
It was not committed, pushed, tagged, deployed, reverted, or used to rewrite
history. The prior four security fixes remain accepted with conditions and
separate from this RBAC/access-closure work. Because closure edits touch some of
the same files, the working tree now contains interleaved changes; they must be
reviewed and staged deliberately. Passing tests do not replace hosted-header
verification or real credential rotation.

## Demo readiness

**Conditional.** The closure is implemented and locally verified, the migration
rehearsal passes 41/41 checks, all six live role flows pass on a disposable
embedded PostgreSQL environment, the demo backup/restore is verified, `0015` is
applied to the demo database, the missing staff activation screen now exists,
and the three synthetic demo accounts passed 42/42 role checks behind a
temporary public tunnel. It is still **not** a verified demo on the final
domain: the demo origin is an ephemeral machine-bound tunnel, the five final
accounts do not exist, no domain/DNS/hosting was purchased or provisioned, and
hosted headers/cookies have not been checked on the final domain.

## Verification artifacts

| Artifact | Purpose |
| --- | --- |
| `docs/access-closure/rehearsal-0015-result.json` | Migration rehearsal evidence |
| `docs/access-closure/backup-restore-result-2026-12-08.json` | Demo pre-0015 backup and scratch restore evidence |
| `docs/access-closure/demo-account-verification-2026-12-08.json` | Demo account provisioning and 42/42 role-check evidence |
| `docs/access-closure/live-e2e-result.json` | Live role suite result summary |
| `docs/access-closure/LIVE_E2E.md` | Live harness, run command, results, gaps |
| `docs/access-closure/MIGRATION_0015_RUNBOOK.md` | Backup/apply/verify/restore |
| `docs/access-closure/ACCOUNT_PROVISIONING.md` | Five accounts, MFA, delivery, denial tests |
| `docs/access-closure/DOMAIN_HOSTING_PROPOSAL.md` | Domain evidence, hosting, DNS/TLS/CORS/cookies |
| `docs/access-closure/WORKSTREAM_SEPARATION.md` | Access Closure vs Security Remediation split |
| `docs/access-closure/APPROVAL_CHECKLIST.md` | Ordered approvals and decision record |

## Pilot requirements (separate)

- Dedicated non-production environment with a disposable database.
- Backup and restore verification before applying `0015` (completed for the demo
  database on 2026-12-08; rerun for the pilot environment).
- Synthetic seed and out-of-band credential provisioning.
- Owner/privileged MFA enrollment and tested recovery.
- Live role-by-role UI acceptance and Playwright E2E.
- Approved auth-audit retention and access procedures.
- Hosted security-header and cookie verification.
- Monitoring, alerting, and an incident-response contact.
- Explicit acceptance that billing collection and Patient Portal/OTP are out of
  scope.

## Production requirements (separate)

- All Pilot requirements, completed and signed off.
- Independent security review and penetration test.
- Privacy/legal review, data-processing agreements, and retention policy.
- Real secret management and credential rotation.
- Production hosting, TLS/DNS, backup/DR, capacity, and monitoring sign-off.
- Production migration rehearsal and rollback plan.
- Payment-provider decision and financial controls before billing is enabled.
- Incident-response, support, and on-call procedures.
- No synthetic accounts or synthetic patient data in production.

**No Production Ready or Commercial Ready claim is made by this report.**
