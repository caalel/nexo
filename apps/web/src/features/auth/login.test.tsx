import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { i18n } from '../../i18n'
import { Login } from './login'

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
})

afterEach(cleanup)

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
})
