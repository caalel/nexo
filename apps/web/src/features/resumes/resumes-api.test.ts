import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deleteResume, downloadResume, listResumes, uploadResume } from './resumes-api'
import { formatResumeSize, validateResumeFiles } from './resume-format'

const fetch = vi.fn<typeof globalThis.fetch>()
const resume = { id: 'a/b', fileName: 'Currículo.pdf', fileSize: 3, createdAt: '2026-01-02T12:00:00Z' }
const revoke = vi.fn()

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
  fetch.mockReset()
  revoke.mockReset()
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:temporary')
    static revokeObjectURL = revoke
  })
})

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it.each([
  [null, 'Currículo.pdf'],
  ["attachment; filename=resume.pdf; filename*=UTF-8''Vers%C3%A3o%202.pdf", 'Versão 2.pdf'],
  ['attachment; filename="Plain.pdf"', 'Plain.pdf'],
  ['attachment; filename=Plain.pdf', 'Plain.pdf'],
  ["attachment; filename*=UTF-8''broken%ZZ", 'Currículo.pdf'],
  ["attachment; filename*=UTF-8''..%2F..%2FCV%00.pdf", 'CV.pdf'],
])('uses a safe download name for header %s', async (header, name) => {
  vi.useFakeTimers()
  fetch.mockResolvedValueOnce(new Response('PDF', { headers: header ? { 'Content-Disposition': header } : {} }))
  const controller = new AbortController()

  await downloadResume(resume, controller.signal)

  const anchor = vi.mocked(HTMLAnchorElement.prototype.click).mock.instances[0] as HTMLAnchorElement
  expect(anchor.download).toBe(name)
  expect(anchor.isConnected).toBe(false)
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include', signal: controller.signal })
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/resumes/a%2Fb/download')
  expect(revoke).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:temporary')
})

it('releases the URL even if initiating the download throws', async () => {
  vi.useFakeTimers()
  fetch.mockResolvedValueOnce(new Response('PDF'))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { throw new Error('download unavailable') })

  await expect(downloadResume(resume, new AbortController().signal)).rejects.toThrow('download unavailable')

  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledWith('blob:temporary')
  expect(document.querySelector('a')).toBeNull()
})

it('does not create a URL when aborted while reading binary content', async () => {
  const controller = new AbortController()
  const response = new Response('PDF')
  let finish!: (blob: Blob) => void
  vi.spyOn(response, 'blob').mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  fetch.mockResolvedValueOnce(response)
  const pending = downloadResume(resume, controller.signal)
  await vi.waitFor(() => expect(response.blob).toHaveBeenCalled())
  controller.abort()
  finish(new Blob(['PDF']))
  await pending

  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

it.each([400, 401, 404, 413, 500])('rejects HTTP %s for every operation', async (status) => {
  fetch.mockImplementation(async () => new Response(null, { status }))
  const signal = new AbortController().signal

  for (const operation of [() => listResumes(signal), () => uploadResume(new File(['PDF'], 'CV.pdf'), signal), () => deleteResume(resume.id, signal), () => downloadResume(resume, signal)]) {
    await expect(operation()).rejects.toMatchObject({ status })
  }

  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

it.each([
  [999999, 'pt-BR', '1.000 KB'],
  [1000000, 'pt-BR', '1 MB'],
  [12500, 'pt-BR', '12,5 KB'],
  [12500, 'en', '12.5 KB'],
  [1_250_000, 'pt-BR', '1,25 MB'],
  [1_250_000, 'en', '1.25 MB'],
  [5_000_000, 'pt-BR', '5 MB'],
  [5_000_000, 'en', '5 MB'],
] as const)('formats %s bytes in %s with decimal units', (bytes, language, expected) => {
  expect(formatResumeSize(bytes, language)).toBe(expected)
})

it.each([
  [4_999_999, null],
  [5_000_000, null],
  [5_000_001, 'tooLarge'],
] as const)('validates %s bytes against the decimal upload limit', (size, expected) => {
  const file = new File([new Uint8Array(size)], 'Resume.pdf')

  expect(validateResumeFiles([file])).toBe(expected)
})
