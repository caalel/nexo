import { useTranslation } from 'react-i18next'
import type { ApplicationStatus } from './applications-api'
import { statusColors, statusPresentation } from './application-status'

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation()
  const { tone } = statusPresentation[status]
  const colors = statusColors[tone]
  const appearance = tone === 'inactive'
    ? 'border border-nexo-border/60 font-normal'
    : `${colors.background} font-medium`

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${colors.text} ${appearance}`}>
      {status === 'HIRED' && (
        <svg
          className="size-3.5 shrink-0 fill-none stroke-current"
          viewBox="0 0 16 16"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m3 8 3 3 7-7" />
        </svg>
      )}
      {t(`applications.statuses.${status}`)}
    </span>
  )
}
