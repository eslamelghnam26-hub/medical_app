# Permanent Backend Hosting Plan (Prepared, Not Deployed)

> Status: planning document only. No infrastructure was created, no DNS was
> changed, no deployment was triggered, and no secret values were read or written
> outside the existing local env files. All changes must be approved by the owner.
>
> Current demo: Wasmer static frontend + a **Cloudflare quick tunnel** to a
> Fastify process on this Windows machine + Supabase Postgres. That is suitable
> only for a synthetic-data POC.

## 1. Current dependency assessment

| Component | Current state | Why it is not permanent |
| --- | --- | --- |
| Frontend | Wasmer static build of `dist/`, rebuilt on push to `main`. `.env.production` commits the public API URL. | Fine for static hosting; requires a stable API URL or a rebuild every time it changes. |
| API ingress | `cloudflared tunnel --url http://127.0.0.1:3001` quick tunnel. URL is random and changes on restart. | No SLA, tied to one laptop, dies on sleep/reboot, no WAF, no access logs at the edge, URL churn forces a frontend rebuild. |
| API process | `tsx src/server.ts` on `127.0.0.1:3001`, started with ad-hoc environment overrides for the hosted demo. | Not supervised, no restart policy, no health-driven restart, configuration drift: `backend/.env` still has `CORS_ORIGIN=localhost`, `COOKIE_SECURE=false`, `TRUST_PROXY=false`, while the running process must have different values. |
| Database | Supabase Postgres through the session pooler; leased runtime roles; migrations `0001`–`0014`. | Good managed choice. Needs a dedicated demo project, connection-limit planning, backup/PITR confirmation and secret rotation. |
| Observability | Local log files in the temp directory. `access_logs`/`audit_logs` in DB. | No uptime alerting, no log drain, no retention policy, no on-call route. |

Live facts verified during this review: the tunnel `/ready` returned `200` with
`database: ok`; the container process is `cloudflared … --url http://127.0.0.1:3001`;
the API is HTTPS-only (HTTP → `301`); the API sends `nosniff`, frame denial and a
restrictive CSP but **no HSTS** because `NODE_ENV=development`; the frontend host
sends **no HTTP security headers** at all and relies on a `<meta>` CSP, whose
`frame-ancestors` directive browsers ignore. See the main report.

## 2. Recommended architecture

**Primary recommendation:** the existing `render.yaml` Docker blueprint on Render,
in Frankfurt, once the account's payment verification is completed. The repository
already contains `backend/Dockerfile`, a `/api/v1/ready` health check and all
blueprint variables. This is the lowest-change path.

**If Render remains blocked**, any long-running Docker host works because the app
is a standard Node 22/Fastify service:

| Option | Fit | Caveats |
| --- | --- | --- |
| Render Docker web service (recommended) | Blueprint exists; managed TLS; health checks; rollback. | Payment-card verification is currently blocked. Free plan spins down when idle (cold starts), so use a paid instance for a demo with real testers. |
| Fly.io | Docker deploy; regions; health checks. | New organisations generally require a payment method; some operational learning. |
| Koyeb | Docker; simple scale-to-zero. | Free tier limits; scale-to-zero cold starts; verify persistent health-check behaviour. |
| Railway | Docker; easy env management. | Trial credit then paid; check egress/DB limits. |
| Hetzner/other VPS + Caddy + Docker Compose | Cheapest stable option; full control (HSTS, headers, WAF-ish controls). | You own OS patching, firewall, TLS renewals, monitoring, backups. Not appropriate without an operator. |

Do not use serverless/edge functions for this API: it uses stateful Postgres
pools, session cookies, CSRF and server-side sessions. A long-running container is
required.

## 3. Environment variables (names only; put values in the host secret store)

| Variable | Value guidance |
| --- | --- |
| `NODE_ENV` | `production` for a real clinic. For the synthetic public demo, production validation intentionally rejects `MFA_MODE=disabled`; keep the demo on `development` and add HSTS/headers at the edge, or introduce a reviewed `DEMO_MODE` flag later. |
| `HOST` / `PORT` | `0.0.0.0`; use the port provided by the host. |
| `LOG_LEVEL` | `info` (never `debug`/`trace` in a PHI environment). |
| `CORS_ORIGIN` | Exactly `https://medical-app.wasmer.app` (comma-separated if more origins). Never `*`; never localhost in production. |
| `COOKIE_SECURE` | `true` (required when `COOKIE_SAME_SITE=none`). |
| `COOKIE_SAME_SITE` | `none` for a cross-site Wasmer frontend; `strict` only if the API is on a same-site subdomain of a controlled domain. |
| `TRUST_PROXY` | Never `true`. Use `uniquelocal` behind Render's private network, `loopback` behind a local `cloudflared`/reverse proxy, or explicit proxy CIDRs. Keep the origin reachable only through that proxy so clients cannot spoof `X-Forwarded-For`. |
| `DATABASE_URL` / `PLATFORM_DATABASE_URL` | Supabase **session pooler** URLs for the tenant/platform runtime roles. |
| `MIGRATION_DATABASE_URL` | Pooler URL for the migration role, used only by a one-off migration job. |
| `TENANT_DB_USER` / `PLATFORM_DB_USER` / `*_DB_ROLE` | Keep the existing leased-role names. |
| `TENANT_DB_PASSWORD` / `PLATFORM_DB_PASSWORD` | Only if the deployment uses them; keep in sync with the URLs. |
| `DB_POOL_MAX` | `5` per instance for Supabase pooler headroom; raise only with measured pooler limits. |
| `SESSION_PEPPER` | Fresh 32-byte base64 secret. |
| `MFA_ENCRYPTION_KEY` | Fresh 32-byte base64 secret. |
| `MFA_MODE` | `required` for production. `disabled` only for the synthetic demo (development). |
| `SEED_ALLOWED` | `false` everywhere except a controlled local seed run. |
| `PORTAL_OTP_MODE` | `disabled` unless a real delivery provider exists. |
| `SESSION_IDLE_MINUTES` / `SESSION_ABSOLUTE_HOURS` | Defaults 30 / 12. |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Defaults 5 / 15 (the demo env currently sets 20). |
| `ARGON2_*` | Keep production-safe defaults (19 MiB, t=2, p=1) unless benchmarked. |
| `RATE_LIMIT_*` | Defaults 60 s / 120 requests; the demo uses 300. Tune with edge limits. |

Never put any of these in `.env.production`, the Vite bundle, git or chat.

## 4. Deploy and cutover

1. **Preflight (owner-approved):** create the host service, attach the Supabase
   project (separate demo project for the demo), populate secrets, set the exact
   CORS origin, and set `TRUST_PROXY=uniquelocal`. Do not enable seeding.
2. **Migrations:** run `npm run db:migrate` as a one-off job/command using
   `MIGRATION_DATABASE_URL`; never on app start. Migrations are forward-only
   (`0001`–`0014`); take a Supabase backup/snapshot first.
3. **Deploy** the Docker image (`backend/Dockerfile`, build context
   `clinic_saas/backend`) and wait for `/api/v1/ready` to return `200` with
   `database: ok`. `/api/v1/health` is liveness only.
4. **Verify auth over HTTPS** before touching the frontend:
   - login without CSRF → `403 CSRF_INVALID`;
   - login with an evil `Origin` → `403 CSRF_ORIGIN_INVALID`;
   - valid login sets `__Host-…_session` with `HttpOnly; Secure; SameSite=None`
     and the CSRF cookie with `Secure; SameSite=None`;
   - cross-tenant tenant switch → `403`; platform route with a tenant session →
     `403`; unauthenticated reads → `401`.
5. **Frontend cutover:** set `VITE_API_BASE_URL=https://<api-host>/api/v1` in the
   build environment (or `.env.production` for the demo), rebuild, verify the new
   asset hash and that the new CSP `connect-src` points at the new API, then
   deploy to Wasmer. Keep the old API alive until the hosted smoke test passes.
6. **Retire the tunnel** and the ad-hoc local process. Do not leave the old
   tunnel URL in `.env.production` after cutover.
7. **Rollback:** redeploy the previous container image/tag on the host; the
   database is forward-only, so app rollback must remain compatible with the
   applied schema. If the public API URL changes, the frontend must be rebuilt;
   prefer a stable custom hostname (`api.<domain>`) to decouple this. DNS changes
   require explicit approval.
8. **Post-cutover smoke test:** login (admin + doctor), tenant selection, patient
   list/search, one clinical read, logout, cookie-clearing, CSRF rejection,
   `/ready`, TLS chain, HSTS, CSP `connect-src`, no horizontal overflow is out of
   scope here.

## 5. TLS, headers, cookies and CORS

- Terminate TLS at the host/proxy; force HTTPS at the edge. Add HSTS at the edge
  for the synthetic demo (the API only emits HSTS when `NODE_ENV=production`).
- The frontend host currently sends **no** `Strict-Transport-Security`,
  `X-Content-Type-Options`, `Referrer-Policy` or CSP header; the `<meta>` CSP
  cannot enforce `frame-ancestors`. Header configuration is prepared in
  `settings/config.toml` (Wasmer static-site/SWS) and generated `dist/_headers`,
  but it takes effect only after an approved deployment to a host that serves
  these files. Run `npm run security:headers:check` against the live URL.
- Keep cookies `Secure`; use `SameSite=None` only because the demo is cross-site.
  A same-site `api.<domain>` deployment allows `SameSite=Strict` and removes the
  cross-site cookie class of risk.
- Keep the exact Origin allow-list and CSRF double-submit. Never add `*` to CORS.
- The API now sends `Cache-Control: no-store` on every response; keep that
  regression test when adding routes.
- Use `TRUST_PROXY=uniquelocal` on Render (or explicit proxy CIDRs), never
  `true`; `loopback` is only for a local tunnel/reverse proxy.

## 6. Monitoring, logging and backups

- Uptime check on `/api/v1/ready` every 60 s from at least two locations; alert on
  two consecutive failures. Alert on 5xx rate, 429 spikes, login-failure spikes,
  database pooler errors and container restarts.
- Ship logs to a managed sink with retention and access control. The API request
  serializer now strips query strings; never log bodies, cookies, auth headers,
  OTPs or signatures. Re-verify after any logger change.
- Confirm Supabase backups/PITR for the chosen plan and **perform a restore
  drill** into a staging project. A backup that has never been restored is not
  evidence.
- Keep audit/access logs append-only; define retention and a legal hold policy.
- Add a synthetic-data guard: the demo project must be separate, seeded only, and
  monitored for unexpected patient counts.

## 7. Costs and blockers

- Any stable host requires a payment method or an operated VPS. Render's free
  plan is not suitable for a demo that should respond immediately (idle
  spin-down).
- Blockers: Render card verification (owner), provider choice/authorization,
  Supabase project separation and secret rotation, DNS/custom domain approval,
  monitoring/backup tooling, and deployment/verification of the application
  fixes (PHI query logging, `no-store`, frontend headers/HSTS, `TRUST_PROXY`).
  The code/config changes are prepared and tested locally; the live host still
  runs the old build.
- Nothing in this plan was executed. No production claim is made.
