import type { ReactNode } from 'react'
import { withControlProps } from './ui/controlProps'

type FormFieldProps = {
  id: string
  label: string
  icon?: ReactNode
  action?: ReactNode
  error?: string
  children: ReactNode
}

export function FormField({ id, label, icon, action, error, children }: FormFieldProps) {
  const errorId = `${id}-error`
  const control = withControlProps(children, {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  })

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex w-full items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="flex items-center gap-1 text-sm font-semibold leading-4 text-slate-700"
        >
          <span>{label}</span>
          {icon}
        </label>
        {action}
      </div>

      {control}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium leading-4 text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  )
}
