import { useRef, type KeyboardEvent } from 'react'
import { recordTabs, type RecordTab } from './recordTabs'

export function MedicalRecordTabs({
  active,
  onChange,
}: {
  active: RecordTab
  onChange: (tab: RecordTab) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)

  // The tab strip reads right-to-left, so ArrowLeft advances and ArrowRight goes back.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = recordTabs.length
    let nextIndex: number | null = null
    if (event.key === 'ArrowLeft') nextIndex = (index + 1) % count
    else if (event.key === 'ArrowRight') nextIndex = (index - 1 + count) % count
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = count - 1
    if (nextIndex === null) return

    event.preventDefault()
    const next = recordTabs[nextIndex]!
    onChange(next.id)
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[role="tab"]')
    buttons?.[nextIndex]?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="أقسام السجل الطبي"
      className="flex w-full gap-2 overflow-x-auto rounded-control border border-line bg-white p-2 shadow-card"
    >
      {recordTabs.map(({ id, label, icon: Icon }, index) => {
        const isActive = id === active
        return (
          <button
            key={id}
            id={`record-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={() => onChange(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-control px-3 py-2 text-right text-xs font-semibold leading-4 transition-colors ${
              isActive
                ? 'bg-brand-700 text-white shadow-sm'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-ink'
            }`}
          >
            <span>{label}</span>
            <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
