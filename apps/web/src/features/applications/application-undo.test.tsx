import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import type { Application, ApplicationTimelineEvent } from './applications-api'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))
const application: Application = {
  resumeId: null,
  id: 'one', title: 'Engineer', company: null, url: null, appliedAt: '2020-01-01', timeZone: 'UTC',
  status: 'OFFER_RECEIVED', createdAt: '2020-01-01T12:00:00Z', updatedAt: '2020-01-03T12:00:00Z',
}
const initialEvents: ApplicationTimelineEvent[] = [
  { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt: '2020-01-01' },
  { type: 'STATUS_CHANGED', sequence: 1, createdAt: '2020-01-02T12:00:00Z', fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
  { type: 'STATUS_CHANGED', sequence: 2, createdAt: '2020-01-03T12:00:00Z', fromStatus: 'IN_PROGRESS', toStatus: 'OFFER_RECEIVED' },
  { type: 'NOTE_CREATED', sequence: 3, id: 'note', createdAt: '2020-01-04T12:00:00Z', content: 'Keep this note' },
]
let events: ApplicationTimelineEvent[]
let current: Application
const undo = vi.fn<typeof globalThis.fetch>()
const history = vi.fn<typeof globalThis.fetch>()
const fetch = vi.fn<typeof globalThis.fetch>()

beforeEach(async () => {
  events = [...initialEvents]
  current = { ...application }
  undo.mockReset().mockImplementation(async () => {
    const latest = events.filter((event) => event.type === 'STATUS_CHANGED').at(-1)
    if (latest?.type === 'STATUS_CHANGED') {
      current = { ...current, status: latest.fromStatus }
      events = events.filter((event) => event.sequence !== latest.sequence)
    }
    return Response.json(current)
  })
  history.mockReset().mockImplementation(async () => Response.json({ timeZone: 'UTC', events }))
  fetch.mockReset().mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/status/undo')) { return undo(url, init) }
    if (path.endsWith('/timeline')) { return history(url, init) }
    return Response.json(current)
  })
  vi.stubGlobal('fetch', fetch)
  useSession.mockReturnValue({ data: { user: { id: 'owner' } }, isPending: false })
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState(null, '', '/applications/one')
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

async function openUndo() {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: 'Desfazer alteração' })
  trigger.focus()
  // Model focus loss when reserving the operation disables the trigger.
  trigger.addEventListener('click', () => trigger.blur(), { once: true })
  await user.click(trigger)
  return { user, trigger }
}

it('offers undo only on the latest status change despite newer notes', async () => {
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: 'Desfazer alteração' })
  const items = screen.getAllByRole('listitem')
  expect(items[0].textContent).toContain('Keep this note')
  expect(items[1].contains(trigger)).toBe(true)
  expect(screen.getAllByRole('button', { name: 'Desfazer alteração' })).toHaveLength(1)
})

it('omits undo when there are no status changes', async () => {
  events = events.filter((event) => event.type !== 'STATUS_CHANGED')
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByText('Keep this note')
  expect(screen.queryByRole('button', { name: 'Desfazer alteração' })).toBeNull()
})

it.each(['cancel', 'escape'])('opens with the reverse transition, focuses Cancel and closes with %s without a request', async (action) => {
  const { user, trigger } = await openUndo()
  const dialog = screen.getByRole('dialog', { name: 'Desfazer alteração de status?' })
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancelar' }))
  expect(within(dialog).getByText('Proposta recebida')).toBeDefined()
  expect(within(dialog).getByText('Em seleção')).toBeDefined()
  expect(dialog.textContent).toContain('A alteração mais recente será removida do histórico.')
  expect(document.body.style.overflow).toBe('hidden')
  if (action === 'escape') {
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
  } else {
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
  }
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger.hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(trigger)
  expect(undo).not.toHaveBeenCalled()
  expect(document.body.style.overflow).toBe('')
})

it('associates the complete rollback transition with the dialog description', async () => {
  await openUndo()
  const dialog = screen.getByRole('dialog')
  const descriptions = dialog.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent)

  expect(descriptions).toEqual([
    i18n.t('applicationDetails.undoDescription'),
    i18n.t('applicationDetails.statusTransition', { from: 'Proposta recebida', to: 'Em seleção' }),
    i18n.t('applicationDetails.undoRemoval'),
  ])
})

it('uses POST undo, refreshes persisted events and allows successive undos without removing notes', async () => {
  const { user } = await openUndo()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2))
  const next = await screen.findByRole('button', { name: 'Desfazer alteração' })
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Histórico' }))
  expect(screen.getByRole('button', { name: 'Alterar status: Em seleção' })).toBeDefined()
  expect(undo.mock.calls[0][1]).toMatchObject({ method: 'POST', credentials: 'include', signal: expect.any(AbortSignal) })
  expect(new URL(String(undo.mock.calls[0][0])).pathname).toBe('/applications/one/status/undo')
  await user.click(next)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  await waitFor(() => expect(history).toHaveBeenCalledTimes(3))
  await screen.findByText('Keep this note')
  expect(screen.queryByRole('button', { name: 'Desfazer alteração' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Alterar status: Aguardando retorno' })).toBeDefined()
})

it.each([400, 404, 500])('preserves the dialog and data on HTTP %s and permits retry', async (status) => {
  undo.mockResolvedValueOnce(new Response(null, { status }))
  const { user } = await openUndo()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Alterar status: Proposta recebida' })).toBeDefined()
  expect(history).toHaveBeenCalledTimes(1)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2))
})

it('reserves all operations, blocks duplicate submission and Escape while pending', async () => {
  let resolve!: (response: Response) => void
  undo.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const { user } = await openUndo()
  const dialog = screen.getByRole('dialog')
  const status = screen.getByRole('button', { name: 'Alterar status: Proposta recebida' })
  expect(status.getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByRole('button', { name: 'Editar' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: i18n.t('applicationDetails.moreActions') }).hasAttribute('disabled')).toBe(true)
  await user.click(within(dialog).getByRole('button', { name: 'Desfazer alteração' }))
  fireEvent.submit(within(dialog).getByRole('form'))
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(undo).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(current.status).toBe('OFFER_RECEIVED')
  await act(async () => resolve(Response.json({ ...application, status: 'IN_PROGRESS' })))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('blocks undo while edit is reserved', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const undoButton = await screen.findByRole('button', { name: 'Desfazer alteração' })
  await user.click(screen.getByRole('button', { name: 'Editar' }))
  expect(undoButton.hasAttribute('disabled')).toBe(true)
  await user.click(undoButton)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(undo).not.toHaveBeenCalled()
})

it('aborts an undo on logout and ignores its late response', async () => {
  let resolve!: (response: Response) => void
  undo.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: 'Desfazer alteração' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  expect(undo.mock.calls[0][1]?.signal?.aborted).toBe(true)
  await act(async () => resolve(Response.json({ ...application, status: 'IN_PROGRESS' })))
  expect(screen.queryByText('Keep this note')).toBeNull()
  expect(window.location.pathname).toBe('/login')
})

it('announces a network failure and retries without discarding the confirmation', async () => {
  undo.mockRejectedValueOnce(new TypeError('Network failure'))
  const { user } = await openUndo()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('applications.errors.undoFailed'))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2))
})

it('keeps a confirmed rollback when history refresh fails and moves focus to the history heading', async () => {
  const { user } = await openUndo()
  history.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desfazer alteração' }))
  expect((await screen.findByRole('alert')).textContent).toContain(i18n.t('applicationDetails.historyFailed'))
  expect(screen.getByRole('button', { name: 'Alterar status: Em seleção' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Histórico' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))
  expect(await screen.findByRole('button', { name: 'Desfazer alteração' })).toBeDefined()
  expect(undo).toHaveBeenCalledTimes(1)
})

it('supports English copy and opening confirmation using the keyboard', async () => {
  await i18n.changeLanguage('en')
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: 'Undo change' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const dialog = screen.getByRole('dialog', { name: 'Undo status change?' })
  expect(dialog.textContent).toContain('The most recent change will be removed from the history.')
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))
})

it('blocks undo while a status request is in progress', async () => {
  let resolve!: (response: Response) => void
  fetch.mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/status')) {
      return new Promise<Response>((done) => { resolve = done })
    }
    if (path.endsWith('/timeline')) { return history(url, init) }
    if (path.endsWith('/undo')) { return undo(url, init) }
    return Response.json(current)
  })
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const undoButton = await screen.findByRole('button', { name: 'Desfazer alteração' })
  await user.click(screen.getByRole('button', { name: 'Alterar status: Proposta recebida' }))
  await user.click(screen.getByRole('menuitemradio', { name: 'Em seleção' }))
  expect(undoButton.hasAttribute('disabled')).toBe(true)
  await user.click(undoButton)
  expect(screen.queryByRole('dialog')).toBeNull()
  await act(async () => resolve(Response.json({ ...application, status: 'IN_PROGRESS' })))
})

it('blocks undo while deletion confirmation is reserved', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const undoButton = await screen.findByRole('button', { name: 'Desfazer alteração' })
  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.moreActions') }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationDetails.delete') }))
  expect(undoButton.hasAttribute('disabled')).toBe(true)
  await user.click(undoButton)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(undo).not.toHaveBeenCalled()
})
