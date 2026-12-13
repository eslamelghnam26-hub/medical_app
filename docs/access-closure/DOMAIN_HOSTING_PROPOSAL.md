# Final Domain, Hosting, and Edge Configuration Proposal

Date: 2026-12-08
Status: **proposal only.** No domain was purchased, no DNS record was changed, no
hosting service was created, and no deployment was triggered. Costs are
indicative and must be confirmed at checkout.

## 1. Recommended domain

Primary: **`eyadatypro.com`** (transliteration of «عيادتي برو»).

Availability evidence (RDAP, checked 2026-12-08 via `rdap.org`):

| Domain | RDAP result | Reading |
| --- | --- | --- |
| `eyadatypro.com` | HTTP 404 (no registration object) | No registration record; likely available. Confirm at registrar checkout. |
| `eyadatypro.app` | HTTP 404 | Likely available. |
| `eyadatypro.pro` | HTTP 404 | Likely available. |
| `eyadatypro.net` | HTTP 404 | Likely available (defensive registration option). |
| `eyadaty.com` | Registered 2025-11-03 at Hostinger, expires 2027-11-03, transfer prohibited | **Not available** (parked). Brand-confusion risk; do not use. |
| `eyadaty.clinic` | Registered | **Not available.** |
| `eyadatypro.sa` | RDAP not authoritative for `.sa` | **Unknown.** Check with the Saudi registry/registrar. |

Caveats:

- RDAP "no record" is a strong signal but not a purchase guarantee; the registrar
  checkout is authoritative.
- A trademark/name search for «عيادتي» / «عيادتي برو» is an owner/legal task, not
  something this proposal can certify.
- `.sa` may be required for a Saudi-targeted commercial brand; if so, register it
  before launch messaging, not after.

Recommendation: register `eyadatypro.com` plus defensive
`eyadatypro.app`/`eyadatypro.net` once approved. Skip `eyadaty.com`.

## 2. Hosting recommendation

| Layer | Recommendation | Why |
| --- | --- | --- |
| Frontend | **Cloudflare Pages** (free) | Free TLS + CDN + custom domain; serves the `dist/_headers` file already produced by the build, so HSTS/CSP are real HTTP headers, not meta tags; hash routing needs no SPA rewrite. |
| API | **Render** Docker web service, Frankfurt, `starter` plan | `render.yaml` blueprint already exists; stable HTTPS URL; no laptop dependency; Docker image builds from `backend/Dockerfile`. |
| Database | Existing **Supabase PostgreSQL** (dedicated demo project or existing demo project) | Avoid a database migration; connection pooling and backups are managed. Free tier pauses after inactivity — acceptable only for a low-traffic synthetic demo, Pro removes it. |
| DNS | Cloudflare DNS (registrar-agnostic) | Same dashboard as Pages, easy CNAME + proxy control. |
| Tunnel | **Retire** the Cloudflare quick tunnel for the demo | Random URL, laptop-bound, no SLA. |

Alternatives:

- API on Fly.io (shared-cpu-1x 256 MB, ~US$2–4/mo + egress) with Neon free
  Postgres: cheaper, more operational work (Machines, volumes, health checks).
- API on Railway (~US$5/mo usage): simple, less predictable billing.
- API on Hetzner CX22 (€4.5/mo) + Caddy: cheapest at scale, highest ops burden.
- Keep Wasmer static frontend: works, but its header configuration is less
  transparent than a `_headers` file and the API URL must be rebuilt on change.

Indicative monthly cost (confirm at checkout, prices as of late 2026):

| Item | Cost |
| --- | --- |
| Domain `.com` | ~US$10–15 / year |
| Defensive `.app`/`.net` | ~US$15–25 / year each |
| Cloudflare Pages | US$0 |
| Render Starter (512 MB) | ~US$7 / month |
| Render Standard (2 GB, if needed) | ~US$25 / month |
| Supabase Free | US$0 (pauses on inactivity) |
| Supabase Pro | ~US$25 / month |
| **Recommended demo run-rate** | **~US$7/month + domain** |

## 3. Exact URLs

| Purpose | URL |
| --- | --- |
| Staff login | `https://app.eyadatypro.com/#/login` |
| Clinic selector (multi-membership) | `https://app.eyadatypro.com/#/clinics` |
| Platform owner dashboard | `https://app.eyadatypro.com/#/platform` (owner-only sections) |
| API base | `https://api.eyadatypro.com/api/v1` |
| Health | `https://api.eyadatypro.com/api/v1/health` |
| Readiness (Render health check) | `https://api.eyadatypro.com/api/v1/ready` |
| Apex | `https://eyadatypro.com` → redirect to `https://app.eyadatypro.com` |

`app` and `api` share the registrable domain, which makes requests same-site and
allows `SameSite=Strict` cookies.

## 4. DNS records (to create only after approval)

| Name | Type | Target | Proxy |
| --- | --- | --- | --- |
| `app` | CNAME | `<pages-project>.pages.dev` | Proxied (orange) |
| `api` | CNAME | `<render-service>.onrender.com` | **DNS-only** (grey) |
| `@` | A/ALIAS or CNAME | Cloudflare Pages redirect rule | Proxied |

Why DNS-only for `api`: with Cloudflare proxying in front of Render, the
application sees Cloudflare IPs in `X-Forwarded-For` unless every Cloudflare
range is trusted. Render already terminates TLS and forwards the client IP from
its internal proxy, which `TRUST_PROXY=uniquelocal` handles correctly. Keeping
Cloudflare out of the API path avoids a wrong-client-IP/rate-limit bug.

If Cloudflare proxying for `api` is required later, the trust configuration must
list Cloudflare CIDRs explicitly; `TRUST_PROXY=true` is rejected by the app on
purpose.

## 5. TLS

- Cloudflare Pages: automatic certificate for `app` and apex.
- Render: automatic certificate for `api` after the custom domain is verified.
- HSTS (`max-age=63072000; includeSubDomains`) is sent by:
  - the static host via `dist/_headers` for the frontend document;
  - the API when `NODE_ENV=production`.
- Do not submit to the HSTS preload list for a demo.

## 6. Backend environment (hosted demo)

Set in the Render dashboard, never in Git:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` (strict validation + HSTS; this is a runtime mode, not a production-readiness claim) |
| `HOST` | `0.0.0.0` |
| `CORS_ORIGIN` | `https://app.eyadatypro.com` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `strict` |
| `TRUST_PROXY` | `uniquelocal` |
| `MFA_MODE` | `required` |
| `SEED_ALLOWED` | `false` |
| `PORTAL_OTP_MODE` | `disabled` |
| `DATABASE_URL`, `TENANT_DATABASE_URL`, `PLATFORM_DATABASE_URL` | managed secrets |
| `SESSION_PEPPER`, `PASSWORD_PEPPER` (or equivalents) | 32+ random bytes, managed secrets |
| `DB_POOL_MAX` | `5` |
| `TENANT_DB_USER` / `PLATFORM_DB_USER` | restricted application roles |
| `LOG_LEVEL` | `info` |

`NODE_ENV=production` rejects placeholder secrets, non-HTTPS CORS origins,
insecure cookies, and seed-enabled configurations. Keep synthetic demo data out
of `SEED_ALLOWED`; use the provisioning flows instead.

## 7. Cookie and CSRF behavior

- Session cookie becomes `__Host-eyadaty_session` when secure cookies are on:
  host-only (no `Domain`), `Path=/`, `Secure`, `HttpOnly`, `SameSite=Strict`.
- CSRF cookie `eyadaty_csrf` is readable by the SPA and paired with the
  `x-csrf-token` header; the server requires header value == cookie value.
- `SameSite=Strict` works because `app.` → `api.` is same-site (same scheme and
  registrable domain). It would break if the frontend and API were on unrelated
  domains.
- Logout clears both cookies and the SPA drops its cached CSRF token (fixed in
  this workstream).

## 8. Security header verification (after deployment)

```powershell
# Frontend document headers; compares CSP against dist/index.html.
npm run security:headers:check -- https://app.eyadatypro.com/
```

Manual checks:

```powershell
curl.exe -sI https://app.eyadatypro.com/ | Select-String -Pattern 'content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|referrer-policy'
curl.exe -sI https://api.eyadatypro.com/api/v1/health | Select-String -Pattern 'cache-control|strict-transport-security|content-security-policy'
```

Expected API headers: `cache-control: no-store`, `x-content-type-options:
nosniff`, `x-frame-options: DENY`, restrictive CSP, HSTS in production.

Also verify:

- [ ] `Set-Cookie` contains `Secure`, `HttpOnly`, `SameSite=Strict`, and the
      `__Host-` prefix.
- [ ] CORS preflight from `https://app.eyadatypro.com` succeeds; from any other
      origin fails.
- [ ] PHI-safe logs: request logs contain method + path only, no query strings or
      headers; no patient fields in application logs.
- [ ] Synthetic data only; no real patient records, no real provider credentials.
- [ ] No payment provider configured; accountant billing remains unavailable.

## 9. Deployment order (after approval)

1. Verify the pre-migration backup (runbook step 1).
2. Apply `0015` and verify.
3. Deploy the matching backend image to Render; wait for `/api/v1/ready`.
4. Build and deploy the frontend to Cloudflare Pages with
   `VITE_API_BASE_URL=https://api.eyadatypro.com/api/v1`.
5. Attach custom domains; wait for TLS.
6. Run `npm run security:headers:check -- https://app.eyadatypro.com/`.
7. Create the five accounts (`docs/access-closure/ACCOUNT_PROVISIONING.md`).
8. Run the live Playwright suite against the final domain (see
   `docs/access-closure/LIVE_E2E.md`), using synthetic accounts only.
9. Deliver credentials through the approved secure channel.
10. Record verification evidence; do not claim Production/Commercial readiness.

## 10. Approval gates

- [ ] Domain purchase and registrar choice.
- [ ] Cloudflare account/DNS changes.
- [ ] Render service creation and paid plan selection.
- [ ] Supabase project choice (free tier pauses).
- [ ] Backend deploy and environment secrets.
- [ ] Frontend deploy and `VITE_API_BASE_URL`.
- [ ] Migration and account creation on the demo database.
- [ ] Credential delivery channel.
