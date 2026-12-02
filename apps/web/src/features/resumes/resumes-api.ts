import { apiURL } from '../../lib/api-url'

export interface Resume {
  id: string
  fileName: string
  fileSize: number
  createdAt: string
}

export class ResumeRequestError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Resume request failed: ${status}`)
    this.status = status
  }
}

async function request(path: string, options: RequestInit, signal: AbortSignal) {
  const response = await fetch(apiURL(`/resumes${path}`), {
    ...options,
    credentials: 'include',
    signal,
  })
  if (!response.ok) {
    throw new ResumeRequestError(response.status)
  }
  return response
}

export async function listResumes(signal: AbortSignal): Promise<Resume[]> {
  const data: unknown = await (await request('', { method: 'GET' }, signal)).json()
  if (!Array.isArray(data) || !data.every(isResume)) {
    throw new Error('Unexpected resume library response')
  }
  return data
}

function isResume(value: unknown): value is Resume {
  return value !== null && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string'
    && 'fileName' in value && typeof value.fileName === 'string'
    && 'fileSize' in value && typeof value.fileSize === 'number' && Number.isFinite(value.fileSize) && value.fileSize >= 0
    && 'createdAt' in value && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
}

export async function getResume(id: string, signal: AbortSignal): Promise<Resume> {
  const data: unknown = await (await request(`/${encodeURIComponent(id)}`, { method: 'GET' }, signal)).json()
  if (!isResume(data) || data.id !== id) {
    throw new Error('Unexpected resume metadata response')
  }
  return data
}

export async function uploadResume(file: File, signal: AbortSignal): Promise<Resume> {
  const body = new FormData()
  body.append('file', file)
  return (await request('', { method: 'POST', body }, signal)).json()
}

export async function deleteResume(id: string, signal: AbortSignal): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, { method: 'DELETE' }, signal)
}

function downloadName(disposition: string | null, fallback: string) {
  let name = fallback
  // Cross-origin responses may not expose Content-Disposition; metadata remains authoritative fallback.
  const encoded = disposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)
  if (encoded) {
    try {
      name = decodeURIComponent(encoded[1].trim())
    } catch {
      name = fallback
    }
  } else {
    const plain = disposition?.match(/filename\s*=\s*(?:"([^"\r\n]*)"|([^;\r\n]*))/i)
    name = plain?.[1] ?? plain?.[2]?.trim() ?? fallback
  }
  // Treat both stored names and response headers as untrusted download suggestions.
  // eslint-disable-next-line no-control-regex -- Control characters are unsafe in download suggestions.
  return name.replace(/[\u0000-\u001f\u007f]/g, '').split(/[\\/]/).pop()?.trim() || 'resume.pdf'
}

export async function downloadResume(resume: Resume, signal: AbortSignal): Promise<void> {
  const response = await request(`/${encodeURIComponent(resume.id)}/download`, { method: 'GET' }, signal)
  const blob = await response.blob()
  if (signal.aborted) {
    return
  }
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  try {
    anchor.href = url
    anchor.download = downloadName(response.headers.get('Content-Disposition'), resume.fileName)
    document.body.append(anchor)
    anchor.click()
  } finally {
    anchor.remove()
    // Give the browser a task to consume the URL before releasing the binary resource.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}
