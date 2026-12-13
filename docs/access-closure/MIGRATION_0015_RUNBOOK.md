# Migration 0015 Runbook — Backup, Apply, Verify, Restore

Date: 2026-12-08
Status: **applied to the demo database on 2026-12-08** after a verified backup
and a successful scratch restore. Not applied to production.
Steps 1–3 are complete for the demo database; step 5 (restore capability) is
proven by the scratch restore. Re-run the same sequence for any new environment.

Related:
- `backend/migrations/0015_access_closure.sql`
- `backend/src/db/migrate.ts` (forward-only runner, transaction-scoped advisory lock)
- `docs/access-closure/rehearsal-0015-result.json` (41 checks, 0 failures)
- `docs/access-closure/backup-restore-result-2026-12-08.json`
- `docs/MIGRATIONS.md`

## Ground rules

1. Never run this against the demo or production database without a verified
   backup taken immediately before the migration.
2. Backend and frontend versions must match: the backend that understands
   `clinic_mode`, `auth_events`, and the narrowed role grants must not be
   deployed **before** `0015` is applied.
3. The runner has no partial mode. It applies every pending migration in one
   transaction. If the environment is behind by more than `0015`, confirm that
   all earlier migrations are already recorded.
4. `0015` is forward-only. There is no down migration. Recovery is restore from
   the pre-migration backup.
5. Do not edit `0015` after it is applied anywhere: the runner rejects checksum
   changes.
6. The migration is additive except for role-grant narrowing; it does not delete
   tenants, staff, doctors, patients, appointments, or clinical records.
7. Run the whole rehearsal again on a copy if the migration file changes.

## 0. Pre-flight (read-only)

- [ ] Owner approval recorded for: backup, migration, matching backend deploy,
      demo account provisioning.
- [ ] `npm --prefix backend run rehearse:access-closure` passes on the final
      migration file (expect `"status": "ok"`, `checkCount: 41`, `failed: 0`).
- [ ] `npm --prefix backend test` passes.
- [ ] `git status` captured; working tree classification reviewed
      (`docs/access-closure/WORKSTREAM_SEPARATION.md`).
- [ ] Target database host, name, and connection strings confirmed out of band.
      Do not paste them into documents.
- [ ] `npm --prefix backend run db:status` shows the expected latest applied
      migration (should be `0014_*`, not `0015_*`).
- [ ] Snapshot these counts before the change (synthetic names only):
      tenants, users, tenant_memberships, doctors, patients, appointments,
      encounters, allergies, observations, prescriptions, invoices.
- [ ] Confirm no scheduled job or deploy is running during the window.

## 1. Backup (must succeed before step 2)

### Demo database verification — completed 2026-12-08

- [x] Custom-format logical dump of `public` + `app` taken at migration `0014`
      (335,667 bytes); SHA-256 recorded in the local operations log outside the
      repository.
- [x] Restored into a temporary scratch database on the same Supabase cluster.
- [x] Compared: 51/51 tables, 14/14 migration rows with identical checksums, 57
      RLS policies, 80 functions, 63 triggers, 183 indexes, 0 row-count
      mismatches, 0 object-count differences.
- [x] Scratch database dropped; demo database left at `0014` and unmodified.
- [ ] Provider snapshot: confirm with the owner. The verified logical dump is the
      recovery artifact for this window.

Use the provider's own snapshot where available **and** a logical dump:

```powershell
# Custom-format logical dump; store outside the repository in the approved
# secure location. Do not commit it.
pg_dump --format=custom --no-owner --no-privileges `
  --file "<approved-secure-path>\pre-0015.dump" `
  "<MIGRATION_DATABASE_URL>"
```

- [ ] Dump exit code `0` and non-trivial file size.
- [ ] Restore the dump into a scratch database and run a smoke query; a dump
      that was never restored is not a verified backup.
- [ ] Record the dump checksum and storage location in the operations log
      (not in Git).
- [ ] Take a provider snapshot (Supabase/managed PostgreSQL) if available.

## 2. Apply

```powershell
npm --prefix backend run db:migrate
```

Expected JSON: `applied` contains `0015_access_closure.sql`; `skipped` contains
`0001`–`0014`. Any other result: stop.

If the transaction fails, the runner rolls back; do not retry blindly. Capture
the error message (it contains no patient data), compare with the rehearsal, and
investigate before another attempt.

## 3. Verify immediately (read-only SQL)

Run as the migration/owner connection. All checks are non-destructive.

```sql
-- 0015 recorded exactly once
SELECT name, applied_at FROM schema_migrations WHERE name = '0015_access_closure.sql';

-- New structures
SELECT to_regclass('public.auth_events')                AS auth_events,
       to_regclass('public.platform_admin_invitations') AS invitations,
       to_regclass('public.tenant_clinic_mode_history') AS mode_history;

-- Column, default, and backfill
SELECT column_default, is_nullable
  FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'clinic_mode';

SELECT clinic_mode, owner_clinician_enabled, count(*)
  FROM tenants
 WHERE deleted_at IS NULL
 GROUP BY 1, 2
 ORDER BY 1, 2;

-- One backfill history row per tenant, no duplicates
SELECT count(*) AS history_rows,
       count(DISTINCT tenant_id) AS tenants_with_history
  FROM tenant_clinic_mode_history
 WHERE reason = 'Backfilled by access closure migration';

-- Row counts unchanged versus the pre-flight snapshot
SELECT 'tenants' AS entity, count(*) FROM tenants
UNION ALL SELECT 'users', count(*) FROM users
UNION ALL SELECT 'memberships', count(*) FROM tenant_memberships
UNION ALL SELECT 'doctors', count(*) FROM doctors
UNION ALL SELECT 'patients', count(*) FROM patients
UNION ALL SELECT 'appointments', count(*) FROM appointments
UNION ALL SELECT 'encounters', count(*) FROM encounters
UNION ALL SELECT 'allergies', count(*) FROM allergies
UNION ALL SELECT 'observations', count(*) FROM observations
UNION ALL SELECT 'prescriptions', count(*) FROM prescriptions;

-- RLS on the three new tables
SELECT c.relname, c.relrowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public'
   AND c.relname IN ('auth_events','platform_admin_invitations','tenant_clinic_mode_history');

-- Least-privilege spot checks
SELECT r.name, p.code
  FROM roles r
  JOIN role_permissions rp ON rp.role_id = r.role_id
  JOIN permissions p ON p.permission_id = rp.permission_id
 WHERE r.scope = 'tenant' AND r.name = 'receptionist'
 ORDER BY p.code;
-- expect tenant.patients.directory.read, NOT tenant.patients.read,
-- NOT tenant.patients.clinical_record.read
```

- [ ] `clinic_mode` is `NOT NULL`, default `'multi'`.
- [ ] Every formerly owner-clinician tenant is `solo`; all others `multi`.
- [ ] History rows = live tenants (plus any pre-existing rows if the run is a
      re-check, never a duplicate backfill).
- [ ] Counts for every entity match the snapshot exactly.
- [ ] RLS enabled on all three new tables.
- [ ] Receptionist lacks broad/clinical patient read and keeps directory read.
- [ ] `platform_owner` keeps plan/payment/invoice management;
      `platform_super_admin` does not receive them.

## 4. Deploy the matching backend

- [ ] Deploy the backend revision that matches the applied migration set.
- [ ] Confirm `/api/v1/health` and dependency status.
- [ ] Confirm login works for a synthetic privileged account with MFA.
- [ ] Confirm the platform dashboard loads for `platform_owner` and that
      `platform_super_admin` is denied billing APIs and does not see the
      payments navigation item.
- [ ] Confirm reception is denied clinical record endpoints.
- [ ] Confirm a Solo owner-clinician receives clinical authority and loses it
      after an approved Multi switch, with history retained.

## 5. Rollback / restore

There is no automatic down migration.

1. Stop the backend to prevent writes.
2. Restore the verified pre-migration backup into the target (provider restore
   or `pg_restore --clean --if-exists --no-owner --no-privileges`).
3. Re-run the smoke queries and the pre-flight counts.
4. Redeploy the previous backend revision.
5. Record the incident and the restored backup checksum.

`pg_restore` against a live database is destructive. It requires explicit owner
approval and a second confirmation of the target connection string.

## 6. Post-migration hardening

- [ ] Rotate any credential that was exposed to the migration session.
- [ ] Revoke stale sessions only after owner approval.
- [ ] Decide `auth_events` retention with legal/operational input; do not invent
      a period.
- [ ] Keep synthetic data only; no real patient data in the demo.

## 7. Demo outcome (2026-12-08)

- [x] Backup: custom-format dump of `public` + `app` at `0014`; SHA-256 recorded
      in the local operations log outside the repository.
- [x] Restore: temporary scratch database on the same cluster, 51/51 tables,
      14/14 migrations with identical checksums, 57 policies, 80 functions, 63
      triggers, 183 indexes, 0 row/object differences; scratch database dropped.
- [x] Apply: `npm --prefix backend run db:migrate` returned
      `applied: ["0015_access_closure.sql"]`, `skipped: 0001–0014`.
- [x] Verify: 15 migrations recorded; `auth_events`,
      `platform_admin_invitations`, and `tenant_clinic_mode_history` exist;
      `tenants.clinic_mode` is `NOT NULL` default `'multi'`; one backfill row
      per tenant; pre-migration row counts unchanged.
- [x] Demo accounts: clinic owner, doctor, and receptionist provisioned in the
      synthetic demo tenant and verified with 42/42 role checks. Evidence:
      `docs/access-closure/demo-account-verification-2026-12-08.json`.
- [ ] Final domain: still pending owner approval (domain purchase, DNS, and
      permanent hosting were not performed).
