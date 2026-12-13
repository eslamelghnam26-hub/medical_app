# Live Role E2E (Disposable Environment)

Date: 2026-12-08
Status: harness implemented and exercised locally. Final evidence is recorded
below and in the run log summary. Nothing was run against the shared demo
database.

## Why a disposable environment

The live flows create sessions, audit events, failed-login counters, and clinic
mode changes. Running them against the shared demo database would mutate shared
state and interleave with the pending migration. The harness therefore starts:

- an **embedded PostgreSQL** instance on port `55435` with data directory
  `backend/.e2e-live-pg` (gitignored);
- the real Fastify app on port `3101` with all 15 migrations applied;
- Vite on port `5173` with an absolute `VITE_API_BASE_URL`.

Both are torn down at the end. The only host-local residue is the synthetic
fixture file described below.

## Files

| File | Role |
| --- | --- |
| `backend/scripts/e2e-live-server.ts` | Boots embedded PG, runs migrations, seeds synthetic Alpha/Beta/Solo tenants, five role accounts plus a solo owner, patients, appointments, allergies, observations; starts the API; writes fixtures. |
| `playwright.live.config.ts` | Two `webServer` entries (live API + Vite), `testDir: e2e-live`, one worker, trace on failure. |
| `e2e-live/liveRoles.pw.ts` | Six role/authorization tests. |

## Run

```powershell
npx playwright test -c playwright.live.config.ts
```

A single role:

```powershell
npx playwright test -c playwright.live.config.ts -g "receptionist"
```

## Fixtures and secrets

- Synthetic accounts, passwords, and TOTP secrets are written to
  `%TEMP%\eyadaty-live-e2e\fixtures.json` only. They are never in the repository.
- The embedded database's loopback credentials are synthetic constants used only
  by this disposable instance; they are not usable outside it.
- The embedded database is disposable; deleting `backend/.e2e-live-pg` after a
  crashed run is safe.
- If a run is interrupted, a stale embedded PostgreSQL can keep the data
  directory locked. Close the leftover `postgres.exe` for
  `.e2e-live-pg`, delete the directory, and rerun.

## What the six tests prove

1. **Platform owner** — login, wrong TOTP denied, correct TOTP accepted, owner
   dashboard, billing/plans visible, tenant clinical endpoints denied.
2. **Platform super admin** — login + TOTP, support-only navigation, platform
   tenant/plan read allowed, billing APIs 403, no invoice permission.
3. **Tenant owner** — login + TOTP, explicit clinic selection, clinic switch,
   active-tenant change, clinic isolation, cross-tenant patient denied.
4. **Doctor** — login without MFA prompt, doctor landing, clinic-wide appointment
   identification, colleague clinical fields null, patient record allowed.
5. **Receptionist** — login without MFA prompt, reception landing, directory-only
   patient fields, clinical record 403, appointment reason/notes null.
6. **Solo owner** — Solo clinical authority present, staff logout control,
   session invalidated, re-login with TOTP, Solo→Multi switch, clinical authority
   removed while settings authority and records remain.

TOTP uses the backend's 30-second step with a ±1-step window; re-login waits for
the next step so replay protection does not reject a reused code.

## Results

| Date | Run | Result |
| --- | --- | --- |
| 2026-12-08 | Full suite, first attempt | 2 passed; tenant owner failed on clinic-switcher option label; remaining tests not run |
| 2026-12-08 | Tenant owner + doctor + receptionist + solo | 3 passed; solo failed after logout because the SPA reused a cleared CSRF token |
| 2026-12-08 | Full suite after fixes | **6 passed, 0 failed (55s)** — see `live-e2e-result.json` |

Fix 1: the clinic switcher option label is `"<clinic> — <role>"`, so the spec now
selects by tenant id instead of by exact label.
Fix 2: `authApi.logout()` now clears the cached CSRF token, because logout clears
the CSRF cookie server-side. Without it, the first login after logout in the same
SPA session failed with `403 CSRF_INVALID` until a page reload. A regression test
was added in `tests/authApi.test.ts`.
Fix 3: tenant switching rotates the session; the spec waits for the UI to adopt
the new active tenant and uses a fresh API context built from the browser's
current storage state for the Beta assertions.
Fix 4: clinic mode is in the settings sub-section, not the overview; the spec
navigates to `#/settings?section=settings`.

## Not covered here

- TOTP **enrollment** UI and recovery-code download (covered by backend/unit
  tests, not by this browser suite).
- Invitation creation/activation UI.
- Hosted infrastructure: TLS, DNS, CORS, cookies, HSTS, CSP, `Cache-Control:
  no-store`, PHI-safe logging. These require the final domain and are checked by
  the runbook in `DOMAIN_HOSTING_PROPOSAL.md` §8.
- Patient Portal and OTP (deferred).
- Payment provider flows (none configured).
- Real patient data (never used).
