import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'

vi.mock('../../lib/auth-client', () => ({ authClient: { useSession: () => ({ data: { user: { id: 'owner' } }, isPending: false }) } }))
const fetch = vi.fn<typeof globalThis.fetch>()
let content: string | null
let updatedAt: string
const application = { id: 'one', resumeId: null, title: 'Engineer', company: null, url: null, appliedAt: '2020-01-01', timeZone: 'UTC', status: 'AWAITING_RESPONSE', createdAt: '2020-01-01T12:00:00Z', updatedAt: '2020-01-01T12:00:00Z' }
beforeEach(async () => {
  content = 'Original note'
  updatedAt = application.updatedAt
  fetch.mockReset().mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/timeline')) {
      return Response.json({ timeZone: 'UTC', events: [
        { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt: '2020-01-01' },
        { type: 'STATUS_CHANGED', sequence: 1, createdAt: '2020-01-01T12:00:00Z', fromStatus: 'IN_PROGRESS', toStatus: 'AWAITING_RESPONSE' },
        ...(content === null ? [] : [{ type: 'NOTE_CREATED', id: 'note', sequence: 2, createdAt: '2020-01-01T12:00:00Z', content }]),
      ] })
    }
    if (path.includes('/notes') && (init?.method === 'POST' || init?.method === 'PATCH')) {
      content = JSON.parse(String(init.body)).content.trim()
      if (init.method === 'POST') {
        updatedAt = '2020-01-02T12:00:00Z'
      }
      return Response.json({ id: 'note', content })
    }
    if (init?.method === 'DELETE') {
      content = null
      return new Response(null, { status: 204 })
    }
    return Response.json({ ...application, updatedAt })
  })
  vi.stubGlobal('fetch', fetch)
  await i18n.changeLanguage('en')
  window.history.replaceState(null, '', '/applications/one')
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('creates multiline notes, clears only after confirmation and refreshes persisted history', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const input = await screen.findByRole('textbox', { name: 'Note content' })
  fireEvent.change(input, { target: { value: 'First line\nSecond line' } })
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  expect((await screen.findByText('First line Second line')).textContent).toBe('First line\nSecond line')
  expect((input as HTMLTextAreaElement).value).toBe('')
  expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST' && JSON.parse(String(init.body)).content === 'First line\nSecond line')).toBe(true)
  await waitFor(() => expect(screen.getByText(i18n.t('applicationDetails.updatedAt')).parentElement?.querySelector('time')?.dateTime).toBe('2020-01-02T12:00:00Z'))
})

it('edits inline and cancels without a request, then saves the confirmed content', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: 'Note actions' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  const input = screen.getByRole('textbox', { name: 'Edit note' }) as HTMLTextAreaElement
  expect(input.value).toBe('Original note')
  expect(document.activeElement).toBe(input)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(fetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  await user.click(screen.getByRole('button', { name: 'Note actions' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Edit note' }), { target: { value: 'Updated' } })
  await user.click(screen.getByRole('button', { name: 'Save note' }))
  expect(await screen.findByText('Updated')).toBeDefined()
})

it('confirms deletion with Cancel initially focused and returns to the history heading on success', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: 'Note actions' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const dialog = screen.getByRole('dialog', { name: 'Delete note?' })
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))
  await user.click(within(dialog).getByRole('button', { name: 'Delete note' }))
  await waitFor(() => expect(screen.queryByText('Original note')).toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'History' }))
})

it('rejects whitespace without reserving an operation', async () => {
  render(<App />, { wrapper: BrowserRouter })
  fireEvent.change(await screen.findByRole('textbox', { name: 'Note content' }), { target: { value: ' \n ' } })
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(fetch.mock.calls.every(([, init]) => !['POST', 'PATCH'].includes(init?.method ?? ''))).toBe(true)
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(false)
})

it('keeps a failed creation draft and releases the reservation for retry', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const input = await screen.findByRole('textbox', { name: 'Note content' }) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'Draft\nkept' } })
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  await screen.findByRole('alert')
  expect(input.value).toBe('Draft\nkept')
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  await waitFor(() => expect(input.value).toBe(''))
})

it('blocks other operations during inline editing and preserves the edit on failure', async () => {
  render(<App />, { wrapper: BrowserRouter })
  await userEvent.click(await screen.findByRole('button', { name: 'Note actions' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
  const input = screen.getByRole('textbox', { name: 'Edit note' }) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'Unsaved changes' } })
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await userEvent.click(screen.getByRole('button', { name: 'Save note' }))
  await screen.findByRole('alert')
  expect(input.value).toBe('Unsaved changes')
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Add note' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Undo change' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Change status: Awaiting response' }).getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Note actions' }))
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(false)
})

it.each(['cancel', 'escape'])('cancels deletion with %s and restores the enabled trigger', async (action) => {
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: 'Note actions' })
  await userEvent.click(trigger)
  await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
  if (action === 'cancel') {
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  } else {
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  }
  expect(document.activeElement).toBe(trigger)
  expect((trigger as HTMLButtonElement).disabled).toBe(false)
  expect(fetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
})

it('keeps deletion open after failure and permits retry', async () => {
  render(<App />, { wrapper: BrowserRouter })
  await userEvent.click(await screen.findByRole('button', { name: 'Note actions' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await userEvent.click(screen.getByRole('button', { name: 'Delete note' }))
  await screen.findByRole('alert')
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByText('Original note')).toBeDefined()
  await userEvent.click(screen.getByRole('button', { name: 'Delete note' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('navigates the note menu with arrows and dismisses with Escape, focus exit and outside interaction', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: 'Note actions' })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit' }))
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  await user.tab()
  await user.tab()
  expect(screen.queryByRole('menu')).toBeNull()
  await user.click(trigger)
  await user.click(screen.getByRole('heading', { name: 'History' }))
  expect(screen.queryByRole('menu')).toBeNull()
})

it('preserves the creation draft through an external history refresh and blocks notes while application editing is reserved', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const input = await screen.findByRole('textbox', { name: 'Note content' }) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'Draft' } })
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  expect((screen.getByRole('button', { name: 'Add note' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Note actions' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(input.value).toBe('Draft')
})

it('prevents duplicate creation, keeps the draft until confirmation and blocks competing operations', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const input = await screen.findByRole('textbox', { name: 'Note content' }) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'Pending' } })
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  fireEvent.submit(screen.getByRole('form', { name: 'Add note' }))
  fireEvent.submit(screen.getByRole('form', { name: 'Add note' }))
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  expect(input.value).toBe('Pending')
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(true)
  await act(async () => resolve(Response.json({ id: 'new', content: 'Pending' })))
  expect(input.value).toBe('')
})

it('treats a history refresh failure separately after a confirmed creation', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const input = await screen.findByRole('textbox', { name: 'Note content' }) as HTMLTextAreaElement
  await screen.findByText('Original note')
  fireEvent.change(input, { target: { value: 'Confirmed' } })
  fetch.mockImplementationOnce(async () => Response.json({ id: 'new', content: 'Confirmed' }))
  fetch.mockImplementationOnce(async () => new Response(null, { status: 500 }))
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  await screen.findByRole('alert')
  expect(input.value).toBe('')
  expect(screen.queryByText(i18n.t('applicationNotes.failed'))).toBeNull()
})

it.each(['edit', 'delete'])('blocks duplicate %s requests and prevents cancellation while pending', async (action) => {
  render(<App />, { wrapper: BrowserRouter })
  await userEvent.click(await screen.findByRole('button', { name: 'Note actions' }))
  await userEvent.click(screen.getByRole('menuitem', { name: action === 'edit' ? 'Edit' : 'Delete' }))
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const form = screen.getByRole('form', { name: action === 'edit' ? 'Edit note' : 'Delete note?' })
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(fetch.mock.calls.filter(([, init]) => init?.method === (action === 'edit' ? 'PATCH' : 'DELETE'))).toHaveLength(1)
  expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
  if (action === 'delete') {
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(screen.getByRole('dialog')).toBeDefined()
  }
  await act(async () => resolve(action === 'delete' ? new Response(null, { status: 204 }) : Response.json({ content: 'Original note' })))
})

it('aborts pending creation on unmount and ignores its late response', async () => {
  const { unmount } = render(<App />, { wrapper: BrowserRouter })
  fireEvent.change(await screen.findByRole('textbox', { name: 'Note content' }), { target: { value: 'Private draft' } })
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  fireEvent.submit(screen.getByRole('form', { name: 'Add note' }))
  const call = fetch.mock.calls.find(([, init]) => init?.method === 'POST')
  unmount()
  expect(call?.[1]?.signal?.aborted).toBe(true)
  const count = fetch.mock.calls.length
  await act(async () => resolve(Response.json({ content: 'Private draft' })))
  expect(fetch).toHaveBeenCalledTimes(count)
})

it.each(['edit', 'status', 'undo'].flatMap((operation) => [false, true].map((retry) => ({ operation, retry }))))('invalidates delayed details refresh before $operation with retry=$retry', async ({ operation, retry }) => {
  const original = fetch.getMockImplementation()
  const delayed: { resolve: (response: Response) => void; signal: AbortSignal | null | undefined }[] = []
  let detailRequests = 0
  fetch.mockImplementation((url, init) => {
    const path = new URL(String(url)).pathname
    if (path === '/applications/one' && init?.method === 'GET' && ++detailRequests > 1) {
      if (retry && detailRequests === 2) {
        return Promise.resolve(new Response(null, { status: 500 }))
      }
      return new Promise((resolve) => delayed.push({ resolve, signal: init.signal }))
    }
    if ((path === '/applications/one' && init?.method === 'PATCH') || path.endsWith('/status') || path.endsWith('/undo')) {
      return Promise.resolve(Response.json({ ...application, title: 'Confirmed', status: 'IN_PROGRESS' }))
    }
    if (!original) {
      throw new Error('Missing HTTP fixture')
    }
    return original(url, init)
  })
  render(<App />, { wrapper: BrowserRouter })
  fireEvent.change(await screen.findByRole('textbox', { name: 'Note content' }), { target: { value: 'New note' } })
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  if (retry) {
    await screen.findByText(i18n.t('applicationNotes.refreshFailed'))
    await userEvent.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))
  }
  await waitFor(() => expect(delayed).toHaveLength(1))

  if (operation === 'edit') {
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save changes' }))
  } else if (operation === 'status') {
    await userEvent.click(screen.getByRole('button', { name: 'Change status: Awaiting response' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'In selection' }))
  } else {
    await userEvent.click(screen.getByRole('button', { name: 'Undo change' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Undo change' }))
  }
  await screen.findByRole('heading', { name: 'Confirmed' })
  expect(delayed[0].signal?.aborted).toBe(true)
  await act(async () => { for (const request of delayed) { request.resolve(Response.json(application)) } })
  expect(screen.getByRole('heading', { name: 'Confirmed' })).toBeDefined()
})

it('aborts the additional details query on unmount and ignores its late response', async () => {
  const original = fetch.getMockImplementation()
  let resolve!: (response: Response) => void
  let signal: AbortSignal | null | undefined
  let count = 0
  fetch.mockImplementation((url, init) => {
    if (new URL(String(url)).pathname === '/applications/one' && init?.method === 'GET' && ++count > 1) {
      signal = init.signal
      return new Promise((done) => { resolve = done })
    }
    if (!original) {
      throw new Error('Missing HTTP fixture')
    }
    return original(url, init)
  })
  const { unmount } = render(<App />, { wrapper: BrowserRouter })
  fireEvent.change(await screen.findByRole('textbox', { name: 'Note content' }), { target: { value: 'New' } })
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }))
  await waitFor(() => expect(signal).toBeDefined())
  unmount()
  expect(signal?.aborted).toBe(true)
  await act(async () => resolve(Response.json(application)))
})
