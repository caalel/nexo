import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import type { CreateApplicationInput } from '../applications/applications-api'

vi.mock('../../lib/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'user-id' } }, isPending: false }),
  },
}))

const fetch = vi.fn()
const opportunity = {
  id: 'open-1',
  title: 'Backend engineer',
  company: 'Nexo Labs',
  url: 'https://example.com/jobs/1',
  archivedAt: null,
  archiveReason: null,
  createdAt: '2026-01-02T12:00:00.000Z',
  updatedAt: '2026-01-02T12:00:00.000Z',
}
const archived = {
  ...opportunity,
  id: 'archived-1',
  title: 'Archived role',
  company: null,
  url: null,
  archivedAt: '2026-01-03T12:00:00.000Z',
}

async function startApplication() {
  fetch.mockResolvedValueOnce(Response.json([opportunity, archived]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('opportunities.registerApplication') }))
  expect(screen.queryByRole('combobox', { name: i18n.t('applications.opportunity') })).toBeNull()
  return user
}

async function saveApplication(user: ReturnType<typeof userEvent.setup>) {
  fetch.mockResolvedValueOnce(Response.json({ id: 'application-1', status: 'AWAITING_RESPONSE' }, { status: 201 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  return screen.getByRole('dialog', { name: i18n.t('opportunities.applicationCreated') })
}

it.each(['pt-BR', 'en'])('prefills editable application fields and preserves date and zone defaults in %s', async (language) => {
  await i18n.changeLanguage(language)
  const user = await startApplication()
  const field = (name: keyof Omit<CreateApplicationInput, 'resumeId'>) => within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(i18n.t(`applications.${name}`))
  expect(field('title').value).toBe(opportunity.title)
  expect(field('company').value).toBe(opportunity.company)
  expect(field('url').value).toBe(opportunity.url)
  const appliedAt = field('appliedAt').value
  const timeZone = field('timeZone').value
  expect(appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)

  const editedValues = {
    title: 'Edited role',
    company: 'Edited company',
    url: 'https://edited.example/job',
    appliedAt: '2020-01-02',
    timeZone: 'Europe/London',
  }
  for (const name of Object.keys(editedValues) as (keyof Omit<CreateApplicationInput, 'resumeId'>)[]) {
    fireEvent.change(field(name), { target: { value: editedValues[name] } })
  }
  const dialog = await saveApplication(user)

  expect(new URL(fetch.mock.calls[1][0]).pathname).toBe('/applications')
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'POST', credentials: 'include' })
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(editedValues)
  expect(within(dialog).getByRole('button', { name: i18n.t('opportunities.archive') })).toBeDefined()
  expect(within(dialog).getByRole('button', { name: i18n.t('opportunities.delete') })).toBeDefined()
  expect(within(dialog).getByRole('button', { name: i18n.t('opportunities.keep') })).toBeDefined()
})

it.each(['keep', 'close', 'escape'] as const)('leaves the opportunity unchanged after choosing %s', async (choice) => {
  const user = await startApplication()
  const dialog = await saveApplication(user)

  if (choice === 'escape') {
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
  } else {
    await user.click(within(dialog).getByRole('button', { name: i18n.t(`opportunities.${choice}`) }))
  }

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('heading', { name: opportunity.title })).toBeDefined()
})

it('cancels creation and starts a fresh prefilled draft without mutating the opportunity', async () => {
  const user = await startApplication()
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(i18n.t('applications.title')), { target: { value: 'Unsaved edit' } })
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)

  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.registerApplication') }))
  expect(within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(opportunity.title)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  expect(screen.queryByRole('button', { name: i18n.t('opportunities.registerApplication') })).toBeNull()
})

it('validates before submission and offers cleanup only after a successful retry', async () => {
  const user = await startApplication()
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(i18n.t('applications.title')), { target: { value: '' } })
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.titleRequired'))
  expect(fetch).toHaveBeenCalledTimes(1)
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(i18n.t('applications.title')), { target: { value: 'Retry role' } })
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.createFailed'))
  expect(screen.queryByRole('dialog', { name: i18n.t('opportunities.applicationCreated') })).toBeNull()
  expect(within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Retry role')

  await saveApplication(user)
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('blocks duplicate creation and dismissal while pending, then offers opportunity cleanup', async () => {
  const user = await startApplication()
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const dialog = screen.getByRole('dialog')
  const form = within(dialog).getByRole('form')

  fireEvent.submit(form)
  fireEvent.submit(form)
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(dialog, cancellation)

  expect(cancellation.defaultPrevented).toBe(true)
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('applications.cancel') }).disabled).toBe(true)
  expect(screen.queryByRole('dialog', { name: i18n.t('opportunities.applicationCreated') })).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(2)

  await act(async () => complete(Response.json({ id: 'application-1' }, { status: 201 })))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.keep') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.overflow).toBe('')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it.each(['archive', 'delete'] as const)('reuses %s confirmation, retries failure without another application and refreshes the list', async (action) => {
  const user = await startApplication()
  const dialog = await saveApplication(user)
  await user.click(within(dialog).getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  expect(fetch).toHaveBeenCalledTimes(2)

  if (action === 'archive') {
    const reason = screen.getByRole<HTMLTextAreaElement>('textbox', { name: i18n.t('opportunities.archiveReason') })
    expect(reason.value).toBe(i18n.t('opportunities.applicationArchiveReason'))
    fireEvent.change(reason, { target: { value: 'Custom reason' } })
  } else {
    expect(screen.getByText(i18n.t('opportunities.deleteDescription', { title: opportunity.title }))).toBeDefined()
  }
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`opportunities.errors.${action}Failed`))
  fetch.mockResolvedValueOnce(action === 'archive' ? Response.json({ ...opportunity, archivedAt: archived.archivedAt }) : new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(Response.json([]))

  await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${action}`) }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByText(i18n.t('opportunities.emptyOpen'))).toBeDefined()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
  expect(fetch.mock.calls[3][1]).toMatchObject({ method: action === 'archive' ? 'PATCH' : 'DELETE', credentials: 'include' })
  if (action === 'archive') {
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toEqual({ archiveReason: 'Custom reason' })
  }
})

it.each(['archive', 'delete'] as const)('cancels the subsequent %s flow without changing the opportunity', async (action) => {
  const user = await startApplication()
  const dialog = await saveApplication(user)
  await user.click(within(dialog).getByRole('button', { name: i18n.t(`opportunities.${action}`) }))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.cancel') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('heading', { name: opportunity.title })).toBeDefined()
})

beforeEach(async () => {
  fetch.mockReset().mockImplementation(async () => Response.json([]))
  vi.stubGlobal('fetch', (url: RequestInfo | URL, options?: RequestInit) => {
    if (new URL(String(url)).pathname === '/resumes') {
      return Promise.resolve(Response.json([]))
    }
    return fetch(url, options)
  })
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/opportunities')
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  window.history.replaceState(null, '', '/')
})

const searchableOpportunities = [
  { ...opportunity, id: 'z-open', title: 'Frontend engineer', company: null },
  { ...archived, id: 'z-archived', title: 'Frontend engineer', company: null },
  { ...opportunity, id: 'b-open' },
  { ...archived, id: 'b-archived', title: opportunity.title, company: opportunity.company },
  { ...opportunity, id: 'a-open', title: 'Platform developer', company: 'Nexo Studio' },
  { ...archived, id: 'a-archived', title: 'Platform developer', company: 'Nexo Studio' },
]

function visibleOpportunityTitles() {
  return within(screen.getByRole('tabpanel')).queryAllByRole('article')
    .map((card) => within(card).getByRole('heading').textContent)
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
])('searches titles and optional companies for %j in both categories without requests', async (term, expected) => {
  fetch.mockResolvedValueOnce(Response.json(searchableOpportunities))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('article', { name: 'Backend engineer' })
  const search = screen.getByRole('searchbox', { name: i18n.t('opportunities.search') })

  for (const tab of ['open', 'archived'] as const) {
    await user.click(screen.getByRole('tab', { name: i18n.t(`opportunities.${tab}`) }))
    await user.clear(search)
    await user.type(search, 'unmatched')

    expect(visibleOpportunityTitles()).toEqual([])

    await user.clear(search)
    if (term) {
      await user.type(search, term)
    }

    expect(visibleOpportunityTitles()).toEqual(expected)
  }

  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['pt-BR', 'en'])('preserves search across tabs and clears no results with keyboard focus in %s', async (language) => {
  await i18n.changeLanguage(language)
  fetch.mockResolvedValueOnce(Response.json([
    opportunity, { ...archived, title: 'Nexo archived role' }, { ...opportunity, id: 'other', title: 'Other role', company: null },
  ]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('article', { name: opportunity.title })
  const search = screen.getByRole<HTMLInputElement>('searchbox', { name: i18n.t('opportunities.search') })

  await user.type(search, '  nExO  ')

  expect(visibleOpportunityTitles()).toEqual([opportunity.title])

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  expect(search.value).toBe('  nExO  ')
  expect(visibleOpportunityTitles()).toEqual(['Nexo archived role'])

  await user.keyboard('{ArrowLeft}')

  expect(search.value).toBe('  nExO  ')
  expect(visibleOpportunityTitles()).toEqual([opportunity.title])

  await user.clear(search)
  await user.type(search, 'unmatched')
  const panel = within(screen.getByRole('tabpanel'))

  expect(panel.getByRole('status').textContent).toContain(i18n.t('opportunities.noResults'))
  expect(panel.getByText(i18n.t('opportunities.noResultsDescription'))).toBeDefined()
  expect(panel.queryByText(i18n.t('opportunities.emptyOpen'))).toBeNull()

  const clear = panel.getByRole('button', { name: i18n.t('opportunities.clearSearch') })
  screen.getByRole('tabpanel').focus()
  await user.tab()

  expect(document.activeElement).toBe(clear)

  await user.keyboard('{Enter}')

  expect(search.value).toBe('')
  expect(document.activeElement).toBe(search)
  expect(visibleOpportunityTitles()).toEqual([opportunity.title, 'Other role'])
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['open', 'archived'] as const)('distinguishes an empty %s category from no search matches', async (tab) => {
  fetch.mockResolvedValueOnce(Response.json([tab === 'open' ? archived : opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('tab', { name: i18n.t('opportunities.open') })
  const search = await screen.findByRole<HTMLInputElement>('searchbox', { name: i18n.t('opportunities.search') })

  await user.type(search, 'unmatched')
  await user.click(screen.getByRole('tab', { name: i18n.t(`opportunities.${tab}`) }))
  const panel = within(screen.getByRole('tabpanel'))

  expect(panel.getByRole('heading', { name: i18n.t(tab === 'open' ? 'opportunities.emptyOpen' : 'opportunities.emptyArchived') })).toBeDefined()
  expect(panel.queryByRole('button', { name: i18n.t('opportunities.clearSearch') })).toBeNull()
  expect(panel.queryByText(i18n.t('opportunities.noResults'))).toBeNull()
  expect(search.value).toBe('unmatched')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['create', 'edit', 'delete', 'archive', 'reopen'] as const)('reapplies the preserved search to refreshed records after %s', async (action) => {
  const other = { ...opportunity, id: 'other', title: 'Other role', company: null }
  const otherArchived = { ...archived, id: 'other-archived', title: 'Other saved position' }
  const initial = [opportunity, archived, other, otherArchived]
  const target = action === 'reopen' ? archived : opportunity
  const searchTerm = action === 'reopen' ? 'Archived role' : 'backend'
  const changed = action === 'create'
    ? { ...opportunity, id: 'created', title: 'Backend intern' }
    : action === 'edit'
      ? { ...opportunity, title: 'Platform role', company: null }
      : { ...target, archivedAt: action === 'archive' ? archived.archivedAt : null }
  const refreshed = action === 'create'
    ? [changed, ...initial]
    : initial.flatMap((record) => record.id !== target.id ? [record] : action === 'delete' ? [] : [changed])
  fetch.mockResolvedValueOnce(Response.json(initial))
    .mockResolvedValueOnce(action === 'delete' ? new Response(null, { status: 204 }) : Response.json(changed))
    .mockResolvedValueOnce(Response.json(refreshed))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('article', { name: opportunity.title })
  if (action === 'reopen') {
    await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  }
  await user.type(screen.getByRole('searchbox', { name: i18n.t('opportunities.search') }), searchTerm)

  if (action === 'create') {
    await user.click(screen.getByRole('button', { name: i18n.t('opportunities.new') }))
  } else {
    const key = action === 'edit' ? 'editAction' : action === 'delete' ? 'deleteAction' : action === 'archive' ? 'archiveAction' : 'reopenAction'
    await user.click(screen.getByRole('button', { name: i18n.t(`opportunities.${key}`, { title: target.title }) }))
  }
  if (action !== 'reopen') {
    const dialog = within(screen.getByRole('dialog'))
    if (action === 'create' || action === 'edit') {
      fireEvent.change(dialog.getByLabelText(i18n.t('opportunities.title')), { target: { value: changed.title } })
      fireEvent.change(dialog.getByLabelText(i18n.t('opportunities.company')), { target: { value: changed.company ?? '' } })
    }
    const label = action === 'create' ? 'save' : action === 'edit' ? 'saveChanges' : action
    await user.click(dialog.getByRole('button', { name: i18n.t(`opportunities.${label}`) }))
  }

  const search = await screen.findByRole<HTMLInputElement>('searchbox', { name: i18n.t('opportunities.search') })

  expect(search.value).toBe(searchTerm)
  expect(visibleOpportunityTitles()).toEqual(action === 'create' ? ['Backend intern', opportunity.title] : [])
  if (action !== 'create') {
    expect(within(screen.getByRole('tabpanel')).getByRole('status').textContent).toContain(i18n.t('opportunities.noResults'))
  }
  expect(fetch.mock.calls.map(([, options]) => options.method)).toEqual([
    'GET', action === 'create' ? 'POST' : action === 'delete' ? 'DELETE' : 'PATCH', 'GET',
  ])

  if (action === 'archive' || action === 'reopen') {
    await user.click(screen.getByRole('tab', { name: i18n.t(action === 'archive' ? 'opportunities.archived' : 'opportunities.open') }))

    expect(visibleOpportunityTitles()).toEqual([target.title])
    expect(fetch).toHaveBeenCalledTimes(3)
  }
})

it('keeps the search and matching opportunity when registering an application', async () => {
  const user = await startApplication()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  await user.type(screen.getByRole('searchbox', { name: i18n.t('opportunities.search') }), 'backend')
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.registerApplication') }))

  await saveApplication(user)
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.keep') }))

  expect(screen.getByRole<HTMLInputElement>('searchbox', { name: i18n.t('opportunities.search') }).value).toBe('backend')
  expect(visibleOpportunityTitles()).toEqual([opportunity.title])
  expect(fetch.mock.calls.map(([, options]) => options.method)).toEqual(['GET', 'POST'])
})

it('loads the API with cookies, separates tabs without new requests and formats real dates by language', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })

  expect(screen.getByRole('status').textContent).toBe(i18n.t('common.loading'))

  await act(async () => complete(Response.json([opportunity, archived])))

  const panel = screen.getByRole('tabpanel')
  expect(within(panel).getByRole('heading', { name: opportunity.title })).toBeDefined()
  expect(within(panel).getByText(opportunity.company)).toBeDefined()
  expect(within(panel).queryByRole('heading', { name: archived.title })).toBeNull()
  const link = within(panel).getByRole('link')
  expect(link.getAttribute('href')).toBe(opportunity.url)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  expect(link.textContent).toBe('example.com')
  expect(within(panel).getByText(i18n.t('opportunities.createdOn', {
    date: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(opportunity.createdAt)),
  }))).toBeDefined()

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(panel).getByText(i18n.t('opportunities.createdOn', {
    date: new Intl.DateTimeFormat('en', { dateStyle: 'short' }).format(new Date(opportunity.createdAt)),
  }))).toBeDefined()

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  const archivedPanel = screen.getByRole('tabpanel')
  expect(within(archivedPanel).getByRole('heading', { name: archived.title })).toBeDefined()
  expect(within(archivedPanel).queryByRole('heading', { name: opportunity.title })).toBeNull()
  expect(within(archivedPanel).queryByRole('link')).toBeNull()
  expect(within(archivedPanel).queryByText(opportunity.company)).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(String(fetch.mock.calls[0][0])).toBe(new URL('/opportunities', import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'GET' })
})

it('renders each empty state and supports keyboard tab selection without fetching filters', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  expect(screen.getByText(i18n.t('opportunities.emptyArchived'))).toBeDefined()

  await user.keyboard('{ArrowLeft}')

  expect(screen.getByRole('tab', { name: i18n.t('opportunities.open') }).getAttribute('aria-selected')).toBe('true')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['server', 'network'] as const)('allows retrying a %s list failure without exposing internal errors', async (failure) => {
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 500 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const error = await screen.findByRole('alert')

  expect(error.textContent).not.toContain('Internal details')

  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.retry') }))

  expect(await screen.findByRole('heading', { name: opportunity.title })).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('opens a native modal and closes it through Cancel, Close and Escape cancellation', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  const trigger = screen.getByRole('button', { name: i18n.t('opportunities.new') })

  expect(screen.queryByRole('dialog')).toBeNull()

  for (const action of ['cancel', 'close', 'escape']) {
    await user.click(trigger)
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: i18n.t('opportunities.new') })
    expect(dialog.open).toBe(true)
    if (action === 'escape') {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    } else {
      await user.click(within(dialog).getByRole('button', {
        name: i18n.t(action === 'cancel' ? 'opportunities.cancel' : 'opportunities.close'),
      }))
    }

    expect(screen.queryByRole('dialog')).toBeNull()
  }
})

it('creates only accepted fields once while pending, selects Open and clears the successful form', async () => {
  let complete!: (response: Response) => void
  let completeList!: (response: Response) => void
  fetch.mockResolvedValueOnce(Response.json([archived])).mockReturnValueOnce(
    new Promise<Response>((resolve) => { complete = resolve }),
  ).mockReturnValueOnce(
    new Promise<Response>((resolve) => { completeList = resolve }),
  )
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.new') }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.title')), '  Backend engineer  ')
  fireEvent.change(within(dialog).getByLabelText(i18n.t('opportunities.company')), {
    target: { value: `  ${'c'.repeat(200)}  ` },
  })
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.url')), `  ${opportunity.url}  `)
  const form = within(dialog).getByRole('form')

  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })

  expect(fetch).toHaveBeenCalledTimes(2)
  const options = fetch.mock.calls[1][1]
  expect(options).toMatchObject({ method: 'POST', credentials: 'include' })
  expect(JSON.parse(options.body)).toEqual({ title: opportunity.title, company: 'c'.repeat(200), url: opportunity.url })
  expect(within(dialog).getByRole('button', { name: i18n.t('opportunities.saving') }).hasAttribute('disabled')).toBe(true)

  const cancel = within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.cancel') })
  const close = within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.close') })
  expect(cancel.disabled).toBe(true)
  expect(close.disabled).toBe(true)

  await user.click(cancel)
  await user.click(close)
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(dialog, cancellation)

  expect(cancellation.defaultPrevented).toBe(true)
  expect(screen.getByRole('dialog')).toBe(dialog)

  await act(async () => complete(Response.json(opportunity, { status: 201 })))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('tab', { name: i18n.t('opportunities.open') }).getAttribute('aria-selected')).toBe('true')
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'GET', credentials: 'include' })
  expect(screen.queryByRole('heading', { name: opportunity.title })).toBeNull()
  expect(screen.getByRole('status').textContent).toBe(i18n.t('common.loading'))

  await act(async () => completeList(Response.json([opportunity])))

  expect(screen.getByRole('heading', { name: opportunity.title })).toBeDefined()

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  expect(screen.getByText(i18n.t('opportunities.emptyArchived'))).toBeDefined()
  expect(screen.queryByRole('heading', { name: archived.title })).toBeNull()

  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.new') }))

  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('opportunities.title')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('opportunities.url')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('opportunities.company')).value).toBe('')
})

it.each(['server', 'network'] as const)('preserves a failed creation form after a %s error and allows retrying with no URL', async (failure) => {
  fetch.mockResolvedValueOnce(Response.json([]))
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 400 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(Response.json({ ...opportunity, url: null }, { status: 201 }))
    .mockResolvedValueOnce(Response.json([{ ...opportunity, url: null }]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.new') }))
  const dialog = screen.getByRole('dialog')
  const title = within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.title'))
  await user.type(title, opportunity.title)
  fireEvent.change(within(dialog).getByLabelText(i18n.t('opportunities.company')), { target: { value: '   ' } })

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.save') }))

  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(title.value).toBe(opportunity.title)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.company')).value).toBe('   ')
  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.createFailed'))
  expect(within(dialog).getByRole('alert').textContent).not.toContain('Internal details')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.save') }))

  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ title: opportunity.title, company: null, url: null })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByRole('heading', { name: opportunity.title })).toBeDefined()
})

it.each([
  { field: 'title', value: '   ', error: 'titleRequired' },
  { field: 'title', value: 'a'.repeat(201), error: 'titleLong' },
  { field: 'company', value: 'c'.repeat(201), error: 'companyLong' },
  { field: 'url', value: '/jobs/123', error: 'urlInvalid' },
  { field: 'url', value: 'ftp://example.com', error: 'urlInvalid' },
  { field: 'url', value: `https://example.com/${'a'.repeat(2048)}`, error: 'urlLong' },
] as const)('validates local input: $field / $error', async ({ field, value, error }) => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.new') }))
  const dialog = screen.getByRole('dialog')
  if (field !== 'title') {
    await user.type(within(dialog).getByLabelText(i18n.t('opportunities.title')), opportunity.title)
  }
  const input = within(dialog).getByLabelText(i18n.t(`opportunities.${field}`))
  fireEvent.change(input, { target: { value } })

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.save') }))

  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t(`opportunities.errors.${error}`))
  expect(document.activeElement).toBe(input)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('archives once with cookies and a trimmed reason, then refreshes exclusively through GET', async () => {
  let complete!: (response: Response) => void
  let completeList!: (response: Response) => void
  const result = { ...opportunity, archivedAt: archived.archivedAt, archiveReason: 'Position filled' }
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { completeList = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: opportunity.title })
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.archiveAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog', { name: i18n.t('opportunities.archive') })
  const reason = within(dialog).getByLabelText<HTMLTextAreaElement>(i18n.t('opportunities.archiveReason'))
  expect(reason.maxLength).toBe(500)
  expect(within(dialog).getByText('0/500')).toBeDefined()

  await user.click(reason)
  await user.paste('a'.repeat(501))

  expect(reason.value).toHaveLength(500)
  expect(within(dialog).getByText('500/500')).toBeDefined()

  fireEvent.change(reason, { target: { value: '  Position filled  ' } })

  expect(within(dialog).getByText(`${reason.value.length}/500`)).toBeDefined()
  const form = within(dialog).getByRole('form')

  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })

  expect(fetch).toHaveBeenCalledTimes(2)
  expect(String(fetch.mock.calls[1][0])).toBe(new URL(`/opportunities/${opportunity.id}/archive`, import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PATCH', credentials: 'include' })
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ archiveReason: 'Position filled' })
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.archiving') }).disabled).toBe(true)
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.cancel') }).disabled).toBe(true)
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.close') }).disabled).toBe(true)
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(dialog, cancellation)
  expect(cancellation.defaultPrevented).toBe(true)

  await act(async () => complete(Response.json(result)))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'GET', credentials: 'include' })
  expect(screen.getByRole('heading', { name: opportunity.title })).toBeDefined()

  await act(async () => completeList(Response.json([result])))

  expect(screen.getByText(i18n.t('opportunities.emptyOpen'))).toBeDefined()

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  expect(screen.getByRole('heading', { name: opportunity.title })).toBeDefined()
})

it('cancels archiving through Cancel, Close and Escape without making a request', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: opportunity.title })

  for (const action of ['cancel', 'close', 'escape']) {
    await user.click(screen.getByRole('button', { name: i18n.t('opportunities.archiveAction', { title: opportunity.title }) }))
    const dialog = screen.getByRole('dialog')
    if (action === 'escape') {
      const cancellation = new Event('cancel', { cancelable: true })
      fireEvent(dialog, cancellation)
      expect(cancellation.defaultPrevented).toBe(false)
    } else {
      await user.click(within(dialog).getByRole('button', {
        name: i18n.t(action === 'cancel' ? 'opportunities.cancel' : 'opportunities.close'),
      }))
    }

    expect(screen.queryByRole('dialog')).toBeNull()
  }

  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['server', 'network'] as const)('preserves the reason after a %s archive failure and retries with an optional blank reason', async (failure) => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 409 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(Response.json({ ...opportunity, archivedAt: archived.archivedAt }))
    .mockResolvedValueOnce(Response.json([]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: opportunity.title })
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.archiveAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')
  const reason = within(dialog).getByLabelText<HTMLTextAreaElement>(i18n.t('opportunities.archiveReason'))
  await user.type(reason, 'Original reason')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.archive') }))

  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(reason.value).toBe('Original reason')
  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.archiveFailed'))
  expect(within(dialog).getByRole('alert').textContent).not.toContain('Internal details')
  expect(fetch).toHaveBeenCalledTimes(2)

  fireEvent.change(reason, { target: { value: '   ' } })
  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.archive') }))

  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ archiveReason: null })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByText(i18n.t('opportunities.emptyOpen'))).toBeDefined()
})

it('reopens an opportunity, refreshes through GET and preserves the selected tab', async () => {
  let complete!: (response: Response) => void
  let completeList!: (response: Response) => void
  const reopened = { ...archived, archivedAt: null, archiveReason: null }
  fetch.mockResolvedValueOnce(Response.json([archived]))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { completeList = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  const button = screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.reopenAction', { title: archived.title }) })

  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })

  expect(fetch).toHaveBeenCalledTimes(2)
  expect(String(fetch.mock.calls[1][0])).toBe(new URL(`/opportunities/${archived.id}/reopen`, import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PATCH', credentials: 'include' })
  expect(button.disabled).toBe(true)

  await act(async () => complete(Response.json(reopened)))

  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'GET', credentials: 'include' })
  expect(screen.getByRole('heading', { name: archived.title })).toBeDefined()

  await act(async () => completeList(Response.json([reopened])))

  expect(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText(i18n.t('opportunities.emptyArchived'))).toBeDefined()

  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.open') }))

  const card = screen.getByRole('article', { name: archived.title })
  expect(within(card).getByRole('button', { name: i18n.t('opportunities.archiveAction', { title: archived.title }) })).toBeDefined()
  expect(card.querySelector('time')?.dateTime).toBe(archived.createdAt)
  expect(within(card).queryByRole('button', { name: i18n.t('opportunities.showReason') })).toBeNull()
})

it.each(['server', 'network'] as const)('keeps the archived opportunity after a %s reopening failure and allows retry', async (failure) => {
  fetch.mockResolvedValueOnce(Response.json([archived]))
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 409 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(Response.json({ ...archived, archivedAt: null, archiveReason: null }))
    .mockResolvedValueOnce(Response.json([]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  const button = screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.reopenAction', { title: archived.title }) })

  await user.click(button)

  const card = screen.getByRole('article', { name: archived.title })
  expect(within(card).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.reopenFailed'))
  expect(within(card).getByRole('alert').textContent).not.toContain('Internal details')
  expect(button.disabled).toBe(false)
  expect(fetch).toHaveBeenCalledTimes(2)

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(card).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.reopenFailed'))

  await user.click(button)

  expect(await screen.findByText(i18n.t('opportunities.emptyArchived'))).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }).getAttribute('aria-selected')).toBe('true')
  expect(fetch).toHaveBeenCalledTimes(4)
})

it('shows archive dates and read-only expandable reasons', async () => {
  const withReason = { ...archived, id: 'with-reason', title: 'With reason', archiveReason: 'Full reason\nSecond line' }
  fetch.mockResolvedValueOnce(Response.json([archived, withReason]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText(i18n.t('opportunities.emptyOpen'))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
  const card = screen.getByRole('article', { name: withReason.title })
  const noReason = screen.getByRole('article', { name: archived.title })

  expect(card.querySelector('time')?.dateTime).toBe(archived.archivedAt)
  expect(card.querySelector('hr')).not.toBeNull()
  expect(within(noReason).queryByRole('button', { name: i18n.t('opportunities.showReason') })).toBeNull()
  const toggle = within(card).getByRole('button', { name: i18n.t('opportunities.showReason') })
  const reason = within(card).getByText<HTMLElement>(withReason.archiveReason, { normalizer: (value) => value })
  expect(toggle.getAttribute('aria-controls')).toBe(reason.id)
  expect(reason.hidden).toBe(true)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')

  await user.click(toggle)

  expect(reason.hidden).toBe(false)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(within(card).queryByRole('textbox')).toBeNull()

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(card).getByText(i18n.t('opportunities.archivedOn', {
    date: new Intl.DateTimeFormat('en', { dateStyle: 'short' }).format(new Date(archived.archivedAt)),
  }))).toBeDefined()

  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.hideReason') }))

  expect(reason.hidden).toBe(true)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([['open', opportunity], ['archived', archived]] as const)(
  'confirms permanent deletion from the %s tab and refreshes only through GET',
  async (tab, target) => {
    let completeDelete!: (response: Response) => void
    let completeList!: (response: Response) => void
    fetch.mockResolvedValueOnce(Response.json([opportunity, archived]))
      .mockReturnValueOnce(new Promise<Response>((resolve) => { completeDelete = resolve }))
      .mockReturnValueOnce(new Promise<Response>((resolve) => { completeList = resolve }))
    const user = userEvent.setup()
    render(<App />, { wrapper: BrowserRouter })
    await screen.findByRole('article', { name: opportunity.title })
    if (tab === 'archived') {
      await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))
    }

    await user.click(screen.getByRole('button', { name: i18n.t('opportunities.deleteAction', { title: target.title }) }))

    const dialog = screen.getByRole('dialog', { name: i18n.t('opportunities.delete') })
    expect(within(dialog).getByText(i18n.t('opportunities.deleteDescription', { title: target.title }))).toBeDefined()
    expect(fetch).toHaveBeenCalledTimes(1)

    const form = within(dialog).getByRole('form')
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(String(fetch.mock.calls[1][0])).toBe(new URL(`/opportunities/${target.id}`, import.meta.env.VITE_API_URL).href)
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'DELETE', credentials: 'include' })
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.deleting') }).disabled).toBe(true)
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.cancel') }).disabled).toBe(true)
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.close') }).disabled).toBe(true)
    const cancellation = new Event('cancel', { cancelable: true })
    fireEvent(dialog, cancellation)
    expect(cancellation.defaultPrevented).toBe(true)
    expect(screen.getByRole('article', { name: target.title })).toBeDefined()

    await act(async () => completeDelete(new Response(null, { status: 204 })))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'GET', credentials: 'include' })
    expect(screen.getByRole('article', { name: target.title })).toBeDefined()
    expect(screen.getByRole('tab', { name: i18n.t(`opportunities.${tab}`) }).getAttribute('aria-selected')).toBe('true')

    await act(async () => completeList(Response.json([opportunity, archived].filter((item) => item.id !== target.id))))

    expect(screen.queryByRole('article', { name: target.title })).toBeNull()
    expect(screen.getByRole('tab', { name: i18n.t(`opportunities.${tab}`) }).getAttribute('aria-selected')).toBe('true')
  },
)

it('cancels deletion through Cancel, Close and Escape without a request', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('article', { name: opportunity.title })

  for (const action of ['cancel', 'close', 'escape']) {
    await user.click(screen.getByRole('button', { name: i18n.t('opportunities.deleteAction', { title: opportunity.title }) }))
    const dialog = screen.getByRole('dialog')
    if (action === 'escape') {
      const cancellation = new Event('cancel', { cancelable: true })
      fireEvent(dialog, cancellation)
      expect(cancellation.defaultPrevented).toBe(true)
    } else {
      await user.click(within(dialog).getByRole('button', {
        name: i18n.t(action === 'cancel' ? 'opportunities.cancel' : 'opportunities.close'),
      }))
    }

    expect(screen.queryByRole('dialog')).toBeNull()
  }

  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['server', 'network'] as const)('keeps the deletion dialog open after a %s failure and allows retry', async (failure) => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 500 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json([]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('article', { name: opportunity.title })
  await user.click(screen.getByRole('button', { name: i18n.t('opportunities.deleteAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.delete') }))

  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.deleteFailed'))
  expect(within(dialog).getByRole('alert').textContent).not.toContain('Internal details')
  expect(screen.getByRole('article', { name: opportunity.title })).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.deleteFailed'))
  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.delete') }))

  expect(await screen.findByText(i18n.t('opportunities.emptyOpen'))).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(4)
})

it('shows edit only for open opportunities and opens a prefilled dialog', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity, archived]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })

  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))

  const dialog = screen.getByRole('dialog', { name: i18n.t('opportunities.edit') })
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.title')).value).toBe(opportunity.title)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.company')).value).toBe(opportunity.company)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.url')).value).toBe(opportunity.url)
  expect(fetch).toHaveBeenCalledTimes(1)

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.cancel') }))
  await user.click(screen.getByRole('tab', { name: i18n.t('opportunities.archived') }))

  const archivedCard = screen.getByRole('article', { name: archived.title })
  expect(within(archivedCard).queryByRole('button', { name: i18n.t('opportunities.editAction', { title: archived.title }) })).toBeNull()
})

it('saves edited fields once, then refreshes through GET without changing the selected tab', async () => {
  let completeEdit!: (response: Response) => void
  let completeList!: (response: Response) => void
  const updated = { ...opportunity, title: 'Updated role', company: 'New company', url: 'https://example.com/new' }
  fetch.mockResolvedValueOnce(Response.json([opportunity, archived]))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { completeEdit = resolve }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => { completeList = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })
  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')

  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.title')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.title')), '  Updated role  ')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.company')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.company')), '  New company  ')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.url')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.url')), '  https://example.com/new  ')
  const form = within(dialog).getByRole('form')

  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })

  expect(fetch).toHaveBeenCalledTimes(2)
  expect(String(fetch.mock.calls[1][0])).toBe(new URL(`/opportunities/${opportunity.id}`, import.meta.env.VITE_API_URL).href)
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PATCH', credentials: 'include' })
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ title: updated.title, company: updated.company, url: updated.url })
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.saving') }).disabled).toBe(true)
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.cancel') }).disabled).toBe(true)
  expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: i18n.t('opportunities.close') }).disabled).toBe(true)
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(dialog, cancellation)
  expect(cancellation.defaultPrevented).toBe(true)
  expect(screen.getByRole('article', { name: opportunity.title })).toBeDefined()

  await act(async () => completeEdit(Response.json(updated)))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'GET', credentials: 'include' })
  expect(screen.getByRole('article', { name: opportunity.title })).toBeDefined()
  expect(screen.getByRole('tab', { name: i18n.t('opportunities.open') }).getAttribute('aria-selected')).toBe('true')

  await act(async () => completeList(Response.json([updated, archived])))

  expect(screen.getByRole('article', { name: updated.title })).toBeDefined()
  expect(screen.queryByRole('article', { name: opportunity.title })).toBeNull()
  expect(screen.getByRole('tab', { name: i18n.t('opportunities.open') }).getAttribute('aria-selected')).toBe('true')
})

it('clears optional fields while keeping the title', async () => {
  const updated = { ...opportunity, company: null, url: null }
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
    .mockResolvedValueOnce(Response.json(updated))
    .mockResolvedValueOnce(Response.json([updated]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })
  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')

  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.company')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.company')), '   ')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.url')))
  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.saveChanges') }))

  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ title: opportunity.title, company: null, url: null })
  expect(await screen.findByRole('article', { name: opportunity.title })).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('cancels editing through Cancel, Close and Escape without saving', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })

  for (const action of ['cancel', 'close', 'escape']) {
    await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))
    const dialog = screen.getByRole('dialog')
    await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.title')))
    if (action === 'escape') {
      const cancellation = new Event('cancel', { cancelable: true })
      fireEvent(dialog, cancellation)
      expect(cancellation.defaultPrevented).toBe(true)
    } else {
      await user.click(within(dialog).getByRole('button', {
        name: i18n.t(action === 'cancel' ? 'opportunities.cancel' : 'opportunities.close'),
      }))
    }

    expect(screen.queryByRole('dialog')).toBeNull()
  }

  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['server', 'network'] as const)('keeps edited values after a %s failure and allows retry', async (failure) => {
  const updated = { ...opportunity, title: 'Updated role', company: 'Edited company', url: 'https://example.com/edited' }
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  if (failure === 'server') {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: 409 }))
  } else {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  }
  fetch.mockResolvedValueOnce(Response.json(updated))
    .mockResolvedValueOnce(Response.json([updated]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })
  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.title')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.title')), 'Updated role')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.company')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.company')), 'Edited company')
  await user.clear(within(dialog).getByLabelText(i18n.t('opportunities.url')))
  await user.type(within(dialog).getByLabelText(i18n.t('opportunities.url')), 'https://example.com/edited')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.saveChanges') }))

  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.title')).value).toBe('Updated role')
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.company')).value).toBe('Edited company')
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('opportunities.url')).value).toBe('https://example.com/edited')
  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.editFailed'))
  expect(within(dialog).getByRole('alert').textContent).not.toContain('Internal details')
  expect(fetch).toHaveBeenCalledTimes(2)

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('opportunities.errors.editFailed'))
  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.saveChanges') }))

  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    title: updated.title, company: updated.company, url: updated.url,
  })
  expect(await screen.findByRole('article', { name: 'Updated role' })).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(4)
})

it.each([
  { field: 'title', value: '   ', error: 'titleRequired' },
  { field: 'title', value: 'a'.repeat(201), error: 'titleLong' },
  { field: 'company', value: 'a'.repeat(201), error: 'companyLong' },
  { field: 'url', value: '/jobs/123', error: 'urlInvalid' },
  { field: 'url', value: `https://example.com/${'a'.repeat(2048)}`, error: 'urlLong' },
] as const)('validates edited $field with the creation rules: $error', async ({ field, value, error }) => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const card = await screen.findByRole('article', { name: opportunity.title })
  await user.click(within(card).getByRole('button', { name: i18n.t('opportunities.editAction', { title: opportunity.title }) }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText(i18n.t(`opportunities.${field}`)), { target: { value } })

  await user.click(within(dialog).getByRole('button', { name: i18n.t('opportunities.saveChanges') }))

  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t(`opportunities.errors.${error}`))
  expect(fetch).toHaveBeenCalledTimes(1)
})
