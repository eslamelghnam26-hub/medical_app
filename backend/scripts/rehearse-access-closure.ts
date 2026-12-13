/**
 * Local-only rehearsal for `0015_access_closure.sql`.
 *
 * This script NEVER touches a shared, demo, staging, or production database.
 * It boots a disposable embedded PostgreSQL instance on a dedicated port and
 * data directory, applies `0001`..`0014`, inserts synthetic pre-`0015` clinic
 * data, applies `0015`, and then asserts the post-migration contract:
 *
 *   - new tables, columns, constraints, defaults, and grants exist;
 *   - `clinic_mode` backfill maps existing owner-clinician tenants to `solo`
 *     and every other tenant to `multi`;
 *   - pre-existing synthetic patients, appointments, allergies, memberships,
 *     and doctor links are preserved byte-for-byte in content;
 *   - clinic-mode transitions are validated and history is append-only in
 *     behaviour (rows are never rewritten or deleted by the migration);
 *   - tenant-scoped RLS hides another clinic's mode history;
 *   - least-privilege role permissions match the Access Closure policy.
 *
 * Run with:  npm --prefix backend run rehearse:access-closure
 */
import { createHash } from 'node:crypto'
import { readdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import EmbeddedPostgres from 'embedded-postgres'
import { Pool } from 'pg'
import { bootstrapRoles } from '../src/db/bootstrapRoles.js'
import { closePools, createPools } from '../src/db/client.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const migrationsDir = path.resolve(here, '../migrations')
const dataDir = path.resolve(process.cwd(), '.rehearsal-pg')
const port = 55434
const databaseName = 'eyadaty_rehearsal'
const dbRolePassword = 'test-synthetic-rehearsal-role'
const adminPassword = 'test-admin'

function loopbackUrl(user: string, password: string): string {
  const url = new URL(`postgresql://127.0.0.1:${port}/${databaseName}`)
  url.username = user
  url.password = password
  return url.toString()
}

const adminUrl = loopbackUrl('postgres', adminPassword)
const tenantUrl = loopbackUrl('eyadaty_tenant_app', dbRolePassword)
const platformUrl = loopbackUrl('eyadaty_platform_app', dbRolePassword)

type Check = { name: string; ok: boolean; detail?: string }
const checks: Check[] = []

function record(name: string, ok: boolean, detail?: string): void {
  checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) })
  if (!ok) throw new Error(`Rehearsal check failed: ${name}${detail ? ` (${detail})` : ''}`)
}

function expectEqual(name: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  record(name, ok, ok ? undefined : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}

function expectTrue(name: string, actual: boolean, detail?: string): void {
  record(name, actual, actual ? undefined : detail)
}

async function applyMigration(pool: Pool, name: string, sql: string): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL statement_timeout = '5min'")
    await client.query(sql)
    await client.query(
      `INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)
       ON CONFLICT (name) DO NOTHING`,
      [name, createHash('sha256').update(sql).digest('hex')],
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

async function migrationFiles(): Promise<Array<{ name: string; sql: string }>> {
  const files = (await readdir(migrationsDir))
    .filter((file) => /^\d{4}_.+\.sql$/.test(file))
    .sort((left, right) => Number(left.slice(0, 4)) - Number(right.slice(0, 4)))
  return Promise.all(
    files.map(async (name) => ({ name, sql: await readFile(path.join(migrationsDir, name), 'utf8') })),
  )
}

async function main(): Promise<void> {
  await rm(dataDir, { recursive: true, force: true })
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: 'postgres',
    password: adminPassword,
    persistent: false,
    autoRehydrateSymlinks: true,
    onLog: () => undefined,
    onError: () => undefined,
  })

  await pg.initialise()
  await pg.start()
  await pg.createDatabase(databaseName)

  const pools = createPools({
    tenantUrl,
    platformUrl,
    migrationUrl: adminUrl,
    max: 5,
  })

  try {
    await bootstrapRoles(pools.migration, {
      tenantUser: 'eyadaty_tenant_app',
      tenantPassword: dbRolePassword,
      platformUser: 'eyadaty_platform_app',
      platformPassword: dbRolePassword,
      tenantRole: 'eyadaty_tenant_role',
      platformRole: 'eyadaty_platform_role',
    })

    const files = await migrationFiles()
    const pre = files.filter((file) => file.name < '0015_')
    expectEqual('migration inventory before 0015', pre.length, 14)

    await pools.migration.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)
    for (const file of pre) await applyMigration(pools.migration, file.name, file.sql)

    // ---------------------------------------------------------------------
    // Synthetic pre-0015 fixture data (no real patient information).
    // ---------------------------------------------------------------------
    const ownerClinicianTenant = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO tenants (display_name, slug, status, owner_clinician_enabled)
         VALUES ('Synthetic Owner Clinic', 'rehearsal-owner-clinic', 'active', true)
         RETURNING tenant_id::text AS id`,
      )
    ).rows[0]!.id
    const plainTenant = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO tenants (display_name, slug, status)
         VALUES ('Synthetic Plain Clinic', 'rehearsal-plain-clinic', 'active')
         RETURNING tenant_id::text AS id`,
      )
    ).rows[0]!.id

    const ownerUser = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO users (full_name, primary_email, status)
         VALUES ('Synthetic Rehearsal Owner', 'rehearsal.owner@synthetic.example', 'active')
         RETURNING user_id::text AS id`,
      )
    ).rows[0]!.id
    const plainOwnerUser = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO users (full_name, primary_email, status)
         VALUES ('Synthetic Rehearsal Plain Owner', 'rehearsal.plain-owner@synthetic.example', 'active')
         RETURNING user_id::text AS id`,
      )
    ).rows[0]!.id
    const doctorUser = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO users (full_name, primary_email, status)
         VALUES ('Synthetic Rehearsal Doctor', 'rehearsal.doctor@synthetic.example', 'active')
         RETURNING user_id::text AS id`,
      )
    ).rows[0]!.id
    const receptionistUser = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO users (full_name, primary_email, status)
         VALUES ('Synthetic Rehearsal Receptionist', 'rehearsal.reception@synthetic.example', 'active')
         RETURNING user_id::text AS id`,
      )
    ).rows[0]!.id

    const roleId = async (scope: string, name: string): Promise<string> =>
      (
        await pools.migration.query<{ id: string }>(
          'SELECT role_id::text AS id FROM roles WHERE scope = $1 AND name = $2',
          [scope, name],
        )
      ).rows[0]!.id

    const ownerRoleId = await roleId('tenant', 'tenant_owner')
    const doctorRoleId = await roleId('tenant', 'doctor')
    const receptionistRoleId = await roleId('tenant', 'receptionist')

    for (const [tenantId, userId, role] of [
      [ownerClinicianTenant, ownerUser, ownerRoleId],
      [plainTenant, plainOwnerUser, ownerRoleId],
      [ownerClinicianTenant, doctorUser, doctorRoleId],
      [ownerClinicianTenant, receptionistUser, receptionistRoleId],
    ] as const) {
      await pools.migration.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, status)
         VALUES ($1, $2, $3, 'active')`,
        [tenantId, userId, role],
      )
    }

    const ownerDoctorId = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
         VALUES ($1, $2, 'Synthetic Rehearsal Owner', 'REHEARSAL-OWNER-001', 'active')
         RETURNING doctor_id::text AS id`,
        [ownerClinicianTenant, ownerUser],
      )
    ).rows[0]!.id
    const doctorId = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
         VALUES ($1, $2, 'Synthetic Rehearsal Doctor', 'REHEARSAL-DOC-001', 'active')
         RETURNING doctor_id::text AS id`,
        [ownerClinicianTenant, doctorUser],
      )
    ).rows[0]!.id

    const patientId = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO patients (tenant_id, mrn, full_name, phone_e164, email, address,
                               date_of_birth, gender_code, blood_type_code)
         VALUES ($1, 'MRN-900001', 'Synthetic Rehearsal Patient', '+201000000901',
                 'rehearsal.patient@synthetic.example', 'Synthetic address', '1991-02-03', 'female', 'A+')
         RETURNING patient_id::text AS id`,
        [ownerClinicianTenant],
      )
    ).rows[0]!.id
    const appointmentId = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO appointments (tenant_id, patient_id, doctor_id, start_at, end_at,
                                   duration_minutes, status, reason, notes)
         VALUES ($1, $2, $3, now() + interval '1 day', now() + interval '1 day 30 minutes',
                 30, 'scheduled', 'Synthetic rehearsal reason', 'Synthetic rehearsal notes')
         RETURNING appointment_id::text AS id`,
        [ownerClinicianTenant, patientId, doctorId],
      )
    ).rows[0]!.id
    await pools.migration.query(
      `INSERT INTO appointment_status_events (tenant_id, appointment_id, to_status, reason)
       VALUES ($1, $2, 'scheduled', 'Synthetic rehearsal event')`,
      [ownerClinicianTenant, appointmentId],
    )
    await pools.migration.query(
      `INSERT INTO allergies (tenant_id, patient_id, substance, reaction, severity_code)
       VALUES ($1, $2, 'synthetic-allergen', 'synthetic-reaction', 'mild')`,
      [ownerClinicianTenant, patientId],
    )

    const beforeSnapshot = (
      await pools.migration.query<{
        patient: string
        appointment: string
        allergy: string
        doctor: string
        memberships: string
      }>(
        `SELECT
           (SELECT full_name FROM patients WHERE patient_id = $1) AS patient,
           (SELECT reason || '|' || notes FROM appointments WHERE appointment_id = $2) AS appointment,
           (SELECT substance || '|' || reaction FROM allergies WHERE patient_id = $1) AS allergy,
           (SELECT user_id::text FROM doctors WHERE doctor_id = $3) AS doctor,
           (SELECT count(*)::text FROM tenant_memberships WHERE tenant_id = $4) AS memberships`,
        [patientId, appointmentId, doctorId, ownerClinicianTenant],
      )
    ).rows[0]!

    // Pre-0015 state assertions.
    const preClinicModeColumn = await pools.migration.query<{ present: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'clinic_mode'
       ) AS present`,
    )
    expectEqual('clinic_mode absent before 0015', preClinicModeColumn.rows[0]!.present, false)
    const preAuthEvents = await pools.migration.query<{ present: boolean }>(
      `SELECT to_regclass('public.auth_events') IS NOT NULL AS present`,
    )
    expectEqual('auth_events absent before 0015', preAuthEvents.rows[0]!.present, false)

    // ---------------------------------------------------------------------
    // Apply the forward-only access-closure migration.
    // ---------------------------------------------------------------------
    const accessClosure = files.find((file) => file.name === '0015_access_closure.sql')!
    await applyMigration(pools.migration, accessClosure.name, accessClosure.sql)

    const applied = await pools.migration.query<{ name: string }>(
      'SELECT name FROM schema_migrations ORDER BY name',
    )
    expectEqual(
      'schema_migrations contains 0015 after apply',
      applied.rows.some((row) => row.name === '0015_access_closure.sql'),
      true,
    )

    // Tables, columns, constraints, defaults.
    for (const table of ['auth_events', 'platform_admin_invitations', 'tenant_clinic_mode_history']) {
      const present = await pools.migration.query<{ present: boolean }>(
        `SELECT to_regclass('public.${table}') IS NOT NULL AS present`,
      )
      expectEqual(`table ${table} exists`, present.rows[0]!.present, true)
    }
    const modeColumn = await pools.migration.query<{ defaultValue: string; notNull: boolean }>(
      `SELECT column_default AS "defaultValue", is_nullable = 'NO' AS "notNull"
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'clinic_mode'`,
    )
    expectEqual('tenants.clinic_mode default is multi', modeColumn.rows[0]!.defaultValue, `'multi'::character varying`)
    expectEqual('tenants.clinic_mode is NOT NULL', modeColumn.rows[0]!.notNull, true)

    // Backfill.
    const modes = await pools.migration.query<{ id: string; mode: string; flag: boolean }>(
      `SELECT tenant_id::text AS id, clinic_mode AS mode, owner_clinician_enabled AS flag
         FROM tenants WHERE tenant_id = ANY($1::uuid[]) ORDER BY tenant_id`,
      [[ownerClinicianTenant, plainTenant]],
    )
    const modeByTenant = new Map(modes.rows.map((row) => [row.id, row]))
    expectEqual('owner-clinician tenant backfills to solo', modeByTenant.get(ownerClinicianTenant)?.mode, 'solo')
    expectEqual('owner-clinician flag preserved', modeByTenant.get(ownerClinicianTenant)?.flag, true)
    expectEqual('other tenant backfills to multi', modeByTenant.get(plainTenant)?.mode, 'multi')
    expectEqual('other tenant flag untouched', modeByTenant.get(plainTenant)?.flag, false)

    const backfilledHistory = await pools.migration.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM tenant_clinic_mode_history
        WHERE reason = 'Backfilled by access closure migration'`,
    )
    expectEqual('one backfilled history row per tenant', backfilledHistory.rows[0]!.count, '2')

    // Data preservation.
    const afterSnapshot = (
      await pools.migration.query<{
        patient: string
        appointment: string
        allergy: string
        doctor: string
        memberships: string
      }>(
        `SELECT
           (SELECT full_name FROM patients WHERE patient_id = $1) AS patient,
           (SELECT reason || '|' || notes FROM appointments WHERE appointment_id = $2) AS appointment,
           (SELECT substance || '|' || reaction FROM allergies WHERE patient_id = $1) AS allergy,
           (SELECT user_id::text FROM doctors WHERE doctor_id = $3) AS doctor,
           (SELECT count(*)::text FROM tenant_memberships WHERE tenant_id = $4) AS memberships`,
        [patientId, appointmentId, doctorId, ownerClinicianTenant],
      )
    ).rows[0]!
    expectEqual('synthetic data preserved across 0015', afterSnapshot, beforeSnapshot)
    const orphanDoctor = await pools.migration.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM doctors
        WHERE doctor_id = ANY($1::uuid[]) AND (user_id IS NULL OR deleted_at IS NOT NULL)`,
      [[ownerDoctorId, doctorId]],
    )
    expectEqual('no doctor link deleted by 0015', orphanDoctor.rows[0]!.count, '0')

    // Least-privilege permissions.
    const permissionCodes = async (scope: string, role: string): Promise<string[]> => {
      const result = await pools.migration.query<{ code: string }>(
        `SELECT p.code FROM roles r
           JOIN role_permissions rp ON rp.role_id = r.role_id
           JOIN permissions p ON p.permission_id = rp.permission_id
          WHERE r.scope = $1 AND r.name = $2 ORDER BY p.code`,
        [scope, role],
      )
      return result.rows.map((row) => row.code)
    }
    const receptionPermissions = await permissionCodes('tenant', 'receptionist')
    expectTrue(
      'reception lost broad patient read',
      !receptionPermissions.includes('tenant.patients.read'),
      receptionPermissions.join(','),
    )
    expectTrue(
      'reception keeps directory read',
      receptionPermissions.includes('tenant.patients.directory.read'),
      receptionPermissions.join(','),
    )
    expectTrue(
      'reception has no clinical record read',
      !receptionPermissions.includes('tenant.patients.clinical_record.read'),
      receptionPermissions.join(','),
    )
    const superAdminPermissions = await permissionCodes('platform', 'platform_super_admin')
    expectEqual('platform super admin support-only permission set', superAdminPermissions, [
      'platform.audit.view',
      'platform.plans.view',
      'platform.subscriptions.view',
      'platform.support.manage',
      'platform.tenants.view',
      'platform.users.manage',
      'platform.users.view',
    ])
    expectTrue(
      'platform super admin cannot read invoices',
      !superAdminPermissions.includes('platform.invoices.view'),
      superAdminPermissions.join(','),
    )
    const ownerPermissions = await permissionCodes('tenant', 'tenant_owner')
    expectTrue(
      'tenant owner keeps directory read',
      ownerPermissions.includes('tenant.patients.directory.read'),
      ownerPermissions.join(','),
    )

    // Constraints.
    const constraintRejected = async (label: string, sql: string, values: unknown[]): Promise<void> => {
      let failed = false
      try {
        await pools.migration.query(sql, values)
      } catch {
        failed = true
      }
      expectTrue(label, failed)
    }
    await constraintRejected(
      'invalid clinic_mode rejected',
      `UPDATE tenants SET clinic_mode = 'invalid' WHERE tenant_id = $1`,
      [ownerClinicianTenant],
    )
    await constraintRejected(
      'invalid auth_events outcome rejected',
      `INSERT INTO auth_events (event_type, outcome) VALUES ('auth.test', 'maybe')`,
      [],
    )
    await constraintRejected(
      'invalid auth_events type rejected',
      `INSERT INTO auth_events (event_type, outcome) VALUES ('NOT VALID', 'success')`,
      [],
    )
    await constraintRejected(
      'invalid invitation role rejected',
      `INSERT INTO platform_admin_invitations (user_id, role_name, token_hash, expires_at)
       VALUES ($1, 'tenant_owner', 'synthetic-hash-rehearsal', now() + interval '1 hour')`,
      [ownerUser],
    )
    await constraintRejected(
      'invalid history reason length rejected',
      `INSERT INTO tenant_clinic_mode_history (tenant_id, from_mode, to_mode, reason)
       VALUES ($1, 'solo', 'multi', 'short')`,
      [ownerClinicianTenant],
    )

    // Grants and RLS.
    const rls = await pools.migration.query<{ table: string; enabled: boolean }>(
      `SELECT c.relname AS table, c.relrowsecurity AS enabled
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname IN ('auth_events', 'platform_admin_invitations', 'tenant_clinic_mode_history')
        ORDER BY c.relname`,
    )
    expectEqual('RLS enabled on all three new tables', rls.rows.every((row) => row.enabled), true)
    expectEqual('all three new tables present in RLS check', rls.rows.length, 3)

    const tenantGrant = await pools.migration.query<{ present: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.role_table_grants
          WHERE grantee = 'eyadaty_tenant_role' AND table_name = 'tenant_clinic_mode_history'
            AND privilege_type = 'SELECT'
       ) AS present`,
    )
    expectEqual('tenant role may read clinic-mode history', tenantGrant.rows[0]!.present, true)

    const tenantClient = await pools.tenant.connect()
    try {
      await tenantClient.query('BEGIN')
      await tenantClient.query("SELECT set_config('app.current_tenant_id', $1, true)", [ownerClinicianTenant])
      const visible = await tenantClient.query<{ tenantId: string }>(
        'SELECT tenant_id::text AS "tenantId" FROM tenant_clinic_mode_history',
      )
      expectEqual(
        'tenant RLS exposes only own clinic-mode history',
        [...new Set(visible.rows.map((row) => row.tenantId))],
        [ownerClinicianTenant],
      )
      await tenantClient.query('COMMIT')
    } catch (error) {
      await tenantClient.query('ROLLBACK').catch(() => undefined)
      throw error
    } finally {
      tenantClient.release()
    }

    const platformVisible = await pools.platform.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM tenant_clinic_mode_history',
    )
    expectEqual('platform role sees all clinic-mode history', platformVisible.rows[0]!.count, '2')

    // Mode transition behaviour.
    const setMode = async (tenantId: string, mode: string, actor: string, reason: string): Promise<void> => {
      await pools.migration.query('SELECT app.tenant_set_clinic_mode($1, $2, $3, $4)', [
        tenantId,
        mode,
        actor,
        reason,
      ])
    }
    await setMode(
      ownerClinicianTenant,
      'multi',
      ownerUser,
      'Synthetic rehearsal switch to multi clinic mode',
    )
    const afterMulti = await pools.migration.query<{ mode: string; flag: boolean }>(
      `SELECT clinic_mode AS mode, owner_clinician_enabled AS flag FROM tenants WHERE tenant_id = $1`,
      [ownerClinicianTenant],
    )
    expectEqual('solo to multi switches mode', afterMulti.rows[0]!.mode, 'multi')
    expectEqual('solo to multi disables owner clinician flag', afterMulti.rows[0]!.flag, false)

    let multiToSoloRejected = false
    try {
      await setMode(
        plainTenant,
        'solo',
        plainOwnerUser,
        'Synthetic rehearsal attempt to enable solo mode',
      )
    } catch {
      multiToSoloRejected = true
    }
    expectTrue('multi to solo rejected without active owner doctor profile', multiToSoloRejected)

    await pools.migration.query(
      `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
       VALUES ($1, $2, 'Synthetic Rehearsal Plain Owner', 'REHEARSAL-PLAIN-OWNER-001', 'active')`,
      [plainTenant, plainOwnerUser],
    )
    await setMode(
      plainTenant,
      'solo',
      plainOwnerUser,
      'Synthetic rehearsal enable solo mode after owner doctor profile',
    )
    const afterSolo = await pools.migration.query<{ mode: string; flag: boolean }>(
      `SELECT clinic_mode AS mode, owner_clinician_enabled AS flag FROM tenants WHERE tenant_id = $1`,
      [plainTenant],
    )
    expectEqual('multi to solo switches mode', afterSolo.rows[0]!.mode, 'solo')
    expectEqual('multi to solo does not silently re-enable owner clinician flag', afterSolo.rows[0]!.flag, false)

    const historyRows = await pools.migration.query<{ from: string; to: string; reason: string }>(
      `SELECT from_mode AS "from", to_mode AS to, reason FROM tenant_clinic_mode_history
        WHERE tenant_id = ANY($1::uuid[]) ORDER BY created_at, history_id`,
      [[ownerClinicianTenant, plainTenant]],
    )
    expectEqual('history keeps both backfill and transition rows', historyRows.rows.length, 4)
    expectEqual(
      'history records solo to multi transition',
      historyRows.rows.filter((row) => row.from === 'solo' && row.to === 'multi').length,
      1,
    )
    expectEqual(
      'history records multi to solo transition',
      historyRows.rows.filter((row) => row.from === 'multi' && row.to === 'solo').length,
      1,
    )

    const finalSnapshot = (
      await pools.migration.query<{ patient: string; appointment: string; allergy: string }>(
        `SELECT
           (SELECT full_name FROM patients WHERE patient_id = $1) AS patient,
           (SELECT reason || '|' || notes FROM appointments WHERE appointment_id = $2) AS appointment,
           (SELECT substance || '|' || reaction FROM allergies WHERE patient_id = $1) AS allergy`,
        [patientId, appointmentId],
      )
    ).rows[0]!
    expectEqual('synthetic data preserved across mode transitions', finalSnapshot, {
      patient: beforeSnapshot.patient,
      appointment: beforeSnapshot.appointment,
      allergy: beforeSnapshot.allergy,
    })

    const summary = {
      status: 'ok',
      database: 'disposable embedded PostgreSQL (rehearsal only)',
      migrationsApplied: [...pre.map((file) => file.name), accessClosure.name],
      checkCount: checks.length,
      failed: checks.filter((check) => !check.ok).length,
      checks,
    }
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
  } finally {
    await closePools(pools)
    await pg.stop()
    await rm(dataDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${JSON.stringify(
      {
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
        checks,
      },
      null,
      2,
    )}\n`,
  )
  process.exitCode = 1
})
