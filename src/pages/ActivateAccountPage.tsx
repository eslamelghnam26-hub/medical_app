import { useState, type FormEvent, type ReactNode } from 'react'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { ClinicLogo } from '../components/ClinicLogo'
import { buttonClass, inputClass, textareaClass } from '../components/ui/tokens'
import { ApiError } from '../lib/authApi'
import { clinicApi } from '../lib/clinicApi'
import { platformApi } from '../lib/platformApi'

type ActivateAccountPageProps = {
  kind?: string
  token?: string
  onDone?: () => void
}

type ActivationKind = 'owner' | 'staff'

const PASSWORD_HINT =
  '12 حرفاً على الأقل، وتشمل حرفاً كبيراً وحرفاً صغيراً ورقماً ورمزاً.'

function isStrongPassword(value: string): boolean {
  return (
    value.length >= 12 &&
    value.length <= 128 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  )
}

export function ActivateAccountPage({ kind, token: initialToken = '', onDone }: ActivateAccountPageProps) {
  const mode: ActivationKind | null = kind === 'owner' || kind === 'staff' ? kind : null
  const [tokenDraft, setTokenDraft] = useState<string | null>(null)
  const [linkedToken, setLinkedToken] = useState(initialToken)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  // A hash-only navigation does not remount the page, so the token field is
  // derived from the current link and any manual edit is dropped when the link
  // itself changes.
  if (linkedToken !== initialToken) {
    setLinkedToken(initialToken)
    setTokenDraft(null)
  }
  const token = tokenDraft ?? initialToken

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!mode) {
      setError('رابط التفعيل غير مكتمل أو غير صالح. اطلب رابطاً جديداً.')
      return
    }
    if (!token.trim()) {
      setError('رمز التفعيل مطلوب.')
      return
    }
    if (!isStrongPassword(password)) {
      setError(`كلمة المرور لا تحقق المتطلبات: ${PASSWORD_HINT}`)
      return
    }
    if (password !== confirmation) {
      setError('كلمتا المرور غير متطابقتين.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'owner') {
        await platformApi.activateOwner(token.trim(), password)
      } else {
        await clinicApi.activateStaff(token.trim(), password)
      }
      setPassword('')
      setConfirmation('')
      setSuccess(true)
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'تعذر تفعيل الحساب. تحقق من الرابط أو اطلب رابطاً جديداً.',
      )
    } finally {
      setBusy(false)
    }
  }

  function goToLogin() {
    if (onDone) {
      onDone()
      return
    }
    window.location.hash = '#/login'
  }

  if (!mode) {
    return (
      <ActivationShell>
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">رابط التفعيل غير مكتمل</h1>
          <p className="mt-2 text-xs leading-6 text-slate-600">
            هذا الرابط لا يحتوي على نوع الحساب أو رمز التفعيل. اطلب من مسؤول العيادة أو مالك
            المنصة إرسال رابط التفعيل الصحيح.
          </p>
          <button type="button" onClick={goToLogin} className={`${buttonClass('primary', 'md')} mt-4`}>
            العودة إلى تسجيل الدخول
          </button>
        </div>
      </ActivationShell>
    )
  }

  return (
    <ActivationShell>
      {success ? (
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">تم تعيين كلمة المرور بنجاح</h1>
          <p className="mt-2 text-xs leading-6 text-slate-600">
            أصبح حسابك جاهزاً. سجّل الدخول باستخدام اسم المستخدم الذي وصلك مع رابط التفعيل.
          </p>
          <button type="button" onClick={goToLogin} className={`${buttonClass('primary', 'md')} mt-4`}>
            الانتقال إلى تسجيل الدخول
          </button>
        </div>
      ) : (
        <>
          <div className="text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <KeyRound className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-lg font-bold text-ink">
              {mode === 'owner' ? 'تفعيل حساب مالك العيادة' : 'تفعيل حساب موظف العيادة'}
            </h1>
            <p className="mt-2 text-xs leading-6 text-slate-600">
              اختر كلمة مرور جديدة لحسابك. هذا الرابط يعمل مرة واحدة فقط.
            </p>
          </div>

          <form onSubmit={submit} className="mt-5 space-y-4 text-right">
            <div className="space-y-1.5">
              <label htmlFor="activation-token" className="block text-xs font-semibold text-slate-900">
                رمز التفعيل
              </label>
              <textarea
                id="activation-token"
                dir="ltr"
                rows={2}
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(event) => setTokenDraft(event.target.value)}
                className={`${textareaClass} font-mono text-xs`}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="activation-password" className="block text-xs font-semibold text-slate-900">
                كلمة المرور الجديدة
              </label>
              <input
                id="activation-password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="activation-confirmation" className="block text-xs font-semibold text-slate-900">
                تأكيد كلمة المرور
              </label>
              <input
                id="activation-confirmation"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className={inputClass}
              />
            </div>

            <p className="text-xs leading-5 text-slate-500">{PASSWORD_HINT}</p>

            <button type="submit" disabled={busy} className={`${buttonClass('primary', 'md')} w-full`}>
              {busy ? 'جارٍ التفعيل...' : 'تعيين كلمة المرور وتفعيل الحساب'}
            </button>

            {error ? (
              <p role="alert" className="rounded-control bg-rose-50 p-2 text-xs font-medium leading-5 text-rose-700">
                {error}
              </p>
            ) : null}
          </form>
        </>
      )}
    </ActivationShell>
  )
}

function ActivationShell({ children }: { children: ReactNode }) {
  return (
    <main dir="rtl" lang="ar-EG" className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 font-sans text-ink">
      <div className="w-full max-w-md rounded-card border border-line bg-white p-6 shadow-raised sm:p-8">
        <ClinicLogo />
        {children}
        <p className="mt-5 border-t border-line pt-4 text-center text-xs leading-5 text-slate-500">
          لا تشارك رابط التفعيل مع أي شخص. الرابط صالح لمرة واحدة فقط.
        </p>
      </div>
    </main>
  )
}
