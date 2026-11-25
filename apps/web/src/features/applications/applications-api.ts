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
  title: string
  company: string | null
  url: string | null
  appliedAt: string
  timeZone: string
}

export type UpdateApplicationInput = Partial<Omit<CreateApplicationInput, 'timeZone'>>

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

export async function createApplication(input: CreateApplicationInput): Promise<Application> {
  const response = await fetch(new URL('/applications', import.meta.env.VITE_API_URL), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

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

  return response.json()
}
