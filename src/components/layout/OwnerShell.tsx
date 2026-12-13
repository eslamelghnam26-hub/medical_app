import type { ReactNode } from 'react'
import {
  Building2,
  ClipboardList,
  Layers3,
  LayoutDashboard,
  ReceiptText,
  Search,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'

export type OwnerSection = 'overview' | 'clinics' | 'subscriptions' | 'users' | 'payments' | 'audit'

const navigation: Array<{
  id: OwnerSection
  label: string
  icon: typeof LayoutDashboard
}> = [
  { id: 'overview', label: 'لوحة مالك المنصة', icon: LayoutDashboard },
  { id: 'clinics', label: 'إدارة العيادات', icon: Building2 },
  { id: 'subscriptions', label: 'الاشتراكات والباقات', icon: Layers3 },
  { id: 'users', label: 'حسابات المنصة والعيادات', icon: UsersRound },
  { id: 'payments', label: 'الفوترة والمدفوعات', icon: ReceiptText },
  { id: 'audit', label: 'سجل العمليات', icon: ClipboardList },
]

type OwnerShellProps = {
  section: OwnerSection
  navigate: (section: OwnerSection) => void
  onAction: (message: string) => void
  query: string
  onQueryChange: (value: string) => void
  /**
   * Sections the signed-in platform identity may open. The server remains the
   * authority; this only keeps the navigation honest for narrower roles such
   * as `platform_super_admin`, which must not show owner-only commercial
   * sections at all.
   */
  visibleSections?: readonly OwnerSection[]
  children: ReactNode
}

export function OwnerShell({
  section,
  navigate,
  onAction,
  query,
  onQueryChange,
  visibleSections,
  children,
}: OwnerShellProps) {
  const visibleNavigation = visibleSections
    ? navigation.filter((item) => visibleSections.includes(item.id))
    : navigation

  return (
    <main dir="rtl" lang="ar" className="min-h-screen overflow-x-hidden bg-slate-50 font-sans text-slate-900">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 bg-white/90 px-4 shadow-card backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="عيادتي برو"
                onClick={() => navigate('overview')}
                className="flex h-8 w-8 items-center justify-center rounded-card bg-brand-700 text-white hover:bg-brand-800 transition-colors"
              >
                <Building2 className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold leading-4 text-brand-800 ring-1 ring-brand-100">
                مدير المنصة
              </span>
            </div>

            <div className="relative w-full max-w-md min-w-0">
              <input
                type="search"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                aria-label="البحث عن عيادة أو اشتراك"
                placeholder="البحث عن عيادة أو اشتراك..."
                className="h-9 w-full min-w-0 rounded-control border border-line-strong bg-white py-2 ps-9 pe-3 text-right text-xs font-normal leading-4 text-slate-900 outline-none placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-700" aria-hidden="true" />
            </div>
          </header>

          <nav
            aria-label="أقسام مالك المنصة"
            className="sticky top-16 z-20 flex gap-2 overflow-x-auto border-b border-line bg-white px-4 py-2 lg:hidden"
          >
            {visibleNavigation.map((item) => (
              <NavButton
                key={item.id}
                {...item}
                active={section === item.id}
                compact
                onSelect={() => navigate(item.id)}
              />
            ))}
          </nav>

          <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 2xl:px-10">{children}</div>
        </div>

        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-slate-50 shadow-card lg:flex">
          <div className="flex items-center justify-between gap-2 px-4 pb-6 pt-4">
            <div className="text-right">
              <p className="text-base font-semibold leading-5 text-slate-900">عيادتي برو</p>
              <p className="text-xs font-semibold leading-4 text-slate-700">مالك المنصة</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-control bg-brand-800 text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </div>

          <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="القوائم والعمليات">
            <p className="px-2 text-right text-xs font-semibold leading-4 text-slate-600">
              القوائم والعمليات
            </p>
            {visibleNavigation.map((item) => (
              <NavButton
                key={item.id}
                {...item}
                active={section === item.id}
                onSelect={() => {
                  navigate(item.id)
                  onAction(item.label)
                }}
              />
            ))}
          </nav>

          <div className="px-4 pb-6 pt-3 text-right text-xs font-semibold leading-4 text-slate-600">
            صلاحيات كاملة على مستوى المنصة • جلسة مالك المنصة
          </div>
        </aside>
      </div>
    </main>
  )
}

function NavButton({
  label,
  icon: Icon,
  active,
  compact,
  onSelect,
}: {
  label: string
  icon: typeof LayoutDashboard
  active: boolean
  compact?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onSelect}
      className={`inline-flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-control text-right text-xs leading-5 transition-colors ${
        compact ? 'shrink-0 px-3 py-2' : 'w-full px-3 py-2'
      } ${
        active
          ? 'bg-brand-800 font-semibold text-white shadow-sm'
          : 'font-medium text-slate-700 hover:bg-white hover:text-slate-900'
      }`}
    >
      <span>{label}</span>
      <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-slate-700'}`} aria-hidden="true" />
    </button>
  )
}
