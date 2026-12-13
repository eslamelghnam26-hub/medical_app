import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ActivateAccountPage } from '../src/pages/ActivateAccountPage'
import { ApiError } from '../src/lib/authApi'
import { clinicApi } from '../src/lib/clinicApi'
import { platformApi } from '../src/lib/platformApi'

vi.mock('../src/lib/clinicApi', () => ({ clinicApi: { activateStaff: vi.fn() } }))
vi.mock('../src/lib/platformApi', () => ({ platformApi: { activateOwner: vi.fn() } }))

const activateStaff = vi.mocked(clinicApi.activateStaff)
const activateOwner = vi.mocked(platformApi.activateOwner)
const strongPassword = 'DemoPassw0rd!2026'

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, password = strongPassword) {
  await user.type(screen.getByLabelText('كلمة المرور الجديدة'), password)
  await user.type(screen.getByLabelText('تأكيد كلمة المرور'), password)
  await user.click(screen.getByRole('button', { name: 'تعيين كلمة المرور وتفعيل الحساب' }))
}

describe('ActivateAccountPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    activateStaff.mockResolvedValue({ status: 'ok', userId: 'user-1', tenantId: 'tenant-1' })
    activateOwner.mockResolvedValue({ status: 'ok', userId: 'user-1', tenantId: 'tenant-1' })
  })

  it('activates a staff account with the token from the link', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(<ActivateAccountPage kind="staff" token="staff-token" onDone={onDone} />)

    expect(screen.getByLabelText('رمز التفعيل')).toHaveValue('staff-token')
    await fillAndSubmit(user)

    expect(activateStaff).toHaveBeenCalledWith('staff-token', strongPassword)
    expect(activateOwner).not.toHaveBeenCalled()
    expect(await screen.findByText('تم تعيين كلمة المرور بنجاح')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'الانتقال إلى تسجيل الدخول' }))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('follows the token in the address bar when the link changes in the same tab', async () => {
    const { rerender } = render(<ActivateAccountPage kind="owner" token="first-token" />)
    expect(screen.getByLabelText('رمز التفعيل')).toHaveValue('first-token')

    rerender(<ActivateAccountPage kind="staff" token="second-token" />)
    expect(screen.getByLabelText('رمز التفعيل')).toHaveValue('second-token')
  })

  it('activates an owner account through the owner endpoint', async () => {    const user = userEvent.setup()
    render(<ActivateAccountPage kind="owner" token="owner-token" />)

    expect(screen.getByRole('heading', { name: 'تفعيل حساب مالك العيادة' })).toBeInTheDocument()
    await fillAndSubmit(user)

    expect(activateOwner).toHaveBeenCalledWith('owner-token', strongPassword)
    expect(activateStaff).not.toHaveBeenCalled()
  })

  it('rejects mismatched passwords without calling the API', async () => {
    const user = userEvent.setup()
    render(<ActivateAccountPage kind="staff" token="staff-token" />)

    await user.type(screen.getByLabelText('كلمة المرور الجديدة'), strongPassword)
    await user.type(screen.getByLabelText('تأكيد كلمة المرور'), `${strongPassword}x`)
    await user.click(screen.getByRole('button', { name: 'تعيين كلمة المرور وتفعيل الحساب' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('كلمتا المرور غير متطابقتين')
    expect(activateStaff).not.toHaveBeenCalled()
  })

  it('rejects a password that does not meet the policy', async () => {
    const user = userEvent.setup()
    render(<ActivateAccountPage kind="staff" token="staff-token" />)

    await fillAndSubmit(user, 'short')
    expect(await screen.findByRole('alert')).toHaveTextContent('كلمة المرور لا تحقق المتطلبات')
    expect(activateStaff).not.toHaveBeenCalled()
  })

  it('shows the invalid-link state when the activation kind is missing', () => {
    render(<ActivateAccountPage token="staff-token" />)
    expect(screen.getByRole('heading', { name: 'رابط التفعيل غير مكتمل' })).toBeInTheDocument()
    expect(screen.queryByLabelText('كلمة المرور الجديدة')).not.toBeInTheDocument()
  })

  it('shows a safe server error without exposing the token', async () => {    activateStaff.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'ACTIVATION_INVALID',
        message: 'رابط التفعيل غير صالح أو منتهي.',
      }),
    )
    const user = userEvent.setup()
    render(<ActivateAccountPage kind="staff" token="staff-token" />)

    await fillAndSubmit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('رابط التفعيل غير صالح أو منتهي.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('staff-token')
  })
})
