import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Copy,
  Loader2,
  Plus,
  Stethoscope,
  UserRound,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import { OwnerShell, type OwnerSection } from '../components/layout/OwnerShell'
import { useAuth } from '../auth/useAuth'
import { hasPlatformPermission } from '../auth/access'
import type { Navigate } from '../appRoutes'
import { usePlatformResource } from '../hooks/usePlatformResource'
import { ApiError } from '../lib/authApi'
import {
  centerApi,
  type CenterClinic,
  type CenterIndividual,
  type CenterIndividualRole,
  type CreateCenterClinicInput,
  type ProvisionCenterIndividualInput,
} from '../lib/centerApi'
import { platformApi } from '../lib/platformApi'
import { currencyLabel } from '../lib/money'

const inputClass =
  'h-9 w-full rounded-control border border-line-strong bg-white px-3 text-right text-xs leading-4 text-slate-900 outline-none transition-colors placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
const primaryButtonClass =
  'inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-control bg-brand-700 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60'
const secondaryButtonClass =
  'inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-control border border-line-strong bg-white px-3 text-xs font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
const cardClass = 'rounded-panel border border-line bg-white p-5 shadow-card'

const roleLabels: Record<CenterIndividualRole, string> = {
  doctor: 'دكتور',
  receptionist: 'موظف استقبال',
  accountant: 'موظف حسابات',
}

const roleDescriptions: Record<CenterIndividualRole, string> = {
  doctor: 'يشتغل داخل العيادات المختارة بس.',
  receptionist: 'بيشتغل على كل عيادات المركز.',
  accountant: 'بيشتغل على فوترة المركز كله.',
}

function sectionFromParam(value?: string): OwnerSection {
  return value === 'clinics' || value === 'users' || value === 'audit' ? value : 'overview'
}

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message
  if (cause instanceof Error) return cause.message
  return 'تعذر إتمام العملية. حاول تاني.'
}

function SectionTitle({
  title,
  subtitle,
  icon: Icon,
}: {
  title: string
  subtitle: string
  icon: typeof Building2
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-brand-50 text-brand-700">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-xl font-bold leading-8 text-slate-900">{title}</h1>
        <p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
      </div>
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-control border border-dashed border-line-strong bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">{children}</p>
}

export function MedicalCenterAdminPage({
  navigate,
  section: requestedSection,
}: {
  navigate: Navigate
  section?: string
}) {
  const { me } = useAuth()
  const section = sectionFromParam(requestedSection)
  const [query, setQuery] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activationToken, setActivationToken] = useState('')
  const [centerSetup, setCenterSetup] = useState({ tenantId: '', displayName: 'مركز عيادتي الطبي', reason: '' })
  const [clinicForm, setClinicForm] = useState<CreateCenterClinicInput>({
    name: '',
    description: '',
    branchId: '',
    reason: '',
  })
  const [individualForm, setIndividualForm] = useState<ProvisionCenterIndividualInput>({
    fullName: '',
    email: '',
    role: 'doctor',
    branchId: '',
    jobTitle: '',
    licenseNumber: '',
    clinicIds: [],
    reason: '',
  })

  const canManageClinics = hasPlatformPermission(me, 'platform.tenants.manage')
  const canManageIndividuals = hasPlatformPermission(me, 'platform.users.manage')
  const centerResource = usePlatformResource(() => centerApi.get(), 'medical-center')
  const center = centerResource.state.data
  const tenantsResource = usePlatformResource(
    () => platformApi.listTenants({ page: 1, pageSize: 100 }),
    'center-setup-tenants',
    centerResource.state.status === 'error' && canManageClinics,
  )
  const canViewAudit = hasPlatformPermission(me, 'platform.audit.view')
  const auditResource = usePlatformResource(
    () => platformApi.audit({ page: 1, pageSize: 20, search: query || undefined }),
    `center-audit:${query}`,
    section === 'audit' && canViewAudit,
  )

  const visibleSections = useMemo<OwnerSection[]>(() => {
    const result: OwnerSection[] = ['overview']
    if (hasPlatformPermission(me, 'platform.tenants.view')) result.push('clinics')
    if (hasPlatformPermission(me, 'platform.users.view')) result.push('users')
    if (canViewAudit) result.push('audit')
    return result
  }, [canViewAudit, me])

  const filteredClinics = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ar')
    if (!center || !needle) return center?.clinics ?? []
    return center.clinics.filter((clinic) =>
      `${clinic.name} ${clinic.description ?? ''} ${clinic.branchName ?? ''}`
        .toLocaleLowerCase('ar')
        .includes(needle),
    )
  }, [center, query])

  const filteredIndividuals = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ar')
    if (!center || !needle) return center?.individuals ?? []
    return center.individuals.filter((individual) =>
      `${individual.fullName} ${individual.email ?? ''} ${roleLabels[individual.role]} ${individual.clinicNames.join(' ')}`
        .toLocaleLowerCase('ar')
        .includes(needle),
    )
  }, [center, query])

  const goTo = (nextSection: OwnerSection) => {
    navigate('owner', { section: nextSection })
    setAnnouncement('')
  }

  const submitCenterSetup = async (event: FormEvent) => {
    event.preventDefault()
    if (!canManageClinics) return
    setSubmitting(true)
    setSubmitError('')
    try {
      await centerApi.initialize({
        tenantId: centerSetup.tenantId,
        displayName: centerSetup.displayName.trim(),
        reason: centerSetup.reason.trim(),
      })
      setAnnouncement('تم إعداد المركز الطبي.')
      centerResource.reload()
    } catch (cause) {
      setSubmitError(errorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  const submitClinic = async (event: FormEvent) => {
    event.preventDefault()
    if (!canManageClinics) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const created = await centerApi.createClinic({
        name: clinicForm.name.trim(),
        description: clinicForm.description?.trim() || undefined,
        branchId: clinicForm.branchId || undefined,
        reason: clinicForm.reason.trim(),
      })
      setClinicForm({ name: '', description: '', branchId: '', reason: '' })
      setAnnouncement(`تم تسجيل عيادة ${created.name}.`)
      centerResource.reload()
    } catch (cause) {
      setSubmitError(errorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  const submitIndividual = async (event: FormEvent) => {
    event.preventDefault()
    if (!canManageIndividuals) return
    if (individualForm.role === 'doctor' && (individualForm.clinicIds?.length ?? 0) === 0) {
      setSubmitError('اختار عيادة واحدة على الأقل للدكتور.')
      return
    }
    setSubmitting(true)
    setSubmitError('')
    setActivationToken('')
    try {
      const result = await centerApi.provisionIndividual({
        fullName: individualForm.fullName.trim(),
        email: individualForm.email.trim(),
        role: individualForm.role,
        branchId: individualForm.branchId || undefined,
        jobTitle: individualForm.jobTitle?.trim() || undefined,
        licenseNumber:
          individualForm.role === 'doctor' ? individualForm.licenseNumber?.trim() || undefined : undefined,
        clinicIds: individualForm.role === 'doctor' ? individualForm.clinicIds : undefined,
        reason: individualForm.reason.trim(),
      })
      setIndividualForm({
        fullName: '',
        email: '',
        role: 'doctor',
        branchId: '',
        jobTitle: '',
        licenseNumber: '',
        clinicIds: [],
        reason: '',
      })
      setActivationToken(result.activationToken)
      setAnnouncement(`تم تسجيل ${roleLabels[result.individual.role]} بنجاح.`)
      centerResource.reload()
    } catch (cause) {
      setSubmitError(errorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  const copyToken = async () => {
    if (!activationToken) return
    try {
      await navigator.clipboard.writeText(activationToken)
      setAnnouncement('تم نسخ كود التفعيل. هيتعرض مرة واحدة بس.')
    } catch {
      setAnnouncement('الكود موجود في الشاشة، ومينفعش يننسخ تلقائياً.')
    }
  }

  const renderSetup = () => (
    <section>
      <SectionTitle
        title="إعداد المركز الطبي"
        subtitle="المركز الطبي لسه مش متعدّ. اختر العيادة الأساسية واضبط بيانات مصر قبل تسجيل العيادات والأفراد."
        icon={Building2}
      />
      {canManageClinics ? (
        <form className={`${cardClass} grid gap-3 md:grid-cols-2`} onSubmit={submitCenterSetup}>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
            العيادة الأساسية
            <select
              className={inputClass}
              value={centerSetup.tenantId}
              onChange={(event) => setCenterSetup({ ...centerSetup, tenantId: event.target.value })}
              required
            >
              <option value="">اختر العيادة الأساسية</option>
              {(tenantsResource.state.data?.items ?? []).map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
          </label>
          <LabeledInput
            id="center-setup-name"
            label="اسم المركز"
            value={centerSetup.displayName}
            onChange={(value) => setCenterSetup({ ...centerSetup, displayName: value })}
            required
          />
          <LabeledInput
            id="center-setup-reason"
            label="سبب الإعداد"
            value={centerSetup.reason}
            onChange={(value) => setCenterSetup({ ...centerSetup, reason: value })}
            required
          />
          <div className="flex items-end">
            <button type="submit" className={primaryButtonClass} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              إعداد المركز
            </button>
          </div>
        </form>
      ) : (
        <Empty>لا تملك صلاحية إعداد المركز الطبي.</Empty>
      )}
      <p className="mt-4 text-xs leading-6 text-slate-600">
        الإعدادات الافتراضية: مصر، توقيت القاهرة، والعملة المصرية ج.م.
      </p>
    </section>
  )

  const renderOverview = () => (
    <section>
      <SectionTitle
        title="لوحة إدارة المركز"
        subtitle="كل العيادات والدكاترة والموظفين في مكان واحد."
        icon={Building2}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="العيادات"
          value={center?.clinics.length ?? 0}
          hint="كل العيادات والتخصصات"
          icon={Building2}
          onClick={() => goTo('clinics')}
        />
        <MetricCard
          title="الدكاترة"
          value={center?.individuals.filter((item) => item.role === 'doctor').length ?? 0}
          hint="مرتبطون بالعيادات"
          icon={Stethoscope}
          onClick={() => goTo('users')}
        />
        <MetricCard
          title="موظفو الاستقبال"
          value={center?.individuals.filter((item) => item.role === 'receptionist').length ?? 0}
          hint="على مستوى المركز كله"
          icon={UserRound}
          onClick={() => goTo('users')}
        />
        <MetricCard
          title="موظفو الحسابات"
          value={center?.individuals.filter((item) => item.role === 'accountant').length ?? 0}
          hint="فوترة وتقارير المركز"
          icon={WalletCards}
          onClick={() => goTo('users')}
        />
      </div>
      <div className={`${cardClass} mt-5`}>
        <h2 className="text-sm font-bold text-slate-900">بيانات المركز</h2>
        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <CenterDatum label="اسم المركز" value={center?.displayName ?? '—'} />
          <CenterDatum label="الدولة" value={center?.countryCode ?? '—'} />
          <CenterDatum
            label="العملة"
            value={center ? `${center.currencyCode} (${currencyLabel(center.currencyCode)})` : '—'}
          />
          <CenterDatum label="التوقيت" value={center?.timezone ?? '—'} />
        </dl>
      </div>
    </section>
  )

  const renderClinics = () => (
    <section>
      <SectionTitle
        title="العيادات والتخصصات"
        subtitle="سجّل عيادات المركز زي القلب والأسنان والباطنة والجراحة."
        icon={Building2}
      />
      {canManageClinics ? (
        <form className={`${cardClass} mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4`} onSubmit={submitClinic}>
          <LabeledInput
            id="center-clinic-name"
            label="اسم العيادة أو التخصص"
            value={clinicForm.name}
            onChange={(value) => setClinicForm({ ...clinicForm, name: value })}
            required
          />
          <LabeledInput
            id="center-clinic-description"
            label="وصف مختصر"
            value={clinicForm.description ?? ''}
            onChange={(value) => setClinicForm({ ...clinicForm, description: value })}
          />
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
            الفرع أو الموقع
            <select
              className={inputClass}
              value={clinicForm.branchId}
              onChange={(event) => setClinicForm({ ...clinicForm, branchId: event.target.value })}
            >
              <option value="">المركز كله</option>
              {(center?.branches ?? []).map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <LabeledInput
            id="center-clinic-reason"
            label="سبب التسجيل"
            value={clinicForm.reason}
            onChange={(value) => setClinicForm({ ...clinicForm, reason: value })}
            required
          />
          <div className="md:col-span-2 xl:col-span-4">
            <button type="submit" className={primaryButtonClass} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              تسجيل العيادة
            </button>
          </div>
        </form>
      ) : null}
      {filteredClinics.length === 0 ? (
        <Empty>مفيش عيادات مسجلة لحد دلوقتي.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-line bg-white shadow-card">
          <table className="w-full min-w-[640px] text-right text-xs">
            <thead className="border-b border-line bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">العيادة</th>
                <th className="px-4 py-3">الوصف</th>
                <th className="px-4 py-3">الفرع</th>
                <th className="px-4 py-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredClinics.map((clinic) => (
                <ClinicRow key={clinic.id} clinic={clinic} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )

  const renderIndividuals = () => (
    <section>
      <SectionTitle
        title="تسجيل الأفراد"
        subtitle="الأدمن يسجل الدكاترة وموظفي الاستقبال والحسابات."
        icon={UsersRound}
      />
      {canManageIndividuals ? (
        <form className={`${cardClass} mb-5`} onSubmit={submitIndividual}>
          <fieldset>
            <legend className="text-sm font-bold text-slate-900">نوع الحساب</legend>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {(Object.keys(roleLabels) as CenterIndividualRole[]).map((role) => (
                <label
                  key={role}
                  className={`cursor-pointer rounded-control border p-3 transition-colors ${
                    individualForm.role === role
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-line-strong bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <input
                      type="radio"
                      name="center-individual-role"
                      value={role}
                      checked={individualForm.role === role}
                      onChange={() => setIndividualForm({ ...individualForm, role, clinicIds: [] })}
                    />
                    {roleLabels[role]}
                  </span>
                  <span className="mt-2 block text-xs leading-5 text-slate-600">{roleDescriptions[role]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <LabeledInput
              id="center-individual-name"
              label="الاسم بالكامل"
              value={individualForm.fullName}
              onChange={(value) => setIndividualForm({ ...individualForm, fullName: value })}
              required
            />
            <LabeledInput
              id="center-individual-email"
              label="البريد الإلكتروني"
              type="email"
              value={individualForm.email}
              onChange={(value) => setIndividualForm({ ...individualForm, email: value })}
              required
            />
            {individualForm.role === 'doctor' ? (
              <LabeledInput
                id="center-doctor-license"
                label="رقم الترخيص"
                value={individualForm.licenseNumber ?? ''}
                onChange={(value) => setIndividualForm({ ...individualForm, licenseNumber: value })}
              />
            ) : null}
            <LabeledInput
              id="center-individual-title"
              label="المسمى الوظيفي"
              value={individualForm.jobTitle ?? ''}
              onChange={(value) => setIndividualForm({ ...individualForm, jobTitle: value })}
            />
            {individualForm.role === 'doctor' ? (
              <fieldset className="md:col-span-2 xl:col-span-4">
                <legend className="text-xs font-semibold text-slate-700">العيادات اللي الدكتور هيشتغل فيها</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(center?.clinics ?? [])
                    .filter((clinic) => clinic.status === 'active')
                    .map((clinic) => (
                      <label key={clinic.id} className="flex items-center gap-2 rounded-control border border-line-strong px-3 py-2 text-xs">
                        <input
                          type="checkbox"
                          checked={individualForm.clinicIds?.includes(clinic.id) ?? false}
                          onChange={(event) => {
                            const current = individualForm.clinicIds ?? []
                            setIndividualForm({
                              ...individualForm,
                              clinicIds: event.target.checked
                                ? [...current, clinic.id]
                                : current.filter((id) => id !== clinic.id),
                            })
                          }}
                        />
                        {clinic.name}
                      </label>
                    ))}
                </div>
              </fieldset>
            ) : (
              <div className="md:col-span-2 xl:col-span-4 rounded-control bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800">
                الحساب ده هيشتغل على مستوى المركز كله، مش على عيادة واحدة.
              </div>
            )}
            <LabeledInput
              id="center-individual-reason"
              label="سبب التسجيل"
              value={individualForm.reason}
              onChange={(value) => setIndividualForm({ ...individualForm, reason: value })}
              required
            />
            <div className="flex items-end">
              <button type="submit" className={primaryButtonClass} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                تسجيل الفرد
              </button>
            </div>
          </div>
        </form>
      ) : null}
      {activationToken ? (
        <div className="mb-5 rounded-control border border-emerald-200 bg-emerald-50 p-4" role="status">
          <p className="text-xs font-bold text-emerald-900">كود التفعيل اتعرض مرة واحدة بس.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-control border border-emerald-200 bg-white px-3 py-2 text-xs" dir="ltr">
              {activationToken}
            </code>
            <button type="button" className={secondaryButtonClass} onClick={() => void copyToken()}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              نسخ الكود
            </button>
          </div>
        </div>
      ) : null}
      {filteredIndividuals.length === 0 ? (
        <Empty>مفيش أفراد مسجلين لحد دلوقتي.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-line bg-white shadow-card">
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="border-b border-line bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">الاسم</th>
                <th className="px-4 py-3">الدور</th>
                <th className="px-4 py-3">نطاق العمل</th>
                <th className="px-4 py-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredIndividuals.map((individual) => (
                <IndividualRow key={individual.membershipId} individual={individual} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )

  const renderAudit = () => (
    <section>
      <SectionTitle
        title="سجل عمليات المركز"
        subtitle="كل تسجيل أو تعديل بيتسجل هنا مع السبب والوقت."
        icon={ClipboardList}
      />
      {auditResource.state.status === 'loading' ? (
        <p className="text-xs text-slate-600">بنجيب السجل...</p>
      ) : auditResource.state.status === 'error' ? (
        <p role="alert" className="text-xs text-rose-700">{auditResource.state.error}</p>
      ) : auditResource.state.data?.items.length ? (
        <div className="overflow-x-auto rounded-panel border border-line bg-white shadow-card">
          <table className="w-full min-w-[720px] text-right text-xs">
            <thead className="border-b border-line bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">العملية</th>
                <th className="px-4 py-3">السبب</th>
                <th className="px-4 py-3">الوقت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {auditResource.state.data.items.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3 font-semibold text-slate-800">{entry.action}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.reason ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-500">{new Date(entry.createdAt).toLocaleString('ar-EG')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>مفيش عمليات مسجلة.</Empty>
      )}
    </section>
  )

  const content = centerResource.state.status === 'loading' ? (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      بنجيب بيانات المركز...
    </div>
  ) : centerResource.state.status === 'error' ? (
    <div className="flex flex-col gap-4">
      <div role="alert" className={`${cardClass} border-rose-200`}>
        <p className="text-sm font-semibold text-rose-700">{centerResource.state.error}</p>
        <button type="button" className={`${secondaryButtonClass} mt-3`} onClick={centerResource.reload}>
          حاول تاني
        </button>
      </div>
      {renderSetup()}
    </div>
  ) : section === 'clinics' ? (
    renderClinics()
  ) : section === 'users' ? (
    renderIndividuals()
  ) : section === 'audit' ? (
    renderAudit()
  ) : (
    renderOverview()
  )

  return (
    <OwnerShell
      section={section}
      navigate={(next) => goTo(next as OwnerSection)}
      onAction={setAnnouncement}
      query={query}
      onQueryChange={setQuery}
      visibleSections={visibleSections}
      variant="center"
    >
      {announcement ? (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-control border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {announcement}
        </div>
      ) : null}
      {submitError ? (
        <p role="alert" className="mb-4 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {submitError}
        </p>
      ) : null}
      {content}
    </OwnerShell>
  )
}

function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  onClick,
}: {
  title: string
  value: number
  hint: string
  icon: typeof Building2
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className={`${cardClass} text-right transition-colors hover:border-brand-200`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600">{title}</span>
        <Icon className="h-5 w-5 text-brand-700" aria-hidden="true" />
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </button>
  )
}

function CenterDatum({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-semibold text-slate-500">{label}</dt>
      <dd className="mt-1 font-bold text-slate-900">{value}</dd>
    </div>
  )
}

function LabeledInput({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required = false,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'email'
  required?: boolean
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
      {label}
      <input
        id={id}
        type={type}
        required={required}
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function ClinicRow({ clinic }: { clinic: CenterClinic }) {
  return (
    <tr>
      <td className="px-4 py-3 font-bold text-slate-900">{clinic.name}</td>
      <td className="px-4 py-3 text-slate-600">{clinic.description ?? '—'}</td>
      <td className="px-4 py-3 text-slate-600">{clinic.branchName ?? 'المركز كله'}</td>
      <td className="px-4 py-3">
        <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${clinic.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
          {clinic.status === 'active' ? 'شغالة' : 'مقفولة'}
        </span>
      </td>
    </tr>
  )
}

function IndividualRow({ individual }: { individual: CenterIndividual }) {
  const scope = individual.role === 'doctor' ? individual.clinicNames.join('، ') || 'لم يتم اختيار عيادة' : 'المركز كله'
  return (
    <tr>
      <td className="px-4 py-3">
        <p className="font-bold text-slate-900">{individual.fullName}</p>
        <p className="mt-1 text-[11px] text-slate-500">{individual.email ?? '—'}</p>
      </td>
      <td className="px-4 py-3 font-semibold text-slate-700">{roleLabels[individual.role]}</td>
      <td className="px-4 py-3 text-slate-600">{scope}</td>
      <td className="px-4 py-3">
        <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${individual.status === 'active' ? 'bg-emerald-100 text-emerald-800' : individual.status === 'invited' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>
          {individual.status === 'active' ? 'شغال' : individual.status === 'invited' ? 'مدعو' : 'موقوف'}
        </span>
      </td>
    </tr>
  )
}
