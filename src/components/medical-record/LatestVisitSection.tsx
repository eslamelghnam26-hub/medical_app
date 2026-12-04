import { ClipboardCheck, FileText, Stethoscope } from 'lucide-react'
import type { PatientVisit } from '../../data/patients'

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control bg-slate-50 p-2">
      <p className="text-right text-xs font-semibold leading-4 text-slate-600">{label}</p>
      <p className="mt-0.5 text-right text-xs font-medium leading-4 text-slate-900">{value}</p>
    </div>
  )
}

export function LatestVisitSection({
  visit,
  onAction,
}: {
  visit: PatientVisit
  onAction: (message: string) => void
}) {
  const vitals = [
    { label: 'ضغط الدم', value: visit.vitals.bloodPressure },
    { label: 'النبض', value: visit.vitals.heartRate },
    { label: 'درجة الحرارة', value: visit.vitals.temperature },
    { label: 'الوزن', value: visit.vitals.weight },
    { label: 'الطول', value: visit.vitals.height },
  ]

  return (
    <section className="flex w-full flex-col gap-2 rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-50 pb-2">
        <div className="flex items-center gap-1">
          <span className="rounded-control bg-brand-200 px-1 py-0.5 text-xs font-semibold leading-4 text-emerald-700">
            {visit.status}
          </span>
          <h2 className="text-base font-semibold leading-6 text-slate-900">آخر زيارة طبية</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onAction('تم فتح تفاصيل الزيارة الأخيرة.')}
            className="inline-flex items-center gap-1 rounded-control bg-brand-800 px-2 py-1 text-xs font-semibold leading-4 text-white hover:bg-brand-900 transition-colors"
          >
            عرض التفاصيل
            <FileText className="h-3 w-3" aria-hidden="true" />
          </button>
          <span className="text-xs font-semibold leading-4 text-slate-600">{visit.date}</span>
        </div>
      </div>

      <div className="grid w-full grid-cols-1 gap-2 lg:grid-cols-2">
        <Field label="الشكوى الرئيسية (Chief Complaint)" value={visit.complaint} />
        <Field label="الأعراض المرافقة" value={visit.symptoms} />
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-right text-xs font-semibold leading-4 text-slate-700">العلامات الحيوية</h3>
        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {vitals.map((vital) => (
            <Field key={vital.label} label={vital.label} value={vital.value} />
          ))}
        </div>
      </div>

      <div className="grid w-full grid-cols-1 gap-2 lg:grid-cols-2">
        <div className="rounded-control border border-line p-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-right text-xs font-semibold leading-4 text-slate-700">التشخيص الطبي</h3>
            <Stethoscope className="h-4 w-4 text-brand-800" aria-hidden="true" />
          </div>
          <p className="mt-1 text-right text-xs font-medium leading-4 text-slate-900">{visit.diagnosis}</p>
        </div>
        <div className="rounded-control border border-emerald-100 p-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-right text-xs font-semibold leading-4 text-slate-700">خطة العلاج</h3>
            <ClipboardCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-1 text-right text-xs font-medium leading-4 text-slate-900">{visit.treatment}</p>
        </div>
      </div>

      <div className="rounded-control bg-slate-50 p-2">
        <h3 className="text-right text-xs font-semibold leading-4 text-slate-700">ملاحظات الطبيب المعالج</h3>
        <p className="mt-1 text-right text-xs font-normal leading-5 text-slate-700">{visit.notes}</p>
      </div>
    </section>
  )
}
