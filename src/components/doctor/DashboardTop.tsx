import type { ReactNode } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Stethoscope,
  UserRound,
} from 'lucide-react'
import type { AppointmentStatus } from './appointmentsData'

type Counts = Record<AppointmentStatus | 'all', number>

type StatPillProps = {
  label: string
  value: number
  icon: ReactNode
  tone: 'slate' | 'emerald' | 'amber'
}

function StatPill({ label, value, icon, tone }: StatPillProps) {
  const tones = {
    slate: 'bg-slate-100 text-slate-900',
    emerald: 'bg-emerald-700/10 text-emerald-700',
    amber: 'bg-amber-50 text-amber-800',
  } as const

  return (
    <div
      className={`inline-flex min-w-[132px] items-center justify-between gap-2 rounded-control px-3 py-2 ${tones[tone]}`}
    >
      <div className="text-right">
        <p className="text-xs font-semibold leading-4">{label}</p>
        <p className="font-mono text-base font-bold leading-6">{value}</p>
      </div>
      {icon}
    </div>
  )
}

export function QueueOverview({
  counts,
  nextQueueCode,
  canCallNext,
  onCallNext,
  onRefresh,
}: {
  counts: Counts
  nextQueueCode?: string
  canCallNext: boolean
  onCallNext: () => void
  onRefresh: () => void
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-white p-4 shadow-card">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCallNext}
          disabled={!canCallNext}
          aria-label={`استدعاء المريض التالي ${nextQueueCode ?? ''}`}
          className="inline-flex h-9 items-center gap-2 rounded-control bg-emerald-700 px-3 text-xs font-semibold leading-4 text-white shadow-card transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-emerald-700/50"
        >
          <span className="rounded-control bg-white/20 px-1 font-mono text-xs font-medium leading-4">
            {nextQueueCode ?? '—'}
          </span>
          <span>استدعاء المريض التالي</span>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="تحديث قائمة الانتظار"
          className="flex h-9 w-9 items-center justify-center rounded-control border border-line bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <StatPill
          label="تم الفحص والمغادرة"
          value={counts.completed}
          tone="slate"
          icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />}
        />
        <StatPill
          label="في غرفة الكشف"
          value={counts.in_progress}
          tone="emerald"
          icon={<Stethoscope className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />}
        />
        <StatPill
          label="قيد الانتظار بالعيادة"
          value={counts.waiting}
          tone="amber"
          icon={<span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden="true" />}
        />
        <StatPill
          label="إجمالي اليوم"
          value={counts.all}
          tone="slate"
          icon={<CalendarDays className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />}
        />
      </div>
    </section>
  )
}

export function SelectionHint({ name }: { name?: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-xs font-semibold leading-4 text-slate-600">
      <Clock3 className="h-3 w-3" aria-hidden="true" />
      {name ? `المريض المحدد: ${name}` : 'اختر مريضاً من الجدول لعرض تفاصيل الكشف'}
      <UserRound className="h-3 w-3" aria-hidden="true" />
    </div>
  )
}
