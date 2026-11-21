import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listApplications, type Application } from './applications-api'

export function Applications() {
  const { t, i18n } = useTranslation()
  const [applications, setApplications] = useState<Application[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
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
      <header className="mb-8">
        <h1 id="applications-title" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {t('navigation.applications')}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('applications.description')}</p>
      </header>

      {status === 'loading' && <p role="status" className="text-sm text-nexo-muted">{t('common.loading')}</p>}
      {status === 'error' && (
        <div role="alert" className="rounded-xl border border-nexo-border bg-nexo-surface p-5">
          <p className="text-sm text-nexo-muted">{t('applications.errors.loadFailed')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setAttempt((current) => current + 1)
            }}
            className="mt-3 cursor-pointer rounded-sm text-sm font-semibold text-nexo-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
          >
            {t('applications.retry')}
          </button>
        </div>
      )}

      {status === 'ready' && applications.length === 0 && (
        <div className="rounded-2xl border border-dashed border-nexo-border/50 bg-nexo-surface/30 px-6 py-16 text-center sm:py-20">
          <h2 className="font-display text-lg font-bold sm:text-xl">{t('applications.empty')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-nexo-muted">{t('applications.emptyDescription')}</p>
        </div>
      )}

      {status === 'ready' && applications.length > 0 && (
        <div
          role="region"
          aria-label={t('applications.list')}
          tabIndex={0}
          className="overflow-x-auto rounded-xl border border-nexo-border/60 bg-nexo-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
        >
          <table aria-labelledby="applications-title" className="w-full min-w-lg text-left text-sm">
            <thead className="border-b border-nexo-border/60 bg-nexo-bg/30 text-nexo-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('applications.application')}</th>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('applications.status')}</th>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('applications.date')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-nexo-border/40">
              {applications.map((application) => (
                <tr key={application.id}>
                  <td className="min-w-40 px-4 py-4 sm:px-6">
                    <p className="wrap-anywhere font-semibold">{application.title}</p>
                    {application.company && (
                      <p className="mt-1 wrap-anywhere text-xs text-nexo-muted">{application.company}</p>
                    )}
                  </td>
                  <td className="px-4 py-4 sm:px-6">
                    <span className="inline-flex whitespace-nowrap rounded-full border border-nexo-border/60 bg-nexo-bg/40 px-2.5 py-1 text-xs font-medium text-nexo-muted">
                      {t(`applications.statuses.${application.status}`)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-nexo-muted tabular-nums sm:px-6">
                    <time dateTime={application.appliedAt}>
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
