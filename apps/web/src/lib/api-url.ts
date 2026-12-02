export function getApiBaseURL(): string {
  const baseURL = import.meta.env.VITE_API_URL || globalThis.location.origin
  if (!URL.canParse(baseURL) || !['http:', 'https:'].includes(new URL(baseURL).protocol)) {
    throw new Error('VITE_API_URL must be an HTTP(S) URL')
  }

  return baseURL
}

export function apiURL(path: string): URL {
  // The proxy removes /api for business routes; development calls Nest directly.
  return new URL(import.meta.env.VITE_API_URL ? path : `/api${path}`, getApiBaseURL())
}
