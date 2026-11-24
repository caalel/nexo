export function formatApplicationDate(date: string, language: string | undefined) {
  // appliedAt is a calendar date, not an instant in the application's time zone.
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}
