import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Search,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react'
import type { AppRoute, Navigate } from '../../appRoutes'

export type Announce = (message: string) => void

export type ClinicChromeDetails = {
  clinicName?: string | null
  branchLabel?: string | null
  branchCode?: string | null
  todayLabel?: string | null
  userFullName?: string | null
  userRole?: string | null
  onSwitchClinic?: () => void
}

const pillClass =
  'hidden items-center gap-1 whitespace-nowrap rounded-control bg-slate-50 px-3 py-1.5 text-xs font-semibold leading-4 text-slate-700 sm:inline-flex'

export function DashboardTopNav({
  onAction,
  breadcrumb = 'لوحة الطبيب والمواعيد',
  onNavigate,
  searchValue,
  onSearchChange,
  todayLabel,
  userFullName,
}: {
  onAction: Announce
  breadcrumb?: string
  onNavigate?: Navigate
  searchValue?: string
  onSearchChange?: (value: string) => void
  todayLabel?: string | null
  userFullName?: string | null
}) {
  const goTo = (route: AppRoute, fallbackMessage: string) => {
    if (onNavigate) {
      onNavigate(route)
    } else {
      onAction(fallbackMessage)
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 overflow-hidden bg-white/90 px-3 shadow-card backdrop-blur-xl sm:gap-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          aria-label="الصفحة الرئيسية"
          onClick={() => goTo('dashboard', 'لوحة الطبيب والمواعيد')}
          className="flex h-9 w-9 items-center justify-center rounded-control bg-brand-800 text-white transition-colors hover:bg-brand-900"
        >
          <Users className="h-3 w-3" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (onNavigate) {
              onNavigate('patients', { new: '1' })
            } else {
              onAction('إدارة المرضى والمواعيد')
            }
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-control bg-brand-700 px-3 text-xs font-semibold leading-4 text-white shadow-sm transition-colors hover:bg-brand-800"
        >
          مريض جديد
          <UserPlus className="h-3 w-3" aria-hidden="true" />
        </button>

        {todayLabel ? (
          <div className={pillClass}>
            <CalendarDays className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>{todayLabel}</span>
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-control border border-line bg-slate-50 px-3 py-1.5 transition-colors focus-within:border-brand-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-100 sm:flex-none">
          {onSearchChange ? (
            <input
              type="search"
              value={searchValue ?? ''}
              onChange={(event) => onSearchChange(event.target.value)}
              aria-label="بحث برقم الملف، الاسم، أو الهاتف"
              placeholder="بحث برقم الملف، الاسم، أو الهاتف..."
              className="w-full min-w-0 bg-transparent text-right text-xs font-normal leading-4 text-slate-900 outline-none placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:w-56"
            />
          ) : (
            <div className="hidden w-56 overflow-hidden pt-px md:block">
              <p className="truncate text-right text-xs font-normal leading-4 text-slate-600">
                بحث برقم الملف، الاسم، أو الهاتف...
              </p>
            </div>
          )}
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-700" aria-hidden="true" />
        </div>

        <div className="hidden items-center gap-1 lg:flex">
          <span className="text-xs font-semibold leading-4 text-slate-900">{breadcrumb}</span>
          <span className="text-xs font-semibold leading-4 text-slate-700">/</span>
          <ChevronLeft className="h-3.5 w-4 text-slate-700" aria-hidden="true" />
        </div>
        {userFullName ? <span className="hidden whitespace-nowrap text-xs font-semibold text-slate-700 lg:inline">{userFullName}</span> : null}
      </div>
    </header>
  )
}

const sidebarNav = [
  { label: 'لوحة الطبيب والمواعيد', icon: LayoutDashboard },
  { label: 'سجل المرضى والملفات', icon: Users },
  { label: 'الروشتات والأدوية', icon: FileText },
  { label: 'المختبر والفحوصات', icon: FlaskConical },
  { label: 'إعدادات العيادة', icon: Settings },
]

type DoctorSidebarProps = ClinicChromeDetails & {
  onAction: Announce
  activeLabel?: string
  onSelectItem?: (label: string) => void
}

export function DoctorSidebar({
  onAction,
  activeLabel = 'لوحة الطبيب والمواعيد',
  onSelectItem,
  clinicName,
  branchLabel,
  branchCode,
  userFullName,
  userRole,
  onSwitchClinic,
}: DoctorSidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col justify-between bg-white shadow-card xl:h-screen xl:w-64 xl:sticky xl:top-0">
      <div>
        <div className="flex flex-col gap-3 border-b border-line bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-right">
              <p className="text-base font-semibold leading-5 text-slate-900">عيادتي برو</p>
              <p className="text-xs font-semibold leading-4 text-slate-700">إدارة المراكز والعيادات</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-control bg-brand-800 text-white">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </div>

          {clinicName || branchLabel ? (
            onSwitchClinic ? (
              <button
                type="button"
                onClick={onSwitchClinic}
                className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2 text-right transition-colors hover:border-brand-300 hover:bg-brand-50"
              >
                <ChevronRight className="h-3.5 w-1.5 text-slate-700" aria-hidden="true" />
                <span className="flex flex-col items-end pe-1">
                  {clinicName ? <span className="text-xs font-semibold leading-4 text-slate-900">{clinicName}</span> : null}
                  {branchLabel ? <span className="text-xs font-semibold leading-4 text-emerald-700">{branchLabel}</span> : null}
                </span>
              </button>
            ) : (
              <div className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2 text-right">
                <span className="flex flex-col items-end pe-1">
                  {clinicName ? <span className="text-xs font-semibold leading-4 text-slate-900">{clinicName}</span> : null}
                  {branchLabel ? <span className="text-xs font-semibold leading-4 text-emerald-700">{branchLabel}</span> : null}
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
            {sidebarNav.map(({ label, icon: Icon }) => {
              const isActive = label === activeLabel
              const isRecordActive = isActive && label === 'سجل المرضى والملفات'

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    onSelectItem?.(label)
                    onAction(label)
                  }}
                  className={`relative flex items-center justify-between rounded-control px-3 py-2 text-right text-xs font-medium leading-4 hover:bg-slate-50 ${
                    isRecordActive
                      ? 'bg-brand-800 text-white shadow-sm'
                      : isActive
                        ? 'bg-brand-50 text-brand-900'
                        : 'text-slate-700'
                  }`}
                >
                  <span>{label}</span>
                  <Icon className={`h-4 w-4 ${isRecordActive ? 'text-white' : 'text-slate-700'}`} aria-hidden="true" />
                  {isActive && !isRecordActive ? (
                    <span className="absolute left-2 h-2 w-2 rounded-full bg-brand-500" />
                  ) : null}
                </button>
              )
            })}
          </div>
        </nav>
      </div>

      <div className="flex flex-col gap-2 border-t border-line bg-slate-50 p-3">
        {branchCode ? (
          <div className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2">
            <span className="font-mono text-xs font-bold leading-4 text-slate-900">{branchCode}</span>
            <span className="text-xs font-semibold leading-4 text-slate-600">معرف الفرع:</span>
          </div>
        ) : null}

        {userFullName || userRole ? (
          <div className="flex items-center justify-between rounded-control bg-white px-2 py-2">
            <Users className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <div className="text-right">
                {userFullName ? <p className="text-xs font-medium leading-4 text-slate-900">{userFullName}</p> : null}
                {userRole ? <p className="text-xs font-semibold leading-4 text-slate-700">{userRole}</p> : null}
              </div>
              <div className="relative flex h-8 w-8 items-center justify-center rounded-control bg-brand-800 text-white">
                <Users className="h-3 w-3" aria-hidden="true" />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  )
}
