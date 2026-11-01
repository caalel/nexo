import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('requests the session from the configured API with cookies enabled', async () => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
  const fetch = vi.fn().mockResolvedValue(Response.json(null))
  vi.stubGlobal('fetch', fetch)

  const { authClient } = await import('./auth-client')
  const result = await authClient.getSession()

  expect(fetch).toHaveBeenCalledTimes(1)
  const [url, options] = fetch.mock.calls[0]
  expect(String(url)).toBe('http://localhost:3000/api/auth/get-session')
  expect(options.credentials).toBe('include')
  expect(options.method).toBe('GET')
  expect(result).toMatchObject({ data: null, error: null })
})

it.each([undefined, 'not-a-url', 'ftp://localhost:3000'])(
  'rejects an absent or invalid API URL: %s',
  async (url) => {
    vi.stubEnv('VITE_API_URL', url)

    await expect(import('./auth-client')).rejects.toThrow('VITE_API_URL must be an HTTP(S) URL')
  },
)
