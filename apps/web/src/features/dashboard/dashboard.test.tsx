import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import * as applicationsApi from '../applications/applications-api'
import type { Application, ApplicationStatus } from '../applications/applications-api'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))

const fetch = vi.fn<typeof globalThis.fetch>()
const application: Application = {
  id: 'application-1', title: 'Backend engineer', company: 'Nexo Labs', resumeId: null, url: null,
  status: 'AWAITING_RESPONSE', appliedAt: '2020-03-01', timeZone: 'America/Sao_Paulo',
  createdAt: '2026-01-02T12:00:00Z', updatedAt: '2026-01-02T12:00:00Z',
}
const opportunities = [
  { id: 'open-1', title: 'Open role', company: null, url: null, archivedAt: null, archiveReason: null, createdAt: application.createdAt, updatedAt: application.updatedAt },
  { id: 'archived-1', title: 'Archived role', company: null, url: null, archivedAt: application.createdAt, archiveReason: null, createdAt: application.createdAt, updatedAt: application.updatedAt },
  { id: 'open-2', title: 'Another open role', company: null, url: null, archivedAt: null, archiveReason: null, createdAt: application.createdAt, updatedAt: application.updatedAt },
]

function deferredResponse() {
  let resolve!: (response: Response) => void
  let reject!: (error: Error) => void
  const promise = new Promise<Response>((complete, fail) => { resolve = complete; reject = fail })

  return { promise, resolve, reject }
}

function metric(key: 'openOpportunities' | 'activeApplications' | 'awaitingResponse' | 'inSelection' | 'offerReceived') {
  return within(screen.getByRole('article', { name: i18n.t(`dashboard.${key}`) }))
}

function recent() {
  return within(screen.getByRole('region', { name: i18n.t('dashboard.recentApplications') }))
}

beforeEach(async () => {
  fetch.mockReset().mockImplementation(async () => Response.json([]))
  vi.stubGlobal('fetch', fetch)
  useSession.mockReturnValue({ data: { user: { id: 'user-id' }, session: { id: 'session-1' } }, isPending: false })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/dashboard')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('preserves the dashboard sections while loading and shows zeros and empty recent applications after success', async () => {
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
  expect(within(recent).queryByText(i18n.t('dashboard.emptyApplications'))).toBeNull()
  expect(within(overview).queryByText('0')).toBeNull()
  expect(within(status).queryByText('0')).toBeNull()

  await within(recent).findByText(i18n.t('dashboard.emptyApplications'))

  for (const key of ['openOpportunities', 'activeApplications', 'awaitingResponse', 'inSelection', 'offerReceived'] as const) {
    expect(metric(key).getByText('0')).toBeDefined()
  }
})

it.each(['opportunities', 'applications'] as const)('starts both sources in parallel and displays %s without waiting for the other', async (first) => {
  const pending = { opportunities: deferredResponse(), applications: deferredResponse() }
  fetch.mockImplementation((url) => pending[new URL(String(url)).pathname.slice(1) as keyof typeof pending].promise)
  render(<App />, { wrapper: BrowserRouter })

  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls.map(([url]) => new URL(String(url)).pathname).sort()).toEqual(['/applications', '/opportunities'])
  for (const [, options] of fetch.mock.calls) {
    expect(options).toMatchObject({ method: 'GET', credentials: 'include', signal: expect.any(AbortSignal) })
  }
  expect(screen.getAllByRole('article')).toHaveLength(5)
  expect(recent().queryByText(i18n.t('dashboard.emptyApplications'))).toBeNull()

  await act(async () => pending[first].resolve(Response.json(first === 'opportunities' ? opportunities : [application])))

  expect(metric(first === 'opportunities' ? 'openOpportunities' : 'activeApplications').getByText(first === 'opportunities' ? '2' : '1')).toBeDefined()
  expect(metric(first === 'opportunities' ? 'activeApplications' : 'openOpportunities').getByText('—')).toBeDefined()
  if (first === 'applications') {
    expect(recent().getByRole('link', { name: application.title })).toBeDefined()
  }

  const second = first === 'opportunities' ? 'applications' : 'opportunities'
  await act(async () => pending[second].resolve(Response.json([])))

  expect(metric(second === 'applications' ? 'activeApplications' : 'openOpportunities').getByText('0')).toBeDefined()
})

it.each([
  ['AWAITING_RESPONSE', 1, 1, 0, 0],
  ['IN_PROGRESS', 1, 0, 1, 0],
  ['OFFER_RECEIVED', 1, 0, 0, 1],
  ['HIRED', 0, 0, 0, 0],
  ['REJECTED', 0, 0, 0, 0],
  ['WITHDRAWN', 0, 0, 0, 0],
  ['NO_RESPONSE', 0, 0, 0, 0],
] as const)('counts %s in the appropriate metrics and includes it in recent applications', async (status, active, awaiting, selection, offers) => {
  fetch.mockImplementation(async (url) => Response.json(new URL(String(url)).pathname === '/applications' ? [{ ...application, status }] : []))
  render(<App />, { wrapper: BrowserRouter })
  const link = await recent().findByRole('link', { name: application.title })

  expect(link.getAttribute('href')).toBe(`/applications/${application.id}`)
  for (const [key, count] of [['activeApplications', active], ['awaitingResponse', awaiting], ['inSelection', selection], ['offerReceived', offers]] as const) {
    expect(metric(key).getByText(String(count))).toBeDefined()
  }
  expect(recent().getByText(i18n.t(`applications.statuses.${status}`))).toBeDefined()
})

it.each(['pt-BR', 'en'])('counts all loaded records and displays the five newest by createdAt without mutating their order in %s', async (language) => {
  await i18n.changeLanguage(language)
  const statuses: ApplicationStatus[] = ['AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE', 'IN_PROGRESS']
  const records = statuses.map((status, index) => ({
    ...application, id: `record-${index}`, title: `Role ${index}`, status,
    company: index === 7 ? null : `Company ${index}`,
    createdAt: `2026-01-${String(index + 1).padStart(2, '0')}T12:00:00Z`,
    appliedAt: `2020-03-${String(8 - index).padStart(2, '0')}`,
  }))
  records.reverse()
  records.push(records.shift()!)
  const originalOrder = records.map((record) => record.id)
  Object.freeze(records)
  vi.spyOn(applicationsApi, 'listApplications').mockResolvedValueOnce(records)
  fetch.mockResolvedValueOnce(Response.json(opportunities))
  render(<App />, { wrapper: BrowserRouter })
  await recent().findByRole('list')

  expect(metric('openOpportunities').getByText('2')).toBeDefined()
  expect(metric('activeApplications').getByText('4')).toBeDefined()
  expect(metric('awaitingResponse').getByText('1')).toBeDefined()
  expect(metric('inSelection').getByText('2')).toBeDefined()
  expect(metric('offerReceived').getByText('1')).toBeDefined()
  const items = recent().getAllByRole('listitem')
  expect(items).toHaveLength(5)
  expect(items.map((item) => within(item).getByRole('link').textContent)).toEqual(['Role 7', 'Role 6', 'Role 5', 'Role 4', 'Role 3'])
  expect(records.map((record) => record.id)).toEqual(originalOrder)
  for (const [offset, item] of items.entries()) {
    const index = 7 - offset
    expect(within(item).getByRole('link').getAttribute('href')).toBe(`/applications/record-${index}`)
    expect(within(item).getByText(i18n.t(`applications.statuses.${statuses[index]}`))).toBeDefined()
    if (index !== 7) {
      expect(within(item).getByText(`Company ${index}`)).toBeDefined()
    }
    const date = within(item).getByText(new Intl.DateTimeFormat(language, { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(`2020-03-0${8 - index}T00:00:00Z`)))
    expect(date.getAttribute('datetime')).toBe(`2020-03-0${8 - index}`)
  }
  expect(items[0].textContent).not.toMatch(/null|undefined/)
  expect(recent().getByRole('link', { name: i18n.t('dashboard.viewAll') }).getAttribute('href')).toBe('/applications')
})

it.each([
  ['opportunities', 'server'], ['opportunities', 'network'],
  ['applications', 'server'], ['applications', 'network'],
] as const)('retries only failed %s after a %s error while retaining the other source', async (failedSource, failure) => {
  fetch.mockImplementation(async (url) => {
    if (new URL(String(url)).pathname === `/${failedSource}`) {
      if (failure === 'network') {
        throw new Error('Internal details')
      }
      return Response.json({ message: 'Internal details' }, { status: 500 })
    }
    return Response.json(failedSource === 'opportunities' ? [application] : opportunities)
  })
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const error = await screen.findByRole('alert')
  const successfulMetric = failedSource === 'opportunities' ? 'activeApplications' : 'openOpportunities'
  const successfulCount = failedSource === 'opportunities' ? '1' : '2'

  expect(error.textContent).toContain(i18n.t(`dashboard.errors.${failedSource}Failed`))
  expect(error.textContent).not.toContain('Internal details')
  expect(metric(successfulMetric).getByText(successfulCount)).toBeDefined()
  expect(metric(failedSource === 'opportunities' ? 'openOpportunities' : 'activeApplications').queryByText('0')).toBeNull()
  expect(recent().queryByText(i18n.t('dashboard.emptyApplications'))).toBeNull()

  const retry = deferredResponse()
  fetch.mockReturnValueOnce(retry.promise)
  await user.click(within(error).getByRole('button', { name: i18n.t('dashboard.retry') }))

  expect(fetch).toHaveBeenCalledTimes(3)
  expect(new URL(String(fetch.mock.calls[2][0])).pathname).toBe(`/${failedSource}`)
  expect(metric(successfulMetric).getByText(successfulCount)).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
  if (failedSource === 'opportunities') {
    expect(recent().getByRole('link', { name: application.title })).toBeDefined()
  }

  await act(async () => retry.resolve(Response.json([])))

  expect(metric(failedSource === 'opportunities' ? 'openOpportunities' : 'activeApplications').getByText('0')).toBeDefined()
  expect(metric(successfulMetric).getByText(successfulCount)).toBeDefined()
  if (failedSource === 'applications') {
    expect(recent().getByText(i18n.t('dashboard.emptyApplications'))).toBeDefined()
  }
})

it('allows both failed sources to recover independently', async () => {
  fetch.mockResolvedValue(new Response(null, { status: 500 }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findAllByRole('alert')

  expect(screen.getAllByRole('alert')).toHaveLength(2)

  fetch.mockResolvedValueOnce(Response.json([application]))
  await user.click(metric('activeApplications').getByRole('button', { name: i18n.t('dashboard.retry') }))

  expect(await recent().findByRole('link', { name: application.title })).toBeDefined()
  expect(screen.getAllByRole('alert')).toHaveLength(1)

  fetch.mockResolvedValueOnce(Response.json(opportunities))
  await user.click(metric('openOpportunities').getByRole('button', { name: i18n.t('dashboard.retry') }))

  expect(await metric('openOpportunities').findByText('2')).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(4)
})

it.each([true, false])('does not request dashboard data without a confirmed session (pending: %s)', (isPending) => {
  useSession.mockReturnValue({ data: null, isPending })
  render(<App />, { wrapper: BrowserRouter })

  expect(fetch).not.toHaveBeenCalled()
  expect(screen.queryByRole('article')).toBeNull()
})

it.each(['resolve', 'reject'] as const)('aborts both requests when signing out and ignores late %s', async (completion) => {
  const pending = [deferredResponse(), deferredResponse()]
  fetch.mockReturnValueOnce(pending[0].promise).mockReturnValueOnce(pending[1].promise)
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  const signals = fetch.mock.calls.map(([, options]) => options?.signal)

  expect(signals).toHaveLength(2)

  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)

  expect(signals.every((signal) => signal?.aborted)).toBe(true)

  await act(async () => {
    for (const response of pending) {
      if (completion === 'resolve') {
        response.resolve(Response.json([application]))
      } else {
        response.reject(new Error('Aborted request'))
      }
    }
  })

  expect(window.location.pathname).toBe('/login')
  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each(['user', 'session'] as const)('discards loaded data and outstanding responses when the %s changes', async (change) => {
  const staleApplications = deferredResponse()
  const currentOpportunities = deferredResponse()
  const currentApplications = deferredResponse()
  fetch.mockResolvedValueOnce(Response.json(opportunities)).mockReturnValueOnce(staleApplications.promise)
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await metric('openOpportunities').findByText('2')
  const oldSignals = fetch.mock.calls.map(([, options]) => options?.signal)
  fetch.mockReturnValueOnce(currentOpportunities.promise).mockReturnValueOnce(currentApplications.promise)
  useSession.mockReturnValue({
    data: { user: { id: change === 'user' ? 'different-user' : 'user-id' }, session: { id: 'new-session' } },
    isPending: false,
  })

  rerender(<App />)

  expect(oldSignals.every((signal) => signal?.aborted)).toBe(true)
  expect(metric('openOpportunities').queryByText('2')).toBeNull()
  expect(metric('openOpportunities').getByText('—')).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(4)

  await act(async () => staleApplications.resolve(Response.json([application])))

  expect(recent().queryByRole('link', { name: application.title })).toBeNull()
  expect(metric('activeApplications').getByText('—')).toBeDefined()

  await act(async () => {
    currentOpportunities.resolve(Response.json([]))
    currentApplications.resolve(Response.json([]))
  })

  expect(metric('openOpportunities').getByText('0')).toBeDefined()
  expect(metric('activeApplications').getByText('0')).toBeDefined()
  expect(recent().getByText(i18n.t('dashboard.emptyApplications'))).toBeDefined()
})

it('ignores listing search and status controls when loading dashboard metrics', async () => {
  fetch.mockImplementation(async (url) => Response.json(new URL(String(url)).pathname === '/applications' ? [application, { ...application, id: 'offer', status: 'OFFER_RECEIVED' }] : opportunities))
  window.history.replaceState(null, '', '/applications')
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  await user.type(screen.getByRole('searchbox'), 'unmatched')
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applications.filterStatus') }), 'REJECTED')

  await user.click(screen.getByRole('link', { name: i18n.t('navigation.dashboard') }))

  expect(await metric('activeApplications').findByText('2')).toBeDefined()
  expect(metric('openOpportunities').getByText('2')).toBeDefined()
  expect(recent().getAllByRole('listitem')).toHaveLength(2)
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
