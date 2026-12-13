# Credential Rotation and Revocation Checklist

> Status: prepared, **not executed**. No provider account, secret manager, DNS or
> infrastructure was accessed or changed during this review. This checklist is
> manual-owner work because no Supabase/GitHub administrative credentials or CLIs
> were available on this machine (`supabase`, `railway`, `flyctl`, `docker`, `gh`
> are absent; there is no `.git-credentials`/`.netrc` token store, but Windows
> Credential Manager holds GitHub git credentials).
>
> Never paste replacement secret values into chat, shell history, tickets or Git.
> Store them only in the hosting provider's secret manager and in the local
> ignored env file if local operation is still required.

## 1. Exposure inventory

| Credential | Exposure status found in this review | Used by this app? | Required action |
| --- | --- | --- | --- |
| Supabase secret API key (`sb_secret_*`) | Not present in the working tree, all Git refs/history, built assets, runtime logs, temp dir or shell history. It was exposed in the earlier working session (chat/terminal context), so treat it as compromised. Validity was **not** tested here. | No Supabase SDK/secret-key usage exists in `backend/` or `src/`; the app uses Postgres URLs only. | Revoke in Supabase, then create a new secret key only if a future integration needs one. Verify the old key no longer authenticates. |
| GitHub personal access token(s) (classic or fine-grained) | No token value in the repository or its history. Windows Credential Manager contains stored git credentials for `github.com` and `eslamelghnam@github.com`, which is where a PAT would be cached. | Yes, indirectly, for HTTPS git push/fetch. | Revoke all old/unknown PATs, remove the cached git credentials, re-authenticate with Git Credential Manager/browser OAuth, and review the GitHub security log. |
| Supabase database role passwords (`eyadaty_tenant_app`, `eyadaty_platform_app`, migration/admin role) | Present locally in `backend/.env` and `backend/.env.render`, which are **gitignored and were never tracked in any commit**. They are not in build output, logs or Git history. | Yes, every API/DB connection. | Rotate if the local files, backups or screen were shared beyond the trusted operator. Update the host secret store and the pooler connection URLs together. Verify old passwords fail. |
| `SESSION_PEPPER` | Local env only; placeholder-shaped values appear in `backend/.env.example` history (no real secret). Not in Git history as a real value. | Yes; signs CSRF tokens, hashes session tokens, hashes IP/UA. | Rotate only if exposed; rotation invalidates all sessions and CSRF tokens. |
| `MFA_ENCRYPTION_KEY` | Local env only; placeholders in `.env.example` history. Not in Git history as a real value. | Yes, for TOTP secrets (MFA is disabled in the demo). | Rotate only if exposed; it invalidates existing TOTP enrollments (none in the demo). |
| Demo staff passwords (admin and doctor, provided privately) | Not in the repository or docs. The public demo currently uses them; `docs/LOCAL_TEST_CREDENTIALS.md` is stale (it lists the older synthetic password and says admin requires TOTP). | Yes, public demo login. | Rotate if abused or if the demo is re-published; share replacements only through a private channel. Do not add them to the repository. |
| Cloudflare quick-tunnel credential | None: `cloudflared tunnel --url …` quick tunnels use no account token. No named-tunnel token exists in the repo or local config. | Temporary public ingress only. | No rotation. Replace the tunnel with the permanent host; do not create a named tunnel until needed. |
| Wasmer deployment credential | No PAT or token in the repository; deployment appears to use the GitHub integration. | Frontend build/deploy on push to `main`. | Confirm in the Wasmer dashboard that it is a GitHub App/OAuth integration and not a PAT. If it is a PAT, migrate it and revoke the PAT. |
| GitHub Actions `GITHUB_TOKEN` | Ephemeral per workflow run; no static token in `.github/workflows/backend.yml`. | CI only. | No rotation. Harden the workflow with `permissions: contents: read`. |
| Supabase project URL / publishable (anon) key | Public by design if used by a browser app. This app does not embed it. | No. | No action; never treat it as a secret. |

## 2. Rotation procedure

### 2.1 Supabase secret key and JWT secret

1. In the Supabase dashboard for the project, open **Project Settings → API Keys**.
2. Revoke the exposed secret key. Create a new secret key only if a real consumer
   will use it; this repository has none.
3. If the legacy JWT `service_role` key or JWT secret was exposed, rotate the JWT
   secret as well. This invalidates legacy `anon`/`service_role` JWTs. Confirm no
   external integration still depends on the old JWT.
4. Verify: an authenticated request using the old key must return `401` (using a
   read-only endpoint and the key's intended audience). Do not use the old key to
   read data as part of "verification".
5. Record the revocation date/time and the dashboard operator in the incident log.

### 2.2 Supabase database role passwords

1. Generate independent high-entropy passwords for the tenant runtime role, the
   platform runtime role and the migration/admin role. Do not reuse them.
2. In the Supabase SQL editor (as the project owner), run `ALTER ROLE … PASSWORD
   '<new>'` for each role. The pooler usernames may include the project reference
   suffix; keep the existing usernames.
3. Update, in one change window:
   - `DATABASE_URL` (tenant pooler URL)
   - `PLATFORM_DATABASE_URL` (platform pooler URL)
   - `MIGRATION_DATABASE_URL` (migration pooler URL)
   - `TENANT_DB_PASSWORD` / `PLATFORM_DB_PASSWORD` if the deployment uses them
   - `backend/.env` / `backend/.env.render` locally, and the permanent host's
     secret store
4. Restart/redeploy the API and verify `/api/v1/ready` reports `database: ok`.
5. Verify an old-password connection fails. Do not run migrations during the
   password change; the roles are independent.
6. Delete `backend/.env.render` if it is no longer needed, or move its values to
   the host secret store and remove the local copy.

### 2.3 GitHub personal access tokens

1. Open **GitHub → Settings → Developer settings → Personal access tokens**
   (classic and fine-grained). Revoke every token that is unknown, old, or was
   ever pasted into a terminal/chat. Check the token list for the repositories
   `eslamelghnam26-hub/medical_app` and `eslamelghnam/medical_project`.
2. Review **Settings → Security log** (and organisation audit log if applicable)
   for token creation/use, especially pushes and workflow changes.
3. Remove cached Windows credentials:
   ```powershell
   cmdkey /list | Select-String 'github.com'
   cmdkey /delete:LegacyGeneric:target=git:https://github.com
   cmdkey /delete:LegacyGeneric:target=git:https://eslamelghnam@github.com
   ```
   Re-run `git fetch` and complete the Git Credential Manager browser flow. Use
   the browser/OAuth flow rather than creating a new long-lived PAT.
4. Confirm Wasmer uses a GitHub App/integration, not a PAT. If it used a PAT,
   reconnect it via the integration and revoke the PAT.
5. Enable 2FA, secret scanning and push protection on both repositories. Add
   `permissions: contents: read` to `.github/workflows/backend.yml`.
6. Verify: an API call with an old token returns `401`; a push using the new
   credential succeeds; the GitHub security log shows no unexplained activity.

### 2.4 Application secrets

Rotate `SESSION_PEPPER` and `MFA_ENCRYPTION_KEY` only if they were exposed outside
the trusted local machine. Coordinate with users: rotating the pepper logs every
session out; rotating the MFA key invalidates TOTP enrollments. Generate fresh
values with `crypto.randomBytes(32).toString('base64')` (32 bytes base64,
required by the production env refinement) and update the host secret store before
restarting. The demo has MFA disabled and no portal sessions.

### 2.5 Demo passwords and public exposure

If the public demo is kept: rotate the admin and doctor demo passwords, remove any
stale references, and share them privately. Prefer a dedicated demo Supabase
project that can never contain real data. Confirm `SEED_ALLOWED=false` and
`PORTAL_OTP_MODE=disabled` on any non-demo host. The demo must keep
`NODE_ENV=development` only because the production refinement correctly rejects
`MFA_MODE=disabled`; add HSTS at the edge for the demo.

## 3. Post-rotation verification (required)

- [ ] `GET /api/v1/ready` → `200` with `database: ok`.
- [ ] Hosted login + tenant selection + one clinical read succeed.
- [ ] Old Supabase secret key → `401`; old DB password → authentication failure;
      old GitHub PAT → `401`.
- [ ] `npm run security:scan` passes; `npm run security:scan:history` is rerun and
      its 12 known test-fixture false positives are still the only hits.
- [ ] No secret values in Git: `git status`, `git log -p` scan, built assets.
- [ ] No secret values in runtime logs or the tunnel log.
- [ ] Secret store has the new values; local `.env`/`.env.render` contain only
      what the operator still needs.
- [ ] Incident record includes what was revoked, when, by whom, and evidence.

## 4. Do not

- Do not commit replacement secrets or `.env.render`.
- Do not rotate the database password while migrations are running.
- Do not revoke the Wasmer/GitHub integration without a fallback deploy path.
- Do not print secret values in reports, tickets, terminal output or chat.
