import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OwnerShell } from '../src/components/layout/OwnerShell'

const state = vi.hoisted(() => ({
  logout: vi.fn(),
}))

vi.mock('../src/auth/useAuth', () => ({
  useAuth: () => ({ logout: state.logout }),
}))

describe('OwnerShell', () => {
  beforeEach(() => {
    state.logout = vi.fn().mockResolvedValue(undefined)
  })

  it('renders a logout button and invokes the auth logout handler', async () => {
    render(
      <OwnerShell
        section="overview"
        navigate={vi.fn()}
        onAction={vi.fn()}
        query=""
        onQueryChange={vi.fn()}
      >
        <div>محتوى لوحة المركز</div>
      </OwnerShell>,
    )

    const logoutButton = screen.getByRole('button', { name: 'تسجيل الخروج', exact: true })
    fireEvent.click(logoutButton)

    await waitFor(() => expect(state.logout).toHaveBeenCalledTimes(1))
  })

  it('announces a logout failure through the shell action channel', async () => {
    const onAction = vi.fn()
    state.logout = vi.fn().mockRejectedValue(new Error('network failure'))
    render(
      <OwnerShell
        section="overview"
        navigate={vi.fn()}
        onAction={onAction}
        query=""
        onQueryChange={vi.fn()}
      >
        <div>محتوى لوحة المركز</div>
      </OwnerShell>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج', exact: true }))

    await waitFor(() => expect(onAction).toHaveBeenCalledWith('network failure'))
  })
})
