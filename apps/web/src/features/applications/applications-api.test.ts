import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApplicationMutationError, updateApplication } from './applications-api'

const fetch = vi.fn<typeof globalThis.fetch>()
const dateMessage = 'appliedAt cannot be after the first event'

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
