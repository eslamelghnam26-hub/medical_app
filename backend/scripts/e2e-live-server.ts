/**
 * Disposable live end-to-end backend.
 *
 * Boots an isolated embedded PostgreSQL instance (dedicated data directory and
 * port), applies every migration, seeds synthetic fixtures for the five demo
 * roles plus a Solo/Multi clinic, and serves the real Fastify application on a
 * dedicated port for Playwright.
 *
 * This never connects to the shared demo database. The runtime fixture file is
 * written to the operating-system temp directory (never into the repository)
 * and only contains synthetic accounts, synthetic TOTP secrets, and synthetic
 * patient identifiers.
 *
 * Run with:  npm --prefix backend run e2e:live-server
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import { buildApp } from '../src/app.js'
import { createAuthContext } from '../src/auth/context.js'
import { checkDatabaseDependencies, closePools, createPools } from '../src/db/client.js'
import { bootstrapRoles } from '../src/db/bootstrapRoles.js'
import { runMigrations } from '../src/db/migrate.js'
import { encryptSecret } from '../src/lib/crypto.js'
import { generateTotpSecret } from '../src/lib/totp.js'
import { testEnv } from '../tests/config.js'
import { createPasswordUser } from '../tests/integration/helpers.js'

const pgPort = 55435
const appPort = Number(process.env.E2E_LIVE_API_PORT ?? 3101)
const dataDir = path.resolve(process.cwd(), '.e2e-live-pg')
const fixturesDir = path.join(os.tmpdir(), 'eyadaty-live-e2e')
const fixturesPath = path.join(fixturesDir, 'fixtures.json')
const dbRolePassword = 'test-synthetic-live-role'
const adminPassword = 'test-admin'
const databaseName = 'eyadaty_live_e2e'

function loopbackUrl(user: string, password: string): string {
  const url = new URL(`postgresql://127.0.0.1:${pgPort}/${databaseName}`)
  url.username = user
  url.password = password
  return url.toString()
}

const adminUrl = loopbackUrl('postgres', adminPassword)
const tenantUrl = loopbackUrl('eyadaty_tenant_app', dbRolePassword)
const platformUrl = loopbackUrl('eyadaty_platform_app', dbRolePassword)

const syntheticPassword = 'Synthetic-Live-E2E-Password-2026!'

type Account = {
  key: string
  identifier: string
  password: string
  roleName: string
  totpSecret: string | null
}

async function createTenantWithBranch(
  pools: ReturnType<typeof createPools>,
  displayName: string,
  slug: string,
): Promise<{ tenantId: string; branchId: string }> {
  const tenant = (
    await pools.migration.query<{ id: string }>(
      `INSERT INTO tenants (display_name, slug, status) VALUES ($1, $2, 'active')
       RETURNING tenant_id::text AS id`,
      [displayName, slug],
    )
  ).rows[0]!.id
  const branch = (
    await pools.migration.query<{ id: string }>(
      `INSERT INTO branches (tenant_id, name, is_main, status) VALUES ($1, 'Synthetic Main Branch', true, 'active')
       RETURNING branch_id::text AS id`,
      [tenant],
    )
  ).rows[0]!.id
  await pools.migration.query(
    `INSERT INTO clinic_settings (tenant_id, settings_json)
     VALUES ($1, '{"timezone": "Asia/Riyadh", "currency": "SAR"}'::jsonb)`,
    [tenant],
  )
  return { tenantId: tenant, branchId: branch }
}

async function createPlatformAdmin(
  pools: ReturnType<typeof createPools>,
  input: { key: string; identifier: string; fullName: string; roleName: string },
): Promise<Account> {
  const user = (
    await pools.migration.query<{ id: string }>(
      `INSERT INTO users (full_name, primary_email, status) VALUES ($1, $2, 'active')
       RETURNING user_id::text AS id`,
      [input.fullName, input.identifier],
    )
  ).rows[0]!.id
  const config = testEnv()
  const { hmacHex } = await import('../src/lib/crypto.js')
  const { hashPassword } = await import('../src/lib/password.js')
  await pools.migration.query(
    `INSERT INTO identities (user_id, provider, provider_key, password_hash)
     VALUES ($1, 'password', $2, $3)`,
    [user, hmacHex(config.SESSION_PEPPER, `identity:${input.identifier}`), await hashPassword(syntheticPassword, config)],
  )
  await pools.migration.query(
    `INSERT INTO platform_admins (user_id, status, grant_reason, role_name, mfa_required)
     VALUES ($1, 'active', $2, $3, true)`,
    [user, `Synthetic live E2E fixture for ${input.key}`, input.roleName],
  )

  const totpSecret = generateTotpSecret()
  await pools.migration.query(
    `INSERT INTO mfa_totp (user_id, secret_encrypted, enabled_at) VALUES ($1, $2, now())`,
    [user, encryptSecret(totpSecret, config.MFA_ENCRYPTION_KEY)],
  )
  await pools.migration.query('UPDATE users SET mfa_enabled_at = now() WHERE user_id = $1', [user])

  return {
    key: input.key,
    identifier: input.identifier,
    password: syntheticPassword,
    roleName: input.roleName,
    totpSecret,
  }
}

async function enableMfa(pools: ReturnType<typeof createPools>, userId: string): Promise<string> {
  const config = testEnv()
  const totpSecret = generateTotpSecret()
  await pools.migration.query(
    `INSERT INTO mfa_totp (user_id, secret_encrypted, enabled_at) VALUES ($1, $2, now())
     ON CONFLICT (user_id) DO UPDATE SET secret_encrypted = EXCLUDED.secret_encrypted,
       enabled_at = now(), last_used_step = NULL`,
    [userId, encryptSecret(totpSecret, config.MFA_ENCRYPTION_KEY)],
  )
  await pools.migration.query('UPDATE users SET mfa_enabled_at = now() WHERE user_id = $1', [userId])
  return totpSecret
}

async function main(): Promise<void> {
  await rm(dataDir, { recursive: true, force: true })
  await rm(fixturesDir, { recursive: true, force: true })
  await mkdir(fixturesDir, { recursive: true })

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    port: pgPort,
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

  const config = testEnv({
    PORT: appPort,
    HOST: '127.0.0.1',
    LOG_LEVEL: 'info',
    CORS_ORIGIN: 'http://127.0.0.1:5173',
    MIGRATION_DATABASE_URL: adminUrl,
    DATABASE_URL: tenantUrl,
    PLATFORM_DATABASE_URL: platformUrl,
    MFA_MODE: 'required',
    COOKIE_SECURE: false,
    LOGIN_MAX_ATTEMPTS: 20,
  })

  const pools = createPools({
    tenantUrl,
    platformUrl,
    migrationUrl: adminUrl,
    max: 5,
  })

  let app: Awaited<ReturnType<typeof buildApp>> | null = null

  try {
    await bootstrapRoles(pools.migration, {
      tenantUser: 'eyadaty_tenant_app',
      tenantPassword: dbRolePassword,
      platformUser: 'eyadaty_platform_app',
      platformPassword: dbRolePassword,
      tenantRole: 'eyadaty_tenant_role',
      platformRole: 'eyadaty_platform_role',
    })
    const migrations = await runMigrations(pools.migration)

    const alpha = await createTenantWithBranch(pools, 'Synthetic Clinic Alpha', 'e2e-clinic-alpha')
    const beta = await createTenantWithBranch(pools, 'Synthetic Clinic Beta', 'e2e-clinic-beta')
    const solo = await createTenantWithBranch(pools, 'Synthetic Solo Clinic', 'e2e-solo-clinic')

    const platformOwner = await createPlatformAdmin(pools, {
      key: 'platformOwner',
      identifier: 'e2e.platform.owner@synthetic.example',
      fullName: 'Synthetic Platform Owner',
      roleName: 'platform_owner',
    })
    const platformSuperAdmin = await createPlatformAdmin(pools, {
      key: 'platformSuperAdmin',
      identifier: 'e2e.platform.super@synthetic.example',
      fullName: 'Synthetic Platform Super Admin',
      roleName: 'platform_super_admin',
    })

    const owner = await createPasswordUser(pools, {
      identifier: 'e2e.clinic.owner@synthetic.example',
      password: syntheticPassword,
      fullName: 'Synthetic Clinic Owner',
      roleName: 'tenant_owner',
      tenantId: alpha.tenantId,
    })
    const ownerRole = (
      await pools.migration.query<{ roleId: string }>(
        "SELECT role_id::text AS \"roleId\" FROM roles WHERE scope = 'tenant' AND name = 'tenant_owner'",
      )
    ).rows[0]!.roleId
    await pools.migration.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [beta.tenantId, owner.userId, ownerRole],
    )

    const doctor = await createPasswordUser(pools, {
      identifier: 'e2e.clinic.doctor@synthetic.example',
      password: syntheticPassword,
      fullName: 'Synthetic Clinic Doctor',
      roleName: 'doctor',
      tenantId: alpha.tenantId,
    })
    const otherDoctor = await createPasswordUser(pools, {
      identifier: 'e2e.clinic.other-doctor@synthetic.example',
      password: syntheticPassword,
      fullName: 'Synthetic Clinic Other Doctor',
      roleName: 'doctor',
      tenantId: alpha.tenantId,
    })
    await createPasswordUser(pools, {
      identifier: 'e2e.clinic.reception@synthetic.example',
      password: syntheticPassword,
      fullName: 'Synthetic Clinic Receptionist',
      roleName: 'receptionist',
      tenantId: alpha.tenantId,
    })
    const soloOwner = await createPasswordUser(pools, {
      identifier: 'e2e.solo.owner@synthetic.example',
      password: syntheticPassword,
      fullName: 'Synthetic Solo Owner',
      roleName: 'tenant_owner',
      tenantId: solo.tenantId,
    })

    const doctorProfile = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
         VALUES ($1, $2, 'Synthetic Clinic Doctor', $3, 'active') RETURNING doctor_id::text AS id`,
        [alpha.tenantId, doctor.userId, 'E2E-DOC-0001'],
      )
    ).rows[0]!.id
    const otherDoctorProfile = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
         VALUES ($1, $2, 'Synthetic Clinic Other Doctor', $3, 'active') RETURNING doctor_id::text AS id`,
        [alpha.tenantId, otherDoctor.userId, 'E2E-DOC-0002'],
      )
    ).rows[0]!.id
    await pools.migration.query(
      `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
       VALUES ($1, $2, 'Synthetic Solo Owner', $3, 'active')`,
      [solo.tenantId, soloOwner.userId, 'E2E-SOLO-0001'],
    )
    await pools.migration.query(
      `UPDATE tenants SET owner_clinician_enabled = true, clinic_mode = 'solo' WHERE tenant_id = $1`,
      [solo.tenantId],
    )

    const alphaPatient = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO patients (tenant_id, mrn, full_name, phone_e164, email, address,
                               date_of_birth, gender_code, blood_type_code)
         VALUES ($1, 'MRN-800001', 'Synthetic Alpha Patient', '+201000000801',
                 'e2e.alpha.patient@synthetic.example', 'Synthetic address', '1990-05-05', 'male', 'O+')
         RETURNING patient_id::text AS id`,
        [alpha.tenantId],
      )
    ).rows[0]!.id
    const betaPatient = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO patients (tenant_id, mrn, full_name, phone_e164, email, address,
                               date_of_birth, gender_code, blood_type_code)
         VALUES ($1, 'MRN-800002', 'Synthetic Beta Patient', '+201000000802',
                 'e2e.beta.patient@synthetic.example', 'Synthetic address', '1992-06-06', 'female', 'A-')
         RETURNING patient_id::text AS id`,
        [beta.tenantId],
      )
    ).rows[0]!.id
    await pools.migration.query(
      `INSERT INTO allergies (tenant_id, patient_id, substance, reaction, severity_code, critical_flag)
       VALUES ($1, $2, 'synthetic-penicillin', 'synthetic-rash', 'mild', false)`,
      [alpha.tenantId, alphaPatient],
    )
    await pools.migration.query(
      `INSERT INTO observations (tenant_id, patient_id, recorded_by, code, value_text, unit)
       VALUES ($1, $2, $3, 'systolic', '120', 'mmHg')`,
      [alpha.tenantId, alphaPatient, doctor.userId],
    )

    const ownedAppointment = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO appointments (tenant_id, patient_id, doctor_id, start_at, end_at,
                                   duration_minutes, status, reason, notes)
         VALUES ($1, $2, $3, now() + interval '1 day', now() + interval '1 day 30 minutes',
                 30, 'scheduled', 'Synthetic owned clinical reason', 'Synthetic owned clinical notes')
         RETURNING appointment_id::text AS id`,
        [alpha.tenantId, alphaPatient, doctorProfile],
      )
    ).rows[0]!.id
    const colleagueAppointment = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO appointments (tenant_id, patient_id, doctor_id, start_at, end_at,
                                   duration_minutes, status, reason, notes)
         VALUES ($1, $2, $3, now() + interval '2 day', now() + interval '2 day 30 minutes',
                 30, 'scheduled', 'Synthetic colleague clinical reason', 'Synthetic colleague clinical notes')
         RETURNING appointment_id::text AS id`,
        [alpha.tenantId, alphaPatient, otherDoctorProfile],
      )
    ).rows[0]!.id
    const betaAppointment = (
      await pools.migration.query<{ id: string }>(
        `INSERT INTO appointments (tenant_id, patient_id, doctor_id, start_at, end_at,
                                   duration_minutes, status, reason, notes)
         VALUES ($1, $2, NULL, now() + interval '3 day', now() + interval '3 day 30 minutes',
                 30, 'scheduled', 'Synthetic beta clinical reason', 'Synthetic beta clinical notes')
         RETURNING appointment_id::text AS id`,
        [beta.tenantId, betaPatient],
      )
    ).rows[0]!.id
    for (const appointmentId of [ownedAppointment, colleagueAppointment, betaAppointment]) {
      await pools.migration.query(
        `INSERT INTO appointment_status_events (tenant_id, appointment_id, to_status, reason)
         VALUES ($1, $2, 'scheduled', 'Synthetic status event reason')`,
        [appointmentId === betaAppointment ? beta.tenantId : alpha.tenantId, appointmentId],
      )
    }

    const ownerTotpSecret = await enableMfa(pools, owner.userId)
    const soloOwnerTotpSecret = await enableMfa(pools, soloOwner.userId)

    const accounts: Account[] = [
      platformOwner,
      platformSuperAdmin,
      {
        key: 'tenantOwner',
        identifier: 'e2e.clinic.owner@synthetic.example',
        password: syntheticPassword,
        roleName: 'tenant_owner',
        totpSecret: ownerTotpSecret,
      },
      {
        key: 'doctor',
        identifier: 'e2e.clinic.doctor@synthetic.example',
        password: syntheticPassword,
        roleName: 'doctor',
        totpSecret: null,
      },
      {
        key: 'receptionist',
        identifier: 'e2e.clinic.reception@synthetic.example',
        password: syntheticPassword,
        roleName: 'receptionist',
        totpSecret: null,
      },
      {
        key: 'soloOwner',
        identifier: 'e2e.solo.owner@synthetic.example',
        password: syntheticPassword,
        roleName: 'tenant_owner',
        totpSecret: soloOwnerTotpSecret,
      },
    ]

    const fixtures = {
      note: 'Synthetic live E2E fixtures. Disposable environment only.',
      apiBaseUrl: `http://127.0.0.1:${appPort}/api/v1`,
      accounts,
      tenants: {
        alpha: { id: alpha.tenantId, name: 'Synthetic Clinic Alpha', branchId: alpha.branchId },
        beta: { id: beta.tenantId, name: 'Synthetic Clinic Beta', branchId: beta.branchId },
        solo: { id: solo.tenantId, name: 'Synthetic Solo Clinic', branchId: solo.branchId },
      },
      patients: {
        alpha: { id: alphaPatient, name: 'Synthetic Alpha Patient', mrn: 'MRN-800001' },
        beta: { id: betaPatient, name: 'Synthetic Beta Patient', mrn: 'MRN-800002' },
      },
      appointments: {
        owned: ownedAppointment,
        colleague: colleagueAppointment,
        beta: betaAppointment,
      },
      migrationsApplied: migrations.applied,
    }

    await writeFile(fixturesPath, `${JSON.stringify(fixtures, null, 2)}\n`, 'utf8')

    app = await buildApp({
      config,
      checkDependencies: () => checkDatabaseDependencies(pools),
      authContext: createAuthContext(config, pools),
    })
    await app.listen({ host: '127.0.0.1', port: appPort })

    process.stdout.write(
      `${JSON.stringify({
        status: 'ready',
        apiBaseUrl: fixtures.apiBaseUrl,
        fixturesPath,
        migrationsApplied: migrations.applied.length,
      })}\n`,
    )

    const shutdown = async (): Promise<void> => {
      await app?.close().catch(() => undefined)
      await closePools(pools).catch(() => undefined)
      await pg.stop().catch(() => undefined)
      await rm(dataDir, { recursive: true, force: true }).catch(() => undefined)
      process.exit(0)
    }
    process.on('SIGINT', () => void shutdown())
    process.on('SIGTERM', () => void shutdown())
  } catch (error) {
    await app?.close().catch(() => undefined)
    await closePools(pools).catch(() => undefined)
    await pg.stop().catch(() => undefined)
    await rm(dataDir, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${JSON.stringify({
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
    })}\n`,
  )
  process.exitCode = 1
})
