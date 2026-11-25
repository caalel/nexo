import type { CreateApplicationInput } from './applications-api'

export type ApplicationField = 'title' | 'company' | 'url' | 'appliedAt'
export type ApplicationValidationError = 'titleRequired' | 'titleLong' | 'companyLong' | 'urlInvalid' | 'urlLong' | 'appliedAtInvalid' | 'timeZoneInvalid'
export type ApplicationFieldErrors = Partial<Record<ApplicationField | 'timeZone', ApplicationValidationError | 'appliedAtAfterEvents'>>

export function currentCalendarDate(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((part) => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function validateApplication(
  values: Record<ApplicationField | 'timeZone', string>,
  timeZones?: readonly string[],
) {
  const title = values.title.trim()
  const url = values.url.trim() || null
  const company = values.company.trim() || null
  const { appliedAt, timeZone } = values
  const errors: ApplicationFieldErrors = {}

  if (!title) {
    errors.title = 'titleRequired'
  } else if (title.length > 200) {
    errors.title = 'titleLong'
  }

  if (url !== null) {
    const parsed = URL.canParse(url) ? new URL(url) : null
    if (url.length > 2048) {
      errors.url = 'urlLong'
    } else if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || !/^https?:\/\//i.test(url)) {
      errors.url = 'urlInvalid'
    }
  }

  if (company !== null && company.length > 200) {
    errors.company = 'companyLong'
  }

  let today: string | undefined
  try {
    if (!timeZone || /^[+-]\d/.test(timeZone) || (timeZones && !timeZones.includes(timeZone))) {
      throw new RangeError('Invalid IANA time zone')
    }

    today = currentCalendarDate(timeZone)
  } catch {
    errors.timeZone = 'timeZoneInvalid'
  }

  // Compare calendar days in the supplied zone; appliedAt is never a local timestamp.
  const date = new Date(`${appliedAt}T00:00:00.000Z`)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(appliedAt)
    || appliedAt.startsWith('0000-')
    || Number.isNaN(date.getTime())
    || date.toISOString().slice(0, 10) !== appliedAt
    || (today !== undefined && appliedAt > today)
  ) {
    errors.appliedAt = 'appliedAtInvalid'
  }

  const input: CreateApplicationInput = { title, url, company, appliedAt, timeZone }
  return { input, errors }
}
