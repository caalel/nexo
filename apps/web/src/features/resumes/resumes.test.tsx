import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'
import type ptBR from '../../locales/pt-BR.json'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))
const fetch = vi.fn<typeof globalThis.fetch>()
const resume = { id: 'resume-1', fileName: 'Currículo.pdf', fileSize: 12500, createdAt: '2026-01-02T12:00:00Z' }
const file = new File(['%PDF'], 'New.pdf', { type: 'application/pdf' })
const key = (value: keyof typeof ptBR.resumes) => i18n.t(`resumes.${value}`)

beforeEach(async () => {
  await i18n.changeLanguage('pt-BR')
  window.history.replaceState({}, '', '/resumes')
  useSession.mockReturnValue({ data: { user: { id: 'user-1', name: 'User' }, session: { id: 'session-1' } }, isPending: false })
  vi.stubGlobal('fetch', fetch)
  fetch.mockReset().mockResolvedValue(Response.json([resume]))
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function openUpload() {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: key('add') }))
  return user
}

function select(files: File[]) {
  fireEvent.change(screen.getByLabelText(key('select')), { target: { files } })
}

it.each(['pt-BR', 'en'])('names each resume menu and keeps the generic column heading in %s', async (language) => {
  await i18n.changeLanguage(language)
  const other = { ...resume, id: 'other', fileName: 'Other.pdf' }
  fetch.mockResolvedValueOnce(Response.json([resume, other]))
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')

  for (const record of [resume, other]) {
    const name = language === 'en' ? `Actions for ${record.fileName}` : `Ações de ${record.fileName}`
    expect(screen.getByRole('button', { name })).toBeDefined()
  }
  expect(screen.getByRole('columnheader', { name: key('actions') })).toBeDefined()
})

it('keeps download errors independent, clears only the retried error and removes deleted resume errors', async () => {
  const other = { ...resume, id: 'other', fileName: 'Other.pdf' }
  fetch.mockResolvedValueOnce(Response.json([resume, other]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  const download = (name: string) => screen.getByRole('button', { name: i18n.t('resumes.download', { name }) })

  fetch.mockRejectedValueOnce(new TypeError('offline'))
  await user.click(download(resume.fileName))
  expect(screen.getByRole('alert').textContent).toContain(resume.fileName)

  fetch.mockRejectedValueOnce(new TypeError('offline'))
  await user.click(download(other.fileName))
  expect(screen.getAllByRole('alert')).toHaveLength(2)

  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(download(resume.fileName))
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain(other.fileName)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: `Ações de ${resume.fileName}` }).disabled).toBe(true)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: `Ações de ${other.fileName}` }).disabled).toBe(false)
  await act(async () => finish(new Response(null, { status: 500 })))
  expect(screen.getAllByRole('alert')).toHaveLength(2)

  await user.click(screen.getByRole('button', { name: `Ações de ${resume.fileName}` }))
  await user.click(screen.getByRole('menuitem', { name: key('deleteAction') }))
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json([other]))
  await user.click(screen.getByRole('button', { name: key('delete') }))
  await screen.findByRole('table')

  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain(other.fileName)
  expect(screen.getByRole('alert').textContent).not.toContain(resume.fileName)
})

it('ignores a late download failure for a resume removed from the refreshed library', async () => {
  const other = { ...resume, id: 'other', fileName: 'Other.pdf' }
  fetch.mockResolvedValueOnce(Response.json([resume, other]))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.download', { name: other.fileName }) }))
  const signal = fetch.mock.calls[1][1]?.signal

  await user.click(screen.getByRole('button', { name: `Ações de ${resume.fileName}` }))
  await user.click(screen.getByRole('menuitem', { name: key('deleteAction') }))
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json([]))
  await user.click(screen.getByRole('button', { name: key('delete') }))
  await screen.findByText(key('empty'))
  expect(signal?.aborted).toBe(true)

  await act(async () => finish(new Response(null, { status: 500 })))

  expect(screen.queryByRole('alert')).toBeNull()
})

it.each(['pt-BR', 'en'])('lists metadata in backend order with localized sizes, dates and count in %s', async (language) => {
  await i18n.changeLanguage(language)
  fetch.mockResolvedValueOnce(Response.json([resume, { ...resume, id: 'second', fileName: 'Older.pdf', fileSize: 1500000 }]))
  render(<App />, { wrapper: BrowserRouter })

  const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1)

  expect(rows[0].textContent).toContain(resume.fileName)
  expect(rows[1].textContent).toContain('Older.pdf')
  expect(rows[0].textContent).toContain(`${new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(12.5)} KB`)
  expect(rows[1].textContent).toContain(`${new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(1.5)} MB`)
  expect(rows[0].textContent).toContain(new Intl.DateTimeFormat(language, { dateStyle: 'short' }).format(new Date(resume.createdAt)))
  expect(screen.getByText(i18n.t('resumes.count', { count: 2 }))).toBeDefined()
})

it('shows loading without a count, retries a failure and shows the empty library', async () => {
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  render(<App />, { wrapper: BrowserRouter })
  expect(screen.getByRole('status')).toBeDefined()
  expect(screen.queryByText(i18n.t('resumes.count', { count: 0 }))).toBeNull()

  await act(async () => resolve(new Response(null, { status: 500 })))
  expect(screen.getByRole('alert').textContent).toContain(key('loadFailed'))
  fetch.mockResolvedValueOnce(Response.json([]))
  await userEvent.click(screen.getByRole('button', { name: key('retry') }))

  expect(await screen.findByText(key('empty'))).toBeDefined()
  expect(screen.getByText(i18n.t('resumes.count', { count: 0 }))).toBeDefined()
})

it('opens, cancels and restores focus; selects, removes and replaces a file without uploading', async () => {
  const user = await openUpload()
  select([file])
  expect(within(screen.getByRole('dialog')).getByText(file.name)).toBeDefined()
  await user.click(screen.getByRole('button', { name: key('remove') }))
  expect(screen.queryByText(file.name)).toBeNull()
  select([new File(['other'], 'Other.pdf')])
  expect(screen.getByText('Other.pdf')).toBeDefined()
  await user.click(screen.getByRole('button', { name: key('cancel') }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: key('add') }))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['pt-BR', 'en'].flatMap((language) =>
  (['required', 'emptyFile', 'multiple', 'tooLarge'] as const).map((error) => ({ language, error })),
))('validates $error before uploading in $language', async ({ language, error }) => {
  await i18n.changeLanguage(language)
  await openUpload()
  if (error === 'emptyFile') { select([new File([], 'Empty.pdf')]) }
  if (error === 'multiple') { select([file, file]) }
  if (error === 'tooLarge') { select([new File([new Uint8Array(5_000_001)], 'Big.pdf')]) }
  if (error === 'required') { fireEvent.submit(screen.getByRole('form', { name: key('add') })) }

  expect(screen.getByRole('alert').textContent).toBe(key(error))
  if (error === 'tooLarge') {
    expect(screen.getByRole('alert').textContent).toBe(language === 'en'
      ? 'The file exceeds the 5 MB limit.'
      : 'O arquivo excede o limite de 5 MB.')
    expect(screen.getByText(key('hint')).textContent).toBe(language === 'en' ? 'PDF · Up to 5 MB' : 'PDF · Até 5 MB')
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([4_999_999, 5_000_000])('accepts %s bytes through drop and sends one multipart file only after confirmation', async (size) => {
  const user = await openUpload()
  const boundary = new File([new Uint8Array(size)], 'Boundary.bin', { type: 'application/octet-stream' })
  fireEvent.drop(screen.getByRole('group', { name: key('drop') }), { dataTransfer: { files: [boundary] } })
  expect(fetch).toHaveBeenCalledTimes(1)
  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 })).mockResolvedValueOnce(Response.json([resume]))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))

  const options = fetch.mock.calls[1][1]!
  expect(options.method).toBe('POST')
  expect(options.credentials).toBe('include')
  expect(options.headers).toBeUndefined()
  const body = options.body as FormData
  const fields: string[] = []
  body.forEach((_value, name) => { fields.push(name) })
  expect(fields).toEqual(['file'])
  expect((body.get('file') as File).size).toBe(size)
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByRole('table')
  expect(screen.getByText(i18n.t('resumes.count', { count: 1 }))).toBeDefined()
})

it.each([400, 413, 500])('preserves the selected file after upload HTTP %s and allows retry', async (status) => {
  const user = await openUpload()
  select([file])
  fetch.mockResolvedValueOnce(new Response(null, { status }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))

  expect(screen.getByRole('alert').textContent).toBe(key(status === 400 ? 'invalidFile' : status === 413 ? 'tooLarge' : 'uploadFailed'))
  expect(screen.getByText(file.name)).toBeDefined()

  const uploaded = { ...resume, id: 'uploaded', fileName: file.name, fileSize: file.size }
  fetch.mockResolvedValueOnce(Response.json(uploaded, { status: 201 }))
    .mockResolvedValueOnce(Response.json([resume, uploaded]))

  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))

  const uploads = fetch.mock.calls.filter(([, options]) => options?.method === 'POST')
  expect(uploads).toHaveLength(2)
  for (const [url, options] of uploads) {
    expect(new URL(String(url)).pathname).toBe('/resumes')
    expect(options?.credentials).toBe('include')
    const body = options?.body
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('file')).toBe(file)
  }
  expect(screen.queryByRole('dialog')).toBeNull()
  const table = await screen.findByRole('table')
  expect(within(table).getByText(file.name)).toBeDefined()
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each(['upload', 'delete'])('guards duplicate %s and pending dismissal, and aborts on session replacement', async (operation) => {
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('table')
  if (operation === 'upload') {
    await user.click(screen.getByRole('button', { name: key('add') }))
    select([file])
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
    await user.click(screen.getByRole('menuitem', { name: key('deleteAction') }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: key('cancel') }))
  }
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const form = screen.getByRole('form', { name: key(operation === 'upload' ? 'add' : 'deleteTitle') })
  fireEvent.submit(form)
  fireEvent.submit(form)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByRole('status')).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(2)
  const signal = fetch.mock.calls[1][1]?.signal

  useSession.mockReturnValue({ data: { user: { id: 'user-2' }, session: { id: 'session-2' } }, isPending: false })
  fetch.mockResolvedValueOnce(Response.json([]))
  rerender(<App />)
  expect(signal?.aborted).toBe(true)
  await act(async () => resolve(operation === 'delete' ? new Response(null, { status: 204 }) : Response.json(resume)))
  await screen.findByText(key('empty'))
  expect(screen.queryByText(resume.fileName)).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('navigates the contextual menu, restores focus and cancels deletion', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) })
  trigger.focus()
  await user.keyboard('{ArrowDown}{End}{Home}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: key('deleteAction') }))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: key('deleteAction') }))
  await user.click(screen.getByRole('button', { name: key('cancel') }))
  expect(document.activeElement).toBe(trigger)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['network', 'http'])('keeps deletion %s errors in the dialog and handles 204 without parsing JSON', async (failure) => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
  await user.click(screen.getByRole('menuitem', { name: key('deleteAction') }))
  if (failure === 'network') {
    fetch.mockRejectedValueOnce(new TypeError('Network error'))
  } else {
    fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  }
  await user.click(screen.getByRole('button', { name: key('delete') }))
  expect(screen.getByRole('alert').textContent).toBe(key('deleteFailed'))
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json([]))
  await user.click(screen.getByRole('button', { name: key('delete') }))
  expect(await screen.findByText(key('empty'))).toBeDefined()
  expect(fetch.mock.calls[2][1]?.method).toBe('DELETE')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each(['close', 'escape'])('dismisses upload using %s and restores keyboard focus', async (action) => {
  const user = await openUpload()
  expect(document.activeElement).toBe(screen.getByLabelText(key('select')))
  if (action === 'close') {
    await user.click(screen.getByRole('button', { name: key('close') }))
  } else {
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  }

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: key('add') }))
  expect(document.body.style.overflow).not.toBe('hidden')
})

it('closes the native modal before restoring focus outside its inert contents', async () => {
  const user = await openUpload()
  const close = vi.spyOn(screen.getByRole<HTMLDialogElement>('dialog'), 'close')
  const trigger = screen.getAllByRole('button', { name: key('add') }).find((button) => !button.closest('dialog'))!
  const focus = vi.spyOn(trigger, 'focus')

  await user.click(screen.getByRole('button', { name: key('cancel') }))

  expect(close.mock.invocationCallOrder[0]).toBeLessThan(focus.mock.invocationCallOrder[0])
})

it('preserves the draft on a network error, then retries upload and refreshes', async () => {
  const user = await openUpload()
  select([file])
  fetch.mockRejectedValueOnce(new TypeError('offline'))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))
  expect(screen.getByRole('alert').textContent).toBe(key('uploadFailed'))
  expect(screen.getByText(file.name)).toBeDefined()
  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 })).mockResolvedValueOnce(Response.json([resume]))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))

  await screen.findByRole('table')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(2)
})

it.each(['multiple', 'emptyFile', 'tooLarge'] as const)('validates dropped files: %s', async (error) => {
  await openUpload()
  const files = error === 'multiple' ? [file, file] : error === 'emptyFile' ? [new File([], 'Empty.pdf')] : [new File([new Uint8Array(5_000_001)], 'Big.pdf')]
  fireEvent.drop(screen.getByRole('group', { name: key('drop') }), { dataTransfer: { files } })

  expect(screen.getByRole('alert').textContent).toBe(key(error))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('ignores selection changes and drops during upload', async () => {
  await openUpload()
  select([file])
  fetch.mockReturnValueOnce(new Promise(() => {}))
  fireEvent.submit(screen.getByRole('form', { name: key('add') }))
  select([new File(['other'], 'Other.pdf')])
  fireEvent.drop(screen.getByRole('group', { name: key('drop') }), { dataTransfer: { files: [new File(['other'], 'Dropped.pdf')] } })

  expect(screen.getByText(file.name)).toBeDefined()
  expect(screen.queryByText('Other.pdf')).toBeNull()
  expect(screen.queryByText('Dropped.pdf')).toBeNull()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: key('remove') }).disabled).toBe(true)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: key('cancel') }).disabled).toBe(true)
})

it('discards an old list response after upload refresh starts', async () => {
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const signal = fetch.mock.calls[0][1]?.signal
  await user.click(screen.getByRole('button', { name: key('add') }))
  select([file])
  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 })).mockResolvedValueOnce(Response.json([]))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: key('add') }))
  await screen.findByText(key('empty'))
  expect(signal?.aborted).toBe(true)

  await act(async () => finish(Response.json([resume])))

  expect(screen.getByText(key('empty'))).toBeDefined()
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it('aborts a pending download on session replacement and never downloads its late response', async () => {
  const create = vi.fn(() => 'blob:late')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = create
  })
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  const button = await screen.findByRole('button', { name: key('download').replace('{{name}}', resume.fileName) })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(button)
  const signal = fetch.mock.calls[1][1]?.signal
  useSession.mockReturnValue({ data: { user: { id: 'user-2' }, session: { id: 'session-2' } }, isPending: false })
  fetch.mockResolvedValueOnce(Response.json([]))
  rerender(<App />)
  expect(signal?.aborted).toBe(true)
  await act(async () => finish(new Response('private PDF')))

  await screen.findByText(key('empty'))
  expect(create).not.toHaveBeenCalled()
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it('dismisses menus on outside interaction and focus exit', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) })
  await user.click(trigger)
  await user.click(screen.getByRole('heading', { level: 1 }))
  expect(screen.queryByRole('menu')).toBeNull()
  await user.click(trigger)
  await user.tab()
  expect(screen.queryByRole('menu')).toBeNull()
})

it('aborts list on session end and ignores its late response', async () => {
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  const signal = fetch.mock.calls[0][1]?.signal
  useSession.mockReturnValue({ data: null, isPending: false })
  rerender(<App />)
  expect(signal?.aborted).toBe(true)
  await act(async () => resolve(Response.json([resume])))
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it.each(['http', 'network'])('announces download %s failure', async (failure) => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const button = await screen.findByRole('button', { name: key('download').replace('{{name}}', resume.fileName) })
  if (failure === 'http') { fetch.mockResolvedValueOnce(new Response(null, { status: 404 })) } else { fetch.mockRejectedValueOnce(new TypeError('offline')) }
  await user.click(button)
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('resumes.downloadFailed', { name: resume.fileName }))
})

it('downloads authenticated binary content once and revokes the temporary URL', async () => {
  const user = userEvent.setup()
  const create = vi.fn<(blob: Blob) => string>(() => 'blob:resume')
  const revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = create
    static revokeObjectURL = revoke
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<App />, { wrapper: BrowserRouter })
  const button = await screen.findByRole('button', { name: key('download').replace('{{name}}', resume.fileName) })
  let resolve!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((done) => { resolve = done }))
  await user.click(button)
  await user.click(button)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('status')).toBeDefined()
  await act(async () => resolve(new Response('pdf bytes', { headers: { 'Content-Disposition': "attachment; filename=resume.pdf; filename*=UTF-8''Curr%C3%ADculo.pdf" } })))

  expect(fetch.mock.calls[1][1]?.credentials).toBe('include')
  expect(String(fetch.mock.calls[1][0])).toContain('/resumes/resume-1/download')
  expect(create.mock.calls[0][0]).toBeInstanceOf(Blob)
  expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe(resume.fileName)
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:resume'))
})

it.each([
  ['pt-BR', 0, '0 currículos'], ['pt-BR', 1, '1 currículo'], ['pt-BR', 2, '2 currículos'], ['pt-BR', 1000, '1.000 currículos'],
  ['en', 0, '0 resumes'], ['en', 1, '1 resume'], ['en', 2, '2 resumes'], ['en', 1000, '1,000 resumes'],
] as const)('localizes count and pluralization for %s with %s records', async (language, count, expected) => {
  await i18n.changeLanguage(language)

  expect(i18n.t('resumes.count', { count })).toBe(expected)
})
