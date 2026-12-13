# Consolidated Approval Checklist

Date: 2026-12-08
Every item below is **not yet done** and needs explicit owner approval. Items are
ordered by dependency. Do not bundle an approval with an unrequested action.

## A. Demo database and migration

- [ ] **A1 — Backup window.** Approve a maintenance window, the backup location
      (outside Git), and the person who verifies the restore. Evidence: verified
      `pg_dump` + test restore (`MIGRATION_0015_RUNBOOK.md` §1).
- [ ] **A2 — Apply `0015_access_closure.sql`.** Approve running
      `npm --prefix backend run db:migrate` against the demo database, after A1
      succeeds. Evidence: runner JSON lists only `0015` as applied; verification
      SQL passes; entity counts unchanged.
- [ ] **A3 — Deploy the matching backend.** Approve deploying the backend revision
      that understands `clinic_mode`, `auth_events`, and the narrowed grants.
      Must happen **after** A2, never before.
- [ ] **A4 — Synthetic demo data and account creation.** Approve creating the five
      accounts and any synthetic tenant/doctor/patient/appointment seed on the
      demo database. No real patient data.

## B. Domain and hosting

- [ ] **B1 — Domain purchase.** Approve registrar and budget for
      `eyadatypro.com` (+ optional defensive `.app`/`.net`). RDAP indicates no
      registration record; confirm at checkout.
- [ ] **B2 — DNS changes.** Approve Cloudflare DNS records: `app` CNAME to Pages
      (proxied), `api` CNAME to Render (DNS-only), apex redirect.
- [ ] **B3 — Render service.** Approve creating the Docker web service and the
      paid `starter` plan (~US$7/mo). Free plan sleeps and is unsuitable for a
      demo.
- [ ] **B4 — Supabase tier.** Confirm the demo project and whether Free
      (pauses after inactivity) or Pro (~US$25/mo) is acceptable.
- [ ] **B5 — Frontend hosting.** Approve Cloudflare Pages (free) as the static
      host and retiring the Cloudflare quick tunnel for the demo.
- [ ] **B6 — Environment secrets.** Approve generating hosted `SESSION_PEPPER`,
      password pepper, database URLs, and restricted DB roles; store only in the
      hosting dashboard.

## C. Accounts and credentials

- [ ] **C1 — Provisioning path.** Choose invitation activation (recommended; no
      password in transit) or generated-passwords-with-secure-delivery.
- [ ] **C2 — Secure channel.** Approve the delivery channel (password-manager
      share, sealed envelope, etc.). Never chat, plain email, or Git.
- [ ] **C3 — Forced first-login change.** Acknowledge it is **not implemented**;
      approve the mitigation (invitation activation and/or immediate rotation).
- [ ] **C4 — Live tests.** Approve running the role-by-role login and denial tests
      against the final domain with synthetic accounts only.

## D. Security operations

- [ ] **D1 — `auth_events` retention.** Decide the retention period with
      legal/operational input. The code does not invent one.
- [ ] **D2 — Credential rotation.** Identify credentials that may have been shared
      during earlier demo work (demo account passwords, laptop `backend/.env`
      peppers, any pasted connection string) and approve rotation. Do not rotate
      real credentials without approval.
- [ ] **D3 — Session revocation.** After account changes, approve revoking stale
      sessions (`POST /auth/logout-all` or per-session revoke). Prior demo
      sessions should be treated as untrusted until revoked.
- [ ] **D4 — Hosted header verification.** Approve running
      `npm run security:headers:check -- https://app.eyadatypro.com/` and the API
      header checks after deployment.

## E. Scope decisions (recommended: keep deferred)

- [ ] **E1 — Payment provider.** Keep billing collection unavailable; no provider
      is added by this workstream. A separate decision is required.
- [ ] **E2 — Patient Portal / OTP.** Keep fully deferred.
- [ ] **E3 — Production/Commercial readiness.** Do not claim either. Both require
      independent security review, pen test, legal/privacy review, monitoring,
      and sign-off.

## What was already done locally without approval

- Access-closure backend/frontend implementation and tests.
- `0015` rehearsal on disposable embedded PostgreSQL (41 checks, 0 failed).
- Live role E2E harness on disposable embedded PostgreSQL.
- Working-tree separation record, runbook, provisioning plan, hosting proposal.
- No commit/push/deploy/DNS/real-credential action.

## Approval record

| Item | Decision | Date | Approved by | Notes |
| --- | --- | --- | --- | --- |
| A1 | pending | | | |
| A2 | pending | | | |
| A3 | pending | | | |
| A4 | pending | | | |
| B1–B6 | pending | | | |
| C1–C4 | pending | | | |
| D1–D4 | pending | | | |
| E1–E3 | pending | | | |
