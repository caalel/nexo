import { useTranslation } from 'react-i18next'
import type { ApplicationStatus } from './applications-api'
import { statusColors, statusPresentation } from './application-status'

export function ApplicationStatusIndicator({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation()
  const { tone } = statusPresentation[status]
  const colors = statusColors[tone]
  const appearance = tone === 'inactive'
    ? 'border-nexo-border/60 font-normal'
    : 'border-nexo-border font-medium'

  return (
    <span className={`inline-flex max-w-full items-center gap-2 rounded-md border px-3 py-2 text-sm ${colors.background} ${colors.text} ${appearance}`}>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="min-w-0 wrap-anywhere">{t(`applications.statuses.${status}`)}</span>
    </span>
  )
}
