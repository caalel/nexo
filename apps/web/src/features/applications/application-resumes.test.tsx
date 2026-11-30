import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { i18n } from '../../i18n'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('../../lib/auth-client', () => ({ authClient: { useSession } }))
const fetch = vi.fn<typeof globalThis.fetch>()
const resume = { id: 'resume-1', fileName: 'Currículo.pdf', fileSize: 1200, createdAt: '2026-01-01T12:00:00Z' }
const second = { ...resume, id: 'resume-2', fileName: 'Other.pdf' }
const uploaded = { ...resume, id: 'uploaded', fileName: 'Uploaded.pdf' }
const application = { id: 'app-1', title: 'Engineer', company: 'Nexo', url: null, appliedAt: '2020-01-01', timeZone: 'UTC', status: 'HIRED', resumeId: null as string | null, createdAt: resume.createdAt, updatedAt: resume.createdAt }
let current = { ...application }
let library = [resume, second]

beforeEach(async () => {
  await i18n.changeLanguage('pt-BR')
  current = { ...application }
  library = [resume, second]
  useSession.mockReturnValue({ data: { user: { id: 'owner' }, session: { id: 'session' } }, isPending: false })
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
  fetch.mockReset().mockImplementation(async (url, options) => {
    const path = new URL(String(url)).pathname
    if (path === '/resumes' && options?.method === 'POST') {
      library = [uploaded, ...library]
      return Response.json(uploaded, { status: 201 })
    }
    if (path === '/resumes') { return Response.json(library) }
    if (path.startsWith('/resumes/')) {
      const found = library.find((item) => path === `/resumes/${item.id}`)
      return found ? Response.json(found) : new Response(null, { status: 404 })
    }
    if (path.endsWith('/resume')) {
      current = { ...current, ...JSON.parse(options?.body as string), updatedAt: '2026-02-01T12:00:00Z' }
      return Response.json(current)
    }
    if (path.endsWith('/timeline')) { return Response.json({ timeZone: 'UTC', events: [] }) }
    if (path === '/opportunities') { return Response.json([{ id: 'opportunity', title: 'Opportunity', company: null, url: null, archivedAt: null, createdAt: resume.createdAt, updatedAt: resume.createdAt }]) }
    if (path === '/applications' && options?.method === 'GET') { return Response.json([]) }
    return Response.json(current)
  })
  vi.stubGlobal('fetch', fetch)
})

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function createDialog() {
  window.history.replaceState({}, '', '/applications')
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applications.new') }))
  fireEvent.change(screen.getByLabelText(i18n.t('applications.title')), { target: { value: 'Draft title' } })
  return user
}

async function details(resumeId: string | null = null) {
  current.resumeId = resumeId
  window.history.replaceState({}, '', `/applications/${current.id}`)
  const user = userEvent.setup()
  const view = render(<App />, { wrapper: BrowserRouter })
  await screen.findByRole('heading', { name: current.title })
  return { user, ...view }
}

it.each([null, 'resume-1'])('creates an application with optional resume %s', async (resumeId) => {
  const user = await createDialog()
  const select = await screen.findByRole('combobox', { name: 'Currículo (opcional)' })
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(select, resume.id)
  if (!resumeId) { await user.selectOptions(select, '') }
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  const call = fetch.mock.calls.find(([url, options]) => new URL(String(url)).pathname === '/applications' && options?.method === 'POST')!
  expect(JSON.parse(call[1]?.body as string)).toMatchObject({ title: 'Draft title' })
  expect(JSON.parse(call[1]?.body as string).resumeId ?? null).toBe(resumeId)
})

it('uploads inline, preserves the draft and retries creation without uploading again', async () => {
  const user = await createDialog()
  await user.click(screen.getByRole('button', { name: 'Adicionar novo currículo' }))
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['PDF'], 'New.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Currículo (opcional)' }).value).toBe(uploaded.id)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Draft title')
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Currículo (opcional)' }).value).toBe(uploaded.id)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST' && options.body instanceof FormData)).toHaveLength(1)
  expect(library).toContainEqual(uploaded)
})

it('shows the compact empty section and associates a resume', async () => {
  const { user } = await details()
  expect(await screen.findByText('Nenhum currículo associado.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Associar currículo' }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox', { name: 'Currículo' }), resume.id)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Associar currículo' }))

  expect(await screen.findByText(resume.fileName)).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  const call = fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')!
  expect(call[1]).toMatchObject({ credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resumeId: resume.id }) })
  expect(current.updatedAt).toBe('2026-02-01T12:00:00Z')
})

it('preselects the current resume and avoids unchanged association requests', async () => {
  const { user } = await details(resume.id)
  await user.click(await screen.findByRole('button', { name: `Ações de ${resume.fileName}` }))
  await user.click(screen.getByRole('menuitem', { name: 'Substituir currículo' }))
  await screen.findByRole('option', { name: resume.fileName })
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Currículo' }).value).toBe(resume.id)
  await user.click(screen.getByRole('button', { name: 'Substituir currículo' }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(0)
})

it('preserves the association after failed unlink and retries only the patch', async () => {
  const { user } = await details(resume.id)
  await user.click(await screen.findByRole('button', { name: `Ações de ${resume.fileName}` }))
  await user.click(screen.getByRole('menuitem', { name: 'Desvincular currículo' }))
  expect(screen.getByText(/continuará disponível na biblioteca/)).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(screen.getByRole('button', { name: 'Desvincular currículo' }))
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByText(resume.fileName)).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Desvincular currículo' }))

  expect(await screen.findByText('Nenhum currículo associado.')).toBeDefined()
  expect(current.resumeId).toBeNull()
  expect(library).toContainEqual(resume)
})

it('rechecks the application after missing metadata without inventing an unlink on network errors', async () => {
  library = []
  const { user } = await details(resume.id)
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.queryByText('Nenhum currículo associado.')).toBeNull()
  current.resumeId = null
  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))

  expect(await screen.findByText('Nenhum currículo associado.')).toBeDefined()
})

it.each(['loading', 'error', 'empty'])('allows creation without a resume when the library is %s', async (state) => {
  const original = fetch.getMockImplementation()!
  fetch.mockImplementation((url, options) => {
    if (new URL(String(url)).pathname === '/resumes') {
      return state === 'loading' ? new Promise(() => {}) : Promise.resolve(state === 'error' ? new Response(null, { status: 500 }) : Response.json([]))
    }
    return original(url, options)
  })
  const user = await createDialog()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  const posts = fetch.mock.calls.filter(([url, options]) => new URL(String(url)).pathname === '/applications' && options?.method === 'POST')
  expect(posts).toHaveLength(1)
  expect(JSON.parse(posts[0][1]?.body as string).resumeId ?? null).toBeNull()
})

it.each(['card', 'selection'])('creates with a resume through the opportunity %s flow', async (flow) => {
  const user = userEvent.setup()
  if (flow === 'card') {
    window.history.replaceState({}, '', '/opportunities')
    render(<App />, { wrapper: BrowserRouter })
    await user.click(await screen.findByRole('button', { name: i18n.t('opportunities.registerApplication') }))
  } else {
    await createDialog()
    await screen.findByRole('option', { name: 'Opportunity' })
    await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applications.opportunity') }), 'opportunity')
  }
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applicationResume.optional') }), resume.id)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  const post = fetch.mock.calls.find(([url, options]) => new URL(String(url)).pathname === '/applications' && options?.method === 'POST')!
  expect(JSON.parse(post[1]?.body as string)).toMatchObject({ title: 'Opportunity', resumeId: resume.id })
})

it('cancels inline selection without losing creation fields and blocks creation until it closes', async () => {
  const user = await createDialog()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['pdf'], 'Draft.pdf')] } })
  fireEvent.submit(screen.getByRole('form', { name: i18n.t('applications.new') }))
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0)
  await user.click(within(screen.getByRole('group').parentElement!).getByRole('button', { name: i18n.t('resumes.cancel') }))

  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Draft title')
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: i18n.t('applicationResume.optional') }))
})

it('keeps a new upload selected after failed association and retries without a second upload', async () => {
  const { user } = await details(resume.id)
  await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['pdf'], 'Uploaded.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applicationResume.title') }).value).toBe(uploaded.id)
  fetch.mockRejectedValueOnce(new TypeError('offline'))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.replace') }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applicationResume.failed'))
  expect(current.resumeId).toBe(resume.id)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.replace') }))

  expect(await screen.findByText(uploaded.fileName)).toBeDefined()
  expect(fetch.mock.calls.filter(([, options]) => options?.body instanceof FormData)).toHaveLength(1)
  expect(current.resumeId).toBe(uploaded.id)
  const timestamps = document.querySelectorAll(`time[datetime="${current.updatedAt}"]`)
  expect(timestamps.length).toBeGreaterThan(0)
})

it('coordinates pending resume changes with edit, status, notes and duplicate submits', async () => {
  const { user } = await details()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applicationResume.title') }), resume.id)
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const form = screen.getByRole('form', { name: i18n.t('applicationResume.associate') })
  fireEvent.submit(form)
  fireEvent.submit(form)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))

  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('applicationDetails.edit') }).disabled).toBe(true)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('applicationDetails.moreActions') }).disabled).toBe(true)
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
  await act(async () => finish(Response.json({ ...current, resumeId: resume.id })))

  expect(await screen.findByText(resume.fileName)).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch.mock.calls.filter(([url]) => new URL(String(url)).pathname.endsWith('/timeline'))).toHaveLength(1)
})

it('downloads independently of mutations and cancels it on session replacement', async () => {
  const { user, rerender } = await details(resume.id)
  const button = await screen.findByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(button)
  await user.click(button)
  const call = fetch.mock.calls.find(([url]) => new URL(String(url)).pathname.endsWith('/download'))!
  expect(call[1]?.credentials).toBe('include')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('applicationDetails.edit') }).disabled).toBe(false)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }).disabled).toBe(false)
  useSession.mockReturnValue({ data: { user: { id: 'other' }, session: { id: 'other' } }, isPending: false })
  current = { ...application }
  rerender(<App />)

  expect(call[1]?.signal?.aborted).toBe(true)
  await act(async () => finish(new Response('PDF')))
  expect(await screen.findByText(i18n.t('applicationResume.none'))).toBeDefined()
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it('downloads the associated binary and releases its temporary URL', async () => {
  const create = vi.fn(() => 'blob:associated')
  const revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = create
    static revokeObjectURL = revoke
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const { user } = await details(resume.id)
  const button = await screen.findByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })
  fetch.mockResolvedValueOnce(new Response('PDF'))
  await user.click(button)

  expect(create).toHaveBeenCalledOnce()
  expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe(resume.fileName)
  await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:associated'))
})

it('refreshes unavailable selection after a creation 404 and allows clearing it', async () => {
  const user = await createDialog()
  await screen.findByRole('option', { name: resume.fileName })
  const select = screen.getByRole('combobox', { name: i18n.t('applicationResume.optional') })
  await user.selectOptions(select, resume.id)
  library = []
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  await screen.findByText(i18n.t('applicationResume.unavailable'), { selector: 'p' })
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Draft title')
  await user.selectOptions(select, '')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each(['network', 'http'])('keeps an association after metadata %s failure and retries safely', async (failure) => {
  const original = fetch.getMockImplementation()!
  let broken = true
  fetch.mockImplementation((url, options) => {
    if (new URL(String(url)).pathname === `/resumes/${resume.id}` && broken) {
      return failure === 'network' ? Promise.reject(new TypeError('offline')) : Promise.resolve(new Response(null, { status: 500 }))
    }
    return original(url, options)
  })
  const { user } = await details(resume.id)
  await screen.findByRole('alert')

  expect(screen.queryByText(i18n.t('applicationResume.none'))).toBeNull()
  expect(screen.queryByText(resume.fileName)).toBeNull()
  expect(current.resumeId).toBe(resume.id)
  broken = false
  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))

  expect(await screen.findByText(resume.fileName)).toBeDefined()
})

it('cancels association and unlink dialogs, restoring focus and keyboard menu navigation', async () => {
  const { user } = await details(resume.id)
  const trigger = await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) })
  trigger.focus()
  await user.keyboard('{ArrowDown}{End}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: i18n.t('applicationResume.unlink') }))
  await user.keyboard('{Home}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)

  for (const action of ['replace', 'unlink'] as const) {
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: i18n.t(`applicationResume.${action}`) }))
    await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  }
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(0)
})

it('aborts association on navigation and ignores the previous application response', async () => {
  const { user } = await details()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applicationResume.title') }), resume.id)
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.associate') }))
  const patch = fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')!
  current = { ...application, id: 'next', title: 'Next application' }
  await act(async () => {
    window.history.pushState({}, '', '/applications/next')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(patch[1]?.signal?.aborted).toBe(true)
  await act(async () => finish(Response.json({ ...application, resumeId: resume.id })))

  expect(await screen.findByRole('heading', { name: 'Next application' })).toBeDefined()
  expect(screen.getByText(i18n.t('applicationResume.none'))).toBeDefined()
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it('clears creation drafts and cancels uploads when the session changes', async () => {
  window.history.replaceState({}, '', '/applications')
  const user = userEvent.setup()
  const { rerender } = render(<App />, { wrapper: BrowserRouter })
  await user.click(await screen.findByRole('button', { name: i18n.t('applications.new') }))
  fireEvent.change(screen.getByLabelText(i18n.t('applications.title')), { target: { value: 'Private draft' } })
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['pdf'], 'Private.pdf')] } })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  const upload = fetch.mock.calls.find(([, options]) => options?.body instanceof FormData)!
  useSession.mockReturnValue({ data: { user: { id: 'new' }, session: { id: 'new' } }, isPending: false })
  rerender(<App />)
  expect(upload[1]?.signal?.aborted).toBe(true)
  await act(async () => finish(Response.json(resume)))
  await user.click(await screen.findByRole('button', { name: i18n.t('applications.new') }))

  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('')
  expect(screen.queryByText('Private.pdf')).toBeNull()
})

it('keeps the original association when a selected replacement was deleted elsewhere', async () => {
  const { user } = await details(resume.id)
  await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  await screen.findByRole('option', { name: second.fileName })
  await user.selectOptions(screen.getByRole('combobox'), second.id)
  library = [resume]
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.replace') }))

  await screen.findByText(i18n.t('applicationResume.unavailableRequired'), { selector: 'p' })
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('')
  expect(screen.getByText(resume.fileName, { selector: 'p' })).toBeDefined()
  expect(current.resumeId).toBe(resume.id)
  expect(screen.getByRole('dialog')).toBeDefined()
})

it('discards stale metadata after navigating to a different application', async () => {
  const original = fetch.getMockImplementation()!
  let finish!: (response: Response) => void
  fetch.mockImplementation((url, options) => {
    if (new URL(String(url)).pathname === `/resumes/${resume.id}`) {
      return new Promise((resolve) => { finish = resolve })
    }
    return original(url, options)
  })
  await details(resume.id)
  const call = fetch.mock.calls.find(([url]) => new URL(String(url)).pathname === `/resumes/${resume.id}`)!
  current = { ...application, id: 'next', title: 'Next application' }
  await act(async () => {
    window.history.pushState({}, '', '/applications/next')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })

  expect(call[1]?.signal?.aborted).toBe(true)
  await act(async () => finish(Response.json(resume)))
  expect(await screen.findByText(i18n.t('applicationResume.none'))).toBeDefined()
  expect(screen.queryByText(resume.fileName)).toBeNull()
})

it('keeps an uploaded resume in the library after cancelling creation', async () => {
  const user = await createDialog()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['pdf'], 'New.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))

  expect(library).toContainEqual(uploaded)
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'DELETE')).toHaveLength(0)
  expect(fetch.mock.calls.filter(([url, options]) => new URL(String(url)).pathname === '/applications' && options?.method === 'POST')).toHaveLength(0)
})

it.each(['direct', 'card', 'selection'])('shows only inline upload actions in the %s creation flow', async (flow) => {
  const user = userEvent.setup()
  if (flow === 'card') {
    window.history.replaceState({}, '', '/opportunities')
    render(<App />, { wrapper: BrowserRouter })
    await user.click(await screen.findByRole('button', { name: i18n.t('opportunities.registerApplication') }))
  } else {
    await createDialog()
    if (flow === 'selection') {
      await screen.findByRole('option', { name: 'Opportunity' })
      await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applications.opportunity') }), 'opportunity')
    }
  }
  await screen.findByRole('option', { name: resume.fileName })
  const select = screen.getByRole('combobox', { name: i18n.t('applicationResume.optional') })
  await user.selectOptions(select, resume.id)
  const draft = within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))

  expect(screen.queryByRole('button', { name: i18n.t('applications.save') })).toBeNull()
  expect(screen.getAllByRole('button', { name: i18n.t('resumes.cancel') })).toHaveLength(1)
  fireEvent.submit(screen.getByRole('form', { name: i18n.t('applications.new') }))
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))

  expect(screen.getByRole('button', { name: i18n.t('applications.save') })).toBeDefined()
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applicationResume.optional') }).value).toBe(resume.id)
  expect(within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(draft)
  expect(document.activeElement).toBe(select)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['PDF'], 'New.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  expect(screen.getByRole('button', { name: i18n.t('applications.save') })).toBeDefined()
})

it.each([null, 'resume-1'])('shows only inline upload actions while managing association %s', async (resumeId) => {
  const { user } = await details(resumeId)
  if (resumeId) {
    await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
    await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  }
  const modal = within(screen.getByRole('dialog'))
  const action = i18n.t(resumeId ? 'applicationResume.replace' : 'applicationResume.associate')
  await screen.findByRole('option', { name: resume.fileName })
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))

  expect(modal.queryByRole('button', { name: action })).toBeNull()
  expect(screen.getAllByRole('button', { name: i18n.t('resumes.cancel') })).toHaveLength(1)
  fireEvent.submit(screen.getByRole('form', { name: action }))
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))

  expect(modal.getByRole('button', { name: action })).toBeDefined()
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resumeId ?? '')
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['PDF'], 'New.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  expect(modal.getByRole('button', { name: action })).toBeDefined()
})

async function replaceResume(user: ReturnType<typeof userEvent.setup>, name: string, nextId: string) {
  await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name }) }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  await screen.findByRole('option', { name: second.fileName })
  await user.selectOptions(screen.getByRole('combobox'), nextId)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.replace') }))
  await screen.findByRole('button', { name: i18n.t('resumes.download', { name: nextId === resume.id ? resume.fileName : second.fileName }) })
}

it.each(['pending', 'error'])('does not revive %s download state after A to B to A', async (state) => {
  const { user } = await details(resume.id)
  const button = await screen.findByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(button)
  const oldRequest = fetch.mock.calls.find(([url]) => new URL(String(url)).pathname.endsWith('/download'))!
  if (state === 'error') {
    await act(async () => finish(new Response(null, { status: 500 })))
    expect(screen.getByRole('alert')).toBeDefined()
  }

  await replaceResume(user, resume.fileName, second.id)
  await replaceResume(user, second.fileName, resume.id)

  if (state === 'pending') { expect(oldRequest[1]?.signal?.aborted).toBe(true) }
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('resumes.download', { name: resume.fileName }) }).disabled).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(i18n.t('resumes.downloading', { name: resume.fileName }))).toBeNull()
  let finishNew!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finishNew = resolve }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) }))
  if (state === 'pending') { await act(async () => finish(new Response(null, { status: 500 }))) }
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('resumes.download', { name: resume.fileName }) }).disabled).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
  await act(async () => finishNew(new Response(null, { status: 500 })))
  expect(screen.getByRole('alert').textContent).toContain(resume.fileName)
})

it('clears a deleted resume after creation 404 and requires a fresh confirmation', async () => {
  const user = await createDialog()
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox', { name: i18n.t('applicationResume.optional') }), resume.id)
  library = [second]
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  await vi.waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applicationResume.optional') }).value).toBe(''))
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Draft title')
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(screen.getByText(/anteriormente selecionado/)).toBeDefined()
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  const posts = fetch.mock.calls.filter(([, options]) => options?.method === 'POST')
  expect(JSON.parse(posts[1][1]?.body as string).resumeId ?? null).toBeNull()
})

it.each([null, 'resume-1'])('clears a deleted selection after association 404 (previous: %s)', async (resumeId) => {
  const { user } = await details(resumeId)
  if (resumeId) {
    await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
    await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  } else {
    await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  }
  const action = i18n.t(resumeId ? 'applicationResume.replace' : 'applicationResume.associate')
  await screen.findByRole('option', { name: second.fileName })
  await user.selectOptions(screen.getByRole('combobox'), second.id)
  library = [resume]
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: action }))

  await vi.waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(''))
  expect(within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', { name: action }).disabled).toBe(true)
  expect(screen.getByText(/anteriormente selecionado/)).toBeDefined()
  expect(current.resumeId).toBe(resumeId)
  fireEvent.submit(screen.getByRole('form', { name: action }))
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
})

it('shows application unavailable after an association 404 and confirmed application removal', async () => {
  const { user } = await details()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox'), resume.id)
  const original = fetch.getMockImplementation()!
  fetch.mockImplementation((url, options) => {
    const path = new URL(String(url)).pathname
    if (path === `/applications/${application.id}` || path.endsWith('/resume')) { return Promise.resolve(new Response(null, { status: 404 })) }
    return original(url, options)
  })
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.associate') }))

  expect(await screen.findByRole('heading', { name: i18n.t('applicationDetails.notFound') })).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('allows unlink without metadata and retains association after a failed confirmation', async () => {
  const original = fetch.getMockImplementation()!
  fetch.mockImplementation((url, options) => new URL(String(url)).pathname === `/resumes/${resume.id}` ? Promise.reject(new TypeError('offline')) : original(url, options))
  const { user } = await details(resume.id)
  await screen.findByRole('alert')
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.unlink') }))
  expect(screen.getByText(i18n.t('applicationResume.unlinkDescription'))).toBeDefined()
  expect(screen.queryByText(resume.fileName)).toBeNull()
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.unlink') }))
  expect(current.resumeId).toBe(resume.id)
  expect(screen.getByRole('dialog')).toBeDefined()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.unlink') }))
  expect(await screen.findByText(i18n.t('applicationResume.none'))).toBeDefined()
})

it.each(['removed', 'replaced', 'same', 'network'])('reconciles download 404 with %s association', async (outcome) => {
  const { user } = await details(resume.id)
  const button = await screen.findByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })
  const original = fetch.getMockImplementation()!
  let finish!: (response: Response) => void
  fetch.mockImplementation((url, options) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/download')) { return Promise.resolve(new Response(null, { status: 404 })) }
    if (path === `/applications/${application.id}`) { return new Promise((resolve, reject) => { finish = outcome === 'network' ? () => reject(new TypeError('offline')) : resolve }) }
    if (path === `/resumes/${resume.id}`) { return Promise.resolve(new Response(null, { status: 404 })) }
    return original(url, options)
  })
  await user.click(button)
  await vi.waitFor(() => expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === `/applications/${application.id}` && url !== fetch.mock.calls[0][0])).toBe(true))

  expect(screen.queryByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })).toBeNull()
  expect(screen.queryByText(resume.fileName, { selector: 'p' })).toBeNull()
  expect(screen.getByText(i18n.t('applicationResume.loading'))).toBeDefined()
  const updated = { ...current, resumeId: outcome === 'removed' ? null : outcome === 'replaced' ? second.id : resume.id }
  await act(async () => finish(Response.json(updated)))

  if (outcome === 'removed') {
    expect(await screen.findByText(i18n.t('applicationResume.none'))).toBeDefined()
  } else if (outcome === 'replaced') {
    expect(await screen.findByText(second.fileName)).toBeDefined()
  } else {
    expect(await screen.findByText(i18n.t('applicationResume.metadataFailed'))).toBeDefined()
    expect(screen.queryByText(i18n.t('applicationResume.none'))).toBeNull()
    expect(screen.getByRole('button', { name: i18n.t('applicationResume.unlink') })).toBeDefined()
  }
})

it('preserves a valid association draft while refreshing an externally changed application', async () => {
  const { user } = await details()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox'), resume.id)
  current = { ...current, resumeId: second.id, updatedAt: '2026-02-01T12:00:00Z' }
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('button', { name: i18n.t('applicationResume.replace') })

  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))
  expect(await screen.findByText(second.fileName)).toBeDefined()
})

it('retains a valid draft when both reconciliation reads fail temporarily', async () => {
  const { user } = await details(resume.id)
  await user.click(await screen.findByRole('button', { name: i18n.t('resumes.fileActions', { name: resume.fileName }) }))
  await user.click(screen.getByRole('menuitem', { name: i18n.t('applicationResume.replace') }))
  await screen.findByRole('option', { name: second.fileName })
  await user.selectOptions(screen.getByRole('combobox'), second.id)
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  fetch.mockRejectedValueOnce(new TypeError('library offline'))
  fetch.mockRejectedValueOnce(new TypeError('application offline'))
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.replace') }))

  await screen.findByText(i18n.t('applicationResume.loadFailedRequired'))
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(second.id)
  expect(screen.getByText(resume.fileName, { selector: 'p' })).toBeDefined()
  expect(screen.queryByText(i18n.t('applicationResume.unavailableRequired'))).toBeNull()
  expect(current.resumeId).toBe(resume.id)
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
})

it('aborts both 404 reconciliation reads on navigation and ignores their stale responses', async () => {
  const { user } = await details()
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.associate') }))
  await screen.findByRole('option', { name: resume.fileName })
  await user.selectOptions(screen.getByRole('combobox'), resume.id)
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  let finishLibrary!: (response: Response) => void
  let finishApplication!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finishLibrary = resolve }))
  fetch.mockReturnValueOnce(new Promise((resolve) => { finishApplication = resolve }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('applicationResume.associate') }))
  const reads = fetch.mock.calls.slice(-2)
  expect(reads.every(([, options]) => options?.method === 'GET')).toBe(true)
  current = { ...application, id: 'next', title: 'Next application' }
  await act(async () => {
    window.history.pushState({}, '', '/applications/next')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })

  expect(reads.every(([, options]) => options?.signal?.aborted)).toBe(true)
  await act(async () => {
    finishLibrary(Response.json([]))
    finishApplication(Response.json({ ...application, resumeId: resume.id }))
  })
  expect(await screen.findByRole('heading', { name: 'Next application' })).toBeDefined()
  expect(screen.getByText(i18n.t('applicationResume.none'))).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each([{ body: null }, { body: {} }, { body: { id: application.id, resumeId: null } }])('does not unlink from an unexpected reconciliation response: $body', async ({ body }) => {
  const { user } = await details(resume.id)
  const button = await screen.findByRole('button', { name: i18n.t('resumes.download', { name: resume.fileName }) })
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  fetch.mockResolvedValueOnce(Response.json(body))
  await user.click(button)

  expect(await screen.findByText(i18n.t('applicationResume.metadataFailed'))).toBeDefined()
  expect(screen.queryByText(i18n.t('applicationResume.none'))).toBeNull()
  expect(screen.getByRole('button', { name: i18n.t('applicationResume.unlink') })).toBeDefined()
})
