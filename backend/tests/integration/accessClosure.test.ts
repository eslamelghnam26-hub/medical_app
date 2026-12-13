import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getRolePermissionCodes } from '../../src/auth/store.js'
import { syntheticPassword } from '../config.js'
import { buildTestApp, CookieJar, createPasswordUser, createTenant, getJson, patchJson, postJson } from './helpers.js'
import { startTestDatabase, type TestDatabase } from './pg.js'

const ownerEmail = 'closure.owner@synthetic.example'
const doctorEmail = 'closure.doctor@synthetic.example'
const otherDoctorEmail = 'closure.other-doctor@synthetic.example'
const receptionistEmail = 'closure.receptionist@synthetic.example'

let db: TestDatabase
let app: FastifyInstance
let tenantId: string
let ownerUserId: string
let ownerMembershipId: string
let doctorUserId: string
let doctorId: string
let otherDoctorId: string
let receptionistUserId: string
let patientId: string
let ownAppointmentId: string
let otherAppointmentId: string

type Body = Record<string, unknown>

async function body(response: Awaited<ReturnType<FastifyInstance['inject']>>): Promise<Body> {
  return response.json() as Body
}

async function loginStaff(email: string): Promise<CookieJar> {
  const jar = new CookieJar()
  const login = await postJson(app, jar, '/api/v1/auth/login', {
    identifier: email,
    password: syntheticPassword,
  })
  expect(login.statusCode).toBe(200)
  const selected = await postJson(app, jar, '/api/v1/auth/tenant', { tenantId })
  expect(selected.statusCode).toBe(200)
  return jar
}

async function contextPermissions(jar: CookieJar): Promise<string[]> {
  const context = await getJson(app, jar, '/api/v1/tenant/context')
  expect(context.statusCode).toBe(200)
  return (await body(context)).permissions as string[]
}

beforeAll(async () => {
  db = await startTestDatabase()
  app = await buildTestApp(db.pools, { LOGIN_MAX_ATTEMPTS: 20, MFA_MODE: 'disabled' })
  tenantId = await createTenant(db.pools, `access-closure-${Date.now()}`)

  const owner = await createPasswordUser(db.pools, {
    identifier: ownerEmail,
    password: syntheticPassword,
    fullName: 'Synthetic Closure Owner',
    roleName: 'tenant_owner',
    tenantId,
  })
  ownerUserId = owner.userId
  ownerMembershipId = owner.membershipId!

  const doctor = await createPasswordUser(db.pools, {
    identifier: doctorEmail,
    password: syntheticPassword,
    fullName: 'Synthetic Closure Doctor',
    roleName: 'doctor',
    tenantId,
  })
  doctorUserId = doctor.userId
  const otherDoctor = await createPasswordUser(db.pools, {
    identifier: otherDoctorEmail,
    password: syntheticPassword,
    fullName: 'Synthetic Closure Other Doctor',
    roleName: 'doctor',
    tenantId,
  })

  const receptionist = await createPasswordUser(db.pools, {
    identifier: receptionistEmail,
    password: syntheticPassword,
    fullName: 'Synthetic Closure Receptionist',
    roleName: 'receptionist',
    tenantId,
  })
  receptionistUserId = receptionist.userId

  doctorId = (
    await db.pools.migration.query<{ id: string }>(
      `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
       VALUES ($1, $2, 'Synthetic Closure Doctor', $3, 'active') RETURNING doctor_id::text AS id`,
      [tenantId, doctorUserId, `CLOSURE-${Date.now()}-A`],
    )
  ).rows[0]!.id
  otherDoctorId = (
    await db.pools.migration.query<{ id: string }>(
      `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
       VALUES ($1, $2, 'Synthetic Closure Other Doctor', $3, 'active') RETURNING doctor_id::text AS id`,
      [tenantId, otherDoctor.userId, `CLOSURE-${Date.now()}-B`],
    )
  ).rows[0]!.id
  await db.pools.migration.query(
    `UPDATE tenants SET owner_clinician_enabled = true, clinic_mode = 'solo' WHERE tenant_id = $1`,
    [tenantId],
  )
  await db.pools.migration.query(
    `INSERT INTO doctors (tenant_id, user_id, display_name, license_number, status)
     VALUES ($1, $2, 'Synthetic Closure Owner', $3, 'active')`,
    [tenantId, ownerUserId, `CLOSURE-${Date.now()}-OWNER`],
  )

  patientId = (
    await db.pools.migration.query<{ id: string }>(
      `INSERT INTO patients (
         tenant_id, mrn, full_name, phone_e164, email, address, date_of_birth, gender_code, blood_type_code
       ) VALUES ($1, 'MRN-777001', 'Synthetic Closure Patient', '+201000000001',
                 'closure.patient@synthetic.example', 'Synthetic address', '1990-01-01', 'female', 'O+')
       RETURNING patient_id::text AS id`,
      [tenantId],
    )
  ).rows[0]!.id
  ownAppointmentId = (
    await db.pools.migration.query<{ id: string }>(
      `INSERT INTO appointments (
         tenant_id, patient_id, doctor_id, start_at, end_at, duration_minutes, status, reason, notes
       ) VALUES ($1, $2, $3, now() + interval '1 day', now() + interval '1 day 30 minutes',
                 30, 'scheduled', 'Own clinical reason', 'Own clinical notes')
       RETURNING appointment_id::text AS id`,
      [tenantId, patientId, doctorId],
    )
  ).rows[0]!.id
  otherAppointmentId = (
    await db.pools.migration.query<{ id: string }>(
      `INSERT INTO appointments (
         tenant_id, patient_id, doctor_id, start_at, end_at, duration_minutes, status, reason, notes
       ) VALUES ($1, $2, $3, now() + interval '2 days', now() + interval '2 days 30 minutes',
                 30, 'scheduled', 'Other clinical reason', 'Other clinical notes')
       RETURNING appointment_id::text AS id`,
      [tenantId, patientId, otherDoctorId],
    )
  ).rows[0]!.id
  await db.pools.migration.query(
    `INSERT INTO appointment_status_events (tenant_id, appointment_id, to_status, reason)
     VALUES ($1, $2, 'scheduled', 'Own event reason'), ($1, $3, 'scheduled', 'Other event reason')`,
    [tenantId, ownAppointmentId, otherAppointmentId],
  )
})

afterAll(async () => {
  if (app) await app.close()
  if (db) await db.stop()
})

describe('least-privilege patient directory', () => {
  it('returns only name, MRN, phone, and status to reception and blocks clinical surfaces', async () => {
    const jar = await loginStaff(receptionistEmail)

    const list = await getJson(app, jar, '/api/v1/tenant/patients')
    expect(list.statusCode).toBe(200)
    const item = (await body(list)).items as Array<Record<string, unknown>>
    expect(item).toHaveLength(1)
    expect(Object.keys(item[0]!).sort()).toEqual(['fullName', 'id', 'mrn', 'phoneE164', 'status'])

    const detail = await getJson(app, jar, `/api/v1/tenant/patients/${patientId}`)
    expect(detail.statusCode).toBe(200)
    expect(Object.keys(await body(detail)).sort()).toEqual(['fullName', 'id', 'mrn', 'phoneE164', 'status'])

    const clinical = await getJson(app, jar, `/api/v1/tenant/patients/${patientId}/record`)
    expect(clinical.statusCode).toBe(403)
    const timeline = await getJson(app, jar, `/api/v1/tenant/patients/${patientId}/timeline`)
    expect(timeline.statusCode).toBe(403)
    const allergies = await getJson(app, jar, `/api/v1/tenant/patients/${patientId}/allergies`)
    expect(allergies.statusCode).toBe(403)

    const updated = await patchJson(app, jar, `/api/v1/tenant/patients/${patientId}`, {
      fullName: 'Synthetic Closure Patient Updated',
      phoneE164: '+201000000002',
      reason: 'Synthetic demographic correction',
    })
    expect(updated.statusCode).toBe(200)
    expect(Object.keys(await body(updated)).sort()).toEqual(['fullName', 'id', 'mrn', 'phoneE164', 'status'])

    const forbidden = await patchJson(app, jar, `/api/v1/tenant/patients/${patientId}`, {
      bloodTypeCode: 'A+',
      reason: 'Synthetic blocked blood type edit',
    })
    expect(forbidden.statusCode).toBe(403)
    expect((await body(forbidden)).code).toBe('PATIENT_DEMOGRAPHICS_FORBIDDEN')
  })

  it('redacts appointment reasons, notes, and status-event reasons from reception', async () => {
    const jar = await loginStaff(receptionistEmail)
    const list = await getJson(app, jar, '/api/v1/tenant/appointments')
    expect(list.statusCode, JSON.stringify(await body(list))).toBe(200)
    const appointments = (await body(list)).items as Array<Record<string, unknown>>
    expect(appointments).toHaveLength(2)
    for (const appointment of appointments) {
      expect(appointment.reason).toBeNull()
      expect(appointment.notes).toBeNull()
    }
    const detail = await getJson(app, jar, `/api/v1/tenant/appointments/${ownAppointmentId}`)
    expect(detail.statusCode).toBe(200)
    expect((await body(detail)).reason).toBeNull()
    expect((await body(detail)).notes).toBeNull()
    const events = await getJson(app, jar, `/api/v1/tenant/appointments/${ownAppointmentId}/events`)
    expect(events.statusCode).toBe(200)
    const eventRows = (await body(events)) as unknown as Array<Record<string, unknown>>
    expect(eventRows[0]?.reason).toBeNull()
  })
})

describe('doctor clinic-wide identification with ownership-scoped clinical fields', () => {
  it('lists every clinic appointment but reveals clinical reason only for owned appointments', async () => {
    const jar = await loginStaff(doctorEmail)
    const list = await getJson(app, jar, '/api/v1/tenant/appointments')
    expect(list.statusCode, JSON.stringify(await body(list))).toBe(200)
    const appointments = (await body(list)).items as Array<Record<string, unknown>>
    expect(appointments.map((appointment) => appointment.id).sort()).toEqual(
      [ownAppointmentId, otherAppointmentId].sort(),
    )
    const own = appointments.find((appointment) => appointment.id === ownAppointmentId)!
    const other = appointments.find((appointment) => appointment.id === otherAppointmentId)!
    expect(own.reason).toBe('Own clinical reason')
    expect(other.reason).toBeNull()
    expect(other.notes).toBeNull()

    const otherDetail = await getJson(app, jar, `/api/v1/tenant/appointments/${otherAppointmentId}`)
    expect(otherDetail.statusCode).toBe(200)
    expect((await body(otherDetail)).reason).toBeNull()

    const ownEvents = await getJson(app, jar, `/api/v1/tenant/appointments/${ownAppointmentId}/events`)
    expect(ownEvents.statusCode).toBe(200)
    expect(((await body(ownEvents)) as unknown as Array<Record<string, unknown>>)[0]?.reason).toBe(
      'Own event reason',
    )
    const otherEvents = await getJson(app, jar, `/api/v1/tenant/appointments/${otherAppointmentId}/events`)
    expect(otherEvents.statusCode).toBe(200)
    expect(((await body(otherEvents)) as unknown as Array<Record<string, unknown>>)[0]?.reason).toBeNull()
  })
})

describe('clinic-mode closure and owner protections', () => {
  it('requires Solo plus an active owner doctor for owner clinical authority and preserves records on Multi', async () => {
    const jar = await loginStaff(ownerEmail)
    expect(await contextPermissions(jar)).toContain('tenant.encounters.sign')

    const settings = await getJson(app, jar, '/api/v1/tenant/settings')
    expect(settings.statusCode).toBe(200)
    expect((await body(settings)).profile).toMatchObject({ clinicMode: 'solo' })

    const toMulti = await postJson(app, jar, '/api/v1/tenant/settings/clinic-mode', {
      clinicMode: 'multi',
      reason: 'Synthetic closure transition to multi mode',
    })
    expect(toMulti.statusCode).toBe(200)
    expect((await body(toMulti)).profile).toMatchObject({ clinicMode: 'multi' })
    expect(await contextPermissions(jar)).not.toContain('tenant.encounters.sign')

    const records = await db.pools.migration.query<{ total: string }>(
      `SELECT count(*)::text AS total FROM appointments WHERE tenant_id = $1`,
      [tenantId],
    )
    expect(records.rows[0]?.total).toBe('2')
    const history = await db.pools.migration.query<{ toMode: string; reason: string }>(
      `SELECT to_mode AS "toMode", reason FROM tenant_clinic_mode_history
        WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [tenantId],
    )
    expect(history.rows[0]).toMatchObject({ toMode: 'multi' })

    const invalid = await postJson(app, jar, '/api/v1/tenant/settings/clinic-mode', {
      clinicMode: 'solo',
      reason: 'short',
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('protects the last active tenant owner from demotion', async () => {
    await db.pools.migration.query(
      `INSERT INTO user_permission_overrides (tenant_id, user_id, permission_id, effect, created_by)
       VALUES ($1, $2, (SELECT permission_id FROM permissions WHERE code = 'tenant.staff.manage'), 'grant', $2)`,
      [tenantId, receptionistUserId],
    )
    const jar = await loginStaff(receptionistEmail)
    const demote = await patchJson(app, jar, `/api/v1/tenant/staff/${ownerMembershipId}`, {
      role: 'receptionist',
      reason: 'Synthetic last-owner demotion attempt',
    })
    expect(demote.statusCode).toBe(409)
    expect((await body(demote)).code).toBe('LAST_OWNER_PROTECTED')

    const permissions = await getRolePermissionCodes(db.pools.migration, (
      await db.pools.migration.query<{ roleId: string }>(
        "SELECT role_id::text AS \"roleId\" FROM roles WHERE scope = 'tenant' AND name = 'tenant_owner'",
      )
    ).rows[0]!.roleId)
    expect(permissions).toContain('tenant.settings.manage')
    expect(permissions).not.toContain('tenant.encounters.sign')
  })
})

describe('multi-membership context', () => {
  it('returns tenant names so the client can present a safe clinic selector', async () => {
    const jar = new CookieJar()
    const login = await postJson(app, jar, '/api/v1/auth/login', {
      identifier: receptionistEmail,
      password: syntheticPassword,
    })
    expect(login.statusCode).toBe(200)
    const tenants = await getJson(app, jar, '/api/v1/auth/me/tenants')
    expect(tenants.statusCode).toBe(200)
    const item = ((await body(tenants)).items as Array<Record<string, unknown>>)[0]!
    expect(item).toMatchObject({ tenantId })
    expect(item.tenantName).toBeTruthy()
    expect(receptionistUserId).toBeTruthy()
  })
})
