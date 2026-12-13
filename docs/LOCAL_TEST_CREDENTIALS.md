# Local Test Accounts

> **WARNING: SYNTHETIC / TEST ONLY**
>
> These accounts exist only in local synthetic databases. They are not
> production accounts, must never be reused with a real deployment, and must
> never contain real patient data.

## Secret handling

The repository does **not** store login passwords, activation tokens, TOTP
secrets, recovery codes, or database credentials. Supply them from a local
secret manager or enter them directly in the local UI. Never commit them, paste
them into reports, or write them to application logs.

Automated tests use a synthetic fixture password declared in
`backend/tests/config.ts`. It is a test fixture only and must not be used for a
hosted demo or any real environment.

## Access points

- Frontend: `http://127.0.0.1:5173/#/login`
- Backend API: `http://127.0.0.1:3001/api/v1`
- Database: Supabase Postgres through the session pooler configured in
  `backend/.env` (the connection string is intentionally not committed)
- Primary synthetic tenant: `synthetic-alpha`

## Synthetic account identifiers

The foundational seed creates these users without identities or passwords:

| Role | Identifier | Notes |
| --- | --- | --- |
| Clinic owner / admin | `owner.alpha@synthetic.example` | Privileged; TOTP enrollment is required before tenant routes are authorized |
| Doctor | `doctor.alpha@synthetic.example` | Clinical role; use a locally provisioned password |
| Second-clinic owner | `owner.beta@synthetic.example` | Used to exercise clinic switching and tenant isolation |

To use a seeded account, provision its local password through an approved local
procedure. Do not add the value to this file, source code, screenshots, or issue
tickets. For new demo roles, prefer the staff invitation flow: the owner invites
the role, the activation token is shown once in the local UI, and the invitee
sets their own password during activation.

## Roles to exercise in the synthetic demo

Create these roles through staff invitations when a fresh local demo needs them:

| Role | Expected landing | Least-privilege expectation |
| --- | --- | --- |
| `tenant_owner` | Patients/settings depending on enabled permissions | Administrative access; clinical authority only in Solo mode with an active linked doctor profile and platform-enabled owner-clinician capability |
| `doctor` | Doctor dashboard | Clinic-wide identification-level appointment list; clinical notes, reasons, and records remain ownership-gated |
| `receptionist` | Reception | Patient name, MRN, phone, and status only; no allergies, blood type, documents, clinical notes, or appointment reason |
| `accountant` | Billing | Billing visibility only; billing is unavailable until an independent payment-provider decision and configuration |
| `platform_owner` | Platform dashboard | Plans, subscriptions, payments, invoices, and support |
| `platform_super_admin` | Platform dashboard | Support and read-only platform views; no plan, subscription, payment, or impersonation authority |

## Notes

- The seed data is synthetic and limited to test tenants, staff, branches, and
  memberships. Do not add real patient data to this project.
- `PORTAL_OTP_MODE='disabled'` fails closed with `503 PORTAL_OTP_UNAVAILABLE`.
- Encounter creation keeps an internal `allowedTargets: ['in_examination']`
  override; the public status endpoint still blocks `scheduled` to
  `in_examination`.
- No production credentials, real patient data, payment provider credentials, or
  external services are included.
- `.env` and `backend/.env` are intentionally ignored by Git. Never commit the
  Supabase database password, secret keys, session peppers, MFA keys, or
  generated runtime-role passwords.
