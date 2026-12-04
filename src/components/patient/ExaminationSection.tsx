import { Clock3, FileText, Search } from 'lucide-react'
import type { Announce } from '../doctor/DashboardChrome'

const textareaClass =
  'w-full resize-none rounded-control border border-line bg-white px-2.5 py-2 text-right text-xs font-normal leading-5 text-slate-700 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

export function ExaminationSection({ onAction }: { onAction: Announce }) {
  return (
    <section className="rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-control bg-brand-200 px-1 py-0.5 text-xs font-semibold leading-4 text-emerald-700">
          جلسة قيد التحرير
        </span>
        <div className="flex items-center gap-1">
          <span className="text-right text-base font-semibold leading-6 text-slate-900">
            كشف اليوم والتقييم السريري (SOAP)
          </span>
          <FileText className="h-4 w-4 text-slate-900" aria-hidden="true" />
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-3 2xl:grid-cols-2">
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-right text-xs font-semibold leading-4 text-slate-600">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              المدة: مستمرة منذ 5 أيام
            </span>
            <span className="text-right text-xs font-semibold leading-4 text-slate-700">
              الشكوى الحالية وأعراض المريض (Subjective)
            </span>
          </div>
          <div className="rounded-control bg-slate-50 px-2 pb-3.5 pt-2">
            <textarea
              aria-label="الشكوى الحالية وأعراض المريض"
              rows={4}
              placeholder="أدخل الشكوى الحالية وأعراض المريض هنا بالتفصيل (مثل: مدة الأعراض، شدتها، العوامل المحفزة)..."
              className={textareaClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <p className="text-right text-xs font-semibold leading-4 text-slate-700">
            الفحص السريري العضوي (Objective Finding)
          </p>
          <div className="rounded-control bg-slate-50 px-2 pb-3.5 pt-2">
            <textarea
              aria-label="الفحص السريري العضوي"
              rows={4}
              placeholder="أدخل نتائج الفحص السريري العضوي (الصدر، القلب، البطن، الأطراف، الفحص العصبي، العلامات الموضعية)..."
              className={textareaClass}
            />
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-0.5">
        <p className="text-right text-xs font-semibold leading-4 text-slate-700">
          التشخيص الطبي المعتمد (ICD-10 Coding)
        </p>
        <div className="flex flex-wrap items-center gap-1 rounded-control bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => onAction('سيتم البحث في تصنيف ICD-10.')}
            className="inline-flex items-center gap-0.5 rounded-control bg-brand-700 px-2 py-1 text-xs font-semibold leading-4 text-white hover:bg-brand-800 transition-colors"
          >
            بحث في ICD
            <Search className="h-3 w-3" aria-hidden="true" />
          </button>
          <input
            aria-label="اسم التشخيص الطبي المعتمد"
            placeholder="اكتب اسم التشخيص الطبي المعتمد هنا (مثال: ارتفاع ضغط الدم الأساسي)..."
            className="min-w-0 flex-1 rounded-control bg-white px-2 py-1.5 text-right text-xs font-normal leading-4 text-slate-600 outline-none placeholder:text-slate-600 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
          <input
            aria-label="كود ICD-10"
            placeholder="كود ICD-10 (مثال: I10)"
            className="w-36 rounded-control bg-white p-1 text-center font-mono text-xs font-bold leading-4 text-slate-600 outline-none placeholder:text-slate-600 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
        </div>
      </div>
    </section>
  )
}
