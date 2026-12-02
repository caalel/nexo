import { createAuthClient } from 'better-auth/react'
import { getApiBaseURL } from './api-url'

export const authClient = createAuthClient({
  // Better Auth requires an absolute base and appends its existing /api/auth path.
  baseURL: getApiBaseURL(),
  fetchOptions: { credentials: 'include' },
})
