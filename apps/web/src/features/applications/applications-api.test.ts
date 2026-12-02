import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApplicationMutationError, updateApplication, changeApplicationStatus, getApplicationTimeline, undoApplicationStatus, createApplicationNote, updateApplicationNote, deleteApplicationNote } from './applications-api'
import { associateApplicationResume, getApplication } from './applications-api'

const fetch = vi.fn<typeof globalThis.fetch>()
const dateMessage = 'appliedAt cannot be after the first event'

it.each([null, 'resume/1'])('uses the resume association contract for %s', async (resumeId) => {
  const controller = new AbortController()
  const application = { id: 'a/b', resumeId, updatedAt: '2026-01-01T12:00:00Z' }
  fetch.mockResolvedValueOnce(Response.json(application))

  expect(await associateApplicationResume('a/b', resumeId, controller.signal)).toEqual(application)
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/applications/a%2Fb/resume')
  expect(fetch.mock.calls[0][1]).toEqual({ method: 'PATCH', credentials: 'include', signal: controller.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resumeId }) })
})

it.each([400, 401, 404, 500])('rejects resume association HTTP %s', async (status) => {
  fetch.mockResolvedValueOnce(new Response(null, { status }))

  const failure = await associateApplicationResume('a/b', 'missing', new AbortController().signal).catch((failure: unknown) => failure)

  expect(failure).toBeInstanceOf(Error)
  expect(failure instanceof ApplicationMutationError).toBe(status === 404)
})

it.each([{ body: null }, { body: {} }, { body: { id: 'a/b', resumeId: null } }])('does not confirm application removal from unexpected JSON: $body', async ({ body }) => {
  fetch.mockResolvedValueOnce(Response.json(body))

  await expect(getApplication('a/b', new AbortController().signal)).rejects.toThrow()
})

const applicationResponse = {
  id: 'a/b', resumeId: null, title: 'Developer', company: null, url: null,
  appliedAt: '2026-01-01', timeZone: 'UTC', status: 'AWAITING_RESPONSE',
  createdAt: '2026-01-01T12:00:00Z', updatedAt: '2026-01-01T12:00:00Z',
}

it.each([null, 'resume-1'])('loads a complete application with resume %s', async (resumeId) => {
  const signal = new AbortController().signal
  const application = { ...applicationResponse, resumeId }
  fetch.mockResolvedValueOnce(Response.json(application))

  await expect(getApplication('a/b', signal)).resolves.toEqual(application)

  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/applications/a%2Fb')
  expect(fetch.mock.calls[0][1]).toEqual({ method: 'GET', credentials: 'include', signal })
})

it.each([
  { id: 'other' }, { resumeId: undefined }, { resumeId: 1 }, { title: null },
  { company: 1 }, { url: false }, { appliedAt: null }, { timeZone: null },
  { createdAt: null }, { updatedAt: null }, { status: 'UNKNOWN' },
])('rejects an invalid application response: %j', async (invalidFields) => {
  fetch.mockResolvedValueOnce(Response.json({ ...applicationResponse, ...invalidFields }))

  await expect(getApplication('a/b', new AbortController().signal)).rejects.toThrow()
})

it('returns null for HTTP 404 without reading the response body', async () => {
  fetch.mockResolvedValueOnce(new Response('invalid JSON', { status: 404 }))

  await expect(getApplication('a/b', new AbortController().signal)).resolves.toBeNull()
})

it.each([401, 403, 500])('rejects application HTTP %s instead of returning null', async (status) => {
  fetch.mockResolvedValueOnce(new Response(null, { status }))

  await expect(getApplication('a/b', new AbortController().signal)).rejects.toThrow()
})

it('rejects malformed application JSON', async () => {
  fetch.mockResolvedValueOnce(new Response('{'))

  await expect(getApplication('a/b', new AbortController().signal)).rejects.toThrow()
})

it('propagates application request failures', async () => {
  const failure = new TypeError('Network unavailable')
  fetch.mockRejectedValueOnce(failure)

  await expect(getApplication('a/b', new AbortController().signal)).rejects.toBe(failure)
})

it.each(['create', 'edit', 'delete'] as const)('uses the note %s contract with escaped IDs, cookies and cancellation', async (operation) => {
  const signal = new AbortController().signal
  fetch.mockResolvedValueOnce(operation === 'delete' ? new Response(null, { status: 204 }) : Response.json({ id: 'n/o', content: 'One\nTwo' }))

  if (operation === 'create') {
    await createApplicationNote('a/b', ' One\nTwo ', signal)
  } else if (operation === 'edit') {
    await updateApplicationNote('a/b', 'n/o', ' One\nTwo ', signal)
  } else {
    await deleteApplicationNote('a/b', 'n/o', signal)
  }

  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe(`/applications/a%2Fb/notes${operation === 'create' ? '' : '/n%2Fo'}`)
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: operation === 'create' ? 'POST' : operation === 'edit' ? 'PATCH' : 'DELETE', credentials: 'include', signal })
  expect(fetch.mock.calls[0][1]?.body).toBe(operation === 'delete' ? undefined : JSON.stringify({ content: 'One\nTwo' }))
})

it('uses the undo endpoint with escaped IDs, cookies and cancellation without a status payload', async () => {
  const signal = new AbortController().signal
  fetch.mockResolvedValueOnce(Response.json({ id: 'a/b', status: 'IN_PROGRESS' }))

  expect(await undoApplicationStatus('a/b', signal)).toMatchObject({ status: 'IN_PROGRESS' })
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/applications/a%2Fb/status/undo')
  expect(fetch.mock.calls[0][1]).toEqual({ method: 'POST', credentials: 'include', signal })
})

it('sends status and timeline requests with escaped IDs, cookies and caller signals', async () => {
  const signal = new AbortController().signal
  fetch.mockResolvedValueOnce(Response.json({ status: 'HIRED' }))
  fetch.mockResolvedValueOnce(Response.json({ timeZone: 'UTC', events: [] }))

  await changeApplicationStatus('a/b', 'HIRED', signal)
  await getApplicationTimeline('a/b', signal)

  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/applications/a%2Fb/status')
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'PATCH', credentials: 'include', signal, headers: { 'Content-Type': 'application/json' }, body: '{"status":"HIRED"}' })
  expect(new URL(String(fetch.mock.calls[1][0])).pathname).toBe('/applications/a%2Fb/timeline')
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'GET', credentials: 'include', signal })
})

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it.each([
  { statusCode: 400, error: 'Bad Request', message: dateMessage },
  { message: dateMessage },
])('recognizes the exact date constraint on HTTP 400 (%j)', async (body) => {
  fetch.mockResolvedValueOnce(Response.json(body, { status: 400 }))

  await expect(updateApplication('application-1', { appliedAt: '2020-01-01' }, new AbortController().signal))
    .rejects.toMatchObject({ reason: 'date-after-events' })
})

it.each([
  null,
  false,
  400,
  {},
  { statusCode: 400, error: 'Bad Request' },
  { message: null },
  { message: [dateMessage] },
  { message: { text: dateMessage } },
  dateMessage,
  [{ message: dateMessage }],
  { message: 'Unknown validation error' },
  { message: ` ${dateMessage}` },
  { message: `${dateMessage}.` },
  { code: 'DATE_AFTER_EVENTS' },
])('falls back to a generic error for unknown JSON on HTTP 400 (%j)', async (body) => {
  fetch.mockResolvedValueOnce(Response.json(body, { status: 400 }))

  const error = await updateApplication('application-1', { title: 'Edited role' }, new AbortController().signal).catch((error: unknown) => error)

  expect(error).toBeInstanceOf(Error)
  expect(error).not.toBeInstanceOf(ApplicationMutationError)
  expect(error).toHaveProperty('message', 'Could not update application')
})

it.each(['', '{', '<html>Bad Request</html>'])('falls back to a generic error for malformed or empty HTTP 400 bodies (%s)', async (body) => {
  fetch.mockResolvedValueOnce(new Response(body, { status: 400 }))

  const error = await updateApplication('application-1', { title: 'Edited role' }, new AbortController().signal).catch((error: unknown) => error)

  expect(error).toBeInstanceOf(Error)
  expect(error).not.toBeInstanceOf(ApplicationMutationError)
  expect(error).toHaveProperty('message', 'Could not update application')
})

it.each([401, 403, 409, 500])('does not identify the date constraint on HTTP %s even with an identical message', async (status) => {
  fetch.mockResolvedValueOnce(Response.json({ message: dateMessage }, { status }))

  const error = await updateApplication('application-1', { appliedAt: '2020-01-01' }, new AbortController().signal).catch((error: unknown) => error)

  expect(error).not.toBeInstanceOf(ApplicationMutationError)
  expect(error).toHaveProperty('message', 'Could not update application')
})

it('keeps the unavailable error on HTTP 404 regardless of the response body', async () => {
  fetch.mockResolvedValueOnce(new Response('Not JSON', { status: 404 }))

  await expect(updateApplication('application-1', { title: 'Edited role' }, new AbortController().signal))
    .rejects.toMatchObject({ reason: 'unavailable' })
})
