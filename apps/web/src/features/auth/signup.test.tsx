import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import { SignUp } from './signup'

const { signUp } = vi.hoisted(() => ({ signUp: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { signUp: { email: signUp } } }))

beforeEach(async () => {
  vi.resetAllMocks()
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  signUp.mockResolvedValue({ data: { user: { id: 'user-id' } }, error: null })
})
afterEach(cleanup)

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  password = 'secret123',
  confirmation = password,
) {
  await user.type(screen.getByLabelText(i18n.t('signup.name')), 'Ana Silva')
  await user.type(screen.getByLabelText(i18n.t('signup.email')), 'ana@example.com')
  await user.type(screen.getByLabelText(i18n.t('signup.password'), { exact: true }), password)
  await user.type(screen.getByLabelText(i18n.t('signup.confirmPassword'), { exact: true }), confirmation)
}

async function switchToEnglish(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: i18n.t('common.languageSelector') }))
  await user.click(screen.getByRole('menuitemradio', { checked: false }))
}

it('renders accessible registration fields and a link to login', () => {
  render(<SignUp />, { wrapper: MemoryRouter })

  expect(screen.getByRole('heading')).toBeDefined()
  for (const label of [
    i18n.t('signup.name'),
    i18n.t('signup.email'),
    i18n.t('signup.password'),
    i18n.t('signup.confirmPassword'),
  ]) {
    expect(screen.getByLabelText(label, { exact: true }).hasAttribute('required')).toBe(true)
  }
  expect(
    screen.getByLabelText(i18n.t('signup.password'), { exact: true }).getAttribute('autocomplete'),
  ).toBe('new-password')

  const loginLink = screen.getByRole('link', { name: i18n.t('signup.login') })
  expect(loginLink.getAttribute('href')).toBe('/login')
  expect(loginLink.getAttribute('title')).toBeNull()
})

it('validates required fields and preserves validation state after a language selection', async () => {
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  expect(screen.getAllByRole('alert')).toHaveLength(4)
  expect(document.activeElement).toBe(screen.getByLabelText(i18n.t('signup.name')))

  await switchToEnglish(user)

  expect(screen.getAllByRole('alert')).toHaveLength(4)
  expect(document.documentElement.lang).toBe('en')
  expect(localStorage.getItem('nexo.language')).toBe('en')
  expect(signUp).not.toHaveBeenCalled()
})

it.each([
  {
    reason: 'mismatch',
    password: 'secret123',
    confirmation: 'different',
    field: 'confirmPassword',
  },
  {
    reason: 'too short',
    password: 'short',
    confirmation: 'short',
    field: 'password',
  },
  {
    reason: 'too long',
    password: 'a'.repeat(129),
    confirmation: 'a'.repeat(129),
    field: 'password',
  },
] as const)('rejects invalid password data: $reason', async ({ reason, password, confirmation, field }) => {
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })

  if (reason === 'too long') {
    await fillForm(user)
    fireEvent.change(screen.getByLabelText(i18n.t('signup.password'), { exact: true }), { target: { value: password } })
    fireEvent.change(screen.getByLabelText(i18n.t('signup.confirmPassword'), { exact: true }), { target: { value: confirmation } })
  } else {
    await fillForm(user, password, confirmation)
  }

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  const input = screen.getByLabelText(i18n.t(`signup.${field}`), { exact: true })
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(input.getAttribute('aria-describedby')!)).toBe(
    screen.getByRole('alert'),
  )
  expect(signUp).not.toHaveBeenCalled()
})

it('rejects an invalid email and associates the message with the input', async () => {
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })
  await fillForm(user)

  const email = screen.getByLabelText(i18n.t('signup.email'))
  await user.clear(email)
  await user.type(email, 'invalid')

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(email.getAttribute('aria-describedby')!)).toBe(
    screen.getByRole('alert'),
  )
  expect(signUp).not.toHaveBeenCalled()
})

it('shows and hides each password independently', async () => {
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })

  await user.click(
    screen.getByRole('button', {
      name: i18n.t('common.showPassword', {
        field: i18n.t('signup.password').toLowerCase(),
      }),
    }),
  )

  expect(
    screen.getByLabelText<HTMLInputElement>(i18n.t('signup.password'), { exact: true }).type,
  ).toBe('text')
  expect(
    screen.getByLabelText<HTMLInputElement>(i18n.t('signup.confirmPassword'), { exact: true }).type,
  ).toBe('password')

  await user.click(
    screen.getByRole('button', {
      name: i18n.t('common.hidePassword', {
        field: i18n.t('signup.password').toLowerCase(),
      }),
    }),
  )
  await user.click(
    screen.getByRole('button', {
      name: i18n.t('common.showPassword', {
        field: i18n.t('signup.confirmPassword').toLowerCase(),
      }),
    }),
  )

  expect(
    screen.getByLabelText<HTMLInputElement>(i18n.t('signup.password'), { exact: true }).type,
  ).toBe('password')
  expect(
    screen.getByLabelText<HTMLInputElement>(i18n.t('signup.confirmPassword'), { exact: true }).type,
  ).toBe('text')
})

it('submits through the auth client once while pending, then confirms success without navigating', async () => {
  type Response = {
    data: { user: { id: string } }
    error: null
  }

  let complete!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    complete = resolve
  })
  signUp.mockReturnValueOnce(pending)
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })
  await fillForm(user)

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  const submit = screen.getByRole('button', { name: i18n.t('signup.pending') })
  expect(submit.hasAttribute('disabled')).toBe(true)
  expect(screen.getByLabelText(i18n.t('signup.email')).hasAttribute('disabled')).toBe(true)

  await user.click(submit)

  expect(signUp).toHaveBeenCalledTimes(1)
  expect(signUp).toHaveBeenCalledWith({
    name: 'Ana Silva',
    email: 'ana@example.com',
    password: 'secret123',
  })

  await act(async () => complete({ data: { user: { id: 'user-id' } }, error: null }))

  expect(screen.getByRole('status')).toBeDefined()
  expect(
    screen.getByLabelText<HTMLInputElement>(i18n.t('signup.password'), { exact: true }).value,
  ).toBe('')
  expect(
    screen.getByRole('button', { name: i18n.t('signup.created') }).hasAttribute('disabled'),
  ).toBe(true)
})

it.each([
  {
    code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
    status: 422,
    messageKey: 'signup.errors.emailInUse',
  },
  { code: 'RATE_LIMITED', status: 429, messageKey: 'signup.errors.rateLimited' },
  { code: 'UNKNOWN', status: 500, messageKey: 'signup.errors.failed' },
] as const)(
  'handles API errors without exposing internal details: $code',
  async ({ code, status, messageKey }) => {
    const error = { code, status, message: 'Internal database details' }
    signUp.mockResolvedValueOnce({ data: null, error })
    const user = userEvent.setup()
    render(<SignUp />, { wrapper: MemoryRouter })
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

    expect(screen.getByRole('alert').textContent).not.toContain(error.message)
    expect(screen.getByRole('alert').textContent).toBe(i18n.t(messageKey))

    await switchToEnglish(user)

    expect(screen.getByRole('alert').textContent).not.toContain(error.message)
    expect(screen.getByRole('alert').textContent).toBe(i18n.t(messageKey))
    expect(
      screen.getByRole('button', { name: i18n.t('signup.submit') }).hasAttribute('disabled'),
    ).toBe(false)
  },
)

it('recovers from network failures so registration can be retried', async () => {
  signUp.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })
  await fillForm(user)

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  expect(screen.getByRole('alert')).toBeDefined()

  await user.click(screen.getByRole('button', { name: i18n.t('signup.submit') }))

  expect(screen.getByRole('status')).toBeDefined()
})

it('supports language selection by keyboard, Escape and closing the menu outside', async () => {
  const user = userEvent.setup()
  render(<SignUp />, { wrapper: MemoryRouter })
  const trigger = screen.getByRole('button', { name: i18n.t('common.languageSelector') })

  trigger.focus()
  await user.keyboard('{ArrowDown}')

  expect(screen.getByRole('menuitemradio', { checked: true })).toBe(document.activeElement)

  await user.keyboard('{End}')

  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'English' }))

  await user.keyboard('{Home}')

  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { checked: true }))

  await user.keyboard('{ArrowUp}')

  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'English' }))

  await user.keyboard('{ArrowDown}')

  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { checked: true }))

  await user.keyboard('{ArrowDown}{Enter}')

  expect(document.documentElement.lang).toBe('en')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)

  await user.click(screen.getByRole('button', { name: i18n.t('common.languageSelector') }))
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)

  await user.click(trigger)
  await user.click(screen.getByRole('heading'))

  expect(screen.queryByRole('menu')).toBeNull()
})
