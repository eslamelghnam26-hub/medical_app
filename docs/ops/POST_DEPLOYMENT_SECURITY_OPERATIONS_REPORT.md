# Post-Deployment Security and Operations Remediation Report

- **Date:** 2026-12-05
- **Environment reviewed:** `https://medical-app.wasmer.app/` (Wasmer static frontend),
  the Cloudflare quick-tunnel API, the local Fastify process, and the Supabase
  Postgres project currently used by the synthetic demo.
- **Verdict:** the **synthetic demo is live and its authentication/tenant
  boundaries behaved correctly in live checks**, but the deployment remains a
  **POC, not production**. Credential rotation is still required, the API runs on
  an ephemeral tunnel from a single workstation, and several production controls
  (HSTS/frontend headers, PHI-safe request logging, cache controls, permanent
  hosting, monitoring, restore evidence) were absent at review time. This pass
  implements and locally tests the application-level logging, cache, proxy-trust
  and frontend-header fixes, but **the live host still runs the old build**; no
  deployment was performed. Nothing below claims production readiness.

## 1. Executive summary

- **No live production secret was found in the repository, its full Git history,
  the built frontend, runtime logs, shell history or the temporary directory.**
  The only history-scan hits are 12 synthetic test fixtures (test passwords and
  `localhost`/`db.internal` URLs in `backend/tests/**`). The previously exposed
  Supabase secret key and GitHub PATs are **not** present in these artifacts, but
  they were exposed in the earlier session context and must be treated as
  compromised.
- **No provider access was available** to rotate or revoke anything: no Supabase
  CLI/session, no GitHub CLI, no container/hosting CLI, and no token in
  `.git-credentials`/`.netrc`. Windows Credential Manager does hold GitHub git
  credentials. Rotation therefore remains **manual-owner work**; a precise
  checklist is prepared.
- **The public demo cannot currently expose real patient data**: the database
  contains two synthetic tenants, one synthetic patient (`مريض تجريبي`,
  `+966500000123`), four `@synthetic.example` users, zero platform admins, and no
  patient-portal sessions. There is no import/upload endpoint. This is a
  current-state fact, not a permanent guarantee; the demo must stay on a
  dedicated synthetic project.
- **Tenant isolation and admin boundaries passed live checks**: cross-tenant
  selection returned `403 TENANT_FORBIDDEN`, platform endpoints with a tenant
  session returned `403 PLATFORM_FORBIDDEN`, unauthenticated reads returned `401`,
  and both isolation suites plus RLS coverage passed (22/22 integration tests).
- **Cookies and CSRF behaved correctly cross-origin**: `__Host-…_session` is
  `HttpOnly; Secure; SameSite=None`, the CSRF cookie is `Secure; SameSite=None`,
  missing/cross-session CSRF was rejected, an evil `Origin` was rejected, logout
  cleared the cookie and invalidated the session, and CORS never echoed an
  untrusted origin.
- **New security findings** (not present in the prior readiness register):
  1. Request URLs are logged **with query strings**, and the patients API accepts
     `?search=<name/MRN/phone>`. This is a PHI-in-logs risk before real data.
  2. Authenticated API responses have **no `Cache-Control: no-store`**.
  3. The frontend host sends **no HTTP security headers**, and its `<meta>` CSP
     cannot enforce `frame-ancestors` (clickjacking protection is absent).
  4. HSTS is absent (API runs `NODE_ENV=development`; the static host sends none).
  5. `TRUST_PROXY` is `false` behind the tunnel, so all clients share the tunnel
     IP for rate limiting and audit metadata.
  6. The hosted demo's runtime settings come from **ad-hoc process environment
     overrides**, not a reproducible config; `backend/.env` still says
     `CORS_ORIGIN=localhost`, `COOKIE_SECURE=false`, `TRUST_PROXY=false`.
- **Follow-up remediation (this pass):** findings 1–5 have code/configuration
  fixes and regression tests (section 6.9). The live tunnel/frontend were **not**
  redeployed, so the public site still exhibits the old behaviour until an
  approved deployment.
- **The existing launch gates still apply.** `docs/LAUNCH_READINESS.md` and
  `docs/PRODUCTION_READINESS_CHECKLIST.md` both say **NOT READY**; this review
  does not change that. `npm run launch:preflight` passes **local checks only**.
  The history secret gate (`security:scan:history`) exits non-zero on the 12 test
  fixtures, so that gate needs a reviewed allowlist/refinement before it can be
  used as a green gate.

## 2. Scope and constraints honored

- No commit, push, tag or PR was created.
- No infrastructure, DNS, provider setting, payment or live data was changed.
- No real patient data was created or accessed; all queries were read-only
  against the synthetic demo database. No patient data was printed beyond the
  one synthetic name/number needed as evidence.
- Secret values were never printed. Findings are reported by rule, file, length
  and salted fingerprint only.
- The review itself used only read-only provider-adjacent network reads
  (`git ls-remote`, `git fetch` of public branch refs to complete the history
  scan). A subsequent remediation pass changed application code, tests and
  deployment configuration as listed in section 9; no deployment, DNS, secret,
  provider or payment change was made.

## 3. Actions completed

| Area | Action | Result |
| --- | --- | --- |
| Working tree | Ran `npm run security:scan` (8 rules) plus an independent broader audit (Supabase secret/PAT/JWT/private-key/AWS/Stripe/DB-URL/Bearer/`SESSION_PEPPER`/MFA-key). | Passed; only local ignored env files, placeholders and test fixtures matched. |
| Git history | Scanned **all 39 reachable commits** across `origin/main`, `source/main` and every remote Dependabot branch (full clone, no tags). | No Supabase secret key, GitHub PAT, Supabase JWT, private key, AWS/Stripe key or Bearer token. |
| History gate | Ran `npm run security:scan:history`. | Exit 1 on 12 synthetic test fixtures; attribution and recommendation below. |
| Built assets | Scanned `dist/assets/*.js|css` for secret patterns. | Zero matches; source maps are not deployed (`*.js.map` → `404`). |
| Runtime logs | Scanned all `*.log` in the OpenCode temp dir (backend + cloudflared logs) for secrets, cookies, OTPs, Arabic patient names, phones, MRNs and national IDs. | Zero matches. |
| Local credential surfaces | Checked Git config, `.git-credentials`, `.netrc`, `.npmrc`, Composer auth, PowerShell/Bash history, and Windows Credential Manager targets. | No embedded remote credentials, no secrets in shell history; CM has GitHub git entries (rotation target). |
| Live auth | Tested CSRF, Origin rejection, cookies, logout, enumeration, CORS, unauthenticated access, cross-tenant and platform boundaries against the tunnel. | All expected controls passed (section 6). |
| Data posture | Read-only SQL: tenants, patients, users, memberships, platform admins, sessions, audit/access logs, password-hash format. | Synthetic-only; audit logs contain no PHI/secret payloads; Argon2id hashes only. |
| PHI logging | Code review plus a temporary captured-log probe (deleted afterwards). | Confirmed request URLs including query strings are logged; passwords are not. |
| Headers/TLS | Inspected API and frontend response headers, CSP, HTTP→HTTPS behaviour. | API baseline headers present, no HSTS; frontend sends no HTTP security headers; API redirects HTTP→HTTPS. |
| Dependencies | `npm audit --omit=dev` for frontend and backend. | `0 vulnerabilities` in production dependencies (both). |
| Tests | Backend unit/API (`35/35`) and three integration suites (`22/22`). | Passed at review time, including log redaction, RLS coverage and tenant isolation. Remediation-pass counts are in sections 6.9 and 8. |
| Preflight | `npm run launch:preflight`. | Passed **local checks only** (working-tree scan, OpenAPI sync, typecheck/lint, build, built-CSP). |

Note: the first preflight run failed because a temporary audit probe file inside
`backend/scripts` contained a test password literal. The probe was deleted and
the rerun passed; this was tooling, not a product defect.

## 4. Credential exposure audit

### 4.1 Coverage

- Working tree (all non-binary text files except `node_modules`, `dist`, `.git`,
  test output), including docs, scripts and env examples.
- Git history: 39 commits, all fetched remote branches, both remotes, no tags.
- Build output `dist/assets`.
- Runtime backend/tunnel logs in the OpenCode temp directory.
- Shell history, Git config, common credential files, Windows Credential Manager
  target list.
- No Supabase/GitHub/hosting CLI or management token was present, so provider
  audit logs and secret validity were not queried.

### 4.2 Results

| Check | Result |
| --- | --- |
| Supabase secret API key (`sb_secret_…`) | **Not found** in repo, history, build, logs, temp or shell history. Not used by the app (no Supabase SDK; only Postgres URLs). Prior-session exposure still requires revocation. |
| Supabase legacy JWT / `service_role` | **Not found.** |
| GitHub classic/fine-grained PAT (`ghp_…`, `github_pat_…`) | **Not found** in repo/history/build/logs/history files. Windows Credential Manager holds git credentials for `github.com` and `eslamelghnam@github.com`. |
| Private keys | **Not found.** |
| AWS / Stripe / Google / Slack tokens | **Not found.** |
| Production DB URLs outside test fixtures | **Not found in history.** `.env` and `.env.render` are gitignored and were **never tracked**. |
| Built frontend bundle | No secret patterns; no source maps deployed. |
| Runtime logs | No secrets, cookies, OTPs, or PHI. |
| `.env.production` | Committed; contains only the public tunnel API URL. Correct — no secrets belong there. |
| Git remote/config | HTTPS remotes without embedded credentials. |
| CI workflow | Uses the ephemeral `GITHUB_TOKEN`; no static PAT. Suggest `permissions: contents: read`. |

### 4.3 History-scan gate: 12 hits, all test fixtures

`npm run security:scan:history` exits `1` with **7 `hardcoded-password-literal`
and 5 `database-url-with-password`** hits. Every hit was attributed to a commit
and file and inspected with values masked:

| File (history) | Kind | Why it is benign |
| --- | --- | --- |
| `backend/tests/api/logRedaction.test.ts` | password literal | Fixture password used to prove it is redacted from logs. |
| `backend/tests/integration/{authFlow,clinicManagement,platformManagement}.test.ts` | password literals | Synthetic test-account passwords. |
| `backend/tests/integration/pg.ts` | password literal | Test Postgres helper. |
| `backend/tests/unit/authPrimitives.test.ts` | password literal | Hashing/verification fixture. |
| `backend/tests/unit/env.test.ts` | DB URLs | Fake hosts `db.internal:5432` / `127.0.0.1:5432`. |
| `backend/tests/config.ts` | DB URLs | Embedded test Postgres on `127.0.0.1:55432`. |
| `backend/drizzle.config.ts` | DB URL | Local test/dev URL. |

An independent broader scan also found only placeholder-shaped `SESSION_PEPPER`
/`MFA_ENCRYPTION_KEY` values in `backend/.env.example` history, and the current
placeholder `.env.example`. No real key material exists in history.

**Gate recommendation:** keep the scanner strict, but add a reviewed allowlist
for `backend/tests/**` fixtures (or a baseline file with expiry) and document the
attribution above. Until then, G6 evidence is "manually clean, gate red". Do not
weaken the rule for production paths.

### 4.4 Credentials requiring manual rotation

Full procedure: [`CREDENTIAL_ROTATION_CHECKLIST.md`](./CREDENTIAL_ROTATION_CHECKLIST.md).

1. **Supabase secret key** exposed in the earlier session — revoke; create a
   replacement only if a consumer exists (none in this repo).
2. **GitHub PATs** exposed in the earlier session — revoke all old/unknown
   tokens, remove the Windows Credential Manager git entries, re-authenticate via
   the Git Credential Manager browser flow, and review the GitHub security log.
3. **Supabase DB passwords** for the tenant/platform/migration roles — rotate if
   the local env files or backups were ever shared; update the pooler URLs and
   host secret store together; verify old passwords fail.
4. **`SESSION_PEPPER` / `MFA_ENCRYPTION_KEY`** — rotate only if exposed; this logs
   out all sessions and invalidates TOTP enrollments.
5. **Demo passwords** — rotate if abused; share privately and keep out of Git.
   `docs/LOCAL_TEST_CREDENTIALS.md` is stale (older password, TOTP-required text).
6. **Wasmer** — confirm it uses a GitHub integration, not a PAT.
7. **Cloudflare quick tunnel** — no credential to rotate; retire it at cutover.

I could not update deployment secrets or verify old credentials are invalid
because no provider access/CLI/token was available. That verification remains
blocked on owner action.

## 5. Backend hosting assessment

Current demo depends on `cloudflared tunnel --url http://127.0.0.1:3001` running on
this workstation plus an ad-hoc `tsx src/server.ts` process. The tunnel URL is
random, changes on restart, has no SLA/WAF/edge logging, and the frontend must be
rebuilt if it changes. The machine sleeping or the process restarting without the
ad-hoc environment overrides breaks hosted login.

A complete permanent plan is in [`BACKEND_HOSTING_PLAN.md`](./BACKEND_HOSTING_PLAN.md):
Render's existing Docker blueprint first (currently blocked by card
verification), with Fly.io/Koyeb/Railway/VPS fallbacks, an environment matrix,
health checks, TLS/HSTS/header requirements, exact CORS/cookie/`TRUST_PROXY`
settings, migration/seed policy, cutover and rollback. **Nothing was deployed or
changed.**

## 6. Production safety verification

### 6.1 Synthetic data only (current state)

| Evidence | Result |
| --- | --- |
| Tenants | `synthetic-alpha`, `synthetic-beta`, both active. |
| Patients | **1** total: `مريض تجريبي`, `MRN-000001`, `+966500000123`, synthetic DOB. |
| Users | **4**, all `@synthetic.example`. |
| Platform admins | **0** (platform dashboard has no account to log in with). |
| Memberships | 3 `tenant_owner`, 1 `doctor`. |
| Subscriptions | 2 total, 2 active (`synthetic-demo`). |
| Patient portal identities/sessions | No portal sessions; only staff sessions exist. OTP test mode generates a random code with no delivery/retrieval path, so portal login is not usable in the demo (no bypass). |
| Import/upload surface | No CSV/import/multipart endpoint found; patients are created through the tenant API only. |
| Password storage | 2 password identities, **both Argon2id**; 0 plaintext password hashes. |
| Live payments | No payment provider config/secret present; per code/docs checkout returns `503 PAYMENT_PROVIDER_NOT_CONFIGURED` and writes no attempt. |

Residual risk: this is a point-in-time fact. If the same Supabase project is ever
used for real data, the public demo would expose it. Keep the demo on a dedicated
synthetic project, keep `SEED_ALLOWED=false` outside the controlled seed run, and
monitor patient counts/domains.

### 6.2 Tenant isolation and administrative boundaries

- Backend tests: `authFlow`, `rlsCoverage`, `tenantIsolation` → **22/22 passed**.
- Live: cross-tenant `POST /auth/tenant` with the beta tenant id while logged into
  alpha → `403 TENANT_FORBIDDEN`.
- Live: `GET /platform/tenants` with a tenant session → `403 PLATFORM_FORBIDDEN`.
- Live: `/auth/me`, `/tenant/patients`, `/platform/tenants`, `/portal/me`
  unauthenticated → `401 AUTHENTICATION_REQUIRED`.
- Least privilege: the platform DB role was **denied `SELECT` on `patients`**
  (`42501`) during the read-only posture query; the migration role was needed.

### 6.3 Cookies, CSRF, CORS and sessions (live)

| Check | Result |
| --- | --- |
| CSRF cookie | `Secure; SameSite=None; Path=/; Max-Age=600` (readable by JS by design for double-submit). |
| Session cookie | `__Host-…_session`: `HttpOnly; Secure; SameSite=None; Path=/; Max-Age=1800`; no `Domain`. |
| Login without CSRF | `403 CSRF_INVALID`. |
| Login with valid CSRF but `Origin: https://evil.example` | `403 CSRF_ORIGIN_INVALID`. |
| CSRF token from another session | `403 CSRF_INVALID`. |
| Login with correct credentials and allowed origin | `200`; new session cookie issued. |
| Logout | `200`; cookie cleared with `Max-Age=0`; subsequent `/auth/me` → `401`. |
| CORS allowed origin | Echoes exact origin + `Access-Control-Allow-Credentials: true`; `Vary: Origin`. |
| CORS evil origin | No `Access-Control-Allow-Origin`; preflight returns `204` without ACAO (browser blocks). |
| Secret rotation on login | CSRF token rotates; the old token was rejected. |
| Login enumeration | Unknown user and wrong password both return `401 CREDENTIALS_INVALID` with identical message length (24). |
| Profile endpoint cache | **No `Cache-Control`/`Pragma`** at review time (see finding F4; fixed in code, not yet deployed). |
| HTTP ingress | API over HTTP returns `301` to HTTPS. |

### 6.4 Logs and PHI

- The configured log redaction tests pass: credentials, OTPs, national IDs, raw
  bodies, signatures and headers are redacted; raw thrown errors are not logged or
  returned (`backend/tests/api/logRedaction.test.ts`, 3 tests in the 45-test
  unit/API run — including the new query-string PHI fixture).
- Live audit/access logs: 77 `access_logs`, 5 `audit_logs`, 2
  `platform_audit_logs`; scanning all text/JSON columns found **0** hits for the
  synthetic patient name/phone/MRN/DOB and **0** secret-pattern hits. Access logs
  store tenant/user/patient UUIDs, endpoint, request id — no payloads.
- Runtime logs (backend + tunnel) contained no secrets, cookies, OTPs or PHI.
- **Finding F3:** the temporary captured-log probe proved that a request such as
  `GET /api/v1/health?search=<PHI>&phone=<PHI>` is logged verbatim in
  `req.url`, while the password body was not logged. Because
  `GET /tenant/patients?search=` accepts names/MRN/phone, this becomes a
  PHI-in-logs defect as soon as real data is present. The probe file was deleted.

- **F3 remediation implemented:** `backend/src/lib/redactUrl.ts` strips the query
  string and fragment, and `backend/src/app.ts` installs a custom Pino `req`
  serializer that logs only method, redacted path, remote address and port. It
  never logs headers. The regression test sends synthetic name/phone/MRN/token
  values in both a `200` health request and a `404` request and asserts that none
  of them (and no `?search=`) appear in captured logs while the path is retained.
- The serializer deliberately does not log the `Host` header; no header value is
  needed for request troubleshooting and headers are a common accidental
  secret/PHI carrier.

### 6.5 Headers, TLS, CSP and caching

- API: `x-content-type-options: nosniff`, `x-frame-options: DENY`,
  `referrer-policy: strict-origin-when-cross-origin`, restrictive JSON CSP
  (`default-src 'none'; frame-ancestors 'none'; base-uri 'none'`).
- API HSTS: **absent** because `NODE_ENV=development`; the tunnel edge does not
  add it.
- Frontend at review time: **no HTTP** `Content-Security-Policy`, HSTS,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` or
  `Permissions-Policy`. CSP existed only as a `<meta>` tag:
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
  font-src 'self'; connect-src 'self' https://<tunnel>; object-src 'none';
  base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
- `frame-ancestors` inside `<meta>` is ignored by browsers, so the iframe
  protection was ineffective at the HTTP layer. With `SameSite=None` session
  cookies, UI-redress/clickjacking is a realistic risk.
- Built source maps are not exposed (`404`); the bundle has no secret patterns.
- **F4/F5/F6 remediation implemented (not deployed):**
  - `src/lib/staticSecurityHeaders.ts` builds the exact HTTP header set:
    CSP (same policy as the meta tag, including the API `connect-src` origin),
    `Strict-Transport-Security: max-age=63072000; includeSubDomains`,
    `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
    `Referrer-Policy`, and a restrictive `Permissions-Policy`.
  - `settings/config.toml` + `Staticfile` configure the Wasmer Edge static-site
    server (SWS) to emit those headers, disable directory listings, set
    `Cache-Control: no-cache` for the document and immutable caching for hashed
    assets.
  - `npm run build` now generates `dist/_headers` from the built CSP for
    `_headers`-compatible hosts (Cloudflare Pages/Netlify).
  - `scripts/check-built-csp.mjs` (run by preflight) fails if `dist/_headers` or
    `settings/config.toml` differs from the built meta CSP.
  - `npm run security:headers:check` verifies the live URL. It currently
    **fails**, as expected, because the live host still serves the old build.
  - The API now sets `Cache-Control: no-store` on **every** response via the
    `onSend` hook; unit tests cover health, 404 and a protected profile/context
    response.

### 6.6 Rate limiting and proxy identity

- Global rate-limit headers returned `limit=300` (demo env) per route.
- Login lockout is per identity hash (`LOGIN_MAX_ATTEMPTS=20` in the demo env;
  default 5) and account enumeration is not possible from responses.
- `TRUST_PROXY=false` in `backend/.env`; behind the tunnel all requests appear to
  come from `127.0.0.1`, so per-IP buckets and `ip_hash` audit metadata are
  shared.
- **F7 remediation implemented (not deployed):** `TRUST_PROXY` no longer accepts
  `true`/`on`/`1`. It accepts `false`, `loopback`, `linklocal`, `uniquelocal`, or
  an explicit comma-separated IP/CIDR list; `/0` and very broad prefixes are
  rejected. `createTrustProxy()` uses a `BlockList` so only configured peers can
  contribute `X-Forwarded-For`. The Render blueprint now uses `uniquelocal`; the
  local tunnel should use `loopback`. Tests cover spoofed XFF from untrusted
  peers, rightmost-hop selection, IPv4-mapped loopback and env rejection.

### 6.7 Public surface

- `/api/v1/openapi.json` is unauthenticated (`200`, ~766 KB, 113 paths/138
  operations). It contains no secrets, but it advertises the full API surface.
  Consider gating it in production.
- Payment webhooks are registered but require provider signatures and no provider
  is configured; D-19 remains open.

### 6.8 Claims and documentation

- `docs/LAUNCH_READINESS.md`: **NOT READY**; `docs/PRODUCTION_READINESS_CHECKLIST.md`:
  **NOT PRODUCTION READY**. This review does not change either verdict.
- `npm run launch:preflight` passed **local checks only**.
- `docs/LOCAL_TEST_CREDENTIALS.md` is stale relative to the hosted demo (older
  synthetic password; says admin needs TOTP; hosted demo runs MFA disabled).
- The tunnel URL is committed in `.env.production`; it is public, not a secret,
  but it is ephemeral and must be replaced at cutover.

### 6.9 Remediation implementation and verification (2026-12-05)

Scope: PHI-safe request logging, `Cache-Control: no-store`, scoped proxy trust,
and frontend HTTP security-header configuration. No deployment, DNS, secret,
provider or payment change was made.

| Fix | Implementation | Regression/verification |
| --- | --- | --- |
| Query strings/PHI in logs | `backend/src/lib/redactUrl.ts`; custom `req` Pino serializer in `backend/src/app.ts` logs method, query-stripped path, remote address/port only; headers are not logged. | `logRedaction.test.ts` sends synthetic name/phone/MRN/token in `200` and `404` URLs; captured logs contain the path but none of the values. |
| Cacheable private API responses | `backend/src/plugins/securityHeaders.ts` sets `Cache-Control: no-store` on every API response. | `securityHeaders.test.ts` covers health (`200`) and unknown route (`404`); `authFlow.test.ts` covers `/auth/me` and `/tenant/context`. |
| Blanket proxy trust | `backend/src/config/trustProxy.ts` + `env.ts`: `false`, `loopback`, `linklocal`, `uniquelocal`, or explicit IP/CIDR list; `true`/`on`/`1`, `/0` and prefixes broader than `/8` (IPv4) or `/16` (IPv6) are rejected. | New `trustProxy.test.ts`; env tests; `render.yaml` uses `uniquelocal`; XFF spoofing from untrusted peers is ignored. |
| Frontend missing HTTP headers | `src/lib/staticSecurityHeaders.ts`; `settings/config.toml` + `Staticfile` for Wasmer SWS; `dist/_headers` generated by `scripts/write-static-headers.mjs`; `scripts/check-built-csp.mjs` verifies parity. | Frontend tests check the header values and CSP sync; preflight builds and checks `dist/_headers` and `settings/config.toml`; TOML parses with 4 header blocks. |
| Live-header verification | `scripts/check-hosted-headers.mjs` (`npm run security:headers:check`). | **Live check fails:** `https://medical-app.wasmer.app/` still sends none of the required headers. This is the expected state until an approved redeploy of the header-enabled build. |

Test/verification results in this pass:

- Backend full suite: **23 files / 152 tests passed** (`npm test`).
- Frontend full suite: **21 files / 110 tests passed** (`npm test`).
- `npm run launch:preflight`: **passed** (working-tree secret scan, OpenAPI sync,
  backend typecheck/lint, frontend lint/CSP test, build, built-CSP + static-header
  parity).
- `npm run security:headers:check`: **failed against the live host** (missing CSP,
  HSTS, XFO, nosniff and Referrer-Policy). No claim of live enforcement is made.
- Backend and frontend lint/typecheck passed.

Residual deployment caveats:

- Wasmer only applies `settings/config.toml` if the app is packaged/deployed with
  the static-site template (it is currently a GitHub-connected Wasmer app). The
  approved deploy must confirm the header build is actually served; if Wasmer
  ignores these files, move the frontend behind a header-capable CDN/proxy or
  another static host and use the generated `dist/_headers`.
- The live API process still runs with its previous environment
  (`TRUST_PROXY=false`); the new setting only takes effect on an approved
  restart/redeploy. `uniquelocal` is correct for Render, `loopback` for the
  current local cloudflared hop.
- HSTS on the API remains production-only (`NODE_ENV=production`); the demo API
  still lacks it. Frontend HSTS is in the prepared host config.

## 7. Findings and risk register

| ID | Severity | Finding | Evidence | Recommended action |
| --- | --- | --- | --- | --- |
| F1 | **P0 (manual)** | Previously exposed Supabase secret key and GitHub PATs are still live until revoked. No provider access here to rotate/verify. | Repo/history/build/logs clean; exposure was session-level; no admin CLIs/tokens. | Execute the rotation checklist; verify old creds fail; record evidence. |
| F2 | **P0 (ops)** | Public demo depends on one workstation + ephemeral quick tunnel. | `cloudflared --url …`, local process, random hostname, no SLA. | Move to the permanent host plan; keep tunnel only until cutover. |
| F3 | **High before real data / Medium now** | PHI can be written to logs via query strings (`?search=`). | Captured-log probe; patients route accepts `search`. | **Fixed in code, not deployed:** query string is stripped by the req serializer and covered by a PHI regression test. Deploy and re-verify logs. |
| F4 | Medium | No `Cache-Control: no-store` on authenticated/portal JSON. | `/auth/me` headers showed only `Vary: Origin`. | **Fixed in code, not deployed:** `no-store` on every API response, tested for `200`, `404` and protected endpoints. |
| F5 | Medium | Frontend sends no HTTP security headers; meta CSP cannot enforce `frame-ancestors` → clickjacking. | Frontend response headers empty; CSP only in meta; `SameSite=None` cookies. | **Config prepared, not deployed:** Wasmer SWS config + generated `_headers`; deploy and run `security:headers:check`. |
| F6 | Medium | No HSTS on API (dev mode) or frontend. | API/frontend response headers; HTTP→HTTPS works for the tunnel but no HSTS. | **Frontend config includes HSTS; not deployed.** API HSTS remains production-only; use a production `NODE_ENV`/edge HSTS at cutover. |
| F7 | Medium | `TRUST_PROXY=false` behind the tunnel → shared IP buckets/metadata. | `backend/.env`; tunnel architecture; rate-limit behaviour. | **Fixed in code, not applied to the running process:** explicit presets/CIDRs, no blanket `true`; set `loopback` for the tunnel and `uniquelocal` on Render. |
| F8 | Medium | Hosted runtime config is ad-hoc, not reproducible; local `.env` disagrees with the running demo. | `.env` has localhost/`COOKIE_SECURE=false`, yet live cookies are Secure/None and CORS is Wasmer. | Use a documented, ignored demo env/process manager; avoid restart drift. |
| F9 | Low–Medium | CSRF cookie `Max-Age=600` vs session `Max-Age=1800`; first mutation after 10 min idle can fail once. | Live `Set-Cookie` values; frontend caches token and resets but does not auto-retry. | Align CSRF max-age with session idle or return/retry on `CSRF_INVALID`. |
| F10 | Low | OpenAPI is public. | `200`, large spec. | Gate or document as intentional in production. |
| F11 | Low (process) | History secret gate is red on 12 test fixtures, so it cannot serve as a green gate. | Scanner exit 1; attribution table. | Reviewed test-path allowlist/baseline; keep strict production rules. |
| F12 | Low | Demo credential documentation is stale. | `docs/LOCAL_TEST_CREDENTIALS.md` vs live MFA-disabled demo. | Correct the doc wording without publishing current demo passwords. |
| F13 | Low | CI workflow has default (broad) token permissions. | `.github/workflows/backend.yml`. | Add `permissions: contents: read`. |
| F14 | Low | No session-table cleanup/retention visible (42 active tenant sessions from testing). | DB session counts. | Add expiry cleanup job/metrics; confirm absolute expiry enforcement. |

No **Critical** code-level vulnerability was identified in this review. F1 is the
only credential issue and is operational; F2 is the main availability risk.

## 8. Test verification summary

| Check | Result |
| --- | --- |
| Backend unit/API | **9 files / 45 tests passed** in the focused `test:unit` run (includes query-log redaction, `no-store`, security headers, OpenAPI auth coverage, env and proxy-trust validation). |
| Backend full suite | **23 files / 152 tests passed** (`npm test`), including the integration suites. |
| Frontend full suite | **21 files / 110 tests passed** (`npm test`). |
| Frontend build + built-CSP/static-header check | Passed via `launch:preflight`; `dist/_headers` and `settings/config.toml` match the built meta CSP. |
| `npm run launch:preflight` | Passed, with the explicit "local checks only" notice. |
| `npm run security:headers:check` | **Failed against the live host** (no CSP/HSTS/XFO/nosniff/Referrer-Policy). Expected until redeploy; not a local regression. |
| `npm run security:scan` | Passed (8 rules). |
| `npm run security:scan:history` | 12 synthetic test-fixture hits; no real secret (see 4.3). |
| Production dependency audits | 0 vulnerabilities (frontend and backend). |
| Live auth/boundary checks | All expected rejections/acceptances as listed in sections 6.2/6.3. |
| Built asset secret scan | 0 hits; source maps 404. |
| Log/temp scan | 0 secret/PHI hits. |

## 9. Artifacts and working-tree state

Created (uncommitted, for owner review):

- `docs/ops/POST_DEPLOYMENT_SECURITY_OPERATIONS_REPORT.md` (this report)
- `docs/ops/CREDENTIAL_ROTATION_CHECKLIST.md`
- `docs/ops/BACKEND_HOSTING_PLAN.md`

Changed in the remediation pass (uncommitted, all local only):

Backend:

- `backend/src/lib/redactUrl.ts` — **new**: query/fragment stripping for logs.
- `backend/src/app.ts` — custom Pino `req` serializer (path only, no headers, no
  query) and `trustProxy` wired through `createTrustProxy()`.
- `backend/src/config/trustProxy.ts` — **new**: parse/build scoped proxy trust
  (presets + explicit CIDRs; rejects `true` and `/0`).
- `backend/src/config/env.ts` — `TRUST_PROXY` schema uses the safe parser.
- `backend/src/plugins/securityHeaders.ts` — `Cache-Control: no-store` on every
  API response.
- `backend/tests/api/logRedaction.test.ts` — query-string PHI regression test.
- `backend/tests/api/securityHeaders.test.ts` — `no-store` on `200` and `404`.
- `backend/tests/integration/authFlow.test.ts` — `no-store` on `/auth/me` and
  `/tenant/context`.
- `backend/tests/unit/trustProxy.test.ts` — **new**: parser + XFF behaviour.
- `backend/tests/unit/env.test.ts` — production fixture uses `uniquelocal`;
  rejects `true`/`/0`.
- `backend/.env.example` — documents the safe `TRUST_PROXY` values.

Frontend/hosting:

- `src/lib/staticSecurityHeaders.ts` — **new**: single source for the HTTP
  header set (CSP, HSTS, XFO, nosniff, referrer, permissions).
- `settings/config.toml` — **new**: Wasmer SWS header/caching config.
- `Staticfile` — **new**: static-site root for the Wasmer template.
- `scripts/write-static-headers.mjs` — **new**: generates `dist/_headers` on
  build.
- `scripts/check-hosted-headers.mjs` — **new**: live header verification
  (`npm run security:headers:check`).
- `scripts/check-built-csp.mjs` — now also verifies `dist/_headers` and
  `settings/config.toml` parity.
- `tests/frontendCsp.test.ts` — header builder + config-sync regression tests.
- `package.json` — `build` emits `dist/_headers`; new
  `security:headers:check` script.
- `render.yaml` — `TRUST_PROXY=uniquelocal` (was `true`).
- `docs/DEPLOYMENT.md` — safe `TRUST_PROXY` guidance and the frontend-header
  deployment/verification workflow.

`git status` shows these files plus the three documents; everything is
uncommitted. No commit, push, PR, tag, DNS, infrastructure, payment or provider
change was made. Temporary review probes remain deleted.

## 10. Remaining production blockers (honest list)

1. **Credential rotation/revocation** (Supabase secret key, GitHub PATs, possibly
   DB passwords/app keys) and post-rotation verification — manual, no provider
   access here.
2. **Permanent backend hosting** with stable URL, TLS/HSTS, secret manager,
   `TRUST_PROXY`, monitoring and rollback — plan prepared, not deployed.
3. **Deploying the prepared application fixes** — PHI-safe logging, `no-store`
   and scoped `TRUST_PROXY` are implemented and tested but the running
   tunnel/backend process still uses the old build/environment; an approved
   restart/redeploy plus live log/header verification is required before any
   real patient data.
4. **Frontend HTTP headers in production** — `settings/config.toml`,
   `Staticfile` and generated `dist/_headers` are ready, but the live host still
   sends none of the headers (verified failing). Requires an approved Wasmer
   redeploy that actually serves the SWS config (or a header-capable CDN/proxy),
   then a passing `npm run security:headers:check`; HSTS at the edge for the API
   domain is part of the permanent-host cutover.
5. **Dedicated demo/production data separation** and a written policy that the
   public demo must never point at a real-data project.
6. **Payment provider decision and review (D-19)**; no live payments.
7. **F6 product decision** on doctor object-level ownership; currently consistent
   with the documented encounter-based model, not closed as a product decision.
8. **Backup/restore drill**, monitoring/alerting/on-call, log retention, WAF/edge
   rate limiting — templates exist, no verified capability.
9. **Independent security review/ZAP**, legal/clinical/compliance sign-off, and a
   real-domain header/TLS/WAF verification.
10. **History gate hygiene**: reviewed allowlist for test fixtures, then rerun.

## 11. Limitations of this review

- Read-only, single-network verification; no load testing, no WAF, no ZAP, no
  restore drill, no provider audit logs, no secret-validity test.
- Secret scanning covers local artifacts and Git refs, not GitHub organization
  settings, CI logs, browser caches, backups or other machines.
- The exposed credentials were not printed and their values were not available
  for validation; treat them as compromised until rotation evidence exists.
- Frontend unit suites were re-run (21 files / 110 tests) and the preflight
  build/CSP/static-header checks pass; the Playwright e2e suite was not run in
  this pass. Live header enforcement could not be verified because no deploy was
  performed — `npm run security:headers:check` fails against the current host.
- Whether Wasmer's GitHub-connected deployment actually picks up
  `settings/config.toml`/`Staticfile` is unconfirmed until an approved deploy;
  if it does not, a header-capable CDN/proxy in front of the static build is
  required.
- All data evidence is from the synthetic demo database at review time; it does
  not guarantee future data hygiene.
