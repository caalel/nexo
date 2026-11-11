export interface Opportunity {
  id: string
  title: string
  company: string | null
  url: string | null
  archivedAt: string | null
  archiveReason: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateOpportunityInput {
  title: string
  company: string | null
  url: string | null
}

export async function listOpportunities(signal: AbortSignal): Promise<Opportunity[]> {
  const response = await fetch(new URL('/opportunities', import.meta.env.VITE_API_URL), {
    method: 'GET',
    credentials: 'include',
    signal,
  })

  if (!response.ok) {
    throw new Error('Could not load opportunities')
  }

  return response.json()
}

export async function createOpportunity(input: CreateOpportunityInput): Promise<Opportunity> {
  const response = await fetch(new URL('/opportunities', import.meta.env.VITE_API_URL), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  if (!response.ok) {
    throw new Error('Could not create opportunity')
  }

  return response.json()
}

export async function updateOpportunity(id: string, input: CreateOpportunityInput): Promise<Opportunity> {
  const response = await fetch(new URL(`/opportunities/${encodeURIComponent(id)}`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  if (!response.ok) {
    throw new Error('Could not update opportunity')
  }

  return response.json()
}

export async function archiveOpportunity(id: string, archiveReason: string | null): Promise<Opportunity> {
  const response = await fetch(new URL(`/opportunities/${encodeURIComponent(id)}/archive`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ archiveReason }),
  })

  if (!response.ok) {
    throw new Error('Could not archive opportunity')
  }

  return response.json()
}

export async function reopenOpportunity(id: string): Promise<Opportunity> {
  const response = await fetch(new URL(`/opportunities/${encodeURIComponent(id)}/reopen`, import.meta.env.VITE_API_URL), {
    method: 'PATCH',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error('Could not reopen opportunity')
  }

  return response.json()
}

export async function deleteOpportunity(id: string): Promise<void> {
  const response = await fetch(new URL(`/opportunities/${encodeURIComponent(id)}`, import.meta.env.VITE_API_URL), {
    method: 'DELETE',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error('Could not delete opportunity')
  }
}
