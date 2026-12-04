import { patients } from '../../data/patients'
import type { Announce } from '../doctor/DashboardChrome'

export function UpcomingAppointments({ onAction }: { onAction: Announce }) {
  const items = [
    {
      patient: patients[0],
      time: '10:00 ص',
      physician: 'د. أحمد المنصور',
      status: 'كشف جديد — في الانتظار',
      statusClass: 'text-emerald-700',
    },
    {
      patient: patients[1],
      time: '11:30 ص',
      physician: 'د. سارة الشهري',
      status: 'مراجعة دورية',
      statusClass: 'text-slate-700',
    },
  ]

  return (
    <section className="flex w-full flex-col gap-2 rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <span className="h-4 w-4 rounded-control bg-emerald-700" aria-hidden="true" />
          <h2 className="text-base font-semibold leading-6 text-slate-900">مواعيد قادمة اليوم</h2>
        </div>
        <span className="text-xs font-bold leading-4 text-emerald-700">مباشر</span>
      </div>

      {items.map(({ patient, time, physician, status, statusClass }) => (
        <article key={patient.mrn} className="flex flex-col gap-1 rounded-control bg-slate-50 p-2">
          <div className="flex items-start justify-between gap-2">
            <span className="rounded-control bg-white px-1 py-0.5 text-xs font-semibold leading-4 text-slate-900">
              {time}
            </span>
            <div className="flex flex-col items-end">
              <span className="text-right text-base font-semibold leading-6 text-slate-900">{patient.name}</span>
              <span className="text-right text-xs font-semibold leading-4 text-slate-600">
                {patient.mrn} • {physician}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAction(`تم إلغاء موعد ${patient.name}`)}
                className="rounded-control bg-rose-200/40 px-1 py-0.5 text-xs font-semibold leading-4 text-red-800"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => onAction(`تم فتح تعديل موعد ${patient.name}`)}
                className="rounded-control bg-white px-1 py-0.5 text-xs font-semibold leading-4 text-slate-900"
              >
                تعديل
              </button>
            </div>
            <span className={`text-right text-xs font-medium leading-4 ${statusClass}`}>{status}</span>
          </div>
        </article>
      ))}
    </section>
  )
}
