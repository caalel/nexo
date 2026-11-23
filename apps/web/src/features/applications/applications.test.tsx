import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))

const fetch = vi.fn<typeof globalThis.fetch>()
const application = {
  id: 'application-1',
  title: 'Backend engineer',
  company: 'Nexo Labs',
  url: 'https://example.com/jobs/1',
  appliedAt: '2020-03-01',
  timeZone: 'America/Sao_Paulo',
  status: 'AWAITING_RESPONSE',
  createdAt: '2026-01-02T12:00:00.000Z',
  updatedAt: '2026-01-02T12:00:00.000Z',
}

beforeEach(async () => {
  fetch.mockReset().mockResolvedValue(Response.json([]))
  vi.stubGlobal('fetch', fetch)
  useSession.mockReturnValue({ data: { user: { id: 'user-id' } }, isPending: false })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/applications')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('loads applications with session cookies and displays the table in API order', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  render(<App />, { wrapper: BrowserRouter })

  expect(screen.getByRole('status').textContent).toBe(i18n.t('common.loading'))
  expect(screen.queryByRole('table')).toBeNull()

  await act(async () => complete(Response.json([
    application,
    { ...application, id: 'application-2', title: 'API engineer', company: null, url: null, appliedAt: '2020-02-29', status: 'IN_PROGRESS' },
  ])))

  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Candidaturas')
  expect(screen.getByText('Acompanhe suas candidaturas e o andamento dos processos seletivos.')).toBeDefined()
  const table = screen.getByRole('table', { name: i18n.t('navigation.applications') })
  expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
    .toEqual(['Candidatura', 'Status', 'Data'])
  const rows = within(table).getAllByRole('row').slice(1)
  expect(within(rows[0]).getByText(application.title)).toBeDefined()
  expect(within(rows[0]).getByText(application.company)).toBeDefined()
  const secondRowCells = within(rows[1]).getAllByRole('cell')
  expect(within(secondRowCells[0]).getByText('API engineer')).toBeDefined()
  expect(within(rows[0]).getByText('Aguardando retorno')).toBeDefined()
  expect(within(rows[1]).getByText('Em seleção')).toBeDefined()
  const firstRowDates = within(rows[0]).getAllByText('01/03/2020')
  const secondRowDates = within(rows[1]).getAllByText('29/02/2020')
  expect(firstRowDates).toHaveLength(2)
  expect(secondRowDates).toHaveLength(2)
  for (const date of firstRowDates) {
    expect(date.getAttribute('datetime')).toBe('2020-03-01')
  }
  for (const date of secondRowDates) {
    expect(date.getAttribute('datetime')).toBe('2020-02-29')
  }
  expect(within(table).queryByRole('link')).toBeNull()
  expect(within(table).queryByRole('button')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(String(fetch.mock.calls[0][0])).toBe(new URL('/applications', import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'GET', signal: expect.any(AbortSignal) })
})

it('reformats application dates when the active language changes', async () => {
  const appliedAt = '2026-11-07'
  fetch.mockResolvedValueOnce(Response.json([{ ...application, appliedAt }]))
  render(<App />, { wrapper: BrowserRouter })
  const table = within(await screen.findByRole('table'))

  const portugueseDates = table.getAllByText('07/11/2026')
  expect(portugueseDates).toHaveLength(2)
  for (const date of portugueseDates) {
    expect(date.getAttribute('datetime')).toBe(appliedAt)
  }

  await act(async () => { await i18n.changeLanguage('en') })

  const englishDates = table.getAllByText('11/7/26')
  expect(englishDates).toHaveLength(2)
  for (const date of englishDates) {
    expect(date.getAttribute('datetime')).toBe(appliedAt)
  }

  await act(async () => { await i18n.changeLanguage('pt-BR') })

  const restoredPortugueseDates = table.getAllByText('07/11/2026')
  expect(restoredPortugueseDates).toHaveLength(2)
  for (const date of restoredPortugueseDates) {
    expect(date.getAttribute('datetime')).toBe(appliedAt)
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([
  ['AWAITING_RESPONSE', 1, 0, 0],
  ['IN_PROGRESS', 1, 0, 0],
  ['OFFER_RECEIVED', 0, 1, 0],
  ['REJECTED', 0, 0, 1],
  ['WITHDRAWN', 0, 0, 1],
  ['HIRED', 0, 0, 1],
  ['NO_RESPONSE', 0, 0, 1],
] as const)('classifies %s in the appropriate summary indicator', async (status, open, offers, closed) => {
  fetch.mockResolvedValueOnce(Response.json([{ ...application, status }]))
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')

  for (const [label, count] of [['Total', 1], ['Em aberto', open], ['Propostas', offers], ['Encerradas', closed]] as const) {
    expect(within(screen.getByRole('article', { name: label })).getByText(String(count))).toBeDefined()
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('updates the four summary indicators after the list arrives and translates their labels', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  render(<App />, { wrapper: BrowserRouter })

  expect(screen.queryByRole('article', { name: 'Total' })).toBeNull()

  const statuses = ['AWAITING_RESPONSE', 'IN_PROGRESS', 'IN_PROGRESS', 'OFFER_RECEIVED', 'REJECTED', 'WITHDRAWN', 'HIRED', 'NO_RESPONSE']
  await act(async () => complete(Response.json(statuses.map((status, index) => ({
    ...application, id: `application-${index}`, status,
  })))))

  for (const [label, count] of [['Total', 8], ['Em aberto', 3], ['Propostas', 1], ['Encerradas', 4]] as const) {
    expect(within(screen.getByRole('article', { name: label })).getByText(String(count))).toBeDefined()
  }

  await act(async () => { await i18n.changeLanguage('en') })

  for (const [label, count] of [['Total', 8], ['Open', 3], ['Offers', 1], ['Closed', 4]] as const) {
    expect(within(screen.getByRole('article', { name: label })).getByText(String(count))).toBeDefined()
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('renders an empty state without a table or a create action', async () => {
  render(<App />, { wrapper: BrowserRouter })

  expect(await screen.findByRole('heading', { name: 'Nenhuma candidatura para exibir' })).toBeDefined()
  for (const label of ['Total', 'Em aberto', 'Propostas', 'Encerradas']) {
    expect(within(screen.getByRole('article', { name: label })).getByText('0')).toBeDefined()
  }
  expect(screen.queryByRole('table')).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
})

it.each(['server', 'network'] as const)('retries a %s failure and shows loading until the retry completes', async (failure) => {
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 500 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const error = await screen.findByRole('alert')

  expect(error.textContent).not.toContain('Internal details')
  expect(screen.queryByRole('table')).toBeNull()

  await user.click(within(error).getByRole('button'))

  expect(screen.getByRole('status')).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()

  await act(async () => complete(Response.json([application])))

  expect(await screen.findByRole('table')).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('displays all supported statuses with readable Portuguese labels', async () => {
  const statuses = [
    ['AWAITING_RESPONSE', 'Aguardando retorno'],
    ['IN_PROGRESS', 'Em seleção'],
    ['OFFER_RECEIVED', 'Proposta recebida'],
    ['REJECTED', 'Rejeitada'],
    ['WITHDRAWN', 'Desistência'],
    ['HIRED', 'Contratado'],
    ['NO_RESPONSE', 'Sem retorno'],
  ] as const
  fetch.mockResolvedValueOnce(Response.json(statuses.map(([status], index) => ({
    ...application, id: `application-${index}`, title: `Role ${index}`, status,
  }))))
  render(<App />, { wrapper: BrowserRouter })

  const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1)

  expect(rows).toHaveLength(statuses.length)
  for (const [index, [, label]] of statuses.entries()) {
    expect(within(rows[index]).getAllByRole('cell')[1].textContent).toBe(label)
  }
})

it.each(['America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati'])(
  'preserves the calendar date for an application stored with %s', async (timeZone) => {
    fetch.mockResolvedValueOnce(Response.json([{ ...application, timeZone, appliedAt: '2020-01-01' }]))
    render(<App />, { wrapper: BrowserRouter })

    const table = await screen.findByRole('table')

    const dates = within(table).getAllByText('01/01/2020')
    expect(dates).toHaveLength(2)
    for (const date of dates) {
      expect(date.getAttribute('datetime')).toBe('2020-01-01')
    }
  },
)

it.each([true, false])('does not request applications without a confirmed session (pending: %s)', (isPending) => {
  useSession.mockReturnValue({ data: null, isPending })
  render(<App />, { wrapper: BrowserRouter })

  expect(fetch).not.toHaveBeenCalled()
  expect(screen.queryByRole('table')).toBeNull()
  if (isPending) {
    expect(screen.getByRole('status')).toBeDefined()
    expect(window.location.pathname).toBe('/applications')
  } else {
    expect(window.location.pathname).toBe('/login')
  }
})

it('aborts an outstanding list request when the session ends and hides the response', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  const signal = fetch.mock.calls[0][1]?.signal

  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)

  expect(signal?.aborted).toBe(true)
  expect(window.location.pathname).toBe('/login')

  await act(async () => complete(Response.json([application])))

  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})
