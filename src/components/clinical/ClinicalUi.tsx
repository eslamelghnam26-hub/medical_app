import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react'
import { Inbox, Loader2, TriangleAlert, X } from 'lucide-react'
import { withControlProps } from '../ui/controlProps'
import { buttonClass, cardClass, iconButtonClass, sectionTitleClass, statusBadgeClass } from '../ui/tokens'

export function LoadingState({ label = 'جارٍ تحميل البيانات...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${cardClass} flex flex-col items-center justify-center gap-3 px-4 py-12 text-sm text-slate-600`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-brand-600 motion-reduce:animate-none" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-card border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-900"
    >
      <span className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="h-4 w-4 text-rose-700" aria-hidden="true" />
        تعذر تحميل البيانات
      </span>
      <span className="text-rose-800">{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={buttonClass('primary', 'sm', 'bg-rose-700 hover:bg-rose-800')}>
          إعادة المحاولة
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div
      className={`${cardClass} flex flex-col items-center justify-center gap-2 border-dashed px-4 py-12 text-center`}
    >
      <Inbox className="h-6 w-6 text-slate-400" aria-hidden="true" />
      <span className="text-sm text-slate-600">{message}</span>
    </div>
  )
}

export function FormErrors({ errors }: { errors: Record<string, string[]> }) {
  const entries = Object.entries(errors)
  if (!entries.length) return null
  return (
    <ul role="alert" className="rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
      {entries.flatMap(([field, messages]) =>
        messages.map((message) => (
          <li key={`${field}:${message}`}>
            <span className="font-semibold">{field}: </span>
            {message}
          </li>
        )),
      )}
    </ul>
  )
}

export function FormDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    const previous = document.activeElement as HTMLElement | null
    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )
    focusables()[0]?.focus()
    return () => previous?.focus()
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]" dir="rtl" lang="ar-EG">
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose()
            return
          }
          if (event.key !== 'Tab') return
          const dialog = dialogRef.current
          if (!dialog) return
          const focusables = Array.from(
            dialog.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
            ),
          )
          if (!focusables.length) return
          const first = focusables[0]!
          const last = focusables[focusables.length - 1]!
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }}
        onSubmit={(event) => event.preventDefault()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-panel bg-white p-5 shadow-overlay"
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
          <h2 className={`${sectionTitleClass} text-base`}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className={iconButtonClass}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </form>
    </div>
  )
}

/** Second, explicit step before signing, amending or cancelling a clinical record. */
export function ConfirmAction({
  prompt,
  confirmLabel = 'تأكيد التنفيذ',
  busy = false,
  onConfirm,
  onCancel,
}: {
  prompt: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div role="alertdialog" aria-label="تأكيد العملية" className="rounded-card border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <p>{prompt}</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className={buttonClass('secondary', 'sm')}>
          رجوع
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className={buttonClass('primary', 'sm')}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}

export function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  const errorId = useId()
  const control = withControlProps(children, {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  })

  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
      {label}
      {control}
      {error ? (
        <span id={errorId} role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </span>
      ) : null}
    </label>
  )
}

export function SectionCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${cardClass} flex min-w-0 flex-col gap-3 p-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={sectionTitleClass}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass[status] ?? 'bg-slate-100 text-slate-700'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}
