export type ApplicationStatus =
  | 'AWAITING_RESPONSE'
  | 'IN_PROGRESS'
  | 'OFFER_RECEIVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'HIRED'
  | 'NO_RESPONSE'

export interface Application {
  id: string
  resumeId: string | null
  title: string
  company: string | null
  url: string | null
  appliedAt: string
  timeZone: string
  status: ApplicationStatus
  createdAt: string
  updatedAt: string
}

export interface CreateApplicationInput {
  resumeId?: string | null
  title: string
  company: string | null
  url: string | null
  appliedAt: string
  timeZone: string
}

export type UpdateApplicationInput = Partial<Omit<CreateApplicationInput, 'timeZone' | 'resumeId'>>

export async function associateApplicationResume(id: string, resumeId: string | null, signal: AbortSignal): Promise<Application> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/resume`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumeId }),
    signal,
  })
  if (response.status === 404) {
    throw new ApplicationMutationError('unavailable')
  }
  if (!response.ok) {
    throw new Error('Could not associate application resume')
  }
  return response.json()
}

export async function createApplicationNote(id: string, content: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/notes`, import.meta.env.VITE_API_URL), {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content.trim() }),
  })

  if (!response.ok) {
    throw new Error('Could not create application note')
  }
}

export async function updateApplicationNote(id: string, noteId: string, content: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/notes/${encodeURIComponent(noteId)}`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content.trim() }),
  })

  if (!response.ok) {
    throw new Error('Could not update application note')
  }
}

export async function deleteApplicationNote(id: string, noteId: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/notes/${encodeURIComponent(noteId)}`, import.meta.env.VITE_API_URL), {
    method: 'DELETE', credentials: 'include', signal,
  })

  if (!response.ok) {
    throw new Error('Could not delete application note')
  }
}

export async function undoApplicationStatus(id: string, signal: AbortSignal): Promise<Application> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/status/undo`, import.meta.env.VITE_API_URL), {
    method: 'POST', credentials: 'include', signal,
  })

  if (response.status === 404) {
    throw new ApplicationMutationError('unavailable')
  }

  if (!response.ok) {
    throw new Error('Could not undo application status')
  }

  return response.json()
}

export type ApplicationTimelineEvent =
  | { type: 'APPLICATION_APPLIED'; sequence: 0; appliedAt: string }
  | { type: 'STATUS_CHANGED'; sequence: number; createdAt: string; fromStatus: ApplicationStatus; toStatus: ApplicationStatus }
  | { type: 'NOTE_CREATED'; id: string; sequence: number; createdAt: string; content: string }

export interface ApplicationTimelineResponse {
  timeZone: string
  events: ApplicationTimelineEvent[]
}

export async function getApplicationTimeline(id: string, signal: AbortSignal): Promise<ApplicationTimelineResponse> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/timeline`, import.meta.env.VITE_API_URL), {
    method: 'GET', credentials: 'include', signal,
  })

  if (!response.ok) {
    throw new Error('Could not load application history')
  }

  return response.json()
}

export async function changeApplicationStatus(id: string, status: ApplicationStatus, signal: AbortSignal): Promise<Application> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}/status`, import.meta.env.VITE_API_URL), {
    method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }), signal,
  })

  if (!response.ok) {
    throw new Error('Could not change application status')
  }

  return response.json()
}

export class ApplicationMutationError extends Error {
  readonly reason: 'unavailable' | 'date-after-events'

  constructor(reason: 'unavailable' | 'date-after-events') {
    super(reason)
    this.reason = reason
  }
}

export async function updateApplication(id: string, input: UpdateApplicationInput, signal: AbortSignal): Promise<Application> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })

  if (response.status === 404) {
    throw new ApplicationMutationError('unavailable')
  }

  if (response.status === 400) {
    // This endpoint has no domain error code; only this exact 400 message identifies the date constraint.
    const body: unknown = await response.json().catch(() => null)
    if (body && typeof body === 'object' && 'message' in body && body.message === 'appliedAt cannot be after the first event') {
      throw new ApplicationMutationError('date-after-events')
    }
  }

  if (!response.ok) {
    throw new Error('Could not update application')
  }

  return response.json()
}

export async function deleteApplication(id: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}`, import.meta.env.VITE_API_URL), {
    method: 'DELETE',
    credentials: 'include',
    signal,
  })

  if (response.status === 404) {
    throw new ApplicationMutationError('unavailable')
  }

  if (!response.ok) {
    throw new Error('Could not delete application')
  }
}

export async function createApplication(input: CreateApplicationInput, signal?: AbortSignal): Promise<Application> {
  const response = await fetch(new URL('/applications', import.meta.env.VITE_API_URL), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })

  if (response.status === 404) {
    throw new ApplicationMutationError('unavailable')
  }
  if (!response.ok) {
    throw new Error('Could not create application')
  }

  return response.json()
}

export async function listApplications(signal: AbortSignal): Promise<Application[]> {
  const response = await fetch(new URL('/applications', import.meta.env.VITE_API_URL), {
    method: 'GET',
    credentials: 'include',
    signal,
  })

  if (!response.ok) {
    throw new Error('Could not load applications')
  }

  return response.json()
}

export async function getApplication(id: string, signal: AbortSignal): Promise<Application | null> {
  const response = await fetch(new URL(`/applications/${encodeURIComponent(id)}`, import.meta.env.VITE_API_URL), {
    method: 'GET',
    credentials: 'include',
    signal,
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error('Could not load application')
  }

  const data: Application | null = await response.json()
  // Only a complete, matching application response can update the current application.
  if (!data || data.id !== id || (data.resumeId !== null && typeof data.resumeId !== 'string')
    || typeof data.title !== 'string' || (data.company !== null && typeof data.company !== 'string')
    || (data.url !== null && typeof data.url !== 'string') || typeof data.appliedAt !== 'string'
    || typeof data.timeZone !== 'string' || typeof data.createdAt !== 'string' || typeof data.updatedAt !== 'string'
    || !['AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED', 'REJECTED', 'WITHDRAWN', 'HIRED', 'NO_RESPONSE'].includes(data.status)) {
    throw new Error('Unexpected application response')
  }
  return data
}
