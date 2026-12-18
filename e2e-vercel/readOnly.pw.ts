/**
 * Read-only authorization and navigation matrix for the deployed Vercel demo.
 *
 * Safety rules enforced by this suite:
 *   - No create/update/delete/sign/issue/checkout action is submitted.
 *   - Dialogs are opened and closed without pressing their submit buttons.
 *   - Platform billing task buttons and refund are never clicked.
 *   - Credentials come from the local review-accounts JSON at runtime and are
 *     never copied into the repository, reports, or test titles.
 */
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { AppRoute } from '../src/appRoutes'
import { canAccess, landingRoute } from '../src/auth/access'
import type { Me } from '../src/auth/types'

type ReviewAccounts = Record<string, { username: string; password: string } & Record<string, unknown>>

const accountsPath =
  process.env.REVIEW_ACCOUNTS_PATH ?? 'C:/Users/marma/eyadaty-demo/review-accounts-2026-12-09.json'
const reviewAccounts = JSON.parse(readFileSync(accountsPath, 'utf8')) as ReviewAccounts

type AccountKey =
  | 'platformOwner'
  | 'platformSuperAdmin'
  | 'clinicOwner'
  | 'clinicOwner2'
  | 'doctorOne'
  | 'doctorTwo'
  | 'reception'
  | 'nurse'
  | 'accountant'

const accountKeys: AccountKey[] = [
  'platformOwner',
  'platformSuperAdmin',
  'clinicOwner',
  'clinicOwner2',
  'doctorOne',
  'doctorTwo',
  'reception',
  'nurse',
  'accountant',
]

const expectedRole: Record<AccountKey, string> = {
  platformOwner: 'platform_owner',
  platformSuperAdmin: 'platform_super_admin',
  clinicOwner: 'tenant_owner',
  clinicOwner2: 'tenant_owner',
  doctorOne: 'doctor',
  doctorTwo: 'doctor',
  reception: 'receptionist',
  nurse: 'nurse',
  accountant: 'accountant',
}

const expectedScope: Record<AccountKey, Me['scope']> = {
  platformOwner: 'platform',
  platformSuperAdmin: 'platform',
  clinicOwner: 'tenant_staff',
  clinicOwner2: 'tenant_staff',
  doctorOne: 'tenant_staff',
  doctorTwo: 'tenant_staff',
  reception: 'tenant_staff',
  nurse: 'tenant_staff',
  accountant: 'tenant_staff',
}

const forbiddenHeading = 'لا تملك صلاحية الوصول إلى هذه الواجهة'

const tenantRoutes = [
  'dashboard',
  'reception',
  'patients',
  'record',
  'prescriptions',
  'labs',
  'billing',
  'settings',
] as const satisfies readonly AppRoute[]

const ownerSections = [
  { id: 'overview', label: 'لوحة مالك المنصة', heading: 'لوحة مالك المنصة' },
  { id: 'clinics', label: 'إدارة العيادات', heading: 'إدارة العيادات' },
  { id: 'subscriptions', label: 'الاشتراكات والباقات', heading: 'الاشتراكات والباقات' },
  { id: 'users', label: 'حسابات المنصة والعيادات', heading: 'حسابات المنصة والعيادات' },
  { id: 'payments', label: 'الفوترة والمدفوعات', heading: 'الفوترة والمدفوعات' },
  { id: 'audit', label: 'سجل العمليات', heading: 'سجل عمليات المنصة' },
] as const

async function signIn(page: Page, key: AccountKey): Promise<Me> {
  const account = reviewAccounts[key]
  if (!account) throw new Error(`Missing review account: ${key}`)
  await page.goto('/#/login')
  await expect(page.locator('#identifier')).toBeVisible()
  await page.locator('#identifier').fill(account.username)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click()
  // MFA is disabled globally on the deployed demo; an MFA step here is a finding.
  await expect(page.locator('#mfa-secret')).toHaveCount(0)
  await expect(page).not.toHaveURL(/#\/login/, { timeout: 30_000 })

  const meResponse = await page.request.get('/api/v1/auth/me')
  expect(meResponse.status()).toBe(200)
  const me = (await meResponse.json()) as Me
  expect(me.scope).toBe(expectedScope[key])
  if (me.scope === 'platform') {
    // Platform identities have no tenant memberships; their role is expressed by
    // the platform permission set returned by /auth/me.
    const platformPermissions = me.permissions?.platformPermissions ?? []
    expect(platformPermissions.length).toBeGreaterThan(0)
    if (key === 'platformOwner') {
      expect(platformPermissions).toContain('platform.tenants.manage')
      expect(platformPermissions).toContain('platform.payments.manage')
    } else {
      expect(platformPermissions).toContain('platform.support.manage')
      expect(platformPermissions).not.toContain('platform.tenants.manage')
      expect(platformPermissions).not.toContain('platform.payments.manage')
    }
  } else {
    expect(me.memberships.map((membership) => membership.roleName)).toContain(expectedRole[key])
  }
  expect(me.mfa.enrollmentRequired).toBe(false)
  await expect(page).toHaveURL(new RegExp(`#/${landingRoute(me)}`))
  return me
}

async function gotoRoute(page: Page, route: AppRoute): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/${value}`
  }, route)
  await expect(page).toHaveURL(new RegExp(`#/${route}(\\?|$)`))
}

async function clickIfPresent(page: Page, role: 'button' | 'tab', name: string | RegExp): Promise<boolean> {
  const target = page.getByRole(role, { name })
  if ((await target.count()) === 0) return false
  await target.first().click()
  return true
}

async function closePlatformDialog(page: Page, title: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name: title, exact: true })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click()
  await expect(dialog).toBeHidden()
}

test.describe('deployed demo read-only authorization matrix', () => {
  test.describe.configure({ mode: 'serial' })

  for (const key of accountKeys) {
    test(`${key}: login, /auth/me, route authorization, safe navigation and logout`, async ({ page }) => {
      const pageErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))

      const me = await signIn(page, key)
      expect(me.activeTenantId === null || typeof me.activeTenantId === 'string').toBe(true)

      if (me.scope === 'platform') {
        const nav = page.getByRole('navigation', { name: 'القوائم والعمليات' })
        await expect(nav).toBeVisible()
        const visibleSections =
          key === 'platformSuperAdmin'
            ? ownerSections.filter((section) => section.id !== 'payments')
            : ownerSections

        for (const section of visibleSections) {
          await nav.getByRole('button', { name: section.label, exact: true }).click()
          await expect(
            page.getByRole('heading', { name: section.heading, exact: true }).first(),
          ).toBeVisible()
          await expect(page.getByText('جارٍ تحميل البيانات من الخادم...')).toHaveCount(0)
        }

        // Global platform search is read-only; type and clear it.
        const search = page.getByLabel('البحث عن عيادة أو اشتراك')
        await search.fill('عيادة')
        await expect(search).toHaveValue('عيادة')
        await search.fill('')
        await expect(search).toHaveValue('')

        // Open non-mutating dialogs only; never submit them.
        await nav.getByRole('button', { name: 'الاشتراكات والباقات', exact: true }).click()
        if (await clickIfPresent(page, 'button', 'باقة جديدة')) {
          await closePlatformDialog(page, 'إنشاء باقة جديدة')
        }
        if (await clickIfPresent(page, 'button', 'تعيين باقة')) {
          await closePlatformDialog(page, 'تعيين باقة لعيادة')
        }
        const subscriptionRow = page.locator('tbody tr').first()
        if ((await subscriptionRow.count()) > 0) {
          if (await clickIfPresent(subscriptionRow, 'button', 'السجل')) {
            await expect(page.getByText('سجل تغييرات الاشتراك', { exact: true })).toBeVisible()
          }
          for (const name of ['إيقاف', 'تفعيل'] as const) {
            const trigger = subscriptionRow.getByRole('button', { name, exact: true })
            if ((await trigger.count()) > 0) {
              await trigger.first().click()
              await closePlatformDialog(page, 'تغيير حالة الاشتراك')
            }
          }
        }

        await nav.getByRole('button', { name: 'إدارة العيادات', exact: true }).click()
        if (await clickIfPresent(page, 'button', 'عيادة جديدة')) {
          await closePlatformDialog(page, 'إنشاء عيادة جديدة')
        }
        const tenantRow = page.locator('tbody tr').first()
        if ((await tenantRow.count()) > 0) {
          if (await clickIfPresent(tenantRow, 'button', 'تعديل')) {
            await closePlatformDialog(page, 'تعديل بيانات العيادة')
          }
          const clinicianTrigger = tenantRow.getByRole('button', {
            name: /صلاحية الطبيب للمالك في /,
          })
          if ((await clinicianTrigger.count()) > 0) {
            await clinicianTrigger.first().click()
            const dialog = page.getByRole('dialog')
            await expect(dialog).toBeVisible()
            await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click()
            await expect(dialog).toBeHidden()
          }
          for (const name of ['إيقاف', 'إعادة تفعيل'] as const) {
            const trigger = tenantRow.getByRole('button', { name, exact: true })
            if ((await trigger.count()) > 0) {
              await trigger.first().click()
              const title = name === 'إيقاف' ? 'إيقاف العيادة' : 'تفعيل العيادة'
              await closePlatformDialog(page, title)
            }
          }
        }

        await nav.getByRole('button', { name: 'حسابات المنصة والعيادات', exact: true }).click()
        if (await clickIfPresent(page, 'button', 'مالك عيادة جديد')) {
          await closePlatformDialog(page, 'إنشاء مالك عيادة')
        }
        if (await clickIfPresent(page, 'button', 'تفعيل حساب مالك عيادة')) {
          await closePlatformDialog(page, 'تفعيل حساب مالك عيادة')
        }
        const userRow = page.locator('tbody tr').first()
        if ((await userRow.count()) > 0) {
          for (const name of ['إيقاف', 'تفعيل'] as const) {
            const trigger = userRow.getByRole('button', { name, exact: true })
            if ((await trigger.count()) > 0) {
              await trigger.first().click()
              await closePlatformDialog(page, name === 'إيقاف' ? 'إيقاف الحساب' : 'تفعيل الحساب')
            }
          }
        }

        if (key === 'platformOwner') {
          await nav.getByRole('button', { name: 'الفوترة والمدفوعات', exact: true }).click()
          await expect(page.getByText(/لم يتم اختيار مزوّد دفع بعد/).first()).toBeVisible()
          await expect(page.getByRole('button', { name: 'تسجيل الاسترداد', exact: true })).toBeDisabled()
          // Invoice issue and scheduled-task buttons mutate shared data; never click them.
        } else {
          await expect(nav.getByRole('button', { name: 'الفوترة والمدفوعات', exact: true })).toHaveCount(0)
        }

        await nav.getByRole('button', { name: 'سجل العمليات', exact: true }).click()
        await expect(page.locator('tbody tr').first()).toBeVisible()
      } else {
        // Tenant staff route matrix: allowed routes render, denied routes show the
        // server-derived forbidden screen.
        for (const route of tenantRoutes) {
          await gotoRoute(page, route)
          if (canAccess(route, me)) {
            await expect(page.getByRole('heading', { name: forbiddenHeading, exact: true })).toHaveCount(0)
            switch (route) {
              case 'dashboard':
                await expect(page.getByRole('heading', { name: 'مواعيد اليوم والطابور', exact: true })).toBeVisible()
                break
              case 'reception':
                await expect(page.getByRole('heading', { name: 'الاستقبال والمواعيد', exact: true })).toBeVisible()
                break
              case 'patients':
                await expect(page.getByRole('heading', { name: 'المرضى', exact: true })).toBeVisible()
                break
              case 'record':
                await expect(
                  page.getByText('افتح الملف من قائمة المرضى أو المواعيد لاختيار مريض.', { exact: true }),
                ).toBeVisible()
                break
              case 'prescriptions':
                await expect(page.getByRole('heading', { name: 'الوصفات الطبية', exact: true })).toBeVisible()
                break
              case 'labs':
                await expect(page.getByRole('heading', { name: 'طلبات التحاليل', exact: true })).toBeVisible()
                break
              case 'billing':
                await expect(
                  page.getByRole('heading', { name: 'الفوترة غير متاحة في هذه البيئة', exact: true }),
                ).toBeVisible()
                break
              case 'settings':
                await expect(
                  page.getByRole('navigation', { name: 'تبويبات إعدادات العيادة' }),
                ).toBeVisible()
                break
            }
          } else {
            await expect(
              page.getByRole('heading', { name: forbiddenHeading, exact: true }),
            ).toBeVisible()
          }
        }

        // Safe, non-mutating interactions on the pages this role can access.
        if (canAccess('patients', me)) {
          await gotoRoute(page, 'patients')
          const search = page.getByLabel('بحث برقم الملف، الاسم، أو الهاتف')
          await search.fill('a')
          await expect(search).toHaveValue('a')
          await search.fill('')
          const newPatient = page.getByRole('button', { name: 'تسجيل مريض جديد', exact: true })
          if ((await newPatient.count()) > 0) {
            await newPatient.first().click()
            const dialog = page.getByRole('dialog', { name: 'تسجيل مريض جديد', exact: true })
            await expect(dialog).toBeVisible()
            await dialog.getByRole('button', { name: 'إلغاء', exact: true }).click()
            await expect(dialog).toBeHidden()
          }
          const firstRow = page.locator('tbody tr').first()
          if ((await firstRow.count()) > 0) {
            const book = firstRow.getByRole('button', { name: 'حجز موعد', exact: true })
            if ((await book.count()) > 0) {
              await book.first().click()
              const dialog = page.getByRole('dialog', { name: 'حجز موعد', exact: true })
              await expect(dialog).toBeVisible()
              await dialog.getByRole('button', { name: 'إلغاء', exact: true }).click()
              await expect(dialog).toBeHidden()
            }
            if (canAccess('record', me)) {
              await firstRow.getByRole('button', { name: 'الملف الطبي', exact: true }).click()
              await expect(page).toHaveURL(/#\/record\?patient=/)
              await expect(
                page.getByRole('heading', { name: forbiddenHeading, exact: true }),
              ).toHaveCount(0)
              await expect(page.getByText('جارٍ تحميل الملف الطبي...')).toHaveCount(0)
              const recordTabs = page.getByRole('tablist', { name: 'أقسام الملف الطبي' })
              if ((await recordTabs.count()) > 0) {
                for (const tab of ['نظرة عامة', 'الحساسيات', 'القياسات', 'المستندات'] as const) {
                  await page.getByRole('tab', { name: tab, exact: true }).click()
                  await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute(
                    'aria-selected',
                    'true',
                  )
                }
                // Print is safe once window.print is stubbed; no native dialog opens.
                await page.evaluate(() => {
                  window.print = () => {
                    ;(window as unknown as { __e2ePrinted?: boolean }).__e2ePrinted = true
                  }
                })
                await page.getByRole('button', { name: 'طباعة الملف', exact: true }).click()
                expect(
                  await page.evaluate(() => (window as unknown as { __e2ePrinted?: boolean }).__e2ePrinted),
                ).toBe(true)
              }
              await gotoRoute(page, 'patients')
            }
          }
        }

        if (canAccess('dashboard', me) || canAccess('reception', me)) {
          const route: AppRoute = canAccess('reception', me) ? 'reception' : 'dashboard'
          await gotoRoute(page, route)
          const date = page.getByLabel('تاريخ المواعيد')
          if ((await date.count()) > 0) {
            await date.first().fill(new Date().toISOString().slice(0, 10))
          }
          if (await clickIfPresent(page, 'button', 'تحديث')) {
            await expect(page.getByRole('heading', { name: forbiddenHeading, exact: true })).toHaveCount(0)
          }
        }

        if (canAccess('prescriptions', me)) {
          await gotoRoute(page, 'prescriptions')
          const statusFilter = page
            .locator('select')
            .filter({ has: page.locator('option[value="active"]') })
            .first()
          if ((await statusFilter.count()) > 0) {
            await statusFilter.selectOption('active')
          }
          if (await clickIfPresent(page, 'button', 'تحديث')) {
            await expect(page.getByRole('heading', { name: 'الوصفات الطبية', exact: true })).toBeVisible()
          }
          const row = page.locator('tbody tr').first()
          if ((await row.count()) > 0) {
            for (const name of ['توقيع', 'تصحيح'] as const) {
              const trigger = row.getByRole('button', { name, exact: true })
              if ((await trigger.count()) > 0) {
                await trigger.first().click()
                const dialog = page.getByRole('dialog')
                await expect(dialog).toBeVisible()
                await dialog.getByRole('button', { name: 'إلغاء', exact: true }).click()
                await expect(dialog).toBeHidden()
                break
              }
            }
          }
        }

        if (canAccess('labs', me)) {
          await gotoRoute(page, 'labs')
          const statusFilter = page
            .locator('select')
            .filter({ has: page.locator('option[value="ordered"]') })
            .first()
          if ((await statusFilter.count()) > 0) {
            await statusFilter.selectOption('ordered')
          }
          if (await clickIfPresent(page, 'button', 'تحديث')) {
            await expect(page.getByRole('heading', { name: 'طلبات التحاليل', exact: true })).toBeVisible()
          }
          const orderRow = page.locator('tbody tr').first()
          if ((await orderRow.count()) > 0) {
            for (const name of ['تحديث الحالة', 'تسجيل نتيجة'] as const) {
              const trigger = orderRow.getByRole('button', { name, exact: true })
              if ((await trigger.count()) > 0) {
                await trigger.first().click()
                const dialog = page.getByRole('dialog')
                await expect(dialog).toBeVisible()
                await dialog.getByRole('button', { name: 'إلغاء', exact: true }).click()
                await expect(dialog).toBeHidden()
              }
            }
          }
          const resultsSection = page.getByRole('region', { name: 'نتائج التحاليل' })
          if ((await resultsSection.count()) > 0) {
            const resultFilter = resultsSection.locator('select').first()
            if ((await resultFilter.count()) > 0) await resultFilter.selectOption('preliminary')
            if (await clickIfPresent(resultsSection, 'button', 'تحديث النتائج')) {
              await expect(resultsSection).toBeVisible()
            }
            const resultRow = resultsSection.locator('tbody tr').first()
            if ((await resultRow.count()) > 0) {
              for (const name of ['توثيق', 'تصحيح بنسخة جديدة'] as const) {
                const trigger = resultRow.getByRole('button', { name, exact: true })
                if ((await trigger.count()) > 0) {
                  await trigger.first().click()
                  const dialog = page.getByRole('dialog')
                  await expect(dialog).toBeVisible()
                  await dialog.getByRole('button', { name: 'إلغاء', exact: true }).click()
                  await expect(dialog).toBeHidden()
                }
              }
            }
          }
        }

        if (canAccess('settings', me)) {
          await gotoRoute(page, 'settings')
          // Direct hash navigation can leave the deployed settings loader in a stale
          // state after several route changes; a fresh mount loads reliably.
          await page.reload()
          const sectionNav = page.getByRole('navigation', { name: 'تبويبات إعدادات العيادة' })
          await expect(sectionNav).toBeVisible()
          await expect(page.getByText('جارٍ تحميل البيانات من الخادم...')).toHaveCount(0, { timeout: 60_000 })
          for (const label of [
            'ملخص العيادة',
            'إعدادات ومواعيد العمل',
            'الفروع',
            'الأقسام',
            'الاستقبال والصلاحيات',
            'الأطباء والكوادر',
            'الأدوار والصلاحيات',
            'الفوترة والاشتراك',
            'سجل التغييرات',
          ]) {
            await sectionNav.getByRole('button', { name: new RegExp(label) }).click()
            await expect(page.getByText('جارٍ تحميل البيانات من الخادم...')).toHaveCount(0)
          }
          if (await clickIfPresent(page, 'button', 'تحديث البيانات')) {
            await expect(page.getByText('جارٍ تحميل البيانات من الخادم...')).toHaveCount(0)
          }
        }
      }

      expect(pageErrors, `Page errors for ${key}: ${pageErrors.join(' | ')}`).toEqual([])

      // Logout is the only state-changing action performed; it only ends this session.
      const logout = page.getByRole('button', { name: 'تسجيل الخروج', exact: true })
      if ((await logout.count()) > 0) {
        await logout.first().click()
        await expect(page).toHaveURL(/#\/login/, { timeout: 30_000 })
        await expect(page.locator('#identifier')).toBeVisible()
      }
    })
  }
})