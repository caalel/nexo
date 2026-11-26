import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApplicationMutationError, updateApplication, changeApplicationStatus, getApplicationTimeline, undoApplicationStatus, createApplicationNote, updateApplicationNote, deleteApplicationNote } from './applications-api'

const fetch = vi.fn<typeof globalThis.fetch>()
const dateMessage = 'appliedAt cannot be after the first event'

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
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
})

afterEach(() => vi.unstubAllGlobals())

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
