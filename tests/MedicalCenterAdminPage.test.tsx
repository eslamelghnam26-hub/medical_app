import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../src/auth/types'
import type { MedicalCenter } from '../src/lib/centerApi'
import { centerApi } from '../src/lib/centerApi'
import { platformApi } from '../src/lib/platformApi'
import { MedicalCenterAdminPage } from '../src/pages/MedicalCenterAdminPage'

const state = vi.hoisted(() => ({ me: null as Me | null, logout: vi.fn() }))

vi.mock('../src/auth/useAuth', () => ({
  useAuth: () => ({ me: state.me, logout: state.logout }),
}))

vi.mock('../src/lib/centerApi', () => ({
  centerApi: {
    get: vi.fn(),
    initialize: vi.fn(),
    createClinic: vi.fn(),
    updateClinic: vi.fn(),
    provisionIndividual: vi.fn(),
  },
}))

vi.mock('../src/lib/platformApi', () => ({
  platformApi: {
    listTenants: vi.fn(),
    audit: vi.fn(),
  },
}))

const allPermissions = [
  'platform.tenants.view',
  'platform.tenants.manage',
  'platform.users.view',
  'platform.users.manage',
  'platform.audit.view',
]

function meWith(permissions: string[]): Me {
  return {
    scope: 'platform',
    user: { id: 'owner-1', fullName: 'مالك المنصة' },
    memberships: [],
    activeTenantId: null,
    mfa: { enabled: true, verifiedInSession: true, enrollmentRequired: false },
    permissions: { platformPermissions: permissions, tenantPermissions: [] },
  }
}

const center: MedicalCenter = {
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
  individuals: [
    {
      membershipId: 'membership-doctor',
      userId: 'user-doctor',
      fullName: 'د. سارة',
      email: 'doctor@example.test',
      role: 'doctor',
      status: 'active',
      doctorId: 'doctor-1',
      licenseNumber: 'EG-1234',
      branchId: 'branch-main',
      branchName: 'الفرع الرئيسي',
      clinicIds: ['clinic-cardiology', 'clinic-dental'],
      clinicNames: ['عيادة القلب', 'عيادة الأسنان'],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      membershipId: 'membership-reception',
      userId: 'user-reception',
      fullName: 'موظف الاستقبال',
      email: 'reception@example.test',
      role: 'receptionist',
      status: 'active',
      doctorId: null,
      licenseNumber: null,
      branchId: null,
      branchName: null,
      clinicIds: [],
      clinicNames: [],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
}

function renderPage(section?: string) {
  return render(<MedicalCenterAdminPage navigate={vi.fn()} section={section} />)
}

describe('MedicalCenterAdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.me = meWith(allPermissions)
    state.logout.mockResolvedValue(undefined)
    vi.mocked(centerApi.get).mockResolvedValue(center)
    vi.mocked(platformApi.listTenants).mockResolvedValue({ items: [], total: 0 })
    vi.mocked(platformApi.audit).mockResolvedValue({ items: [], total: 0 })
  })

  it('shows one Egyptian center with no tenant switching and a logout button', async () => {
    renderPage()

    expect(await screen.findByText('مركز النور الطبي')).toBeTruthy()
    expect(screen.getByText('EG')).toBeTruthy()
    expect(screen.getByText('EGP (ج.م)')).toBeTruthy()
    expect(screen.getByText('Africa/Cairo')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy()
    expect(screen.queryByText(/مالك المنصة/)).toBeNull()
    expect(screen.queryByText(/الاشتراكات والباقات/)).toBeNull()
  })

  it('registers a clinic with an optional branch location', async () => {
    vi.mocked(centerApi.createClinic).mockResolvedValue(center.clinics[1])
    renderPage('clinics')

    await screen.findByRole('heading', { name: 'العيادات والتخصصات' })
    fireEvent.change(screen.getByLabelText(/اسم العيادة أو التخصص/), { target: { value: 'عيادة الباطنة' } })
    fireEvent.change(screen.getByLabelText(/وصف مختصر/), { target: { value: 'أمراض باطنية' } })
    fireEvent.change(screen.getByLabelText(/سبب التسجيل/), { target: { value: 'توسيع المركز' } })
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل العيادة' }))

    await waitFor(() => {
      expect(centerApi.createClinic).toHaveBeenCalledWith({
        name: 'عيادة الباطنة',
        description: 'أمراض باطنية',
        branchId: undefined,
        reason: 'توسيع المركز',
      })
    })
  })

  it('registers a multi-clinic doctor and shows the activation token once', async () => {
    vi.mocked(centerApi.provisionIndividual).mockResolvedValue({
      individual: center.individuals[0],
      activationToken: 'synthetic-token',
      expiresAt: '2026-12-19T00:00:00.000Z',
    })
    renderPage('users')

    await screen.findByRole('heading', { name: 'تسجيل الأفراد' })
    fireEvent.change(screen.getByLabelText(/الاسم بالكامل/), { target: { value: 'د. منى' } })
    fireEvent.change(screen.getByLabelText(/البريد الإلكتروني/), { target: { value: 'mona@example.test' } })
    fireEvent.change(screen.getByLabelText(/رقم الترخيص/), { target: { value: 'EG-5678' } })
    const clinicCheckboxes = screen.getAllByRole('checkbox')
    fireEvent.click(clinicCheckboxes[0])
    fireEvent.click(clinicCheckboxes[1])
    fireEvent.change(screen.getByLabelText(/سبب التسجيل/), { target: { value: 'دكتور جديد' } })
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الفرد' }))

    await waitFor(() => {
      expect(centerApi.provisionIndividual).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'doctor',
          clinicIds: ['clinic-cardiology', 'clinic-dental'],
          licenseNumber: 'EG-5678',
        }),
      )
    })
    expect(await screen.findByText('synthetic-token')).toBeTruthy()
    expect(screen.getByText(/كود التفعيل اتعرض مرة واحدة بس/)).toBeTruthy()
  })

  it('treats reception and accounting as center-wide roles', async () => {
    renderPage('users')
    await screen.findByRole('heading', { name: 'تسجيل الأفراد' })

    const reception = screen.getByRole('radio', { name: /موظف استقبال/ })
    fireEvent.click(reception)
    expect(screen.getByText(/الحساب ده هيشتغل على مستوى المركز كله/)).toBeTruthy()
    expect(screen.queryByText(/العيادات اللي الدكتور هيشتغل فيها/)).toBeNull()
    expect(screen.queryByLabelText(/رقم الترخيص/)).toBeNull()

    const accounting = screen.getByRole('radio', { name: /موظف حسابات/ })
    fireEvent.click(accounting)
    expect(screen.getByText(/فوترة المركز كله/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('calls logout from the shell', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'تسجيل الخروج' }))
    await waitFor(() => expect(state.logout).toHaveBeenCalled())
  })

  it('offers center setup when the center is not initialized yet', async () => {
    vi.mocked(centerApi.get).mockRejectedValue(new Error('المركز الطبي لسه مش متعدّ.'))
    vi.mocked(platformApi.listTenants).mockResolvedValue({
      items: [
        {
          id: 'tenant-main',
          name: 'العيادة الأساسية',
        },
      ],
      total: 1,
    } as never)

    renderPage()
    expect(await screen.findByRole('heading', { name: 'إعداد المركز الطبي' })).toBeTruthy()
    const form = screen.getByRole('button', { name: 'إعداد المركز' }).closest('form')
    expect(form).toBeTruthy()
    const select = within(form as HTMLFormElement).getByRole('combobox')
    await waitFor(() => expect(within(select).getByText('العيادة الأساسية')).toBeTruthy())
  })
})
