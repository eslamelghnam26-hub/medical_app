import { useState } from 'react'
import { Search } from 'lucide-react'
import type { PatientVisit } from '../../data/patients'

function statusClass(status: PatientVisit['status']) {
  if (status === 'مكتمل') return 'bg-emerald-50 text-emerald-700'
  if (status === 'في الانتظار') return 'bg-amber-50 text-amber-800'
  return 'bg-rose-50 text-red-700'
}

export function VisitHistoryTable({
  visits,
  onView,
}: {
  visits: PatientVisit[]
  onView: (visit: PatientVisit) => void
}) {
  const [query, setQuery] = useState('')
  const normalized = query.trim()
  const visible = visits.filter((visit) => {
    if (!normalized) return true
    return [visit.date, visit.physician, visit.specialty, visit.reason, visit.diagnosis, visit.status]
      .join(' ')
      .toLowerCase()
      .includes(normalized.toLowerCase())
  })

  return (
    <section className="flex w-full flex-col overflow-hidden rounded-control bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <h2 className="text-base font-semibold leading-6 text-slate-900">سجل الزيارات الطبية</h2>
        <label className="flex w-full max-w-sm items-center gap-2 rounded-control bg-slate-50 px-3 py-1">
          <span className="flex-1 text-right">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في الزيارات (التاريخ، الطبيب، التشخيص)..."
              aria-label="البحث في سجل الزيارات"
              className="w-full bg-transparent text-right text-xs font-normal leading-4 text-slate-900 outline-none placeholder:text-slate-600 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </span>
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
        </label>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[1000px] border-collapse text-right">
          <thead className="bg-slate-50 text-xs font-semibold leading-4 text-slate-700">
            <tr>
              <th scope="col" className="px-3 py-3">تاريخ الزيارة</th>
              <th scope="col" className="px-3 py-3">الطبيب المعالج</th>
              <th scope="col" className="px-3 py-3">التخصص والعيادة</th>
              <th scope="col" className="px-3 py-3">سبب الزيارة</th>
              <th scope="col" className="px-3 py-3">التشخيص</th>
              <th scope="col" className="px-3 py-3">حالة الزيارة</th>
              <th scope="col" className="px-3 py-3">تفاصيل</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((visit) => (
              <tr key={visit.id} className="border-t border-blue-50 hover:bg-slate-50/40">
                <td className="px-3 py-3 text-xs font-semibold leading-4 text-slate-900">
                  <span className="block">{visit.date}</span>
                  <span className="font-mono text-xs font-medium text-slate-600">{visit.id}</span>
                </td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-900">{visit.physician}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">
                  <span className="block">{visit.specialty}</span>
                  <span className="block text-xs text-slate-600">{visit.clinic}</span>
                </td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{visit.reason}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{visit.diagnosis}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-control px-1 py-0.5 text-xs font-semibold leading-4 ${statusClass(visit.status)}`}>
                    {visit.status}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => onView(visit)}
                    className="rounded-control bg-slate-50 px-2 py-1 text-xs font-semibold leading-4 text-slate-900 hover:bg-slate-100"
                  >
                    عرض التفاصيل
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 ? (
          <p className="p-6 text-center text-xs font-medium leading-4 text-slate-600">
            لا توجد زيارات مطابقة لبحثك.
          </p>
        ) : null}
      </div>
    </section>
  )
}
