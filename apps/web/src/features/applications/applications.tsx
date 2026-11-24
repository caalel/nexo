import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listApplications, type Application, type ApplicationStatus } from './applications-api'

const statusPresentation = {
  AWAITING_RESPONSE: {
    group: 'open',
    badge: 'bg-nexo-surface-muted font-medium text-nexo-muted',
  },
  IN_PROGRESS: {
    group: 'open',
    badge: 'bg-nexo-surface-muted font-medium text-nexo-muted',
  },
  OFFER_RECEIVED: {
    group: 'offers',
    badge: 'bg-nexo-success-soft font-medium text-nexo-success',
  },
  HIRED: {
    group: 'closed',
    badge: 'bg-nexo-success-soft font-medium text-nexo-success',
  },
  REJECTED: {
    group: 'closed',
    badge: 'border border-nexo-border/60 font-normal text-nexo-inactive',
  },
  WITHDRAWN: {
    group: 'closed',
    badge: 'border border-nexo-border/60 font-normal text-nexo-inactive',
  },
  NO_RESPONSE: {
    group: 'closed',
    badge: 'border border-nexo-border/60 font-normal text-nexo-inactive',
  },
} satisfies Record<ApplicationStatus, { group: 'open' | 'offers' | 'closed'; badge: string }>

export function Applications() {
  const { t, i18n } = useTranslation()
  const [applications, setApplications] = useState<Application[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const indicators = [
    { key: 'total', count: applications.length, marker: 'bg-nexo-muted' },
    {
      key: 'open',
      count: applications.filter((application) => statusPresentation[application.status].group === 'open').length,
      marker: 'bg-nexo-accent',
    },
    {
      key: 'offers',
      count: applications.filter((application) => statusPresentation[application.status].group === 'offers').length,
      marker: 'bg-nexo-success',
    },
    {
      key: 'closed',
      count: applications.filter((application) => statusPresentation[application.status].group === 'closed').length,
      marker: 'border border-nexo-muted',
    },
  ] as const
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'short',
    timeZone: 'UTC',
  })

  useEffect(() => {
    const controller = new AbortController()

    void listApplications(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setApplications(data)
        setStatus('ready')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setStatus('error')
      }
    })

    return () => controller.abort()
  }, [attempt])

  return (
    <>
      <header className="mb-8 min-w-0 wrap-anywhere">
        <h1 id="applications-title" className="font-display text-2xl font-normal tracking-normal sm:text-3xl">
          {t('navigation.applications')}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('applications.description')}</p>
      </header>

      {status === 'ready' && (
        <div className="mb-6 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
          {indicators.map((indicator) => (
            <article
              key={indicator.key}
              aria-labelledby={`applications-summary-${indicator.key}`}
              className="min-w-0 rounded-xl border border-nexo-border/60 bg-nexo-surface p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${indicator.marker}`} />
                <h2 id={`applications-summary-${indicator.key}`} className="min-w-0 wrap-anywhere font-sans text-xs font-medium text-nexo-muted sm:text-sm">
                  {t(`applications.summary.${indicator.key}`)}
                </h2>
              </div>
              <p className="mt-3 font-display text-2xl font-normal tabular-nums">{indicator.count}</p>
            </article>
          ))}
        </div>
      )}

      {status === 'loading' && <p role="status" className="text-sm text-nexo-muted">{t('common.loading')}</p>}
      {status === 'error' && (
        <div role="alert" className="rounded-xl border border-nexo-border bg-nexo-surface p-5">
          <p className="wrap-anywhere text-sm text-nexo-error">{t('applications.errors.loadFailed')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setAttempt((current) => current + 1)
            }}
            className="mt-3 cursor-pointer rounded-sm text-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('applications.retry')}
          </button>
        </div>
      )}

      {status === 'ready' && applications.length === 0 && (
        <div className="rounded-2xl border border-dashed border-nexo-border/50 bg-nexo-surface/30 px-6 py-16 text-center sm:py-20">
          <h2 className="font-display text-lg font-normal sm:text-xl">{t('applications.empty')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-nexo-muted">{t('applications.emptyDescription')}</p>
        </div>
      )}

      {status === 'ready' && applications.length > 0 && (
        <div
          role="region"
          aria-label={t('applications.list')}
          tabIndex={0}
          className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-nexo-border/60 bg-nexo-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
        >
          <table aria-labelledby="applications-title" className="w-full text-left text-sm">
            <thead className="border-b border-nexo-border/60 bg-nexo-bg/30 text-nexo-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('applications.application')}</th>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('applications.status')}</th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell sm:px-6">{t('applications.date')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-nexo-border/40">
              {applications.map((application) => (
                <tr key={application.id}>
                  <td className="px-4 py-3.5 sm:px-6 sm:py-4">
                    <p className="wrap-anywhere font-semibold">{application.title}</p>
                    <p className="mt-1 wrap-anywhere text-xs text-nexo-muted">
                      {application.company}
                      <span className="sm:hidden">
                        {application.company && <span aria-hidden="true"> • </span>}
                        <time className="font-mono" dateTime={application.appliedAt}>
                          {dateFormat.format(new Date(`${application.appliedAt}T00:00:00Z`))}
                        </time>
                      </span>
                    </p>
                  </td>
                  <td className="px-4 py-3.5 sm:px-6 sm:py-4">
                    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${statusPresentation[application.status].badge}`}>
                      {application.status === 'HIRED' && (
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
                      {t(`applications.statuses.${application.status}`)}
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-4 text-nexo-muted tabular-nums sm:table-cell sm:px-6">
                    <time className="font-mono" dateTime={application.appliedAt}>
                      {dateFormat.format(new Date(`${application.appliedAt}T00:00:00Z`))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
