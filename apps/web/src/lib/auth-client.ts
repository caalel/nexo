import { createAuthClient } from 'better-auth/react'

const baseURL = import.meta.env.VITE_API_URL
if (!baseURL || !URL.canParse(baseURL) || !['http:', 'https:'].includes(new URL(baseURL).protocol)) {
  throw new Error('VITE_API_URL must be an HTTP(S) URL')
}

export const authClient = createAuthClient({
  baseURL,
  fetchOptions: { credentials: 'include' },
})
