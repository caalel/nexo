import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from './i18n'
import App from './App'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('./lib/auth-client', () => ({ authClient: { useSession } }))

beforeEach(() => {
  useSession.mockReturnValue({ data: null, isPending: false })
})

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

it.each(['/dashboard', '/login', '/signup'])(
  'shows only session loading at %s without redirecting', (path) => {
    useSession.mockReturnValue({ data: null, isPending: true })
    window.history.replaceState(null, '', path)
    const historyLength = window.history.length

    render(<App />, { wrapper: BrowserRouter })

    expect(screen.getByRole('status').textContent).toBe(i18n.t('common.loading'))
    expect(screen.queryByRole('form')).toBeNull()
    expect(screen.getByRole('main').textContent).toBe(i18n.t('common.loading'))
    expect(window.location.pathname).toBe(path)
    expect(window.history.length).toBe(historyLength)
  },
)

it.each([
  { path: '/dashboard', authenticated: false, destination: '/login' },
  { path: '/dashboard', authenticated: true, destination: '/dashboard' },
  { path: '/login', authenticated: true, destination: '/dashboard' },
  { path: '/signup', authenticated: true, destination: '/dashboard' },
  { path: '/', authenticated: true, destination: '/dashboard' },
])('resolves $path to $destination without adding a history entry', ({ path, authenticated, destination }) => {
  useSession.mockReturnValue({
    data: authenticated ? { user: { id: 'user-id' } } : null,
    isPending: false,
  })
  window.history.replaceState(null, '', path)
  const historyLength = window.history.length

  render(<App />, { wrapper: BrowserRouter })

  expect(window.location.pathname).toBe(destination)
  expect(window.history.length).toBe(historyLength)
})

it('recovers a session at dashboard initialization without redirecting before it resolves', () => {
  useSession.mockReturnValue({ data: null, isPending: true })
  window.history.replaceState(null, '', '/dashboard')
  const historyLength = window.history.length
  const { rerender } = render(<App />, { wrapper: BrowserRouter })

  expect(window.location.pathname).toBe('/dashboard')
  expect(screen.getByRole('status')).toBeDefined()

  useSession.mockReturnValue({ data: { user: { id: 'user-id' } }, isPending: false })
  rerender(<App />)

  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('form')).toBeNull()
  expect(screen.getByRole('main')).toBeDefined()
  expect(window.location.pathname).toBe('/dashboard')
  expect(window.history.length).toBe(historyLength)
})
