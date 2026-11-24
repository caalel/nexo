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
