import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'

vi.mock('../../lib/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'user-id' } }, isPending: false }),
  },
}))

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])))
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/dashboard')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('renders the dashboard sections, unavailable metrics and an empty recent-applications state', () => {
  render(<App />, { wrapper: BrowserRouter })

  expect(screen.getByRole('heading', { level: 1, name: i18n.t('dashboard.overview') })).toBeDefined()
  const overview = screen.getByRole('region', { name: i18n.t('dashboard.overview') })
  expect(within(overview).getByText(i18n.t('dashboard.openOpportunities'))).toBeDefined()
  expect(within(overview).getByText(i18n.t('dashboard.activeApplications'))).toBeDefined()
  expect(within(overview).getAllByText('—')).toHaveLength(2)

  const status = screen.getByRole('region', { name: i18n.t('dashboard.applicationStatus') })
  for (const key of ['awaitingResponse', 'inSelection', 'offerReceived'] as const) {
    expect(within(status).getByText(i18n.t(`dashboard.${key}`))).toBeDefined()
  }
  expect(within(status).getAllByText('—')).toHaveLength(3)
  expect(within(status).queryByRole('link')).toBeNull()
  expect(within(status).queryByRole('button')).toBeNull()

  const recent = screen.getByRole('region', { name: i18n.t('dashboard.recentApplications') })
  expect(within(recent).getByText(i18n.t('dashboard.emptyApplications'))).toBeDefined()
})

it.each([
  { key: 'viewOpportunities', path: '/opportunities', title: 'navigation.opportunities' },
  { key: 'viewApplications', path: '/applications', title: 'navigation.applications' },
  { key: 'viewAll', path: '/applications', title: 'navigation.applications' },
] as const)('navigates through the dashboard link: $key', async ({ key, path, title }) => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const link = within(screen.getByRole('main')).getByRole('link', { name: i18n.t(`dashboard.${key}`) })

  expect(link.getAttribute('href')).toBe(path)

  await user.click(link)

  expect(window.location.pathname).toBe(path)
  expect(screen.getByRole('heading', { name: i18n.t(title) })).toBeDefined()
})
