# Deployment Notes

The frontend is hosted on Wasmer at `https://medical-app.wasmer.app/`. Wasmer
builds the Vite app from the `eslamelghnam26-hub/medical_app` GitHub repository
and redeploys on every push to `main`. The hosted frontend cannot call a backend
on `127.0.0.1`; the API must be reachable over HTTPS from the public internet.

For the current demo/POC deployment, the API is exposed through a temporary
Cloudflare quick tunnel and the URL is committed in `.env.production` so Wasmer
can bake it into the static build. This is a demo setup, not production hosting:
the tunnel URL changes if `cloudflared` restarts, and the backend must stay
running.

## Backend

The backend is a standard Node.js 22 Fastify service. A portable Dockerfile is
provided at `backend/Dockerfile`; any container host that supports a long-running
HTTP service can run it (Render, Railway, Fly.io, a VPS, etc.).

Build context: `clinic_saas/backend`.

Required environment variables:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PORT` | The port assigned by the host |
| `DATABASE_URL` | Supabase session-pooler URL for `eyadaty_tenant_app` |
| `PLATFORM_DATABASE_URL` | Supabase session-pooler URL for `eyadaty_platform_app` |
| `MIGRATION_DATABASE_URL` | Supabase pooler URL for the migration/admin role |
| `CORS_ORIGIN` | The exact deployed frontend origin, for example `https://medical-app.wasmer.app` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `strict` when frontend and API share a site; `none` when they are on different sites |
| `TRUST_PROXY` | Never `true`. Use `loopback` for a local `cloudflared`/reverse proxy, `uniquelocal` for a container host's private network (the Render blueprint uses this), or explicit proxy IPs/CIDRs. The app refuses blanket proxy trust. |
| `SESSION_PEPPER` | A fresh long random value |
| `MFA_ENCRYPTION_KEY` | A fresh 32-byte base64 value |
| `MFA_MODE` | `required` in production; `disabled` only for the local demo/POC |
| `SEED_ALLOWED` | `false` |
| `PORTAL_OTP_MODE` | `disabled` |

Keep the database and secret values in the hosting provider's secret manager.
Never put them in the repository or in a frontend build variable.

If the backend is not on a subdomain of the same registrable site as the
frontend (for example, a Render or Railway hostname), use
`COOKIE_SAME_SITE=none` with `COOKIE_SECURE=true`. Browser cookies are then
sent cross-site, so the API's exact `CORS_ORIGIN` allow-list, Origin validation
on every mutation, and CSRF double-submit token are mandatory. Keep `strict`
when the API can be served from a same-site subdomain.

The service exposes:

- `GET /api/v1/health`
- `GET /api/v1/ready`

Configure the host health check to use `/api/v1/ready`.

### Render blueprint

The repository includes `render.yaml` for a Render Docker web service in the
Frankfurt region. Create a new Render Blueprint from the GitHub repository and
fill the `sync: false` secrets in the dashboard. The blueprint sets
`CORS_ORIGIN=https://medical-app.wasmer.app` and
`COOKIE_SAME_SITE=none`, because the Render hostname is on a different site from
`wasmer.app`. Update `CORS_ORIGIN` if the frontend uses a different Wasmer app
URL.

Generate the two application keys locally and paste them into Render (do not
commit them):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Run the command twice: once for `SESSION_PEPPER`, once for
`MFA_ENCRYPTION_KEY`. The database URL values are the Supabase session-pooler
URLs already used by the local backend; the password fields must match those
URLs.

After the first deploy, copy the `onrender.com` URL and set it as the Vite
`VITE_API_BASE_URL` (with `/api/v1`) in the Wasmer build settings.

### Temporary public tunnel

If the backend host is not ready, a temporary HTTPS tunnel can be used for
end-to-end verification:

```powershell
cloudflared tunnel --url http://127.0.0.1:3001 --no-autoupdate
```

Use the resulting `https://<random>.trycloudflare.com` origin for both
`CORS_ORIGIN` on the backend and `VITE_API_BASE_URL=https://<random>.trycloudflare.com/api/v1`
on the frontend. The tunnel is ephemeral and must not be treated as production
hosting.

## Frontend

The API base URL is compiled into the Vite bundle, so it must be set before the
Wasmer build:

```text
VITE_API_BASE_URL=https://<backend-host>/api/v1
```

The existing `vite.config.ts` also adds the API origin to the generated CSP
`connect-src`. Rebuild and redeploy the Wasmer app after setting the variable,
then verify that the deployed HTML references a new asset hash and that
`/assets/<hash>.js` returns `200`, not `404`. A stale bundle will keep calling
the old API URL.

### Frontend HTTP security headers

The hosted document must receive real HTTP headers, not only the `<meta>` CSP
(browsers ignore `frame-ancestors` in a `<meta>` policy). Two deployment
artifacts are prepared:

- `settings/config.toml` + `Staticfile` — the Wasmer Edge static-site template
  (Static Web Server). They set CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, disable directory listings, mark
  `index.html` as `no-cache`, and mark hashed assets as immutable.
- `dist/_headers` — generated by `npm run build` from the built CSP for static
  hosts/CDNs that read the `_headers` format (for example Cloudflare Pages or
  Netlify).

`npm run launch:preflight` fails if `dist/_headers` or `settings/config.toml`
drifts from the CSP baked into `dist/index.html`. After an approved frontend
deployment, run:

```powershell
npm run security:headers:check
```

This checks the live URL (`https://medical-app.wasmer.app/` by default). A
passing local build is **not** proof that Wasmer is serving the headers: the
GitHub-connected deployment must be verified, and the live check currently fails
until the header-enabled build is deployed.

Do not add `unsafe-inline` or external origins to make a policy fit. If the app
needs a new origin, add it to `VITE_API_BASE_URL`/`VITE_CSP_CONNECT_ORIGINS`,
rebuild, and update `settings/config.toml` in the same change.

When uploading a prebuilt `dist` directory as a ZIP through the Wasmer
dashboard, make sure nested entries use forward slashes. Windows
`Compress-Archive` can write backslashes in ZIP entry names, which causes
`index.html` to deploy while `assets/` returns `404`. A reliable command is:

```powershell
tar.exe -a -c -f site.zip -C dist index.html favicon.svg icons.svg assets
```

### Current demo build

For the POC, `.env.production` contains only the public API URL and is committed
so Wasmer's GitHub build uses it automatically. The demo backend runs with
`MFA_MODE=disabled` and the synthetic admin and doctor accounts use separate
passwords. Do not use this mode in production. If the backend tunnel changes:

1. Start the backend and `cloudflared`.
2. Update `VITE_API_BASE_URL` in `.env.production`.
3. Set the backend `CORS_ORIGIN` to `https://medical-app.wasmer.app`.
4. Push `main`; Wasmer rebuilds and redeploys the frontend.

Never put database passwords, Supabase secret keys, session peppers, or MFA keys
in `.env.production`.

## Verification after deployment

1. `GET https://<backend-host>/api/v1/ready` returns `ready`.
2. The deployed frontend loads without a CSP `connect-src` violation.
3. Login with `doctor.alpha@synthetic.example` reaches the doctor dashboard.
4. Login with `owner.alpha@synthetic.example`. For the current demo,
   `MFA_MODE=disabled` means it goes directly to clinic settings. In production,
   a fresh privileged account prompts for TOTP enrollment and an enrolled
   account asks for the current authenticator code. Provision the local password
   outside Git and never paste it into deployment notes.
5. Confirm the browser only sends the session cookie to the backend origin and
   that `Set-Cookie` is marked `Secure`, `HttpOnly`, and either `SameSite=Strict`
   (same-site deployment) or `SameSite=None` with CSRF/Origin checks intact
   (cross-site deployment).
