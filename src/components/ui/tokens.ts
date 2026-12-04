/**
 * Shared UI tokens.
 *
 * Every visual primitive of the product is expressed through these helpers so
 * spacing, radius, elevation and colour stay consistent across all pages.
 * They are plain class strings on purpose: swapping a className never
 * changes behaviour, props, state or API contracts.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-control font-semibold leading-4 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600'

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900',
  secondary:
    'border border-line-strong bg-white text-ink shadow-sm hover:bg-slate-50 active:bg-slate-100',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-ink',
  danger: 'bg-rose-700 text-white shadow-sm hover:bg-rose-800 active:bg-rose-900',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
}

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra?: string,
): string {
  return [buttonBase, buttonVariants[variant], buttonSizes[size], extra]
    .filter(Boolean)
    .join(' ')
}

export const inputClass =
  'w-full rounded-control border border-line-strong bg-white px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500'

export const selectClass = `${inputClass} appearance-none bg-[length:1rem] pr-8`

export const textareaClass = `${inputClass} min-h-20 resize-y leading-6`

export const cardClass = 'rounded-card border border-line bg-white shadow-card'

export const panelClass = 'rounded-panel border border-line bg-white shadow-card'

export const tableClass = 'w-full border-collapse text-sm'

export const tableHeadClass =
  'bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600'

export const tableRowClass = 'border-t border-line transition-colors hover:bg-slate-50/80'

export const badgeClass = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold'

export const sectionTitleClass = 'text-sm font-bold leading-5 text-ink'

export const mutedTextClass = 'text-xs leading-5 text-slate-600'

export const iconButtonClass =
  'inline-flex h-9 w-9 items-center justify-center rounded-control text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600'

export const statusBadgeClass: Record<string, string> = {
  scheduled: 'bg-brand-50 text-brand-800',
  waiting: 'bg-amber-100 text-amber-900',
  in_examination: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-slate-200 text-slate-700',
  no_show: 'bg-rose-100 text-rose-800',
  draft: 'bg-slate-100 text-slate-700',
  signed: 'bg-emerald-100 text-emerald-800',
  active: 'bg-emerald-100 text-emerald-800',
  void: 'bg-rose-100 text-rose-800',
  ordered: 'bg-brand-50 text-brand-800',
  in_progress: 'bg-amber-100 text-amber-900',
}
