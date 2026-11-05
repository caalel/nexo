import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import { Login } from './login'

const { signIn, useSession } = vi.hoisted(() => ({ signIn: vi.fn(), useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { signIn: { email: signIn }, useSession } }))

beforeEach(async () => {
  vi.resetAllMocks()
  useSession.mockReturnValue({ data: null, isPending: false })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  signIn.mockResolvedValue({ data: { user: { id: 'user-id' } }, error: null })
})

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(i18n.t('login.email')), ' ana@example.com ')
  await user.type(screen.getByLabelText(i18n.t('login.password'), { exact: true }), 'secret123')
}

it('renders required login fields and a link to the existing registration page', () => {
  render(<Login />, { wrapper: MemoryRouter })

  const email = screen.getByLabelText(i18n.t('login.email'))
  const password = screen.getByLabelText(i18n.t('login.password'), { exact: true })

  expect(email.hasAttribute('required')).toBe(true)
  expect(email.getAttribute('autocomplete')).toBe('email')
  expect(password.hasAttribute('required')).toBe(true)
  expect(password.getAttribute('autocomplete')).toBe('current-password')
  expect(password.getAttribute('type')).toBe('password')
  expect(screen.getByRole('link', { name: i18n.t('login.signup') }).getAttribute('href')).toBe('/signup')
})

it('validates required fields, focuses email and updates displayed errors when language changes', async () => {
  const user = userEvent.setup()
  render(<Login />, { wrapper: MemoryRouter })

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
    i18n.t('login.errors.emailRequired'),
    i18n.t('login.errors.passwordRequired'),
  ])
  expect(document.activeElement).toBe(screen.getByLabelText(i18n.t('login.email')))
  expect(signIn).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: i18n.t('common.languageSelector') }))
  await user.click(screen.getByRole('menuitemradio', { checked: false }))

  expect(i18n.resolvedLanguage).toBe('en')
  expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
    i18n.t('login.errors.emailRequired'),
    i18n.t('login.errors.passwordRequired'),
  ])
})

it('rejects an invalid email and associates its error with the focused input', async () => {
  const user = userEvent.setup()
  render(<Login />, { wrapper: MemoryRouter })
  const email = screen.getByLabelText(i18n.t('login.email'))
  await user.type(email, 'invalid')
  await user.type(screen.getByLabelText(i18n.t('login.password'), { exact: true }), 'secret')

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t('login.errors.emailInvalid'))
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(email.getAttribute('aria-describedby')!)).toBe(screen.getByRole('alert'))
  expect(document.activeElement).toBe(email)
  expect(signIn).not.toHaveBeenCalled()
})

it('focuses password when email is valid and accepts corrected local data', async () => {
  const user = userEvent.setup()
  render(<Login />, { wrapper: MemoryRouter })
  await user.type(screen.getByLabelText(i18n.t('login.email')), 'ana@example.com')

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  const password = screen.getByLabelText(i18n.t('login.password'), { exact: true })
  expect(document.activeElement).toBe(password)
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('login.errors.passwordRequired'))

  await user.type(password, 'secret')
  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
  expect(signIn).toHaveBeenCalledTimes(1)
})

it('blocks immediate duplicate submissions, disables the form while pending and replaces login with dashboard on success', async () => {
  type Response = { data: { user: { id: string } }; error: null }
  let complete!: (response: Response) => void
  signIn.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      complete = resolve
    }),
  )
  const user = userEvent.setup()
  window.history.replaceState(null, '', '/login')
  render(<App />, { wrapper: BrowserRouter })
  await fillForm(user)
  const form = screen.getByRole('form')
  const historyLength = window.history.length

  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })

  expect(signIn).toHaveBeenCalledTimes(1)
  expect(signIn).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secret123' })
  expect(form.getAttribute('aria-busy')).toBe('true')
  expect(screen.getByLabelText(i18n.t('login.email')).hasAttribute('disabled')).toBe(true)
  expect(screen.getByLabelText(i18n.t('login.password'), { exact: true }).hasAttribute('disabled')).toBe(true)
  const submit = screen.getByRole('button', { name: i18n.t('login.pending') })
  expect(submit.hasAttribute('disabled')).toBe(true)

  await user.click(submit)

  expect(signIn).toHaveBeenCalledTimes(1)

  await act(async () => {
    useSession.mockReturnValue({ data: { user: { id: 'user-id' } }, isPending: false })
    complete({ data: { user: { id: 'user-id' } }, error: null })
  })

  expect(window.location.pathname).toBe('/dashboard')
  expect(window.history.length).toBe(historyLength)
  expect(screen.queryByRole('form')).toBeNull()
})

it.each([
  { code: 'INVALID_EMAIL_OR_PASSWORD', status: 401, key: 'login.errors.invalidCredentials' },
  { code: 'RATE_LIMITED', status: 429, key: 'login.errors.rateLimited' },
  { code: 'UNKNOWN', status: 500, key: 'login.errors.failed' },
] as const)('maps authentication errors safely: $code', async ({ code, status, key }) => {
  const error = { code, status, message: 'Internal database details' }
  signIn.mockResolvedValueOnce({ data: null, error })
  const user = userEvent.setup()
  render(<Login />, { wrapper: MemoryRouter })
  await fillForm(user)

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t(key))
  expect(screen.getByRole('alert').textContent).not.toContain(error.message)
  expect(screen.getByRole('button', { name: i18n.t('login.submit') }).hasAttribute('disabled')).toBe(false)
  expect(screen.getByLabelText(i18n.t('login.email')).hasAttribute('disabled')).toBe(false)

  await user.click(screen.getByRole('button', { name: i18n.t('common.languageSelector') }))
  await user.click(screen.getByRole('menuitemradio', { checked: false }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t(key))
  expect(screen.getByRole('alert').textContent).not.toContain(error.message)
})

it('reports connection failures safely and allows retrying', async () => {
  signIn.mockRejectedValueOnce(new TypeError('Internal connection details'))
  const user = userEvent.setup()
  render(<Login />, { wrapper: MemoryRouter })
  await fillForm(user)

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t('login.errors.network'))
  expect(screen.getByRole('alert').textContent).not.toContain('Internal connection details')

  await user.click(screen.getByRole('button', { name: i18n.t('login.submit') }))

  expect(signIn).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
})
