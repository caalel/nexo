import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import { ApplicationDetails } from './application-details'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))

const fetch = vi.fn<typeof globalThis.fetch>()
const application = {
  resumeId: null,
  id: 'application-1', title: 'Backend engineer', company: 'Nexo Labs',
  url: 'https://example.com/jobs/1', appliedAt: '2020-03-01',
  timeZone: 'America/Los_Angeles', status: 'HIRED',
  createdAt: '2026-01-02T01:00:00.000Z', updatedAt: '2026-01-02T01:00:00.000Z',
}

beforeEach(async () => {
  fetch.mockReset().mockResolvedValue(Response.json(application))
  vi.stubGlobal('fetch', (url: RequestInfo | URL, init?: RequestInit) => {
    if (new URL(String(url)).pathname.endsWith('/timeline')) {
      return Promise.resolve(Response.json({ timeZone: application.timeZone, events: [] }))
    }
    return fetch(url, init)
  })
  useSession.mockReturnValue({ data: { user: { id: 'owner' } }, isPending: false })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', `/applications/${application.id}`)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('redirects to the list without fetching when the detail route has no ID', async () => {
  window.history.replaceState(null, '', '/missing-id')
  render(
    <Routes>
      <Route path="/missing-id" element={<ApplicationDetails />} />
      <Route path="/applications" element={<h1>{i18n.t('navigation.applications')}</h1>} />
    </Routes>,
    { wrapper: BrowserRouter },
  )

  expect(await screen.findByRole('heading', { name: i18n.t('navigation.applications') })).toBeDefined()
  expect(window.location.pathname).toBe('/applications')
  expect(fetch).not.toHaveBeenCalled()
})

it('loads a direct detail URL with cookies, preserves external links and keeps navigation active', async () => {
  render(<App />, { wrapper: BrowserRouter })

  expect(await screen.findByRole('heading', { level: 1, name: application.title })).toBeDefined()
  expect(screen.getByText(application.company)).toBeDefined()
  const currentStatus = screen.getByRole('region', { name: i18n.t('applicationDetails.currentStatus') })
  expect(within(currentStatus).getByText(i18n.t('applications.statuses.HIRED'))).toBeDefined()
  expect(screen.getByRole('heading', { name: i18n.t('applicationDetails.history') })).toBeDefined()
  const navigation = screen.getByRole('navigation')
  expect(within(navigation).getByRole('link', { name: i18n.t('navigation.applications') }).getAttribute('aria-current')).toBe('page')
  const link = screen.getByRole('link', { name: i18n.t('applications.openLink', { domain: 'example.com' }) })
  expect(link.getAttribute('href')).toBe(application.url)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(link.textContent).toBe('example.com')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe(`/applications/${application.id}`)
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include', signal: expect.any(AbortSignal) })
  expect(within(currentStatus).getByRole('button').getAttribute('aria-haspopup')).toBe('menu')
  expect(within(screen.getByRole('main')).queryByRole('combobox')).toBeNull()
})

it('supports list-to-detail navigation by keyboard and returns to the list', async () => {
  window.history.replaceState(null, '', '/applications')
  fetch.mockResolvedValueOnce(Response.json([application]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const link = await screen.findByRole('link', { name: application.title })

  link.focus()
  await user.keyboard('{Enter}')

  expect(await screen.findByRole('heading', { level: 1, name: application.title })).toBeDefined()
  expect(window.location.pathname).toBe(`/applications/${application.id}`)
  fetch.mockResolvedValueOnce(Response.json([application]))
  await user.click(screen.getByRole('link', { name: i18n.t('applicationDetails.back') }))

  expect(await screen.findByRole('table')).toBeDefined()
  expect(window.location.pathname).toBe('/applications')
})

it.each(['pt-BR', 'en'])('preserves calendar dates and formats timestamps in the application zone in %s', async (language) => {
  await i18n.changeLanguage(language)
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: application.title })
  const dates = screen.getByRole('main').querySelectorAll('time')

  expect(dates[0].getAttribute('datetime')).toBe(application.appliedAt)
  expect(dates[0].textContent).toBe(new Intl.DateTimeFormat(language, { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(`${application.appliedAt}T00:00:00Z`)))
  expect(dates[1].getAttribute('datetime')).toBe(application.updatedAt)
  expect(dates[1].textContent).toBe(new Intl.DateTimeFormat(language, { dateStyle: 'short', timeZone: application.timeZone }).format(new Date(application.updatedAt)))
  expect(screen.getByText(application.timeZone)).toBeDefined()

  await act(async () => { await i18n.changeLanguage(language === 'en' ? 'pt-BR' : 'en') })

  expect(dates[0].textContent).toBe(new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(`${application.appliedAt}T00:00:00Z`)))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('handles absent optional fields without empty links', async () => {
  fetch.mockResolvedValueOnce(Response.json({ ...application, company: null, url: null }))
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: application.title })

  expect(screen.queryByText(application.company)).toBeNull()
  expect(screen.queryByRole('link', { name: /example.com/ })).toBeNull()
  expect(screen.getByText(i18n.t('applicationDetails.notProvided'))).toBeDefined()
})

it.each(['server', 'network'])('shows loading and retries a %s failure', async (failure) => {
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(new Response('Internal details', { status: 500 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const error = await screen.findByRole('alert')

  expect(error.textContent).toContain(i18n.t('applicationDetails.loadFailed'))
  expect(error.textContent).not.toContain('Internal details')
  await user.click(within(error).getByRole('button', { name: i18n.t('applications.retry') }))
  expect(screen.getByRole('status')).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
  await act(async () => complete(Response.json(application)))

  expect(await screen.findByRole('heading', { name: application.title })).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('shows a localized not-found state for the API 404', async () => {
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  render(<App />, { wrapper: BrowserRouter })

  expect(await screen.findByRole('heading', { name: i18n.t('applicationDetails.notFound') })).toBeDefined()
  expect(screen.queryByRole('button', { name: i18n.t('applications.retry') })).toBeNull()
  expect(screen.getByRole('link', { name: i18n.t('applicationDetails.back') }).getAttribute('href')).toBe('/applications')
})

it.each([true, false])('does not fetch without a confirmed session (pending: %s)', (isPending) => {
  useSession.mockReturnValue({ data: null, isPending })
  render(<App />, { wrapper: BrowserRouter })

  expect(fetch).not.toHaveBeenCalled()
  expect(screen.queryByText(application.title)).toBeNull()
  expect(window.location.pathname).toBe(isPending ? `/applications/${application.id}` : '/login')
})

it('aborts the request on sign-out and ignores its late response', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  const signal = fetch.mock.calls[0][1]?.signal
  expect(screen.getByRole('status')).toBeDefined()

  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  await act(async () => complete(Response.json(application)))

  expect(signal?.aborted).toBe(true)
  expect(screen.queryByText(application.title)).toBeNull()
  expect(window.location.pathname).toBe('/login')
})

it('clears the previous user details when the authenticated account changes', async () => {
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: application.title })
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))

  useSession.mockReturnValue({ data: { user: { id: 'other-user' } }, isPending: false })
  rerender(<App />)

  expect(screen.queryByText(application.title)).toBeNull()
  expect(await screen.findByRole('heading', { name: i18n.t('applicationDetails.notFound') })).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('aborts and clears old details when navigating between IDs, ignoring late responses', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  function Navigation() {
    const navigate = useNavigate()
    return (
      <>
        <button onClick={() => navigate('/applications/second')}>Next application</button>
        <App />
      </>
    )
  }
  const user = userEvent.setup()
  render(<Navigation />, { wrapper: BrowserRouter })
  const signal = fetch.mock.calls[0][1]?.signal
  fetch.mockResolvedValueOnce(Response.json({ ...application, id: 'second', title: 'Second role' }))

  await user.click(screen.getByRole('button', { name: 'Next application' }))
  await screen.findByRole('heading', { name: 'Second role' })
  await act(async () => complete(Response.json(application)))

  expect(signal?.aborted).toBe(true)
  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.getByRole('heading', { name: 'Second role' })).toBeDefined()
})
