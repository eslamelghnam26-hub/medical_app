import { useState, type ReactNode } from 'react'
import {
  Building2,
  ChevronRight,
  ClipboardList,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  Settings,
  UserRound,
  Users,
} from 'lucide-react'
import type { AppRoute, Navigate } from '../../appRoutes'
import { canAccess } from '../../auth/access'
import { useAuth } from '../../auth/useAuth'
import { useClinicIdentity } from '../../hooks/useClinicIdentity'
import { DashboardTopNav, type Announce } from '../doctor/DashboardChrome'

const navigation: Array<{
  label: string
  route: AppRoute
  icon: typeof LayoutDashboard
}> = [
  { label: 'لوحة تحكم الاستقبال', route: 'reception', icon: LayoutDashboard },
  { label: 'إدارة المرضى والمواعيد', route: 'patients', icon: Users },
  { label: 'لوحة الطبيب والمواعيد', route: 'dashboard', icon: LayoutDashboard },
  { label: 'سجل المرضى والملفات', route: 'record', icon: ClipboardList },
  { label: 'الروشتات والأدوية', route: 'prescriptions', icon: FileText },
  { label: 'المختبر والفحوصات', route: 'labs', icon: FlaskConical },
  { label: 'الفوترة والتحصيل', route: 'billing', icon: ReceiptText },
  { label: 'إعدادات العيادة', route: 'settings', icon: Settings },
]

type NavigationVariant = 'full' | 'doctor'

const doctorRoutes: AppRoute[] = [
  'dashboard',
  'record',
  'prescriptions',
  'labs',
  'settings',
]

type AppShellProps = {
  active: AppRoute
  navigate: Navigate
  onAction: Announce
  breadcrumb?: string
  contentClassName?: string
  topSearchValue?: string
  onTopSearchChange?: (value: string) => void
  navVariant?: NavigationVariant
  clinicName?: string | null
  branchLabel?: string | null
  clinicCode?: string | null
  userFullName?: string | null
  userRole?: string | null
  onSwitchClinic?: () => void
  children: ReactNode
}

function NavButton({
  item,
  active,
  onSelect,
  compact = false,
}: {
  item: (typeof navigation)[number]
  active: boolean
  onSelect: () => void
  compact?: boolean
}) {
  const Icon = item.icon
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onSelect}
      className={`relative inline-flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-control text-right text-xs font-medium leading-4 transition-colors ${
        compact ? 'px-3 py-2' : 'w-full px-3 py-2'
      } ${
        active
          ? 'bg-brand-800 text-white shadow-sm'
          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      <span>{item.label}</span>
      <span className="inline-flex items-center gap-2">
        <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-slate-700'}`} aria-hidden="true" />
        {active ? (
          <span className="h-2 w-2 rounded-full bg-brand-300" aria-hidden="true" />
        ) : null}
      </span>
    </button>
  )
}

export function AppShell({
  active,
  navigate,
  onAction,
  breadcrumb,
  contentClassName = '',
  topSearchValue,
  onTopSearchChange,
  navVariant = 'full',
  clinicName,
  branchLabel,
  clinicCode,
  userFullName,
  userRole,
  onSwitchClinic,
  children,
}: AppShellProps) {
  const identity = useClinicIdentity()
  const { me, selectTenant, logout } = useAuth()
  const [switchingTenant, setSwitchingTenant] = useState(false)
  const name = clinicName ?? identity.clinicName
  const branch = branchLabel ?? identity.branchLabel
  const code = clinicCode ?? identity.branchCode
  const hasClinicIdentity = Boolean(name || branch)
  const visibleNavigation = (
    navVariant === 'doctor'
      ? navigation.filter((item) => doctorRoutes.includes(item.route))
      : navigation
  ).filter((item) => canAccess(item.route, me))

  async function switchClinic(tenantId: string) {
    if (!tenantId || tenantId === me?.activeTenantId) return
    setSwitchingTenant(true)
    try {
      const result = await selectTenant(tenantId)
      navigate(result.landing)
      onAction('تم تبديل العيادة')
    } catch (caught) {
      onAction(caught instanceof Error ? caught.message : 'تعذر تبديل العيادة')
    } finally {
      setSwitchingTenant(false)
    }
  }

  return (
    <main dir="rtl" lang="ar-EG" className="min-h-screen overflow-x-hidden bg-slate-50 font-sans text-slate-900">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between bg-white shadow-card lg:flex">
          <div>
            <div className="flex flex-col gap-3 border-b border-line bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-right">
                  <p className="text-base font-semibold leading-5 text-slate-900">عيادتي برو</p>
                  <p className="text-xs font-semibold leading-4 text-slate-700">
                    إدارة المراكز والعيادات
                  </p>
                </div>
                <div className="flex h-8 w-8 items-center justify-center rounded-control bg-brand-800 text-white">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>

              {(me?.memberships.length ?? 0) > 1 ? (
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>العيادة النشطة</span>
                  <select
                    aria-label="تبديل العيادة"
                    value={me?.activeTenantId ?? ''}
                    disabled={switchingTenant}
                    onChange={(event) => void switchClinic(event.target.value)}
                    className="h-9 w-full rounded-control border border-line-strong bg-white px-2 text-xs font-medium text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:cursor-wait disabled:opacity-60"
                  >
                    {(me?.memberships ?? []).map((membership) => (
                      <option key={membership.tenantId} value={membership.tenantId}>
                        {membership.tenantName ?? `عيادة ${membership.tenantId.slice(0, 8)}`} — {membership.roleName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {hasClinicIdentity ? (
                onSwitchClinic ? (
                  <button
                    type="button"
                    onClick={onSwitchClinic}
                    className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2 text-right transition-colors hover:border-brand-300 hover:bg-brand-50"
                  >
                    <ChevronRight className="h-3.5 w-1.5 text-slate-700" aria-hidden="true" />
                    <span className="flex flex-col items-end pe-1">
                      {name ? <span className="text-xs font-semibold leading-4 text-slate-900">{name}</span> : null}
                      {branch ? <span className="text-xs font-semibold leading-4 text-slate-700">{branch}</span> : null}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2 text-right">
                    <span className="flex flex-col items-end pe-1">
                      {name ? <span className="text-xs font-semibold leading-4 text-slate-900">{name}</span> : null}
                      {branch ? <span className="text-xs font-semibold leading-4 text-slate-700">{branch}</span> : null}
                    </span>
                  </div>
                )
              ) : null}
            </div>

            <nav className="flex flex-col gap-1 p-3" aria-label="القوائم والعمليات">
              <p className="px-2 text-right text-xs font-semibold leading-4 text-slate-600">
                القوائم والعمليات
              </p>
              <div className="flex flex-col gap-0.5">
                {visibleNavigation.map((item) => (
                  <NavButton
                    key={item.route}
                    item={item}
                    active={active === item.route}
                    onSelect={() => {
                      navigate(item.route)
                      onAction(item.label)
                    }}
                  />
                ))}
              </div>
            </nav>
          </div>

          <div className="flex flex-col gap-2 border-t border-line bg-slate-50 p-3">
            {code ? (
              <div className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2">
                <span className="font-mono text-xs font-bold leading-4 text-slate-900">{code}</span>
                <span className="text-xs font-semibold leading-4 text-slate-600">
                  معرف الفرع:
                </span>
              </div>
            ) : null}

            {userFullName || userRole ? (
              <div className="flex items-center justify-between rounded-control bg-white px-2 py-2">
                <ClipboardList className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    {userFullName ? <p className="text-xs font-medium leading-4 text-slate-900">{userFullName}</p> : null}
                    {userRole ? <p className="text-xs font-semibold leading-4 text-slate-700">{userRole}</p> : null}
                  </div>
                  <div className="relative flex h-8 w-8 items-center justify-center rounded-control bg-brand-800 text-white">
                    <UserRound className="h-3 w-3" aria-hidden="true" />
                    <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-brand-400 shadow-[0_0_0_2px_white]" />
                  </div>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => void logout()}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-control border border-line-strong bg-white text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <DashboardTopNav
            onAction={onAction}
            breadcrumb={breadcrumb}
            onNavigate={navigate}
            searchValue={topSearchValue}
            onSearchChange={onTopSearchChange}
            todayLabel={identity.todayLabel}
            userFullName={userFullName}
          />

          <nav
            className="sticky top-16 z-20 flex gap-2 overflow-x-auto border-b border-line bg-white px-3 py-2 shadow-card lg:hidden"
            aria-label="التنقل بين الصفحات"
          >
            {visibleNavigation.map((item) => (
              <NavButton
                key={item.route}
                compact
                item={item}
                active={active === item.route}
                onSelect={() => {
                  navigate(item.route)
                  onAction(item.label)
                }}
              />
            ))}
            <button
              type="button"
              onClick={() => void logout()}
              className="flex shrink-0 items-center gap-1 rounded-control border border-line px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>خروج</span>
            </button>
          </nav>

          <div className={`min-w-0 flex-1 overflow-x-hidden ${contentClassName}`}>{children}</div>
        </div>
      </div>
    </main>
  )
}
