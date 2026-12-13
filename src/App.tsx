import { lazy, Suspense, useEffect, useState } from 'react'
import { Loader2, ShieldAlert } from 'lucide-react'
import {
  hashForRoute,
  patientMrnFromHash,
  queryFromHash,
  routeFromHash,
  routeTitles,
  type AppRoute,
  type Navigate,
} from './appRoutes'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/useAuth'
import { canAccess, landingRoute } from './auth/access'
import type { Me } from './auth/types'
import { LoginPage } from './pages/LoginPage'
import { MfaEnrollmentScreen } from './components/MfaEnrollmentScreen'
import { buttonClass } from './components/ui/tokens'

// Route-level chunks: the login shell stays small and clinical/owner surfaces
// are fetched only after the server confirms the session and permission.
const ActivateAccountPage = lazy(() =>
  import('./pages/ActivateAccountPage').then((module) => ({ default: module.ActivateAccountPage })),
)
const BillingUnavailablePage = lazy(() =>
  import('./pages/BillingUnavailablePage').then((module) => ({ default: module.BillingUnavailablePage })),
)
const ClinicSelectorPage = lazy(() =>
  import('./pages/ClinicSelectorPage').then((module) => ({ default: module.ClinicSelectorPage })),
)
const ClinicSettingsPage = lazy(() =>
  import('./pages/ClinicSettingsPage').then((module) => ({ default: module.ClinicSettingsPage })),
)
const DoctorWorkspacePage = lazy(() =>
  import('./pages/DoctorWorkspacePage').then((module) => ({ default: module.DoctorWorkspacePage })),
)
const LabsPage = lazy(() => import('./pages/LabsPage').then((module) => ({ default: module.LabsPage })))
const PatientFilePage = lazy(() =>
  import('./pages/PatientFilePage').then((module) => ({ default: module.PatientFilePage })),
)
const PatientPortalPage = lazy(() =>
  import('./pages/PatientPortalPage').then((module) => ({ default: module.PatientPortalPage })),
)
const PatientsPage = lazy(() =>
  import('./pages/PatientsPage').then((module) => ({ default: module.PatientsPage })),
)
const PlatformOwnerDashboardPage = lazy(() =>
  import('./pages/PlatformOwnerDashboardPage').then((module) => ({
    default: module.PlatformOwnerDashboardPage,
  })),
)
const PrescriptionsPage = lazy(() =>
  import('./pages/PrescriptionsPage').then((module) => ({ default: module.PrescriptionsPage })),
)
const ReceptionWorkspacePage = lazy(() =>
  import('./pages/ReceptionWorkspacePage').then((module) => ({ default: module.ReceptionWorkspacePage })),
)

function LoadingScreen() {
  return (
    <main dir="rtl" lang="ar" className="flex min-h-screen items-center justify-center bg-slate-50 font-sans text-ink">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-card border border-line bg-white px-6 py-8 text-center shadow-raised">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600 motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">جارٍ التحقق من الجلسة...</p>
        <p className="text-xs leading-6 text-slate-600">لا يتم الوصول إلى أي واجهة قبل تأكيد الهوية من الخادم.</p>
      </div>
    </main>
  )
}

function ForbiddenScreen({ me, navigate }: { me: Me; navigate: Navigate }) {
  const { logout } = useAuth()
  const landing = landingRoute(me)
  return (
    <main dir="rtl" lang="ar" className="flex min-h-screen items-center justify-center bg-slate-50 p-4 font-sans text-ink">
      <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-card border border-line bg-white p-6 text-center shadow-raised">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700" aria-hidden="true">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h1 className="text-lg font-bold leading-7 text-ink">لا تملك صلاحية الوصول إلى هذه الواجهة</h1>
        <p className="text-xs leading-6 text-slate-600">
          تم تحديد الصلاحيات من الخادم بناءً على الجلسة وعضوية العيادة النشطة.
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate(landing)}
            className={buttonClass('primary', 'md')}
          >
            العودة إلى الواجهة المصرّح بها
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className={buttonClass('secondary', 'md')}
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<LoadingScreen />}>
        <AppRoutes />
      </Suspense>
    </AuthProvider>
  )
}

function AppRoutes() {
  const { status, me } = useAuth()
  const [hash, setHash] = useState(window.location.hash)
  const route: AppRoute = routeFromHash(hash)
  const query = queryFromHash(hash)
  const patientMrn = patientMrnFromHash(hash)

  useEffect(() => {
    const handleHashChange = () => {
      setHash(window.location.hash)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    document.title = `عيادتي برو | ${routeTitles[route]}`
  }, [route])

  const navigate: Navigate = (nextRoute, nextQuery) => {
    window.location.hash = hashForRoute(nextRoute, nextQuery)
    setHash(window.location.hash)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (status === 'loading') return
    if (status === 'authenticated' && me) {
      if (route === 'login' || route === 'activate') {
        window.location.hash = hashForRoute(landingRoute(me))
      }
      return
    }
    if (route !== 'login' && route !== 'activate') {
      window.location.hash = hashForRoute('login')
    }
  }, [status, me, route])

  if (status === 'loading') return <LoadingScreen />

  if (route === 'activate') {
    if (status === 'authenticated' && me) return <LoadingScreen />
    return (
      <ActivateAccountPage
        kind={query.kind}
        token={query.token}
        onDone={() => navigate('login')}
      />
    )
  }

  if (status !== 'authenticated' || !me) {
    return <LoginPage onLogin={(authenticated) => navigate(landingRoute(authenticated))} />
  }

  // Privileged accounts (tenant owners and platform admins) must enroll TOTP
  // before any route is accessible. Without this screen a restored session
  // would remain on the login route showing the session spinner forever.
  if (me.mfa.enrollmentRequired) return <MfaEnrollmentScreen />

  if (route === 'login') return <LoadingScreen />

  if (!canAccess(route, me)) return <ForbiddenScreen me={me} navigate={navigate} />

  if (route === 'owner') {
    return <PlatformOwnerDashboardPage navigate={navigate} section={query.section} />
  }

  if (route === 'portal') {
    return <PatientPortalPage navigate={navigate} section={query.section} />
  }

  if (route === 'reception') {
    return <ReceptionWorkspacePage navigate={navigate} />
  }

  if (route === 'patients') {
    return <PatientsPage navigate={navigate} openNewPatient={query.new === '1'} />
  }

  if (route === 'dashboard') {
    return <DoctorWorkspacePage navigate={navigate} />
  }

  if (route === 'record') {
    return (
      <PatientFilePage
        navigate={navigate}
        patientMrn={patientMrn ?? undefined}
        patientName={query.patientName}
        appointmentId={query.appointment}
        appointmentCode={query.appointmentCode}
        examinationContext={query.context}
        encounterId={query.encounter ?? null}
      />
    )
  }

  if (route === 'prescriptions') {
    return <PrescriptionsPage navigate={navigate} />
  }

  if (route === 'labs') {
    return <LabsPage navigate={navigate} />
  }

  if (route === 'settings') {
    return <ClinicSettingsPage navigate={navigate} />
  }

  if (route === 'billing') {
    return <BillingUnavailablePage />
  }

  if (route === 'clinics') {
    return <ClinicSelectorPage navigate={navigate} />
  }

  return <LoginPage onLogin={(authenticated) => navigate(landingRoute(authenticated))} />
}
