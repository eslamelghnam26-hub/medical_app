import { useRef, type KeyboardEvent } from 'react'
import {
  ClipboardList,
  FlaskConical,
  MessageCircle,
  Pill,
} from 'lucide-react'
import type { PortalSection } from './PortalHeader'

export type PortalTab = Extract<
  PortalSection,
  'overview' | 'prescriptions' | 'labs' | 'messages'
>

type PortalTabsProps = {
  active: PortalTab
  onChange: (tab: PortalTab) => void
  prescriptionCount: number
  labCount: number
}

export function PortalTabs({
  active,
  onChange,
  prescriptionCount,
  labCount,
}: PortalTabsProps) {
  const listRef = useRef<HTMLDivElement>(null)

  const tabs: Array<{
    id: PortalTab
    label: string
    icon: typeof ClipboardList
    badge?: number
    tone?: string
  }> = [
    { id: 'overview', label: 'ملخص ملفي الطبي', icon: ClipboardList },
    {
      id: 'prescriptions',
      label: 'روشتاتي (موقعة)',
      icon: Pill,
      badge: prescriptionCount,
      tone: 'bg-brand-100 text-brand-800',
    },
    {
      id: 'labs',
      label: 'نتائج التحاليل',
      icon: FlaskConical,
      badge: labCount,
      tone: 'bg-sky-100 text-sky-800',
    },
    { id: 'messages', label: 'اسأل طبيبك', icon: MessageCircle },
  ]

  // The tab strip reads right-to-left, so ArrowLeft advances and ArrowRight goes back.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = tabs.length
    let nextIndex: number | null = null
    if (event.key === 'ArrowLeft') nextIndex = (index + 1) % count
    else if (event.key === 'ArrowRight') nextIndex = (index - 1 + count) % count
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = count - 1
    if (nextIndex === null) return

    event.preventDefault()
    const next = tabs[nextIndex]!
    onChange(next.id)
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[role="tab"]')
    buttons?.[nextIndex]?.focus()
  }

  return (
    <div className="w-full overflow-x-auto border-b border-line bg-slate-50">
      <div
        ref={listRef}
        role="tablist"
        aria-label="تبويبات بوابة المريض"
        className="flex min-w-max items-center"
      >
        {tabs.map((tab, index) => {
          const Icon = tab.icon
          const isActive = active === tab.id
          return (
            <button
              key={tab.id}
              id={`portal-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`portal-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onClick={() => onChange(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium leading-4 transition-colors ${
                isActive
                  ? 'rounded-t-control border-b-2 border-brand-700 bg-white font-semibold text-ink shadow-card'
                  : 'border-b-2 border-transparent text-slate-600 hover:bg-white/70 hover:text-ink'
              }`}
            >
              {tab.badge !== undefined && (
                <span
                  className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold leading-4 ${
                    tab.tone ?? 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
              <span>{tab.label}</span>
              <Icon className={`h-4 w-4 ${isActive ? 'text-brand-700' : 'text-slate-500'}`} aria-hidden="true" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
