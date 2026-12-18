import { useState } from 'react'
import { Building2, LogOut, MapPin } from 'lucide-react'
import type { Navigate } from '../appRoutes'
import { useAuth } from '../auth/useAuth'
import { buttonClass } from '../components/ui/tokens'

export function ClinicSelectorPage({ navigate }: { navigate: Navigate }) {
  const { me, selectTenant, logout } = useAuth()
  const [pendingTenantId, setPendingTenantId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function choose(tenantId: string) {
    setPendingTenantId(tenantId)
    setError(null)
    try {
      const result = await selectTenant(tenantId)
      navigate(result.landing)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تعذر اختيار العيادة.')
    } finally {
      setPendingTenantId(null)
    }
  }

  return (
    <main dir="rtl" lang="ar-EG" className="min-h-screen bg-slate-50 px-4 py-10 font-sans text-ink">
      <section className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <header className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700" aria-hidden="true">
            <Building2 className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-bold leading-8 text-ink">اختر العيادة التي ستعمل فيها</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            حسابك مرتبط بعدة عيادات. يتم تحميل الصلاحيات من العيادة المحددة فقط، ولا تُنقل بيانات بين العيادات.
          </p>
        </header>

        {error ? (
          <p role="alert" className="rounded-control border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        <div className="grid gap-3">
          {(me?.memberships ?? []).map((membership) => (
            <button
              key={membership.tenantId}
              type="button"
              disabled={pendingTenantId !== null}
              onClick={() => void choose(membership.tenantId)}
              className="flex items-center justify-between gap-4 rounded-card border border-line bg-white p-4 text-right shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40 disabled:cursor-wait disabled:opacity-60"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-slate-100 text-slate-600" aria-hidden="true">
                  <Building2 className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">
                    {membership.tenantName ?? `عيادة ${membership.tenantId.slice(0, 8)}`}
                  </span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {membership.roleName}
                  </span>
                </span>
              </span>
              <span className={buttonClass('primary', 'sm')}>
                {pendingTenantId === membership.tenantId ? 'جارٍ التحميل...' : 'دخول'}
              </span>
            </button>
          ))}
        </div>

        <button type="button" onClick={() => void logout()} className={buttonClass('secondary', 'md')}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          تسجيل الخروج
        </button>
      </section>
    </main>
  )
}
