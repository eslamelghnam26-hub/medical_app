import { CalendarDays, ContactRound } from 'lucide-react'
import type { Announce } from '../doctor/DashboardChrome'

export function PatientsStats({ onAction }: { onAction: Announce }) {
  return (
    <section className="flex w-full flex-wrap items-center justify-between gap-3 rounded-control bg-white px-3 py-1 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-2 py-0.5">
          <span className="flex items-baseline gap-1">
            <span className="text-base font-semibold leading-6 text-red-700">6</span>
            <span className="text-xs font-semibold leading-4 text-slate-700">في الانتظار الآن: </span>
          </span>
          <span className="h-2 w-2 rounded-card bg-red-700" aria-hidden="true" />
        </div>
        <div className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-2 py-0.5">
          <span className="flex items-baseline gap-1">
            <span className="text-base font-semibold leading-6 text-slate-900">14</span>
            <span className="text-xs font-semibold leading-4 text-slate-700">المواعيد المكتملة: </span>
          </span>
          <span className="h-2 w-2 rounded-card bg-blue-400" aria-hidden="true" />
        </div>
        <div className="inline-flex items-center gap-1 rounded-control bg-slate-50 px-2 py-0.5">
          <span className="flex items-baseline gap-1">
            <span className="text-base font-semibold leading-6 text-slate-900">4</span>
            <span className="text-xs font-semibold leading-4 text-slate-700">العيادات النشطة: </span>
          </span>
          <span className="h-2 w-2 rounded-card bg-emerald-700" aria-hidden="true" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onAction('تم فتح جدول ومواعيد العيادات لليوم.')}
          className="inline-flex items-center gap-2 rounded-control px-3 py-2"
        >
          <span className="rounded-card bg-slate-100 px-1 py-0.5 text-xs font-semibold leading-4 text-slate-900">
            28 اليوم
          </span>
          <span className="text-xs font-medium leading-4 text-slate-700">جدول ومواعيد العيادات</span>
          <CalendarDays className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onAction('تم فتح سجل المرضى المسجلين.')}
          className="inline-flex items-center gap-2 rounded-control bg-brand-800 px-3 py-2 text-white hover:bg-brand-900 transition-colors"
        >
          <span className="rounded-card bg-emerald-700 px-1 py-0.5 font-mono text-xs font-semibold leading-4 text-white">
            1,420
          </span>
          <span className="text-xs font-medium leading-4 text-white">سجل المرضى</span>
          <ContactRound className="h-4 w-3 text-white" aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
