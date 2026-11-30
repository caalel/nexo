import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

const opportunity = {
  id: 'opportunity-1', title: 'Opportunity role', company: 'Example company', url: 'https://example.com/job',
  archivedAt: null, archiveReason: null, createdAt: application.createdAt, updatedAt: application.updatedAt,
}

async function createFromOpportunity() {
  let saved = false
  let removed = false
  let mutationAttempts = 0
  fetch.mockImplementation(async (url, options) => {
    const path = new URL(String(url)).pathname
    if (path === '/opportunities') {
      return Response.json(removed ? [] : [opportunity])
    }
    if (options?.method === 'POST') {
      saved = true
      return Response.json(application, { status: 201 })
    }
    if (path.startsWith('/opportunities/')) {
      mutationAttempts += 1
      if (mutationAttempts === 1) {
        return new Response(null, { status: 500 })
      }
      removed = true
      return options?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ ...opportunity, archivedAt: application.createdAt })
    }
    return Response.json(saved ? [application] : [])
  })
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applications.createFirst') }))
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applications.opportunity') }), opportunity.id)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  await screen.findByRole('dialog', { name: i18n.t('opportunities.applicationCreated') })
  return user
}

it.each(['keep', 'close', 'escape'] as const)('refreshes applications before the opportunity decision and leaves it unchanged on %s', async (action) => {
  const user = await createFromOpportunity()
  const dialog = screen.getByRole('dialog')
  expect(await screen.findByRole('table')).toBeDefined()
  for (const [key, count] of [['total', 1], ['open', 1], ['offers', 0], ['closed', 0]] as const) {
    expect(within(screen.getByRole('article', { name: i18n.t(`applications.summary.${key}`) })).getByText(String(count))).toBeDefined()
  }

  if (action === 'escape') {
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
  } else {
    await user.click(within(dialog).getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  }

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET', 'POST', 'GET'])
})

it.each(['archive', 'delete'] as const)('reuses %s confirmation and retries cleanup without recreating the application', async (action) => {
  const user = await createFromOpportunity()
  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  expect(fetch.mock.calls.filter(([, options]) => ['PATCH', 'DELETE'].includes(options?.method ?? ''))).toHaveLength(0)
  if (action === 'archive') {
    const reason = screen.getByRole<HTMLTextAreaElement>('textbox', { name: i18n.t('opportunities.archiveReason') })
    expect(reason.value).toBe(i18n.t('opportunities.applicationArchiveReason'))
    fireEvent.change(reason, { target: { value: 'Custom reason' } })
  } else {
    expect(screen.getByText(i18n.t('opportunities.deleteDescription', { title: opportunity.title }))).toBeDefined()
  }

  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`opportunities.errors.${action}Failed`))
  expect(screen.getByRole('table')).toBeDefined()
  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
  const mutations = fetch.mock.calls.filter(([, options]) => ['PATCH', 'DELETE'].includes(options?.method ?? ''))
  expect(mutations).toHaveLength(2)
  expect(new URL(String(mutations[1][0])).pathname).toBe(`/opportunities/${opportunity.id}${action === 'archive' ? '/archive' : ''}`)
  expect(mutations[1][1]?.credentials).toBe('include')
  if (action === 'archive') {
    expect(JSON.parse(mutations[1][1]?.body as string)).toEqual({ archiveReason: 'Custom reason' })
  }
  await user.click(screen.getByRole('button', { name: i18n.t('applications.new') }))
  await screen.findByText(i18n.t('applications.opportunitiesEmpty'))
  expect(screen.queryByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })).toBeNull()
})

it.each(['archive', 'delete'] as const)('cancels subsequent %s without changing the saved application or opportunity', async (action) => {
  const user = await createFromOpportunity()
  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.cancel') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('table')).toBeDefined()
  expect(fetch.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET', 'POST', 'GET'])
})

it('aborts opportunity loading when the session ends and discards the late response', async () => {
  fetch.mockResolvedValueOnce(Response.json([]))
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applications.createFirst') }))
  const signal = fetch.mock.calls[1][1]?.signal

  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  await act(async () => complete(Response.json([opportunity])))

  expect(signal?.aborted).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText(opportunity.title)).toBeNull()
  expect(window.location.pathname).toBe('/login')
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-24T12:00:00Z'))
  fetch.mockReset().mockResolvedValue(Response.json([]))
  vi.stubGlobal('fetch', (url: RequestInfo | URL, options?: RequestInit) => {
    if (new URL(String(url)).pathname === '/resumes') {
      return Promise.resolve(Response.json([]))
    }
    return fetch(url, options)
  })
  useSession.mockReturnValue({ data: { user: { id: 'user-id' } }, isPending: false })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/applications')
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  window.history.replaceState(null, '', '/')
})

const filterApplications = [
  { ...application, id: 'z', title: 'Frontend engineer', company: null, status: 'IN_PROGRESS' },
  { ...application, id: 'b', title: 'Backend engineer', company: 'Nexo Labs', status: 'AWAITING_RESPONSE' },
  { ...application, id: 'a', title: 'Platform developer', company: 'Nexo Studio', status: 'IN_PROGRESS' },
]

function visibleTitles() {
  return within(screen.getByRole('table')).getAllByRole('row').slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].querySelector('a')?.textContent)
}

it.each([
  ['Backend engineer', ['Backend engineer']],
  ['Nexo Labs', ['Backend engineer']],
  ['end eng', ['Frontend engineer', 'Backend engineer']],
  ['nExO', ['Backend engineer', 'Platform developer']],
  ['  BACKEND  ', ['Backend engineer']],
  ['  nExO La  ', ['Backend engineer']],
  ['frontend', ['Frontend engineer']],
  ['', ['Frontend engineer', 'Backend engineer', 'Platform developer']],
  ['   ', ['Frontend engineer', 'Backend engineer', 'Platform developer']],
])('searches loaded titles and optional companies for %j without requests', async (term, titles) => {
  fetch.mockResolvedValueOnce(Response.json(filterApplications))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  const search = screen.getByRole('searchbox', { name: i18n.t('applications.search') })

  await user.type(search, 'unmatched')

  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('status').textContent).toContain(i18n.t('applications.noResults'))

  await user.clear(search)
  if (term) {
    await user.type(search, term)
  }

  expect(visibleTitles()).toEqual(titles)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([
  'AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE',
] as const)('filters %s and restores API order with all statuses without requests', async (status) => {
  const statuses = ['AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE'] as const
  const records = statuses.map((value, index) => ({ ...application, id: `record-${index}`, title: `Role ${index}`, status: value }))
  fetch.mockResolvedValueOnce(Response.json(records))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.filterStatus') })

  expect(select.value).toBe('')
  expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
    i18n.t('applications.allStatuses'), ...statuses.map((value) => i18n.t(`applications.statuses.${value}`)),
  ])

  await user.selectOptions(select, status)

  expect(visibleTitles()).toEqual([`Role ${statuses.indexOf(status)}`])
  expect(within(screen.getByRole('article', { name: i18n.t('applications.summary.total') })).getByText('7')).toBeDefined()

  await user.selectOptions(select, '')

  expect(visibleTitles()).toEqual(records.map((record) => record.title))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['pt-BR', 'en'])('combines controls, announces no matches and clears both by keyboard in %s', async (language) => {
  await i18n.changeLanguage(language)
  fetch.mockResolvedValueOnce(Response.json(filterApplications))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  const search = screen.getByRole<HTMLInputElement>('searchbox', { name: i18n.t('applications.search') })
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.filterStatus') })

  search.focus()
  await user.type(search, 'nexo')
  await user.tab()

  expect(document.activeElement).toBe(select)

  await user.selectOptions(select, 'IN_PROGRESS')

  expect(visibleTitles()).toEqual(['Platform developer'])

  await user.selectOptions(select, 'HIRED')

  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('status').textContent).toContain(i18n.t('applications.noResults'))
  expect(screen.getByText(i18n.t('applications.noResultsDescription'))).toBeDefined()
  expect(screen.queryByText(i18n.t('applications.empty'))).toBeNull()
  await user.tab()

  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applications.clearFilters') }))

  await user.keyboard('{Enter}')

  expect(search.value).toBe('')
  expect(select.value).toBe('')
  expect(document.activeElement).toBe(search)
  expect(visibleTitles()).toEqual(filterApplications.map((record) => record.title))
  expect(fetch).toHaveBeenCalledTimes(1)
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
  const titleLink = within(rows[0]).getByRole('link', { name: application.title })
  expect(titleLink.getAttribute('href')).toBe(`/applications/${application.id}`)
  expect(titleLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  const link = within(rows[0]).getByRole('link', { name: i18n.t('applications.openLink', { domain: 'example.com' }) })
  expect(link.getAttribute('href')).toBe(application.url)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(link.textContent).toBe('example.com')
  expect(within(rows[1]).getByRole('link', { name: 'API engineer' }).getAttribute('href')).toBe('/applications/application-2')
  expect(within(table).queryByRole('button')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(String(fetch.mock.calls[0][0])).toBe(new URL('/applications', import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'GET', signal: expect.any(AbortSignal) })
})

it.each([
  ['pt-BR', 'Abrir vaga em {{domain}} (nova aba)'],
  ['en', 'Open job at {{domain}} (new tab)'],
])('displays only the hostname for a long job URL with a keyboard-accessible link in %s', async (language, label) => {
  const domain = `${'a'.repeat(50)}.${'b'.repeat(50)}.example.com`
  const prefix = `https://${domain}/jobs/`
  const url = prefix + 'x'.repeat(2048 - prefix.length)
  fetch.mockResolvedValueOnce(Response.json([{ ...application, url }]))
  await i18n.changeLanguage(language)
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const table = await screen.findByRole('table')
  const link = within(table).getByRole('link', { name: label.replace('{{domain}}', domain) })

  expect(link.textContent).toBe(domain)
  expect(link.getAttribute('href')).toBe(url)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(within(table).getAllByRole('columnheader')).toHaveLength(3)
  expect(within(table).getByText(application.title)).toBeDefined()
  expect(within(table).getByText(application.company)).toBeDefined()
  expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')

  screen.getByRole('region', { name: i18n.t('applications.list') }).focus()
  await user.tab()

  expect(document.activeElement).toBe(within(table).getByRole('link', { name: application.title }))
  await user.tab()

  expect(document.activeElement).toBe(link)
  expect(fetch).toHaveBeenCalledTimes(1)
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

it('opens creation from the header and the empty state without a table', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })

  expect(await screen.findByRole('heading', { name: 'Nenhuma candidatura para exibir' })).toBeDefined()
  for (const label of ['Total', 'Em aberto', 'Propostas', 'Encerradas']) {
    expect(within(screen.getByRole('article', { name: label })).getByText('0')).toBeDefined()
  }
  expect(screen.queryByRole('table')).toBeNull()
  for (const action of ['new', 'createFirst'] as const) {
    await user.click(screen.getByRole('button', { name: i18n.t(`applications.${action}`) }))

    expect(screen.getByRole('dialog', { name: i18n.t('applications.new') })).toBeDefined()

    await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))

    expect(screen.queryByRole('dialog')).toBeNull()
  }
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('refreshes the list in API order and recalculates every indicator after creation', async () => {
  const existing = { ...application, id: 'existing', title: 'Existing offer', status: 'OFFER_RECEIVED' }
  let completeList!: (response: Response) => void
  fetch.mockResolvedValueOnce(Response.json([existing]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json(application, { status: 201 }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { completeList = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.new') }))
  const dialog = within(screen.getByRole('dialog'))
  const defaultDate = dialog.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value
  fireEvent.change(dialog.getByLabelText(i18n.t('applications.title')), { target: { value: application.title } })
  fireEvent.change(dialog.getByLabelText(i18n.t('applications.appliedAt')), { target: { value: application.appliedAt } })

  await user.click(dialog.getByRole('button', { name: i18n.t('applications.save') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe(i18n.t('common.loading'))
  expect(fetch).toHaveBeenCalledTimes(4)
  expect(fetch.mock.calls[3][1]).toMatchObject({ method: 'GET', credentials: 'include', signal: expect.any(AbortSignal) })

  await act(async () => completeList(Response.json([existing, application])))

  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(within(rows[0]).getByText(existing.title)).toBeDefined()
  expect(within(rows[1]).getByText(application.title)).toBeDefined()
  expect(within(rows[1]).getByText(i18n.t('applications.statuses.AWAITING_RESPONSE'))).toBeDefined()
  for (const [key, count] of [['total', 2], ['open', 1], ['offers', 1], ['closed', 0]] as const) {
    expect(within(screen.getByRole('article', { name: i18n.t(`applications.summary.${key}`) })).getByText(String(count))).toBeDefined()
  }

  await user.click(screen.getByRole('button', { name: i18n.t('applications.new') }))

  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value).toBe(defaultDate)
})

it('retries a failed refresh without submitting the successful creation again', async () => {
  fetch.mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json(application, { status: 201 }))
    .mockResolvedValueOnce(Response.json({}, { status: 500 }))
    .mockResolvedValueOnce(Response.json([application]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: i18n.t('applications.empty') })
  await user.click(screen.getByRole('button', { name: i18n.t('applications.createFirst') }))
  const dialog = within(screen.getByRole('dialog'))
  fireEvent.change(dialog.getByLabelText(i18n.t('applications.title')), { target: { value: application.title } })
  fireEvent.change(dialog.getByLabelText(i18n.t('applications.appliedAt')), { target: { value: application.appliedAt } })

  await user.click(dialog.getByRole('button', { name: i18n.t('applications.save') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect((await screen.findByRole('alert')).textContent).toContain(i18n.t('applications.errors.loadFailed'))

  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))

  expect(await screen.findByRole('table')).toBeDefined()
  expect(fetch.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET', 'POST', 'GET', 'GET'])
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

it('clears the previous account list and filters and ignores its pending refresh after an account switch', async () => {
  fetch.mockResolvedValueOnce(Response.json([application]))
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('link', { name: application.title })
  await user.type(screen.getByRole('searchbox', { name: i18n.t('applications.search') }), 'Backend')
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applications.filterStatus') }), 'AWAITING_RESPONSE')
  fetch.mockResolvedValueOnce(Response.json([]))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.new') }))
  fireEvent.change(screen.getByLabelText(i18n.t('applications.title')), { target: { value: 'Previous account draft' } })
  let finishOld!: (response: Response) => void
  fetch.mockResolvedValueOnce(Response.json({ ...application, id: 'created' }, { status: 201 }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { finishOld = resolve }))

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  const oldRequest = fetch.mock.calls.filter(([url, options]) =>
    new URL(String(url)).pathname === '/applications' && options?.method === 'GET')[1]
  expect(oldRequest).toBeDefined()
  expect(oldRequest[1]?.signal?.aborted).toBe(false)
  let finishNew!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { finishNew = resolve }))
  useSession.mockReturnValue({ data: { user: { id: 'new-user' }, session: { id: 'new-session' } }, isPending: false })

  rerender(<App />)

  expect(oldRequest[1]?.signal?.aborted).toBe(true)
  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByRole('article', { name: i18n.t('applications.summary.total') })).toBeNull()
  expect(window.location.pathname).toBe('/applications')

  await act(async () => finishOld(Response.json([application, { ...application, id: 'created' }])))

  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()

  const next = { ...application, id: 'new-application', title: 'New account role', status: 'REJECTED' }
  await act(async () => finishNew(Response.json([next])))

  expect(screen.getByRole('link', { name: next.title })).toBeDefined()
  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.getByRole<HTMLInputElement>('searchbox', { name: i18n.t('applications.search') }).value).toBe('')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.filterStatus') }).value).toBe('')
  expect(within(screen.getByRole('article', { name: i18n.t('applications.summary.total') })).getByText('1')).toBeDefined()
  expect(within(screen.getByRole('article', { name: i18n.t('applications.summary.closed') })).getByText('1')).toBeDefined()
})
