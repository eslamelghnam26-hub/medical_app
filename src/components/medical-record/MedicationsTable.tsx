import { Printer } from 'lucide-react'
import type { PatientMedication } from '../../data/patients'

export function MedicationsTable({
  medications,
  onPrint,
}: {
  medications: PatientMedication[]
  onPrint: (medication: PatientMedication) => void
}) {
  return (
    <section className="flex w-full flex-col overflow-hidden rounded-control bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <h2 className="text-base font-semibold leading-6 text-slate-900">الأدوية والروشتات</h2>
        <p className="text-xs font-semibold leading-4 text-slate-600">عرض الأدوية الحالية والسابقة</p>
      </div>
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-right">
          <thead className="bg-slate-50 text-xs font-semibold leading-4 text-slate-700">
            <tr>
              <th scope="col" className="px-3 py-3">اسم الدواء</th>
              <th scope="col" className="px-3 py-3">الجرعة</th>
              <th scope="col" className="px-3 py-3">التكرار</th>
              <th scope="col" className="px-3 py-3">مدة العلاج</th>
              <th scope="col" className="px-3 py-3">تاريخ الروشتة</th>
              <th scope="col" className="px-3 py-3">الطبيب الواصف</th>
              <th scope="col" className="px-3 py-3">الحالة</th>
              <th scope="col" className="px-3 py-3">الروشتة</th>
            </tr>
          </thead>
          <tbody>
            {medications.map((medication) => (
              <tr key={`${medication.name}-${medication.prescribedAt}`} className="border-t border-blue-50 hover:bg-slate-50/40">
                <td className="px-3 py-3 text-xs font-semibold leading-4 text-slate-900">{medication.name}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{medication.dosage}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{medication.frequency}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{medication.duration}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{medication.prescribedAt}</td>
                <td className="px-3 py-3 text-xs font-medium leading-4 text-slate-700">{medication.physician}</td>
                <td className="px-3 py-3">
                  <span
                    className={`rounded-control px-1 py-0.5 text-xs font-semibold leading-4 ${
                      medication.status === 'حالي' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-50 text-slate-700'
                    }`}
                  >
                    {medication.status}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => onPrint(medication)}
                    className="inline-flex items-center gap-1 rounded-control bg-brand-700 px-2 py-1 text-xs font-semibold leading-4 text-white hover:bg-brand-800 transition-colors"
                  >
                    طباعة
                    <Printer className="h-3 w-3" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {medications.length === 0 ? (
          <p className="p-6 text-center text-xs font-medium leading-4 text-slate-600">لا توجد أدوية مسجلة.</p>
        ) : null}
      </div>
    </section>
  )
}
