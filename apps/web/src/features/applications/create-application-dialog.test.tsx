import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import type { CreateApplicationInput } from './applications-api'
import { CreateApplicationDialog } from './create-application-dialog'

const fetch = vi.fn<typeof globalThis.fetch>()
const fields = ['title', 'company', 'url', 'appliedAt', 'timeZone'] as const
const application = {
  id: 'application-1',
  title: 'Backend engineer',
  company: null,
  url: null,
  appliedAt: '2020-02-29',
  timeZone: 'America/Sao_Paulo',
  status: 'AWAITING_RESPONSE',
  createdAt: '2026-01-02T12:00:00.000Z',
  updatedAt: '2026-01-02T12:00:00.000Z',
}

const opportunity = {
  id: 'opportunity-1',
  title: 'Opportunity role',
  company: 'Example company',
  url: 'https://example.com/role',
  archivedAt: null,
  archiveReason: null,
  createdAt: application.createdAt,
  updatedAt: application.updatedAt,
}

it.each(['pt-BR', 'en'])('selects open opportunities, updates editable fields and clears them without changing date or zone in %s', async (language) => {
  await i18n.changeLanguage(language)
  const second = { ...opportunity, id: 'opportunity-2', title: 'Second role', company: null, url: null }
  fetch.mockResolvedValueOnce(Response.json([opportunity, second, { ...opportunity, id: 'archived', archivedAt: application.createdAt }]))
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open allowOpportunitySelection onClose={vi.fn()} onCreated={onCreated} />)
  const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.opportunity') })
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  expect(select.value).toBe('')
  expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
    i18n.t('applications.noOpportunity'), `${opportunity.title} · ${opportunity.company}`, second.title,
  ])
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include', signal: expect.any(AbortSignal) })
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/opportunities')
  select.focus()
  for (const field of fields) {
    await user.tab()
    expect(document.activeElement).toBe(screen.getByLabelText(i18n.t(`applications.${field}`)))
  }
  fill('appliedAt', '2020-01-01')
  fill('timeZone', 'Europe/London')

  await user.selectOptions(select, opportunity.id)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(opportunity.title)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.company')).value).toBe(opportunity.company)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.url')).value).toBe(opportunity.url)
  fill('title', 'Edited title')
  await user.selectOptions(select, second.id)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe(second.title)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.company')).value).toBe('')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.url')).value).toBe('')
  await user.selectOptions(select, '')
  for (const field of ['title', 'company', 'url'] as const) {
    expect(screen.getByLabelText<HTMLInputElement>(i18n.t(`applications.${field}`)).value).toBe('')
  }
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value).toBe('2020-01-01')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.timeZone') }).value).toBe('Europe/London')

  await user.selectOptions(select, opportunity.id)
  fill('title', 'Edited title')
  fill('company', 'Edited company')
  fill('url', 'https://edited.example/role')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[1][1]?.body as string)).toEqual({ title: 'Edited title', company: 'Edited company', url: 'https://edited.example/role', appliedAt: '2020-01-01', timeZone: 'Europe/London' })
  expect(onCreated).toHaveBeenCalledExactlyOnceWith(opportunity)
  expect(select.value).toBe('')
})

it('returns to direct creation after clearing the opportunity selection', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open allowOpportunitySelection onClose={vi.fn()} onCreated={onCreated} />)
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  const select = screen.getByRole('combobox', { name: i18n.t('applications.opportunity') })

  await user.selectOptions(select, opportunity.id)
  await user.selectOptions(select, '')
  fillRequired()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
  expect(JSON.parse(fetch.mock.calls[1][1]?.body as string)).toMatchObject({ title: application.title, company: null, url: null })
})

it('retains a selected draft after cancellation and allows direct creation if reloading opportunities fails', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  const props = { open: true, allowOpportunitySelection: true, onClose: vi.fn(), onCreated: vi.fn() }
  const { rerender } = render(<CreateApplicationDialog {...props} />)
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.opportunity') })
  await user.selectOptions(select, opportunity.id)
  fill('title', 'Cancelled draft')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  expect(props.onClose).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledTimes(1)
  rerender(<CreateApplicationDialog {...props} open={false} />)
  fetch.mockRejectedValueOnce(new Error('Network error'))
  rerender(<CreateApplicationDialog {...props} />)
  await screen.findByText(i18n.t('applications.opportunitiesFailed'))
  expect(select.value).toBe(opportunity.id)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Cancelled draft')

  await user.selectOptions(select, '')
  expect(select.value).toBe('')
  fillRequired()
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(props.onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
})

it.each(['missing', 'archived'] as const)('preserves every form value and continues as direct creation when the selected opportunity becomes %s', async (state) => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
  const user = userEvent.setup()
  const props = { open: true, allowOpportunitySelection: true, onClose: vi.fn(), onCreated: vi.fn() }
  const { rerender } = render(<CreateApplicationDialog {...props} />)
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.opportunity') })
  await user.selectOptions(select, opportunity.id)
  await user.click(screen.getByRole('button', { name: i18n.t('applications.cancel') }))
  rerender(<CreateApplicationDialog {...props} open={false} />)
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  rerender(<CreateApplicationDialog {...props} />)
  const values = {
    title: 'Manually edited title',
    company: 'Manually edited company',
    url: 'https://edited.example/job',
    appliedAt: '2020-01-02',
    timeZone: 'Europe/London',
  }
  for (const field of fields) {
    fill(field, values[field])
  }

  await act(async () => complete(Response.json(
    state === 'missing' ? [] : [{ ...opportunity, archivedAt: application.createdAt }],
  )))

  expect(select.value).toBe('')
  for (const field of fields) {
    expect(screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(i18n.t(`applications.${field}`)).value).toBe(values[field])
  }

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[2][1]?.body as string)).toEqual(values)
  expect(props.onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
})

it.each(['loading', 'error', 'empty'] as const)('keeps direct creation available when opportunities are %s', async (state) => {
  if (state === 'loading') {
    fetch.mockReturnValueOnce(new Promise<Response>(() => {}))
  } else {
    fetch.mockResolvedValueOnce(state === 'error' ? new Response(null, { status: 500 }) : Response.json([]))
  }
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open allowOpportunitySelection onClose={vi.fn()} onCreated={onCreated} />)
  const message = state === 'loading' ? 'opportunitiesLoading' : state === 'error' ? 'opportunitiesFailed' : 'opportunitiesEmpty'
  expect(await screen.findByText(i18n.t(`applications.${message}`))).toBeDefined()
  fillRequired()

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
  expect(fetch.mock.calls[1][1]?.method).toBe('POST')
})

it('retries opportunity loading without losing a direct draft and aborts on close', async () => {
  fetch.mockRejectedValueOnce(new Error('Network error'))
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  const props = { open: true, allowOpportunitySelection: true, onClose: vi.fn(), onCreated: vi.fn() }
  const { rerender } = render(<CreateApplicationDialog {...props} />)
  await screen.findByText(i18n.t('applications.opportunitiesFailed'))
  fill('title', 'Direct draft')

  await user.click(screen.getByRole('button', { name: i18n.t('applications.retry') }))
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Direct draft')
  const signal = fetch.mock.calls[1][1]?.signal
  rerender(<CreateApplicationDialog {...props} open={false} />)
  expect(signal?.aborted).toBe(true)
  await act(async () => complete(Response.json([opportunity])))
  expect(screen.queryByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })).toBeNull()
})

it('preserves selected opportunity and edits after failure, blocks duplicate submits and cancellation while saving', async () => {
  fetch.mockResolvedValueOnce(Response.json([opportunity]))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open allowOpportunitySelection onClose={vi.fn()} onCreated={onCreated} />)
  await screen.findByRole('option', { name: `${opportunity.title} · ${opportunity.company}` })
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.opportunity') })
  await user.selectOptions(select, opportunity.id)
  fill('title', '')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(fetch).toHaveBeenCalledTimes(1)
  fill('title', 'Retry title')
  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))
  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.createFailed'))
  expect(onCreated).not.toHaveBeenCalled()
  expect(select.value).toBe(opportunity.id)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title')).value).toBe('Retry title')
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))

  fireEvent.submit(screen.getByRole('form'))
  fireEvent.submit(screen.getByRole('form'))
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(screen.getByRole('dialog'), cancellation)

  expect(cancellation.defaultPrevented).toBe(true)
  expect(select.disabled).toBe(true)
  expect(fetch).toHaveBeenCalledTimes(3)
  await act(async () => complete(Response.json(application, { status: 201 })))
  expect(onCreated).toHaveBeenCalledExactlyOnceWith(opportunity)
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-24T12:00:00Z'))
  fetch.mockReset().mockResolvedValue(Response.json(application, { status: 201 }))
  vi.stubGlobal('fetch', (url: RequestInfo | URL, options?: RequestInit) => {
    if (new URL(String(url)).pathname === '/resumes') {
      return Promise.resolve(Response.json([]))
    }
    return fetch(url, options)
  })
  await i18n.changeLanguage('pt-BR')
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

function fill(field: keyof Omit<CreateApplicationInput, 'resumeId'>, value: string) {
  fireEvent.change(screen.getByLabelText(i18n.t(`applications.${field}`)), { target: { value } })
}

function fillRequired() {
  fill('title', application.title)
  fill('appliedAt', application.appliedAt)
  fill('timeZone', application.timeZone)
}

it('prefills missing optional opportunity fields as editable empty values', async () => {
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(
    <CreateApplicationDialog
      open
      opportunity={{ title: application.title, company: null, url: null }}
      onClose={vi.fn()}
      onCreated={onCreated}
    />,
  )

  for (const field of ['company', 'url'] as const) {
    const input = screen.getByLabelText<HTMLInputElement>(i18n.t(`applications.${field}`))
    expect(input.value).toBe('')
    expect(input.disabled).toBe(false)
    expect(input.readOnly).toBe(false)
  }

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toMatchObject({
    title: application.title,
    company: null,
    url: null,
  })
  expect(onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
})

it.each([
  ['America/Los_Angeles', '2019-12-31', '2020-01-01'],
  ['Asia/Tokyo', '2020-01-01', '2020-01-02'],
])('defaults to today in the detected %s zone and recalculates after success', async (timeZone, today, nextDay) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2020-01-01T00:30:00Z'))
  const deviceOptions = Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...deviceOptions, timeZone })
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const user = userEvent.setup()
  const props = { open: true, onClose: vi.fn(), onCreated: vi.fn() }
  const { rerender } = render(<CreateApplicationDialog {...props} />)
  const date = screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt'))

  expect(date.value).toBe(today)
  expect(date.disabled).toBe(false)
  expect(date.readOnly).toBe(false)
  fill('title', application.title)
  fill('appliedAt', '2019-01-01')
  fill('timeZone', 'Europe/London')
  rerender(<CreateApplicationDialog {...props} open={false} />)
  rerender(<CreateApplicationDialog {...props} />)

  expect(date.value).toBe('2019-01-01')

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toMatchObject({ appliedAt: '2019-01-01', timeZone: 'Europe/London' })
  vi.setSystemTime(new Date('2020-01-02T00:30:00Z'))

  await act(async () => complete(Response.json(application, { status: 201 })))

  expect(props.onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
  expect(date.value).toBe(nextDay)
  expect(screen.getByLabelText<HTMLSelectElement>(i18n.t('applications.timeZone')).value).toBe(timeZone)
})

it('offers alphabetically sorted IANA zones without a search field and sends the selected zone', async () => {
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={vi.fn()} />)
  fill('title', application.title)
  const defaultDate = screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.timeZone') })
  expect(screen.queryByRole('searchbox')).toBeNull()
  const zones = Array.from(select.options).map((option) => option.value).filter(Boolean)
  expect(zones).toEqual([...zones].sort())
  expect(zones).toEqual(expect.arrayContaining(Intl.supportedValuesOf('timeZone')))
  for (const unsupported of ['Mars/Olympus_Mons', '+03:00', '-05:00']) {
    expect(zones).not.toContain(unsupported)
  }
  expect(select.disabled).toBe(false)

  await user.selectOptions(select, 'Europe/London')

  expect(select.value).toBe('Europe/London')

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toMatchObject({
    appliedAt: defaultDate,
    timeZone: 'Europe/London',
  })
})

it('includes the valid detected zone even when Intl omits it from the options', () => {
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
  vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['Europe/London'])

  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={vi.fn()} />)

  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: i18n.t('applications.timeZone') })
  expect(select.value).toBe(detected)
  expect(within(select).getAllByRole('option', { name: detected })).toHaveLength(1)
  expect(Intl.supportedValuesOf).toHaveBeenCalledWith('timeZone')
})

it('opens a native dialog, restores body scrolling and retains a cancelled draft on reopening', async () => {
  const onClose = vi.fn()
  const props = { open: false, onClose, onCreated: vi.fn() }
  const user = userEvent.setup()
  const { rerender } = render(<CreateApplicationDialog {...props} />)
  const previousOverflow = document.body.style.overflow
  expect(screen.queryByRole('dialog')).toBeNull()

  for (const action of ['cancel', 'close', 'escape'] as const) {
    rerender(<CreateApplicationDialog {...props} open />)
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: i18n.t('applications.new') })
    expect(dialog.open).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    fillRequired()
    fill('company', 'Draft company')
    fill('url', 'https://example.com/job')

    if (action === 'escape') {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    } else {
      await user.click(within(dialog).getByRole('button', { name: i18n.t(`applications.${action}`) }))
    }

    expect(onClose).toHaveBeenCalledTimes(1)
    onClose.mockClear()
    rerender(<CreateApplicationDialog {...props} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe(previousOverflow)

    rerender(<CreateApplicationDialog {...props} open />)
    const draft = {
      title: application.title,
      company: 'Draft company',
      url: 'https://example.com/job',
      appliedAt: application.appliedAt,
      timeZone: application.timeZone,
    }
    for (const field of fields) {
      expect(screen.getByLabelText<HTMLInputElement>(i18n.t(`applications.${field}`)).value).toBe(draft[field])
    }
    rerender(<CreateApplicationDialog {...props} />)
  }
  expect(fetch).not.toHaveBeenCalled()
})

it.each([
  ['pt-BR', 'Nova candidatura', 'Opcional', 'Salvar candidatura'],
  ['en', 'New application', 'Optional', 'Save application'],
])('localizes labels, optional markers and validation in %s', async (language, title, optional, save) => {
  await i18n.changeLanguage(language)
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={vi.fn()} />)
  const dialog = within(screen.getByRole('dialog', { name: title }))

  expect(dialog.getAllByText(optional)).toHaveLength(2)
  for (const field of fields) {
    expect(dialog.getByLabelText(i18n.t(`applications.${field}`))).toBeDefined()
  }
  expect(dialog.getByRole('combobox', { name: i18n.t('applications.timeZone') })).toBeDefined()
  expect(dialog.queryByLabelText(i18n.t('applications.status'))).toBeNull()
  expect(dialog.getByLabelText<HTMLSelectElement>(i18n.t('applications.timeZone')).value)
    .toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  fill('appliedAt', '')

  await user.click(dialog.getByRole('button', { name: save }))

  expect(dialog.getByText(i18n.t('applications.errors.titleRequired'))).toBeDefined()
  expect(dialog.getByText(i18n.t('applications.errors.appliedAtInvalid'))).toBeDefined()
  expect(fetch).not.toHaveBeenCalled()
})

it.each([
  { field: 'title', value: '   ', error: 'titleRequired' },
  { field: 'title', value: 't'.repeat(201), error: 'titleLong' },
  { field: 'company', value: 'c'.repeat(201), error: 'companyLong' },
  { field: 'url', value: '/jobs/1', error: 'urlInvalid' },
  { field: 'url', value: 'https:example.com', error: 'urlInvalid' },
  { field: 'url', value: 'ftp://example.com', error: 'urlInvalid' },
  { field: 'url', value: 'https://', error: 'urlInvalid' },
  { field: 'url', value: `https://example.com/${'a'.repeat(2048)}`, error: 'urlLong' },
  { field: 'appliedAt', value: '', error: 'appliedAtInvalid' },
  { field: 'appliedAt', value: '0000-01-01', error: 'appliedAtInvalid' },
  { field: 'appliedAt', value: '2020-02-30', error: 'appliedAtInvalid' },
  { field: 'appliedAt', value: '2999-01-01', error: 'appliedAtInvalid' },
  { field: 'timeZone', value: '', error: 'timeZoneInvalid' },
] as const)('validates $field / $value before sending and focuses its associated error', async ({ field, value, error }) => {
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={vi.fn()} />)
  fillRequired()
  fill(field, value)
  const input = screen.getByLabelText(i18n.t(`applications.${field}`))

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe(i18n.t(`applications.errors.${error}`))
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(alert.id)
  expect(document.activeElement).toBe(input)
  expect(fetch).not.toHaveBeenCalled()

  const correctedValue = field === 'appliedAt'
    ? application.appliedAt
    : field === 'timeZone' ? application.timeZone : 'Corrected'
  fill(field, correctedValue)

  expect(input.getAttribute('aria-invalid')).toBe('false')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('posts only accepted normalized fields once, blocks dismissal while pending and clears after success', async () => {
  let complete!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { complete = resolve }))
  const onCreated = vi.fn()
  const onClose = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={onClose} onCreated={onCreated} />)
  const defaultDate = screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value
  fillRequired()
  fill('title', `  ${'t'.repeat(200)}  `)
  fill('company', `  ${'c'.repeat(200)}  `)
  const url = 'https://example.com/' + 'a'.repeat(2048 - 'https://example.com/'.length)
  fill('url', `  ${url}  `)
  const form = screen.getByRole('form')

  act(() => {
    fireEvent.submit(form)
    fireEvent.submit(form)
  })

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(String(fetch.mock.calls[0][0])).toBe(new URL('/applications', import.meta.env.VITE_API_URL).href)
  const options = fetch.mock.calls[0][1]
  expect(options).toMatchObject({
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
  expect(JSON.parse(options?.body as string)).toEqual({
    title: 't'.repeat(200),
    company: 'c'.repeat(200),
    url,
    appliedAt: application.appliedAt,
    timeZone: application.timeZone,
  })
  expect(form.getAttribute('aria-busy')).toBe('true')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: i18n.t('applications.saving') }).disabled).toBe(true)
  for (const input of Array.from(form.querySelectorAll('input'))) {
    expect(input.disabled).toBe(true)
  }
  for (const action of ['cancel', 'close'] as const) {
    const button = screen.getByRole<HTMLButtonElement>('button', { name: i18n.t(`applications.${action}`) })
    expect(button.disabled).toBe(true)
    await user.click(button)
  }
  const cancellation = new Event('cancel', { cancelable: true })
  fireEvent(screen.getByRole('dialog'), cancellation)
  expect(cancellation.defaultPrevented).toBe(true)
  expect(onClose).not.toHaveBeenCalled()

  await act(async () => complete(Response.json(application, { status: 201 })))

  expect(onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
  expect(form.getAttribute('aria-busy')).toBe('false')
  for (const field of ['title', 'company', 'url'] as const) {
    expect(screen.getByLabelText<HTMLInputElement>(i18n.t(`applications.${field}`)).value).toBe('')
  }
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value).toBe(defaultDate)
  expect(screen.getByLabelText<HTMLSelectElement>(i18n.t('applications.timeZone')).value)
    .toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
})

it.each([400, 401, 500, 'network'] as const)('preserves all values after a %s failure and allows retry with blank optional fields', async (failure) => {
  if (failure === 'network') {
    fetch.mockRejectedValueOnce(new Error('Internal details'))
  } else {
    fetch.mockResolvedValueOnce(Response.json({ message: 'Internal details' }, { status: failure }))
  }
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={onCreated} />)
  fillRequired()
  fill('company', '  Draft company  ')
  fill('url', 'https://example.com/job')

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.createFailed'))
  expect(screen.getByRole('alert').textContent).not.toContain('Internal details')
  const draft = {
    title: application.title,
    company: '  Draft company  ',
    url: 'https://example.com/job',
    appliedAt: application.appliedAt,
    timeZone: application.timeZone,
  }
  for (const field of fields) {
    expect(screen.getByLabelText<HTMLInputElement>(i18n.t(`applications.${field}`)).value).toBe(draft[field])
  }
  expect(onCreated).not.toHaveBeenCalled()
  fill('company', '   ')
  fill('url', '')
  expect(screen.queryByRole('alert')).toBeNull()

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[1][1]?.body as string)).toEqual({
    title: application.title,
    company: null,
    url: null,
    appliedAt: application.appliedAt,
    timeZone: application.timeZone,
  })
  expect(onCreated).toHaveBeenCalledExactlyOnceWith(undefined)
})

it.each([
  ['America/Los_Angeles', '2019-12-31', '2020-01-01'],
  ['Asia/Tokyo', '2020-01-01', '2020-01-02'],
])('validates today in %s near UTC midnight without changing the calendar date', async (timeZone, today, tomorrow) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2020-01-01T00:30:00Z'))
  const user = userEvent.setup()
  render(<CreateApplicationDialog open onClose={vi.fn()} onCreated={vi.fn()} />)
  fillRequired()
  fill('timeZone', timeZone)
  fill('appliedAt', tomorrow)

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(screen.getByRole('alert').textContent).toBe(i18n.t('applications.errors.appliedAtInvalid'))
  expect(fetch).not.toHaveBeenCalled()
  fill('appliedAt', today)

  await user.click(screen.getByRole('button', { name: i18n.t('applications.save') }))

  expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toMatchObject({ appliedAt: today, timeZone })
})
