import { expect, test, type Page, type Request } from '@playwright/test'

// Browser-level contract for the single Egyptian medical center admin.
// All responses are synthetic fixtures; unknown API calls fail the test.
const center = {
  id: 'center-1',
  displayName: 'مركز النور الطبي',
  slug: 'al-nour-medical-center',
  status: 'active',
  timezone: 'Africa/Cairo',
  currencyCode: 'EGP',
  countryCode: 'EG',
  clinics: [
    {
      id: 'clinic-cardiology',
      name: 'عيادة القلب',
      description: 'أمراض القلب',
      branchId: 'branch-main',
      branchName: 'الفرع الرئيسي',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'clinic-dental',
      name: 'عيادة الأسنان',
      description: null,
      branchId: null,
      branchName: null,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  branches: [{ id: 'branch-main', name: 'الفرع الرئيسي', status: 'active' }],
  individuals: [],
}

const me = {
  scope: 'platform',
  user: { id: 'owner-1', fullName: 'مالك المنصة' },
  memberships: [],
  activeTenantId: null,
  mfa: { enabled: true, verifiedInSession: true, enrollmentRequired: false },
  permissions: {
    platformPermissions: [
      'platform.tenants.view',
      'platform.tenants.manage',
      'platform.users.view',
      'platform.users.manage',
      'platform.audit.view',
    ],
    tenantPermissions: [],
  },
}

function json(body: unknown): { status: number; contentType: string; body: string } {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

async function stubApi(page: Page, calls: { clinic?: unknown; individual?: unknown }) {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '')
    if (path === '/auth/me') return route.fulfill(json(me))
    if (path === '/auth/csrf') return route.fulfill(json({ csrfToken: 'e2e-csrf-token' }))
    if (path === '/platform/center') return route.fulfill(json(center))
    if (path === '/platform/audit') return route.fulfill(json({ items: [], total: 0 }))
    if (path === '/platform/tenants') return route.fulfill(json({ items: [], total: 0 }))
    if (path === '/platform/center/clinics' && route.request().method() === 'POST') {
      calls.clinic = (route.request() as Request).postDataJSON()
      return route.fulfill(json(center.clinics[0]))
    }
    if (path === '/platform/center/individuals' && route.request().method() === 'POST') {
      calls.individual = (route.request() as Request).postDataJSON()
      return route.fulfill(
        json({
          individual: {
            membershipId: 'membership-1',
            userId: 'user-1',
            fullName: 'د. منى',
            email: 'mona@example.test',
            role: 'doctor',
            status: 'invited',
            doctorId: 'doctor-1',
            licenseNumber: 'EG-5678',
            branchId: null,
            branchName: null,
            clinicIds: ['clinic-cardiology', 'clinic-dental'],
            clinicNames: ['عيادة القلب', 'عيادة الأسنان'],
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          activationToken: 'synthetic-token',
          expiresAt: '2026-12-19T00:00:00.000Z',
        }),
      )
    }
    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'E2E_UNEXPECTED_REQUEST', message: `Unexpected API request: ${path}` }),
    })
  })
}

test.beforeEach(async ({ page }) => {
  await stubApi(page, {})
})

test('center overview uses Egypt defaults and exposes logout', async ({ page }) => {
  await page.goto('/#/owner')
  await expect(page.getByRole('heading', { name: 'لوحة إدارة المركز' })).toBeVisible()
  await expect(page.getByText('EG', { exact: true })).toBeVisible()
  await expect(page.getByText('EGP (ج.م)')).toBeVisible()
  await expect(page.getByText('Africa/Cairo')).toBeVisible()
  await expect(page.getByRole('button', { name: 'تسجيل الخروج' })).toBeVisible()
  await expect(page.getByText(/الاشتراكات والباقات/)).toHaveCount(0)
})

test('admin registers clinics and a multi-clinic doctor', async ({ page }) => {
  const calls: { clinic?: unknown; individual?: unknown } = {}
  await stubApi(page, calls)
  await page.goto('/#/owner?section=clinics')

  await page.getByLabel(/اسم العيادة أو التخصص/).fill('عيادة الجراحة')
  await page.getByLabel(/سبب التسجيل/).fill('توسيع المركز')
  await page.getByRole('button', { name: 'تسجيل العيادة' }).click()
  await expect.poll(() => calls.clinic).toBeTruthy()

  await page.goto('/#/owner?section=users')
  await expect(page.getByRole('heading', { name: 'تسجيل الأفراد' })).toBeVisible()
  await page.getByLabel(/الاسم بالكامل/).fill('د. منى')
  await page.getByLabel(/البريد الإلكتروني/).fill('mona@example.test')
  await page.getByLabel(/رقم الترخيص/).fill('EG-5678')
  await page.getByLabel(/سبب التسجيل/).fill('دكتور جديد')
  const checkboxes = page.getByRole('checkbox')
  await checkboxes.nth(0).check()
  await checkboxes.nth(1).check()
  await page.getByRole('button', { name: 'تسجيل الفرد' }).click()

  await expect.poll(() => calls.individual).toBeTruthy()
  await expect(page.getByText('synthetic-token')).toBeVisible()
  await expect(page.getByText(/كود التفعيل اتعرض مرة واحدة بس/)).toBeVisible()
})
