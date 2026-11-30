export const MAX_RESUME_SIZE = 5_000_000

export type ResumeFileError = 'required' | 'emptyFile' | 'multiple' | 'tooLarge'

export function validateResumeFiles(files: FileList | File[] | null): ResumeFileError | null {
  if (!files?.[0]) {
    return 'required'
  }
  if (files.length !== 1) {
    return 'multiple'
  }
  if (files[0].size === 0) {
    return 'emptyFile'
  }
  return files[0].size > MAX_RESUME_SIZE ? 'tooLarge' : null
}

export function formatResumeSize(bytes: number, language: string | undefined) {
  const megabytes = bytes >= 1000000
  const value = bytes / (megabytes ? 1000000 : 1000)
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value)} ${megabytes ? 'MB' : 'KB'}`
}

export function formatResumeDate(value: string, language: string | undefined) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'short' }).format(new Date(value))
}
