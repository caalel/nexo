import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, useState, type RefObject } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import { ResumeSelector, type ResumeSelectorHandle } from './resume-selector'

const fetch = vi.fn<typeof globalThis.fetch>()
const resume = { id: 'resume', fileName: 'CV.pdf', fileSize: 100, createdAt: '2026-01-01T12:00:00Z' }
const busy = vi.fn()
function Selection({ initial = null, optional = true, handle }: { initial?: string | null; optional?: boolean; handle?: RefObject<ResumeSelectorHandle | null> }) {
  const [selected, setSelected] = useState<string | null>(initial)
  return <ResumeSelector ref={handle} value={selected} onChange={setSelected} disabled={false} optional={optional} onBusyChange={busy} />
}

beforeEach(async () => {
  await i18n.changeLanguage('pt-BR')
  fetch.mockReset().mockResolvedValue(Response.json([]))
  busy.mockReset()
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it.each(['pt-BR', 'en'])('localizes empty selection and inline upload in %s', async (language) => {
  await i18n.changeLanguage(language)
  const user = userEvent.setup()
  render(<Selection />)
  expect(await screen.findByText(i18n.t('applicationResume.empty'))).toBeDefined()
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applicationResume.optional') }).value).toBe('')

  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))

  expect(document.activeElement).toBe(screen.getByLabelText(i18n.t('resumes.select')))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))
  expect(document.activeElement).toBe(screen.getByRole('combobox'))
  expect(busy.mock.calls.map(([value]) => value)).toEqual([true, false])
})

it('announces loading, retries a library error and presents the returned options', async () => {
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const user = userEvent.setup()
  render(<Selection />)
  expect(screen.getByRole('status').textContent).toBe(i18n.t('applicationResume.loading'))
  await act(async () => finish(new Response(null, { status: 500 })))
  expect(screen.getByRole('alert').textContent).toContain(i18n.t('applicationResume.loadFailed'))
  fetch.mockResolvedValueOnce(Response.json([resume]))
  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))

  expect(await screen.findByRole('option', { name: resume.fileName })).toBeDefined()
})

it.each(['required', 'emptyFile', 'multiple', 'tooLarge'] as const)('validates inline selection: %s', async (error) => {
  const user = userEvent.setup()
  render(<Selection />)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  if (error === 'required') {
    await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  } else {
    const files = error === 'multiple' ? [new File(['a'], 'A.pdf'), new File(['b'], 'B.pdf')] : [new File([new Uint8Array(error === 'emptyFile' ? 0 : 5_000_001)], 'CV.pdf')]
    fireEvent.drop(screen.getByRole('group'), { dataTransfer: { files } })
  }

  expect(screen.getByRole('alert').textContent).toBe(i18n.t(`resumes.${error}`))
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0)
})

it.each([400, 413, 500, 'network'] as const)('retains the inline file after %s and retries once', async (failure) => {
  const user = userEvent.setup()
  render(<Selection />)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['PDF'], 'Selected.pdf')] } })
  if (failure === 'network') { fetch.mockRejectedValueOnce(new TypeError('offline')) } else { fetch.mockResolvedValueOnce(new Response(null, { status: failure })) }
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t(failure === 400 ? 'resumes.invalidFile' : failure === 413 ? 'resumes.tooLarge' : 'resumes.uploadFailed'))
  expect(screen.getByText('Selected.pdf')).toBeDefined()

  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))

  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
  expect(document.activeElement).toBe(screen.getByRole('combobox'))
})

it('accepts the exact limit, sends multipart once and ignores duplicate upload clicks', async () => {
  const user = userEvent.setup()
  render(<Selection />)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.drop(screen.getByRole('group'), { dataTransfer: { files: [new File([new Uint8Array(5_000_000)], 'Limit.bin')] } })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const button = screen.getByRole('button', { name: i18n.t('resumes.add') })
  fireEvent.click(button)
  fireEvent.click(button)
  const calls = fetch.mock.calls.filter(([, options]) => options?.method === 'POST')
  expect(calls).toHaveLength(1)
  expect(calls[0][1]?.headers).toBeUndefined()
  expect(calls[0][1]?.credentials).toBe('include')
  expect(((calls[0][1]!.body as FormData).get('file') as File).size).toBe(5_000_000)

  await act(async () => finish(Response.json(resume, { status: 201 })))
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
})

it('aborts cancelled uploads, discards late responses and allows selecting another file', async () => {
  const user = userEvent.setup()
  render(<Selection />)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['a'], 'A.pdf')] } })
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.remove') }))
  expect(screen.queryByText('A.pdf')).toBeNull()
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['b'], 'B.pdf')] } })
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))
  const signal = fetch.mock.calls[1][1]?.signal
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))

  expect(signal?.aborted).toBe(true)
  await act(async () => finish(Response.json(resume)))
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('')
  expect(screen.queryByRole('option', { name: resume.fileName })).toBeNull()
})

it('preserves an uploaded selection when an older library response arrives', async () => {
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const user = userEvent.setup()
  render(<Selection />)
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['a'], 'A.pdf')] } })
  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 })).mockResolvedValueOnce(Response.json([resume]))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))

  await act(async () => finish(Response.json([])))

  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
  expect(screen.getByRole('option', { name: resume.fileName })).toBeDefined()
})

it.each([
  ['pt-BR', true], ['pt-BR', false], ['en', true], ['en', false],
] as const)('clears a confirmed missing selection and retains contextual feedback in %s (optional: %s)', async (language, optional) => {
  await i18n.changeLanguage(language)
  const user = userEvent.setup()
  fetch.mockResolvedValueOnce(Response.json([]))
  render(<Selection initial={resume.id} optional={optional} />)

  await vi.waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(''))
  const notice = screen.getByRole('alert')
  expect(notice.textContent).toContain(language === 'en' ? 'previously selected' : 'anteriormente selecionado')
  expect(notice.textContent?.includes(language === 'en' ? 'without a resume' : 'sem currículo')).toBe(optional)

  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.cancel') }))
  expect(screen.getByRole('alert').textContent).toBe(notice.textContent)
})

it.each([
  ['pt-BR', true], ['pt-BR', false], ['en', true], ['en', false],
] as const)('uses contextual loading errors in %s (optional: %s)', async (language, optional) => {
  await i18n.changeLanguage(language)
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  render(<Selection initial={resume.id} optional={optional} />)

  const notice = await screen.findByRole('alert')
  expect(notice.textContent?.includes(language === 'en' ? 'without a resume' : 'sem currículo')).toBe(optional)
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
})

it.each([true, false])('recovers the incomplete library after uploading (recovery succeeds: %s)', async (success) => {
  const user = userEvent.setup()
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  render(<Selection />)
  await screen.findByRole('alert')
  await user.click(screen.getByRole('button', { name: i18n.t('applicationResume.add') }))
  fireEvent.change(screen.getByLabelText(i18n.t('resumes.select')), { target: { files: [new File(['PDF'], 'New.pdf')] } })
  const other = { ...resume, id: 'other', fileName: 'Other.pdf' }
  fetch.mockResolvedValueOnce(Response.json(resume, { status: 201 }))
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: i18n.t('resumes.add') }))

  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'GET')).toHaveLength(2)
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
  await act(async () => finish(success ? Response.json([resume, other]) : new Response(null, { status: 500 })))

  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
  if (success) {
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('option', { name: other.fileName })).toBeDefined()
  } else {
    expect(screen.getByRole('alert')).toBeDefined()
    fetch.mockResolvedValueOnce(Response.json([resume, other]))
    await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))
    expect(await screen.findByRole('option', { name: other.fileName })).toBeDefined()
    expect(screen.queryByRole('alert')).toBeNull()
  }
})

it.each([{ body: {} }, { body: [null] }, { body: [{ id: resume.id }] }])('does not treat an unexpected library response as confirmed removal: $body', async ({ body }) => {
  fetch.mockResolvedValueOnce(Response.json(body))
  render(<Selection initial={resume.id} />)

  await screen.findByRole('alert')
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(resume.id)
})

it('validates the latest selection and ignores superseded library responses', async () => {
  const other = { ...resume, id: 'other', fileName: 'Other.pdf' }
  fetch.mockResolvedValueOnce(Response.json([resume, other]))
  const handle = createRef<ResumeSelectorHandle>()
  const user = userEvent.setup()
  render(<Selection initial={resume.id} handle={handle} />)
  await screen.findByRole('option', { name: other.fileName })
  let finishOld!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise((resolve) => { finishOld = resolve }))
  let old!: Promise<void>
  act(() => { old = handle.current!.reload() })
  const oldSignal = fetch.mock.calls[1][1]?.signal
  await user.selectOptions(screen.getByRole('combobox'), other.id)
  fetch.mockResolvedValueOnce(Response.json([other]))
  await act(async () => { await handle.current!.reload() })

  expect(oldSignal?.aborted).toBe(true)
  await act(async () => { finishOld(Response.json([])); await old })
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(other.id)
  expect(screen.queryByRole('alert')).toBeNull()
  fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await act(async () => { await handle.current!.reload() })
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe(other.id)
  fetch.mockResolvedValueOnce(Response.json([resume]))
  await act(async () => { await handle.current!.reload() })
  expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('')
  expect(screen.getByRole('alert').textContent).toContain('anteriormente selecionado')
})
