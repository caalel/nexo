export const MAX_RESUME_SIZE = 5242880

export function formatResumeSize(bytes: number, language: string | undefined) {
  const megabytes = bytes >= 1000000
  const value = bytes / (megabytes ? 1000000 : 1000)
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value)} ${megabytes ? 'MB' : 'KB'}`
}

export function formatResumeDate(value: string, language: string | undefined) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'short' }).format(new Date(value))
}
