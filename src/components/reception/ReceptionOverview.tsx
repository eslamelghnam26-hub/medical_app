import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Printer,
  Search,
  UserPlus,
  Users,
} from 'lucide-react'
import type { Navigate } from '../../appRoutes'
import type { Announce } from '../doctor/DashboardChrome'

export function ReceptionActions({
  onAction,
  navigate,
  query,
  onQueryChange,
}: {
  onAction: Announce
  navigate: Navigate
  query: string
  onQueryChange: (value: string) => void
}) {
  return (
    <section className="flex w-full flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onAction('سيتم طباعة الكشف.')}
          className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-2 py-1 text-xs font-medium leading-4 text-slate-700"
        >
          طباعة الكشف
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onAction('سيتم عرض الجدول الكامل.')}
          className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-2 py-1 text-xs font-medium leading-4 text-slate-700"
        >
          الجدول الكامل
          <CalendarDays className="h-3.5 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onAction('سيتم فتح نموذج حجز موعد جديد.')}
          className="inline-flex items-center gap-1 rounded-control bg-slate-100 px-3 py-1 text-xs font-medium leading-4 text-slate-900"
        >
          حجز موعد جديد
          <CalendarDays className="h-3.5 w-3.5 text-slate-900" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => navigate('record')}
          className="inline-flex items-center gap-1 rounded-control bg-brand-700 px-3 py-1 text-xs font-medium leading-4 text-white shadow-card hover:bg-brand-800 transition-colors"
        >
          تسجيل مريض جديد
          <UserPlus className="h-4 w-3 text-white" aria-hidden="true" />
        </button>
      </div>

      <div className="flex w-full max-w-xl flex-1 items-center gap-1">
        <button
          type="button"
          onClick={() => onAction(query ? `نتائج البحث عن: ${query}` : 'أدخل كلمة للبحث.')}
          className="rounded-control bg-brand-700 px-4 py-1 text-xs font-medium leading-4 text-white hover:bg-brand-800 transition-colors"
        >
          بحث
        </button>
        <div className="relative flex min-w-0 flex-1 items-center rounded-control bg-slate-50 px-3 py-1">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            aria-label="بحث برقم الهوية، رقم الهاتف، أو اسم المريض"
            placeholder="بحث برقم الهوية، رقم الهاتف، أو اسم المريض..."
            className="w-full bg-transparent px-2 py-0.5 text-right text-xs font-normal leading-4 text-slate-900 outline-none placeholder:text-slate-600 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
        </div>
      </div>
    </section>
  )
}

type StatCardProps = {
  label: string
  value: string
  valueClass: string
  caption: string
  footer: React.ReactNode
  icon: React.ReactNode
  iconClass: string
  dotClass?: string
}

function StatCard({ label, value, valueClass, caption, footer, icon, iconClass, dotClass }: StatCardProps) {
  return (
    <article className="flex items-center justify-between gap-3 rounded-card border border-line bg-white p-4 shadow-card">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-control ${iconClass}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1 text-right">
        <p className="text-xs font-semibold leading-4 text-slate-600">{label}</p>
        <div className="flex items-baseline justify-end gap-1">
          <span className={`text-3xl font-bold leading-8 ${valueClass}`}>{value}</span>
          <span className="text-xs font-normal leading-4 text-slate-700">{caption}</span>
        </div>
        <div className="flex items-center justify-end gap-1 pt-0.5">
          {dotClass ? <span className={`h-2 w-2 rounded-card ${dotClass}`} aria-hidden="true" /> : null}
          <span className="text-right text-xs font-semibold leading-4 text-slate-700">{footer}</span>
        </div>
      </div>
    </article>
  )
}

export function ReceptionStats() {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="المواعيد المكتملة"
        value="8"
        valueClass="text-slate-900"
        caption="فحوصات منجزة"
        footer="تم الكشف والمغادرة بنجاح"
        dotClass="bg-emerald-700"
        iconClass="bg-brand-50"
        icon={<CheckCircle2 className="h-5 w-5 text-slate-900" aria-hidden="true" />}
      />
      <StatCard
        label="المرضى المنتظرون"
        value="5"
        valueClass="text-slate-900"
        caption="بانتظار الدخول"
        footer="متوسط الانتظار: ~15 دقيقة"
        dotClass="bg-brand-950"
        iconClass="bg-slate-50"
        icon={<Clock3 className="h-5 w-4 text-slate-900" aria-hidden="true" />}
      />
      <StatCard
        label="تم تسجيل حضورهم"
        value="16"
        valueClass="text-emerald-700"
        caption="مريضاً وصلوا"
        footer="في صالة الانتظار والعيادات"
        dotClass="bg-emerald-700"
        iconClass="bg-emerald-100"
        icon={<Users className="h-5 w-4 text-emerald-700" aria-hidden="true" />}
      />
      <StatCard
        label="إجمالي مواعيد اليوم"
        value="24"
        valueClass="text-slate-900"
        caption="موعداً مسجلاً"
        footer={
          <span className="inline-flex items-center gap-1">
            <span className="text-emerald-700">18 مؤكد</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-700">6 غير مؤكد</span>
          </span>
        }
        iconClass="bg-slate-100"
        icon={<CalendarDays className="h-5 w-5 text-slate-900" aria-hidden="true" />}
      />
    </section>
  )
}

const clinics = [
  {
    clinic: 'عيادة 3: د. وليد الزهراني',
    state: 'متاح الآن',
    stateClass: 'bg-white text-emerald-700',
    dotClass: 'bg-emerald-700',
  },
  {
    clinic: 'عيادة 2: د. سارة الشهري',
    state: 'داخل كشف',
    stateClass: 'bg-brand-800 text-white',
    dotClass: 'bg-brand-950',
  },
  {
    clinic: 'عيادة 1: د. أحمد المنصور',
    state: 'متاح الآن',
    stateClass: 'bg-white text-emerald-700',
    dotClass: 'bg-emerald-700',
  },
]

export function ClinicStatusStrip({ onAction }: { onAction: Announce }) {
  return (
    <section className="flex w-full flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex items-center gap-1">
        <span className="text-base font-semibold leading-6 text-slate-900">
          حالة العيادات المباشرة:
        </span>
        <Activity className="h-5 w-5 text-emerald-700" aria-hidden="true" />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {clinics.map((item) => (
          <div
            key={item.clinic}
            className="flex items-center gap-1 rounded-control bg-slate-50 px-2 py-0.5"
          >
            <span className={`rounded-control px-1 py-0.5 text-xs font-semibold leading-4 ${item.stateClass}`}>
              {item.state}
            </span>
            <span className="text-xs font-semibold leading-4 text-slate-900">{item.clinic}</span>
            <span className={`h-2.5 w-2.5 rounded-card ${item.dotClass}`} aria-hidden="true" />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onAction('سيتم نداء المريض التالي على شاشة الانتظار.')}
        className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-3 py-1 text-xs font-semibold leading-4 text-slate-900"
      >
        نداء شاشة الانتظار
        <Users className="h-3.5 w-3.5 text-slate-900" aria-hidden="true" />
      </button>
    </section>
  )
}
