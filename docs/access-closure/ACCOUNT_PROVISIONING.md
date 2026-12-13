# Five-Account Provisioning Plan (Demo)

Date: 2026-12-08
Status: **plan only. No account has been created on the demo database.**
`0015_access_closure.sql` must be applied first (see
`docs/access-closure/MIGRATION_0015_RUNBOOK.md`) and the owner must approve.

## 1. Principles

- One independent account per role; no shared logins, no role switching by
  reusing an account.
- Stable identifier (email-form username) that survives a domain change; login
  is by identifier, not by host.
- Unique strong password per account, never reused and never stored in Git,
  project files, reports, logs, or chat.
- Preferred provisioning path is **invitation activation**: the API returns a
  single-use token (expires in 24 h) and the account holder sets their own
  password. No password then travels through the operator.
- MFA is TOTP for `platform_owner`, `platform_super_admin`, and `tenant_owner`
  (enforced by `assertMfaForPrivilegedRole`). Doctor and receptionist are not
  MFA-prompted by design.
- **Forced first-login password change is not implemented** (verified by code
  search for `must_change_password` / `password_change_required`). This is a
  documented residual gap, mitigated by invitation activation and post-first-login
  rotation.

## 2. Account matrix

Identifiers below use the proposed production domain. They are placeholders
until the domain is purchased; replace the domain part if it changes.

| # | Account | Role | MFA | Provisioning path |
| --- | --- | --- | --- | --- |
| 1 | `owner@eyadatypro.com` | `platform_owner` | TOTP (forced at first login) | One-time `npm --prefix backend run bootstrap:owner` interactive CLI |
| 2 | `support@eyadatypro.com` | `platform_super_admin` | TOTP | Platform Owner invites via `POST /platform/admins/invite` |
| 3 | `clinic.owner@eyadatypro.com` | `tenant_owner` (Clinic Admin) | TOTP | Platform Owner creates tenant + owner via `POST /platform/tenants` and `POST /platform/owners`, owner activates |
| 4 | `doctor@eyadatypro.com` | `doctor` | none (by policy) | Clinic Admin invites via `POST /tenant/staff/invitations` |
| 5 | `reception@eyadatypro.com` | `receptionist` | none (by policy) | Clinic Admin invites via `POST /tenant/staff/invitations` |

Notes:

- No mail is sent by the product. The activation token is returned to the
  inviter, who delivers it out of band. If an address can never receive mail,
  that only affects future password-reset-by-email, which is not implemented;
  recovery is via recovery codes.
- `platform_super_admin` is support/view only: no billing, plans, invoices,
  impersonation, or medical data.
- The tenant used for the demo must be a **Solo** clinic if the owner-clinician
  behavior is to be demonstrated, or **Multi** if the clinic-management behavior
  is the target. The two behaviors are demonstrated on separate tenants in the
  live harness; decide which one the demo tenant shows before creating it.

## 3. Per-account runbook

### 3.1 Platform Owner (bootstrap, once)

```powershell
npm --prefix backend run bootstrap:owner
```

Interactive TTY required; password input is hidden and never printed. The CLI
creates the user, the platform admin row, and the audit record. MFA enrollment
is required before platform privileges unlock.

- [ ] Full name, identifier, and approved bootstrap reason entered.
- [ ] Password generated in the owner's password manager (24+ chars, mixed
      classes) and stored there before entry.
- [ ] First login completes TOTP enrollment; recovery codes saved offline.
- [ ] Login test and a denial test (below) recorded.

### 3.2 Platform Super Admin (invite)

1. Platform Owner: `POST /api/v1/platform/admins/invite` with
   `{ fullName, email, role: "platform_super_admin", reason }`.
2. Deliver the returned `activationToken` out of band.
3. Recipient: `POST /api/v1/platform/admins/activate` with `{ token, password }`,
   choosing a unique strong password.
4. First login completes TOTP enrollment.

The API refuses an existing user that already has a password; use a fresh
identifier.

### 3.3 Tenant Owner / Clinic Admin (invite)

1. Platform Owner: `POST /api/v1/platform/tenants` with display name, slug,
   timezone, currency, `planId`, `ownerClinician`, and reason.
2. Platform Owner: `POST /api/v1/platform/owners` with
   `{ tenantId, fullName, email, reason }`.
3. Deliver the returned owner `activationToken` out of band.
4. Recipient: `POST /api/v1/platform/owners/activate` with `{ token, password }`.
5. First login completes TOTP enrollment; the owner lands on clinic settings.
6. If a second tenant is needed for clinic-switching, create it and add the same
   owner to it (the live harness uses Alpha + Beta + a separate Solo tenant).

### 3.4 Doctor and Receptionist (staff invites)

1. Clinic Admin: `POST /api/v1/tenant/staff/invitations` with
   `{ fullName, email, role: "doctor" | "receptionist", branchId, jobTitle?, reason? }`.
2. Deliver each `activationToken` out of band.
3. Recipient: `POST /api/v1/tenant/staff/invitations/activate` with
   `{ token, password }`.
4. Doctor: verify the doctor profile exists and is active, and that clinical
   ownership is assigned only where intended.
5. Receptionist: verify only directory fields are returned.

## 4. Generated-password fallback

If invitation activation cannot be used, the operator generates a unique 24+
character password per account in the password manager, creates the account
through the same paths with that password, and delivers it through the approved
secure channel. Constraints:

- Never write the password into a ticket, document, chat message, screenshot, or
  shell history.
- Never reuse a password across accounts or environments.
- Rotate immediately after the first successful role demonstration; forced
  in-app change does not exist.
- Revoke stale sessions afterwards (`GET /auth/sessions`,
  `DELETE /auth/sessions/:sessionId`, or `POST /auth/logout-all`).

## 5. Live login and denial tests (required per account)

Run against the final domain after provisioning, using synthetic data only.

| Account | Login proof | Denial proof |
| --- | --- | --- |
| Platform Owner | Login + TOTP → owner dashboard → billing/plans visible | `GET /tenant/patients` denied (no tenant membership) |
| Platform Super Admin | Login + TOTP → support dashboard | `GET /billing/invoices` and `/billing/revenue` → 403; payments nav absent |
| Tenant Owner | Login + TOTP → clinic settings; switch clinic if multi | Cross-tenant patient → 403/404; Alpha patient absent in Beta |
| Doctor | Login without MFA prompt → doctor workspace | Colleague appointment `reason`/`notes` null; cross-tenant denied |
| Receptionist | Login without MFA prompt → reception workspace | `/tenant/patients/:id/record` → 403; appointment notes null |

Also verify logout invalidates the session (`/auth/me` → 401), re-login works,
and Solo→Multi transition removes default owner clinical authority while keeping
history and records.

## 6. Secure delivery options (owner chooses)

| Option | Notes |
| --- | --- |
| Invitation activation (recommended) | No password in transit; single-use 24 h token; still a secret — deliver out of band |
| 1Password / Bitwarden Send (one-time, expiring) | Password-manager share link with expiry and view limit |
| Sealed physical envelope | Acceptable for a single owner-controlled demo |
| Encrypted archive with out-of-band key | Only if the key travels on a different channel |

Do not use plain email, SMS, WhatsApp Web in a shared browser, or this chat for
passwords, tokens, or recovery codes.

## 7. Pre-creation checklist

- [ ] Migration `0015` applied and verified on the demo database.
- [ ] Pre-migration backup verified by test restore.
- [ ] Matching backend deployed.
- [ ] Domain resolved, TLS valid, CORS and cookie settings verified.
- [ ] Synthetic data confirmed (no real patient data).
- [ ] Owner approval for account creation and credential delivery channel.
