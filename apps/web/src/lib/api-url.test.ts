import { afterEach, expect, it, vi } from 'vitest'
import { listApplications } from '../features/applications/applications-api'
import { listOpportunities } from '../features/opportunities/opportunities-api'
import { listResumes, getResume } from '../features/resumes/resumes-api'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('restores the test API URL after an environment override', () => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:9999')
  vi.unstubAllEnvs()

  expect(import.meta.env.VITE_API_URL).toBe('http://localhost:3000')
})

it.each([
  [undefined, 'http://localhost:8080', 'http://localhost:8080/api'],
  ['', 'http://localhost:8081', 'http://localhost:8081/api'],
  ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:3000'],
])('routes business requests with API URL %s and origin %s', async (apiURL, origin, base) => {
  vi.stubEnv('VITE_API_URL', apiURL)
  vi.stubGlobal('location', new URL(origin))
  const fetch = vi.fn().mockImplementation(async () => Response.json([]))
  vi.stubGlobal('fetch', fetch)
  const signal = new AbortController().signal

  await listApplications(signal)
  await listOpportunities(signal)
  await listResumes(signal)

  expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
    `${base}/applications`,
    `${base}/opportunities`,
    `${base}/resumes`,
  ])
  for (const [, options] of fetch.mock.calls) {
    expect(options).toMatchObject({ credentials: 'include', signal })
  }
})

it('preserves encoded identifiers through the same-origin API prefix', async () => {
  vi.stubEnv('VITE_API_URL', undefined)
  vi.stubGlobal('location', new URL('https://nexo.example'))
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetch)

  await expect(getResume('a/b', new AbortController().signal)).rejects.toMatchObject({ status: 404 })

  expect(String(fetch.mock.calls[0][0])).toBe('https://nexo.example/api/resumes/a%2Fb')
})
