import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import type { ApplicationField } from './application-validation'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))

const fetch = vi.fn<typeof globalThis.fetch>()
const application = {
  resumeId: null,
  id: 'application-1', title: 'Backend engineer', company: 'Nexo Labs',
  url: 'https://example.com/jobs/1', appliedAt: '2020-03-01',
  timeZone: 'America/Los_Angeles', status: 'IN_PROGRESS',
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

async function openEdit() {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applicationDetails.edit') }))
  return user
}

async function openDelete() {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applicationDetails.moreActions') }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationDetails.delete') }))
  return user
}

it('reserves the application while editing and releases it when the dialog closes', async () => {
  const user = await openEdit()
  const status = screen.getByRole('button', { name: i18n.t('applicationDetails.selectStatus', { status: i18n.t('applications.statuses.IN_PROGRESS') }) })
  expect(status.getAttribute('aria-disabled')).toBe('true')
  await user.click(status)
  expect(screen.queryByRole('menu')).toBeNull()

  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))

  expect(status.getAttribute('aria-disabled')).toBe('false')
})

function fill(field: ApplicationField, value: string) {
  fireEvent.change(screen.getByLabelText(i18n.t(`applications.${field}`)), { target: { value } })
}

it.each(['pt-BR', 'en'])('edits supported fields and updates the page from the API response in %s', async (language) => {
  await i18n.changeLanguage(language)
  const user = await openEdit()
  const dialog = screen.getByRole('dialog', { name: i18n.t('applicationDetails.editTitle') })
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(application.title)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('applications.company')).value).toBe(application.company)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('applications.url')).value).toBe(application.url)
  expect(within(dialog).getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value).toBe(application.appliedAt)
  expect(within(dialog).queryByRole('combobox')).toBeNull()
  expect(document.activeElement).toBe(within(dialog).getByLabelText(i18n.t('applications.title')))
  expect(document.body.style.overflow).toBe('hidden')
  const updated = { ...application, title: 'Platform engineer', company: null, url: null, appliedAt: '2020-02-29', updatedAt: '2026-11-25T15:00:00.000Z' }
  fetch.mockResolvedValueOnce(Response.json(updated))

  fill('title', '  Platform engineer  ')
  fill('company', '  ')
  fill('url', '')
  fill('appliedAt', updated.appliedAt)
  await user.click(within(dialog).getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(updated.title)
  expect(screen.getByText(i18n.t('applications.statuses.IN_PROGRESS'))).toBeDefined()
  expect(screen.getByText(application.timeZone)).toBeDefined()
  expect(screen.getByText(i18n.t('applicationDetails.notProvided'))).toBeDefined()
  expect(screen.getByRole('main').querySelector(`time[datetime="${updated.updatedAt}"]`)).not.toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }))
  expect(document.body.style.overflow).not.toBe('hidden')
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(new URL(String(fetch.mock.calls[1][0])).pathname).toBe(`/applications/${application.id}`)
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PATCH', credentials: 'include', signal: expect.any(AbortSignal) })
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ title: updated.title, company: null, url: null, appliedAt: updated.appliedAt })
})

it.each([
  ['title', ' ', 'titleRequired'],
  ['title', 'x'.repeat(201), 'titleLong'],
  ['company', 'x'.repeat(201), 'companyLong'],
  ['url', 'javascript:alert(1)', 'urlInvalid'],
  ['url', `https://example.com/${'x'.repeat(2048)}`, 'urlLong'],
  ['appliedAt', '', 'appliedAtInvalid'],
  ['appliedAt', '9999-01-01', 'appliedAtInvalid'],
] as const)('validates edit field %s without sending a mutation', async (field, value, error) => {
  const user = await openEdit()
  fill(field, value)

  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`applications.errors.${error}`))
  expect(document.activeElement).toBe(screen.getByLabelText(i18n.t(`applications.${field}`)))
  expect(screen.getByLabelText(i18n.t(`applications.${field}`)).getAttribute('aria-invalid')).toBe('true')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['server', 'network', 'date', 'missing'] as const)('preserves the edit draft after a %s failure and allows retry', async (failure) => {
  const user = await openEdit()
  fill('title', 'Edited draft')
  if (failure === 'network') {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  } else {
    const status = failure === 'missing' ? 404 : failure === 'date' ? 400 : 500
    fetch.mockResolvedValueOnce(Response.json({ message: failure === 'date' ? 'appliedAt cannot be after the first event' : 'Internal details' }, { status }))
  }

  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  const errorKey = failure === 'date' ? 'appliedAtAfterEvents' : failure === 'missing' ? 'applicationUnavailable' : 'editFailed'
  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`applications.errors.${errorKey}`))
  if (failure === 'date') {
    expect(document.activeElement).toBe(screen.getByLabelText(i18n.t('applications.appliedAt')))
  }
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Edited draft')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(application.title)
  fetch.mockResolvedValueOnce(Response.json({ ...application, title: 'Edited draft' }))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Edited draft')
})

it.each(['cancel', 'escape', 'close'] as const)('discards edits on %s and restores the opening control', async (action) => {
  const user = await openEdit()
  fill('title', 'Discarded draft')
  if (action === 'escape') {
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t(action === 'close' ? 'applications.close' : 'applications.cancel') }))
  }

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }))
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(application.title)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('prefills absent optional fields as empty inputs', async () => {
  fetch.mockResolvedValueOnce(Response.json({ ...application, company: null, url: null }))
  await openEdit()

  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.company')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.url')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(application.title)
})

it('validates the date in the stored application zone instead of the device zone', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-02T01:00:00Z'))
  const user = await openEdit()
  fill('appliedAt', '2026-01-02')

  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.appliedAtInvalid'))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['escape', 'close'] as const)('cancels deletion on %s without a mutation', async (action) => {
  const user = await openDelete()
  if (action === 'escape') {
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t('applications.close') }))
  }

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applicationDetails.moreActions') }))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('keeps the menu open on its trigger and closes it when Shift+Tab reaches Edit', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: i18n.t('applicationDetails.moreActions') })
  await user.click(trigger)

  await user.tab({ shift: true })

  expect(document.activeElement).toBe(trigger)
  expect(screen.getByRole('menu')).toBeDefined()

  await user.tab({ shift: true })

  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }))
  expect(screen.queryByRole('menu')).toBeNull()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('closes the actions menu when tabbing out', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applicationDetails.moreActions') }))

  await user.tab()

  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('opens the single-action menu by keyboard, closes on Escape and outside click, and confirms deletion', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: i18n.t('applicationDetails.moreActions') })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  const menu = screen.getByRole('menu', { name: i18n.t('applicationDetails.actionsMenu') })
  expect(within(menu).getAllByRole('menuitem')).toHaveLength(1)
  expect(within(menu).getByRole('menuitem').querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  expect(document.activeElement).toBe(within(menu).getByRole('menuitem'))
  await user.keyboard('{End}{Home}{ArrowUp}{ArrowDown}{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  await user.click(screen.getByRole('heading', { level: 1 }))
  expect(screen.queryByRole('menu')).toBeNull()
  await user.click(trigger)
  await user.keyboard('{Enter}')

  const dialog = screen.getByRole('dialog', { name: i18n.t('applicationDetails.delete') })
  expect(within(dialog).getByText(i18n.t('applicationDetails.deleteDescription', { title: application.title }))).toBeDefined()
  expect(screen.queryByRole('menu')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: i18n.t('applications.cancel') }))
  await user.click(within(dialog).getByRole('button', { name: i18n.t('applications.cancel') }))
  expect(document.activeElement).toBe(trigger)
})

it.each(['pt-BR', 'en'])('deletes only after confirmation and returns to the list in %s', async (language) => {
  await i18n.changeLanguage(language)
  const user = await openDelete()
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(Response.json([]))

  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationDetails.delete') }))

  expect(await screen.findByRole('heading', { level: 1, name: i18n.t('navigation.applications') })).toBeDefined()
  expect(window.location.pathname).toBe('/applications')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'DELETE', credentials: 'include', signal: expect.any(AbortSignal) })
  expect(new URL(String(fetch.mock.calls[1][0])).pathname).toBe(`/applications/${application.id}`)
})

it.each(['server', 'network', 'missing'] as const)('keeps the confirmation open after a %s delete failure and retries', async (failure) => {
  const user = await openDelete()
  if (failure === 'network') {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  } else {
    fetch.mockResolvedValueOnce(new Response(null, { status: failure === 'missing' ? 404 : 500 }))
  }
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationDetails.delete') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`applications.errors.${failure === 'missing' ? 'applicationUnavailable' : 'deleteFailed'}`))
  expect(window.location.pathname).toBe(`/applications/${application.id}`)
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(Response.json([]))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationDetails.delete') }))

  expect(await screen.findByRole('heading', { level: 1, name: i18n.t('navigation.applications') })).toBeDefined()
})

it.each(['edit', 'delete'] as const)('blocks duplicate %s submissions and dialog dismissal while pending', async (action) => {
  const user = action === 'edit' ? await openEdit() : await openDelete()
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const dialog = screen.getByRole('dialog')
  const form = within(dialog).getByRole('form')

  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(form.getAttribute('aria-busy')).toBe('true')
  for (const button of within(dialog).getAllByRole<HTMLButtonElement>('button')) {
    expect(button.disabled).toBe(true)
  }
  const cancel = new Event('cancel', { cancelable: true })
  fireEvent(dialog, cancel)
  expect(cancel.defaultPrevented).toBe(true)
  await act(async () => complete(new Response(null, { status: 500 })))

  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByRole('alert')).toBeDefined()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each(['edit', 'delete'] as const)('aborts pending %s on session loss and ignores the response', async (action) => {
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: application.title })
  if (action === 'edit') {
    await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.edit') }))
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.moreActions') }))
    await user.click(screen.getByRole('menuitem'))
  }
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  fireEvent.submit(within(screen.getByRole('dialog')).getByRole('form'))
  const signal = fetch.mock.calls[1][1]?.signal

  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  await act(async () => complete(action === 'edit' ? Response.json(application) : new Response(null, { status: 204 })))

  expect(signal?.aborted).toBe(true)
  expect(window.location.pathname).toBe('/login')
  expect(screen.queryByText(application.title)).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.overflow).not.toBe('hidden')
})
