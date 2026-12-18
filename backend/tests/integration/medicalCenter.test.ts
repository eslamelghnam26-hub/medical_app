import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bootstrapPlatformOwner } from '../../src/db/bootstrapOwner.js'
import { generateTotpCode } from '../../src/lib/totp.js'
import { syntheticPassword, testEnv } from '../config.js'
import { buildTestApp, CookieJar, getJson, postJson } from './helpers.js'
import { startTestDatabase, type TestDatabase } from './pg.js'
import { createTenantWithSyntheticAdmin } from './platformContext.js'

const env = testEnv()
const ownerIdentifier = 'center.owner@synthetic.example'
const ownerPassword = 'Center-Password-2026!'

let db: TestDatabase
let app: FastifyInstance
let ownerJar: CookieJar
let planId: string
let tenantId: string
let cardiologyId: string
let dentistryId: string
let doctorEmail = 'center.doctor@synthetic.example'
let receptionistEmail = 'center.reception@synthetic.example'

async function body(response: Awaited<ReturnType<FastifyInstance['inject']>>): Promise<Record<string, unknown>> {
  return response.json() as Record<string, unknown>
}

async function activate(response: Awaited<ReturnType<FastifyInstance['inject']>>): Promise<void> {
  const token = (await body(response)).activationToken as string
  expect(token).toBeTruthy()
  const activated = await postJson(app, new CookieJar(), '/api/v1/tenant/staff/invitations/activate', {
    token,
    password: syntheticPassword,
  })
  expect(activated.statusCode).toBe(200)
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

beforeAll(async () => {
  db = await startTestDatabase()
  app = await buildTestApp(db.pools, { LOGIN_MAX_ATTEMPTS: 20 })
  ownerJar = new CookieJar()

  await bootstrapPlatformOwner(db.pools.migration, env, {
    fullName: 'Synthetic Center Owner',
    identifier: ownerIdentifier,
    password: ownerPassword,
    reason: 'Synthetic approved platform bootstrap',
  })
  const login = await postJson(app, ownerJar, '/api/v1/auth/login', {
    identifier: ownerIdentifier,
    password: ownerPassword,
  })
  expect(login.statusCode).toBe(200)
  const enrollment = await postJson(app, ownerJar, '/api/v1/auth/mfa/totp/enroll', {})
  expect(enrollment.statusCode).toBe(200)
  const activated = await postJson(app, ownerJar, '/api/v1/auth/mfa/totp/activate', {
    code: generateTotpCode((await body(enrollment)).secret as string),
  })
  expect(activated.statusCode).toBe(200)

  const plan = await db.pools.migration.query<{ id: string }>(
    `INSERT INTO subscription_plans (
       code, name, billing_interval, price_minor, currency_code, trial_days, features_json, limits_json, status
     ) VALUES ('center-plan', 'Synthetic Center Plan', 'monthly', 0, 'EGP', 30,
               '[]'::jsonb, '{"branches":5,"staff":20,"doctors":10,"patients":500,"departments":10}'::jsonb, 'active')
     RETURNING plan_id::text AS id`,
  )
  planId = plan.rows[0]!.id
  tenantId = await createTenantWithSyntheticAdmin(db.pools.migration, {
    slug: `medical-center-${Date.now()}`,
    displayName: 'مركز عيادتي الطبي',
    reason: 'Synthetic single medical center fixture',
  })
  await db.pools.migration.query(
    `INSERT INTO tenant_subscriptions (tenant_id, plan_id, status, expires_at, reason)
     VALUES ($1, $2, 'trial', now() + interval '30 days', 'Synthetic center trial')`,
    [tenantId, planId],
  )
})

afterAll(async () => {
  if (app) await app.close()
  if (db) await db.stop()
})

describe('single medical center administration', () => {
  it('requires an initialized center and enforces Egypt defaults', async () => {
    const missing = await getJson(app, ownerJar, '/api/v1/platform/center')
    expect(missing.statusCode).toBe(404)
    expect(missing.json().code).toBe('MEDICAL_CENTER_NOT_FOUND')

    const initialized = await postJson(app, ownerJar, '/api/v1/platform/center', {
      tenantId,
      displayName: 'مركز عيادتي الطبي',
      reason: 'Synthetic single center initialization',
    })
    expect(initialized.statusCode).toBe(200)
    const center = await body(initialized)
    expect(center.countryCode).toBe('EG')
    expect(center.timezone).toBe('Africa/Cairo')
    expect(center.currencyCode).toBe('EGP')
  })

  it('registers clinics as specialties', async () => {
    const cardiology = await postJson(app, ownerJar, '/api/v1/platform/center/clinics', {
      name: 'القلب',
      description: 'أمراض القلب والأوعية',
      reason: 'Synthetic cardiology clinic',
    })
    expect(cardiology.statusCode).toBe(201)
    cardiologyId = (await body(cardiology)).id as string

    const dentistry = await postJson(app, ownerJar, '/api/v1/platform/center/clinics', {
      name: 'الأسنان',
      description: 'طب الأسنان',
      reason: 'Synthetic dentistry clinic',
    })
    expect(dentistry.statusCode).toBe(201)
    dentistryId = (await body(dentistry)).id as string

    const duplicate = await postJson(app, ownerJar, '/api/v1/platform/center/clinics', {
      name: 'القلب',
      reason: 'Synthetic duplicate clinic',
    })
    expect(duplicate.statusCode).toBe(409)
  })

  it('rejects a doctor without a valid clinic assignment', async () => {
    const invalid = await postJson(app, ownerJar, '/api/v1/platform/center/individuals', {
      role: 'doctor',
      fullName: 'دكتور غير صالح',
      email: 'center.invalid-doctor@synthetic.example',
      clinicIds: ['00000000-0000-4000-8000-000000000000'],
      reason: 'Synthetic invalid doctor assignment',
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('registers a multi-clinic doctor and center-wide staff', async () => {
    const doctor = await postJson(app, ownerJar, '/api/v1/platform/center/individuals', {
      role: 'doctor',
      fullName: 'دكتور مختار',
      email: doctorEmail,
      clinicIds: [cardiologyId, dentistryId],
      licenseNumber: 'EG-CENTER-100',
      reason: 'Synthetic multi-clinic doctor registration',
    })
    expect(doctor.statusCode).toBe(201)
    await activate(doctor)

    const reception = await postJson(app, ownerJar, '/api/v1/platform/center/individuals', {
      role: 'receptionist',
      fullName: 'موظف استقبال مركزي',
      email: receptionistEmail,
      reason: 'Synthetic center-wide reception registration',
    })
    expect(reception.statusCode).toBe(201)
    await activate(reception)

    const accountant = await postJson(app, ownerJar, '/api/v1/platform/center/individuals', {
      role: 'accountant',
      fullName: 'موظف حسابات مركزي',
      email: 'center.accountant@synthetic.example',
      reason: 'Synthetic center-wide accounting registration',
    })
    expect(accountant.statusCode).toBe(201)

    const center = await body(await getJson(app, ownerJar, '/api/v1/platform/center'))
    const individuals = center.individuals as Array<Record<string, unknown>>
    const doctorRow = individuals.find((item) => item.email === doctorEmail)!
    const receptionRow = individuals.find((item) => item.email === receptionistEmail)!
    expect(doctorRow.clinicIds).toEqual([cardiologyId, dentistryId])
    expect(doctorRow.clinicNames).toEqual(expect.arrayContaining(['القلب', 'الأسنان']))
    expect(receptionRow.clinicIds).toEqual([])
    expect(individuals.some((item) => item.role === 'accountant')).toBe(true)
  })

  it('allows reception to read a clinic-filtered doctor directory', async () => {
    const receptionJar = await loginStaff(receptionistEmail)
    const cardiology = await getJson(
      app,
      receptionJar,
      `/api/v1/tenant/doctors?page=1&pageSize=10&departmentId=${cardiologyId}`,
    )
    expect(cardiology.statusCode).toBe(200)
    const items = (await body(cardiology)).items as Array<Record<string, unknown>>
    expect(items.some((item) => item.displayName === 'دكتور مختار')).toBe(true)
    expect(items[0]).not.toHaveProperty('licenseNumber')

    const dentistry = await getJson(
      app,
      receptionJar,
      `/api/v1/tenant/doctors?page=1&pageSize=10&departmentId=${dentistryId}`,
    )
    expect(dentistry.statusCode).toBe(200)
    expect(((await body(dentistry)).items as unknown[]).length).toBeGreaterThan(0)
  })
})
