import { act, cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import { ApplicationHistory } from './application-history'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))

const application = {
  resumeId: null,
  id: 'one', title: 'Engineer', company: null, url: null, appliedAt: '2020-01-01',
  timeZone: 'America/Los_Angeles', status: 'HIRED',
  createdAt: '2020-01-01T12:00:00Z', updatedAt: '2020-01-01T12:00:00Z',
}
const timeline = {
  timeZone: application.timeZone,
  events: [
    { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt: application.appliedAt },
    { type: 'STATUS_CHANGED', sequence: 1, createdAt: '2020-01-02T01:00:00Z', fromStatus: 'AWAITING_RESPONSE', toStatus: 'HIRED' },
    { type: 'NOTE_CREATED', sequence: 2, id: 'note', createdAt: '2020-01-02T01:00:00Z', content: 'Real note\nSecond line' },
  ],
}
const fetch = vi.fn<typeof globalThis.fetch>()
const historyRequest = vi.fn<typeof globalThis.fetch>()
const statusRequest = vi.fn<typeof globalThis.fetch>()

beforeEach(async () => {
  historyRequest.mockReset().mockImplementation(async () => Response.json(timeline))
  statusRequest.mockReset().mockImplementation(async () => Response.json({ ...application, status: 'IN_PROGRESS' }))
  fetch.mockReset().mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/timeline')) { return historyRequest(url, init) }
    if (path.endsWith('/status')) { return statusRequest(url, init) }
    return Response.json(application)
  })
  vi.stubGlobal('fetch', fetch)
  useSession.mockReturnValue({ data: { user: { id: 'owner' } }, isPending: false })
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/applications/one')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function openStatus() {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: /Contratado/ })
  await user.click(trigger)
  return { user, trigger }
}

it('opens on the selected option, supports arrows, Escape and outside focus', async () => {
  const { user, trigger } = await openStatus()
  expect(screen.getByRole('menuitemradio', { checked: true }).textContent).toContain('Contratado')
  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { checked: true }))
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Rejeitada' }))
  await user.keyboard('{Home}')
  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Aguardando retorno' }))
  await user.keyboard('{End}{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  await user.click(screen.getByRole('heading', { name: application.title }))
  expect(screen.queryByRole('menu')).toBeNull()
})

it('uses viewport space instead of a fixed menu height and opens above when needed', async () => {
  const { trigger } = await openStatus()
  Object.defineProperty(screen.getByRole('menu'), 'scrollHeight', { configurable: true, value: 450 })
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ top: 650, bottom: 694, left: 0, right: 200, width: 200, height: 44, x: 0, y: 650, toJSON: () => ({}) })
  await act(async () => window.dispatchEvent(new Event('resize')))
  const menu = screen.getByRole('menu')
  expect(menu.style.maxHeight).toBe('634px')
  expect(menu.parentElement?.style.bottom).toBe('calc(100% + 8px)')
})

it('updates continuation hints as the menu scrolls', async () => {
  await openStatus()
  const menu = screen.getByRole('menu')
  Object.defineProperty(menu, 'scrollHeight', { configurable: true, value: 450 })
  Object.defineProperty(menu, 'clientHeight', { configurable: true, value: 200 })
  await act(async () => menu.dispatchEvent(new Event('scroll')))
  expect(screen.getByText(i18n.t('applicationDetails.moreBelow'), { exact: false })).toBeDefined()
  menu.scrollTop = 250
  await act(async () => menu.dispatchEvent(new Event('scroll')))
  expect(screen.queryByText(i18n.t('applicationDetails.moreBelow'), { exact: false })).toBeNull()
  expect(screen.getByText(i18n.t('applicationDetails.moreAbove'), { exact: false })).toBeDefined()
})

it('removes continuation hints when resizing makes all options fit', async () => {
  await openStatus()
  const menu = screen.getByRole('menu')
  Object.defineProperty(menu, 'scrollHeight', {
    configurable: true,
    get: () => 450 + (menu.textContent?.includes(i18n.t('applicationDetails.moreBelow')) ? 16 : 0),
  })
  Object.defineProperty(menu, 'clientHeight', {
    configurable: true,
    get: () => Math.min(menu.scrollHeight, Number.parseFloat(menu.style.maxHeight)),
  })
  vi.stubGlobal('innerHeight', 220)
  await act(async () => window.dispatchEvent(new Event('resize')))
  expect(screen.getByText(i18n.t('applicationDetails.moreBelow'), { exact: false })).toBeDefined()

  vi.stubGlobal('innerHeight', 470)
  await act(async () => window.dispatchEvent(new Event('resize')))

  expect(screen.queryByText(i18n.t('applicationDetails.moreBelow'), { exact: false })).toBeNull()
  expect(screen.queryByText(i18n.t('applicationDetails.moreAbove'), { exact: false })).toBeNull()
})

it('does not request or add events when selecting the current status', async () => {
  const { user, trigger } = await openStatus()
  await user.click(screen.getByRole('menuitemradio', { checked: true }))
  expect(statusRequest).not.toHaveBeenCalled()
  expect(historyRequest).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(trigger)
})

it('reopens HIRED only after confirmation and refreshes persisted history', async () => {
  let resolve!: (response: Response) => void
  statusRequest.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const { user, trigger } = await openStatus()
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  expect(trigger.textContent).toContain('Contratado')
  expect(trigger.getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: i18n.t('applicationDetails.moreActions') }).hasAttribute('disabled')).toBe(true)
  await user.click(trigger)
  expect(screen.queryByRole('menu')).toBeNull()
  expect(statusRequest).toHaveBeenCalledTimes(1)
  expect(statusRequest.mock.calls[0][1]).toMatchObject({ method: 'PATCH', credentials: 'include', body: JSON.stringify({ status: 'IN_PROGRESS' }) })
  await act(async () => resolve(Response.json({ ...application, status: 'IN_PROGRESS' })))
  await waitFor(() => expect(trigger.textContent).toContain('Em seleção'))
  await waitFor(() => expect(historyRequest).toHaveBeenCalledTimes(2))
})

it('keeps the previous status on failure and allows retry', async () => {
  statusRequest.mockResolvedValueOnce(new Response(null, { status: 500 }))
  const { user, trigger } = await openStatus()
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(trigger.textContent).toContain('Contratado')
  expect(historyRequest).toHaveBeenCalledTimes(1)
  await user.click(trigger)
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  await waitFor(() => expect(trigger.textContent).toContain('Em seleção'))
})

it('presents real events in descending sequence without mutating the API order', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const list = await screen.findByRole('list', { name: 'Histórico' })
  const events = within(list).getAllByRole('listitem')
  expect(events[0].textContent).toContain('Real note')
  expect(events[1].textContent).toContain('Aguardando retorno')
  expect(events[1].textContent).toContain('Contratado')
  expect(events[2].querySelector('time')?.getAttribute('datetime')).toBe('2020-01-01')
  expect(events[2].textContent).toContain('Status inicial: Aguardando retorno')
  expect(events[1].querySelector('time')?.textContent).toBe(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: application.timeZone }).format(new Date('2020-01-02T01:00:00Z')))
  expect(timeline.events[0].sequence).toBe(0)
})

it('isolates history failure after a successful status change and retries history alone', async () => {
  const { user, trigger } = await openStatus()
  historyRequest.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  const error = await screen.findByRole('alert')
  expect(trigger.textContent).toContain('Em seleção')
  await user.click(within(error).getByRole('button'))
  expect(await screen.findByRole('list', { name: 'Histórico' })).toBeDefined()
  expect(statusRequest).toHaveBeenCalledTimes(1)
  expect(historyRequest).toHaveBeenCalledTimes(3)
})

it('aborts status and history on account change and ignores late responses', async () => {
  let resolveStatus!: (response: Response) => void
  let resolveHistory!: (response: Response) => void
  historyRequest.mockReturnValueOnce(new Promise((done) => { resolveHistory = done }))
  statusRequest.mockReturnValueOnce(new Promise((done) => { resolveStatus = done }))
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: /Contratado/ }))
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  expect(historyRequest.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(statusRequest.mock.calls[0][1]?.signal?.aborted).toBe(true)
  await act(async () => {
    resolveStatus(Response.json({ ...application, status: 'IN_PROGRESS' }))
    resolveHistory(Response.json(timeline))
  })
  expect(screen.queryByText('Real note')).toBeNull()
  expect(window.location.pathname).toBe('/login')
})

it.each(['REJECTED', 'WITHDRAWN', 'NO_RESPONSE'] as const)('allows reopening %s', async (status) => {
  fetch.mockResolvedValueOnce(Response.json({ ...application, status }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applicationDetails.selectStatus', { status: i18n.t(`applications.statuses.${status}`) }) }))

  await user.click(screen.getByRole('menuitemradio', { name: i18n.t('applications.statuses.IN_PROGRESS') }))

  await waitFor(() => expect(historyRequest).toHaveBeenCalledTimes(2))
  expect(statusRequest).toHaveBeenCalledTimes(1)
})

it('opens from the keyboard and closes on Tab leaving the control', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: /Contratado/ })
  trigger.focus()

  await user.keyboard('{ArrowDown}')
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(7)
  await user.tab()

  expect(screen.queryByRole('menu')).toBeNull()
})

it.each(['network', 'missing'])('shows a localized status error for %s failures in English', async (failure) => {
  await i18n.changeLanguage('en')
  if (failure === 'network') {
    statusRequest.mockRejectedValueOnce(new Error('Private error'))
  } else {
    statusRequest.mockResolvedValueOnce(new Response(null, { status: 404 }))
  }
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: /Hired/ })
  await user.click(trigger)
  expect(screen.getByRole('group', { name: 'Open' })).toBeDefined()
  expect(screen.getByRole('group', { name: 'Closed' })).toBeDefined()

  await user.click(screen.getByRole('menuitemradio', { name: 'In selection' }))

  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('applicationDetails.statusFailed'))
  expect(trigger.textContent).toContain('Hired')
})

it('keeps other actions available while history loads, fails and retries to empty', async () => {
  let resolve!: (response: Response) => void
  historyRequest.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  expect(await screen.findByRole('button', { name: i18n.t('applicationDetails.edit') })).toBeDefined()
  expect(screen.getByRole('status').textContent).toBe(i18n.t('applicationDetails.historyLoading'))

  await act(async () => resolve(new Response(null, { status: 500 })))
  const error = await screen.findByRole('alert')
  historyRequest.mockResolvedValueOnce(Response.json({ timeZone: 'UTC', events: [] }))
  await user.click(within(error).getByRole('button'))

  expect(await screen.findByText(i18n.t('applicationDetails.historyEmpty'))).toBeDefined()
  expect(statusRequest).not.toHaveBeenCalled()
})

it('cancels an older history refresh and ignores its late result', async () => {
  let resolve!: (response: Response) => void
  historyRequest.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const historyProps = { currentStatus: 'HIRED' as const, unavailable: false, beginOperation: vi.fn(() => true), endOperation: vi.fn(), onUndone: vi.fn(), onNotesChanged: vi.fn() }
  const { rerender } = render(<ApplicationHistory id="one" revision={0} {...historyProps} />)

  rerender(<ApplicationHistory id="one" revision={1} {...historyProps} />)
  expect(await screen.findByText('Real note\nSecond line', { collapseWhitespace: false })).toBeDefined()
  expect(historyRequest.mock.calls[0][1]?.signal?.aborted).toBe(true)
  await act(async () => resolve(Response.json({ timeZone: 'UTC', events: [] })))

  expect(screen.queryByText(i18n.t('applicationDetails.historyEmpty'))).toBeNull()
  expect(screen.getByRole('list')).toBeDefined()
})
