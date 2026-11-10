import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

beforeEach(async () => {
  fetch.mockReset().mockImplementation(async () => Response.json([]))
  vi.stubGlobal('fetch', fetch)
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
    date: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(opportunity.createdAt)),
  }))).toBeDefined()

  await act(async () => { await i18n.changeLanguage('en') })

  expect(within(panel).getByText(i18n.t('opportunities.createdOn', {
    date: new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(opportunity.createdAt)),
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
