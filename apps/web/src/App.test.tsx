import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import { i18n } from './i18n'
import App from './App'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

it.each([
  { path: '/', title: 'login.title' },
  { path: '/login', title: 'login.title' },
  { path: '/signup', title: 'signup.title' },
] as const)('renders the appropriate page at $path', ({ path, title }) => {
  window.history.replaceState(null, '', path)

  render(<App />, { wrapper: BrowserRouter })

  expect(screen.getByRole('heading', { name: i18n.t(title) })).toBeDefined()
  expect(window.location.pathname).toBe(path === '/' ? '/login' : path)
})

it('renders a not-found response for unknown routes', () => {
  window.history.replaceState(null, '', '/unknown')

  render(<App />, { wrapper: BrowserRouter })

  expect(screen.getByRole('heading', { name: i18n.t('notFound.title') })).toBeDefined()
  expect(screen.queryByRole('form')).toBeNull()
  expect(window.location.pathname).toBe('/unknown')
})

it('navigates between login and registration within the application', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '/login')
  render(<App />, { wrapper: BrowserRouter })

  await user.click(screen.getByRole('link', { name: i18n.t('login.signup') }))

  expect(screen.getByRole('heading', { name: i18n.t('signup.title') })).toBeDefined()
  expect(window.location.pathname).toBe('/signup')

  await user.click(screen.getByRole('link', { name: i18n.t('signup.login') }))

  expect(screen.getByRole('heading', { name: i18n.t('login.title') })).toBeDefined()
  expect(window.location.pathname).toBe('/login')
})
