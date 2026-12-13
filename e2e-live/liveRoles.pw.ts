/**
 * Live role tests against the real Fastify backend and a disposable database.
 *
 * Every assertion below crosses the real HTTP boundary: real password hashing,
 * real sessions and CSRF cookies, real TOTP verification, real permission
 * guards, and real tenant-scoped SQL. The shared demo database is never used.
 *
 * Synthetic fixtures are written by `backend/scripts/e2e-live-server.ts` to the
 * operating-system temp directory.
 */
import { expect, request as apiRequest, test, type APIRequestContext, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

type Account = {
  key: string
  identifier: string
  password: string
  roleName: string
  totpSecret: string | null
}

type Fixtures = {
  apiBaseUrl: string
  accounts: Account[]
  tenants: Record<'alpha' | 'beta' | 'solo', { id: string; name: string; branchId: string }>
  patients: Record<'alpha' | 'beta', { id: string; name: string; mrn: string }>
  appointments: { owned: string; colleague: string; beta: string }
  migrationsApplied: string[]
}

const fixtures: Fixtures = JSON.parse(
  readFileSync(path.join(os.tmpdir(), 'eyadaty-live-e2e', 'fixtures.json'), 'utf8'),
) as Fixtures

const account = (key: string): Account => {
  const found = fixtures.accounts.find((entry) => entry.key === key)
  if (!found) throw new Error(`Missing synthetic live account: ${key}`)
  return found
}

// ---------------------------------------------------------------------------
// TOTP helpers (RFC 6238, SHA-1, 30 second step, 6 digits) mirroring the
// backend verifier including its +/- one step window.
// ---------------------------------------------------------------------------
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function base32Decode(input: string): Buffer {
  const normalized = input.toUpperCase().replace(/=+$/, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const character of normalized) {
    const index = BASE32.indexOf(character)
    if (index < 0) throw new Error('Invalid base32 digit')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function hotp(secret: string, counter: number): string {
  const buffer = Buffer.alloc(8)
  buffer.writeBigUInt64BE(BigInt(counter))
  const digest = createHmac('sha1', base32Decode(secret)).update(buffer).digest()
  const offset = digest[digest.length - 1]! & 0x0f
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    (digest[offset + 1]! << 16) |
    (digest[offset + 2]! << 8) |
    digest[offset + 3]!
  return String(binary % 1_000_000).padStart(6, '0')
}

function totp(secret: string, stepOffset = 0): string {
  return hotp(secret, Math.floor(Date.now() / 30_000) + stepOffset)
}

/** Waits for the next 30 second step so replay protection cannot reject a re-login. */
async function totpForFreshStep(secret: string): Promise<string> {
  const wait = 30_000 - (Date.now() % 30_000) + 750
  await new Promise((resolve) => setTimeout(resolve, wait))
  return totp(secret)
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

async function submitCredentials(page: Page, entry: Account): Promise<void> {
  await page.goto('/#/login')
  await expect(page.locator('#identifier')).toBeVisible()
  await page.locator('#identifier').fill(entry.identifier)
  await page.locator('#password').fill(entry.password)
  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click()
}

async function signIn(page: Page, key: string): Promise<void> {
  const entry = account(key)
  await submitCredentials(page, entry)
  if (entry.totpSecret) {
    await expect(page.locator('#mfa-secret')).toBeVisible()
    await page.locator('#mfa-secret').fill(totp(entry.totpSecret))
    await page.getByRole('button', { name: 'تأكيد التحقق', exact: true }).click()
  }
}

async function expectLanding(page: Page, route: string): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`#/${route}(\\?|$)`))
}

async function me(request: APIRequestContext): Promise<Record<string, unknown>> {
  const response = await request.get(`${fixtures.apiBaseUrl}/auth/me`)
  expect(response.status()).toBe(200)
  return (await response.json()) as Record<string, unknown>
}

function tenantPermissions(meBody: Record<string, unknown>): string[] {
  const permissions = meBody.permissions as { tenantPermissions?: string[] } | undefined
  return permissions?.tenantPermissions ?? []
}

function items(body: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>
  if (body && typeof body === 'object' && Array.isArray((body as { items?: unknown }).items)) {
    return (body as { items: Array<Record<string, unknown>> }).items
  }
  return []
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe.configure({ mode: 'serial' })

test('platform owner: MFA denial, MFA success, owner-only billing access', async ({ page }) => {
  const entry = account('platformOwner')
  await submitCredentials(page, entry)

  await expect(page.locator('#mfa-secret')).toBeVisible()
  await page.locator('#mfa-secret').fill('000000')
  await page.getByRole('button', { name: 'تأكيد التحقق', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('#mfa-secret')).toBeVisible()

  await page.locator('#mfa-secret').fill(totp(entry.totpSecret!))
  await page.getByRole('button', { name: 'تأكيد التحقق', exact: true }).click()
  await expectLanding(page, 'owner')

  await expect(page.getByRole('button', { name: 'الفوترة والمدفوعات', exact: true })).toBeVisible()

  const request = page.context().request
  expect((await request.get(`${fixtures.apiBaseUrl}/billing/invoices`)).status()).toBe(200)
  expect((await request.get(`${fixtures.apiBaseUrl}/platform/tenants`)).status()).toBe(200)
  expect((await request.get(`${fixtures.apiBaseUrl}/platform/plans`)).status()).toBe(200)

  const meBody = await me(request)
  expect(meBody.scope).toBe('platform')
  const permissions = (meBody.permissions as { platformPermissions?: string[] }).platformPermissions ?? []
  expect(permissions).toContain('platform.invoices.view')
})

test('platform super admin: support-only navigation and API denial', async ({ page }) => {
  await signIn(page, 'platformSuperAdmin')
  await expectLanding(page, 'owner')

  await expect(page.getByRole('button', { name: 'إدارة العيادات', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'الاشتراكات والباقات', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'سجل العمليات', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'الفوترة والمدفوعات', exact: true })).toHaveCount(0)

  const request = page.context().request
  expect((await request.get(`${fixtures.apiBaseUrl}/platform/tenants`)).status()).toBe(200)
  expect((await request.get(`${fixtures.apiBaseUrl}/platform/plans`)).status()).toBe(200)
  expect((await request.get(`${fixtures.apiBaseUrl}/billing/invoices`)).status()).toBe(403)
  expect((await request.get(`${fixtures.apiBaseUrl}/billing/revenue`)).status()).toBe(403)

  const meBody = await me(request)
  const permissions = (meBody.permissions as { platformPermissions?: string[] }).platformPermissions ?? []
  expect(permissions).toContain('platform.support.manage')
  expect(permissions).not.toContain('platform.invoices.view')
})

test('tenant owner: MFA login, multi-clinic switching, tenant isolation', async ({ page }) => {
  await signIn(page, 'tenantOwner')
  // Multi-membership users must pick a clinic explicitly before any tenant data loads.
  await expectLanding(page, 'clinics')
  await expect(page.getByText('اختر العيادة التي ستعمل فيها')).toBeVisible()
  await page.getByRole('button', { name: new RegExp(fixtures.tenants.alpha.name) }).click()
  await expectLanding(page, 'settings')

  const switcher = page.getByLabel('تبديل العيادة')
  await expect(switcher).toBeVisible()
  await expect(switcher.locator('option')).toHaveCount(2)

  const request = page.context().request
  const before = await me(request)
  expect(before.activeTenantId).toBe(fixtures.tenants.alpha.id)

  // Option labels include the role name (“<clinic> — <role>”), so select by value.
  await switcher.selectOption(fixtures.tenants.beta.id)
  await expect(switcher).toHaveValue(fixtures.tenants.beta.id)

  // Tenant switching rotates the session cookie. Playwright's browser-context
  // request client can keep a stale cookie snapshot, so snapshot the browser
  // storage into a fresh API context for the Beta assertions.
  const betaRequest = await apiRequest.newContext({
    storageState: await page.context().storageState(),
  })
  try {
    await expect
      .poll(async () => (await me(betaRequest)).activeTenantId)
      .toBe(fixtures.tenants.beta.id)

    const betaPatients = await betaRequest.get(`${fixtures.apiBaseUrl}/tenant/patients`)
    expect(betaPatients.status()).toBe(200)
    const betaBody = await betaPatients.json()
    const betaList = items(betaBody)
    expect(betaList.some((row) => row.mrn === fixtures.patients.beta.mrn)).toBe(true)
    expect(betaList.some((row) => row.mrn === fixtures.patients.alpha.mrn)).toBe(false)

    const crossTenant = await betaRequest.get(
      `${fixtures.apiBaseUrl}/tenant/patients/${fixtures.patients.alpha.id}`,
    )
    expect([403, 404]).toContain(crossTenant.status())
  } finally {
    await betaRequest.dispose()
  }
})

test('doctor: no MFA prompt, owned clinical notes only, record access allowed', async ({ page }) => {
  await signIn(page, 'doctor')
  await expectLanding(page, 'dashboard')
  await expect(page.getByRole('button', { name: 'لوحة الطبيب والمواعيد', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'إدارة العيادة والمراكز', exact: true })).toHaveCount(0)

  const request = page.context().request
  const response = await request.get(`${fixtures.apiBaseUrl}/tenant/appointments`)
  expect(response.status()).toBe(200)
  const appointments = items(await response.json())
  const owned = appointments.find((row) => row.id === fixtures.appointments.owned)
  const colleague = appointments.find((row) => row.id === fixtures.appointments.colleague)
  expect(owned?.reason).toBe('Synthetic owned clinical reason')
  expect(colleague?.reason).toBeNull()

  expect(
    (await request.get(`${fixtures.apiBaseUrl}/tenant/patients/${fixtures.patients.alpha.id}/record`))
      .status(),
  ).toBe(200)
})

test('receptionist: directory-only fields, clinical reads denied, notes redacted', async ({
  page,
}) => {
  await signIn(page, 'receptionist')
  await expectLanding(page, 'reception')
  await expect(page.getByRole('button', { name: 'لوحة تحكم الاستقبال', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'إدارة العيادة والمراكز', exact: true })).toHaveCount(0)

  const request = page.context().request
  const listResponse = await request.get(`${fixtures.apiBaseUrl}/tenant/patients`)
  expect(listResponse.status()).toBe(200)
  const row = items(await listResponse.json()).find(
    (entry) => entry.mrn === fixtures.patients.alpha.mrn,
  )
  expect(row).toBeTruthy()
  expect(Object.keys(row!).sort()).toEqual(['fullName', 'id', 'mrn', 'phoneE164', 'status'])

  expect(
    (await request.get(`${fixtures.apiBaseUrl}/tenant/patients/${fixtures.patients.alpha.id}`)).status(),
  ).toBe(200)
  const single = (await (
    await request.get(`${fixtures.apiBaseUrl}/tenant/patients/${fixtures.patients.alpha.id}`)
  ).json()) as Record<string, unknown>
  expect(Object.keys(single).sort()).toEqual(['fullName', 'id', 'mrn', 'phoneE164', 'status'])

  expect(
    (await request.get(`${fixtures.apiBaseUrl}/tenant/patients/${fixtures.patients.alpha.id}/record`))
      .status(),
  ).toBe(403)

  const appointmentsResponse = await request.get(`${fixtures.apiBaseUrl}/tenant/appointments`)
  expect(appointmentsResponse.status()).toBe(200)
  for (const appointment of items(await appointmentsResponse.json())) {
    expect(appointment.reason).toBeNull()
    expect(appointment.notes).toBeNull()
  }
})

test('solo owner: logout, re-login, Solo clinical authority, denied after Multi switch', async ({
  page,
}) => {
  const entry = account('soloOwner')
  await signIn(page, 'soloOwner')
  await expectLanding(page, 'settings')

  const request = page.context().request
  const soloPermissions = tenantPermissions(await me(request))
  expect(soloPermissions).toContain('tenant.encounters.create')
  expect(soloPermissions).toContain('tenant.patients.directory.read')

  await page.getByRole('button', { name: 'تسجيل الخروج', exact: true }).click()
  await expect(page).toHaveURL(/#\/login/)
  expect((await request.get(`${fixtures.apiBaseUrl}/auth/me`)).status()).toBe(401)

  await page.locator('#identifier').fill(entry.identifier)
  await page.locator('#password').fill(entry.password)
  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click()
  await expect(page.locator('#mfa-secret')).toBeVisible()
  await page.locator('#mfa-secret').fill(await totpForFreshStep(entry.totpSecret!))
  await page.getByRole('button', { name: 'تأكيد التحقق', exact: true }).click()
  await expectLanding(page, 'settings')

  // Clinic mode lives in the settings sub-section, not the overview.
  await page.goto('/#/settings?section=settings')
  await expect(page.getByLabel('النمط الحالي')).toBeVisible()
  await page.getByLabel('النمط الحالي').selectOption('multi')
  await page.getByLabel('سبب التغيير').fill('Synthetic live E2E multi switch reason')
  await page.getByRole('button', { name: 'تغيير نمط العيادة', exact: true }).click()
  await expect(page.getByText('تم تفعيل نمط العيادة المتعددة.').first()).toBeVisible()

  const multiPermissions = tenantPermissions(await me(request))
  expect(multiPermissions).not.toContain('tenant.encounters.create')
  expect(multiPermissions).toContain('tenant.settings.manage')

  const settings = await request.get(`${fixtures.apiBaseUrl}/tenant/settings`)
  expect(settings.status()).toBe(200)
  expect(JSON.stringify(await settings.json())).toContain('"clinicMode":"multi"')
})
