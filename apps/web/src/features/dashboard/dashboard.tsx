import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { listOpportunities, type Opportunity } from '../opportunities/opportunities-api'
import { listApplications, type Application } from '../applications/applications-api'
import { ApplicationStatusBadge } from '../applications/application-status-badge'
import { formatApplicationDate } from '../applications/application-date'
import { DashboardIcon } from './dashboard-icon'

type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T[] }
  | { status: 'error' }

const summaryCards = [
  { title: 'openOpportunities', link: 'viewOpportunities', section: 'opportunities' },
  { title: 'activeApplications', link: 'viewApplications', section: 'applications' },
] as const

const statuses = [
  { key: 'awaitingResponse', status: 'AWAITING_RESPONSE' },
  { key: 'inSelection', status: 'IN_PROGRESS' },
  { key: 'offerReceived', status: 'OFFER_RECEIVED' },
] as const

export function Dashboard() {
  const { t, i18n } = useTranslation()
  const [opportunities, setOpportunities] = useState<LoadState<Opportunity>>({ status: 'loading' })
  const [applications, setApplications] = useState<LoadState<Application>>({ status: 'loading' })
  const [opportunitiesAttempt, setOpportunitiesAttempt] = useState(0)
  const [applicationsAttempt, setApplicationsAttempt] = useState(0)
  const openOpportunities = opportunities.status === 'ready'
    ? opportunities.data.filter((opportunity) => opportunity.archivedAt === null).length
    : 0
  const applicationCounts = statuses.map(({ key, status }) => ({
    key,
    count: applications.status === 'ready'
      ? applications.data.filter((application) => application.status === status).length
      : 0,
  }))
  const activeApplications = applicationCounts.reduce((total, { count }) => total + count, 0)
  const recentApplications = applications.status === 'ready'
    ? [...applications.data].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt)).slice(0, 5)
    : []
  const numberFormat = new Intl.NumberFormat(i18n.resolvedLanguage)

  useEffect(() => {
    const controller = new AbortController()

    void listOpportunities(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setOpportunities({ status: 'ready', data })
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setOpportunities({ status: 'error' })
      }
    })

    return () => controller.abort()
  }, [opportunitiesAttempt])

  useEffect(() => {
    const controller = new AbortController()

    void listApplications(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setApplications({ status: 'ready', data })
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setApplications({ status: 'error' })
      }
    })

    return () => controller.abort()
  }, [applicationsAttempt])

  return (
    <>
      <section className="mb-10 sm:mb-12" aria-labelledby="overview-title">
        <h1
          id="overview-title"
          className="mb-4 wrap-anywhere font-display text-2xl font-normal leading-tight tracking-normal text-nexo-text sm:text-3xl"
        >
          {t('dashboard.overview')}
        </h1>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {summaryCards.map(({ title, link, section }) => {
            const source = section === 'opportunities' ? opportunities : applications
            const count = section === 'opportunities' ? openOpportunities : activeApplications

            return (
              <article
                key={title}
                aria-labelledby={`dashboard-${title}`}
                className="flex min-h-44 min-w-0 flex-col justify-between rounded-2xl border border-nexo-border/60 bg-nexo-surface p-4 sm:min-h-48 sm:p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 id={`dashboard-${title}`} className="min-w-0 wrap-anywhere font-sans text-sm font-medium text-nexo-muted">
                    {t(`dashboard.${title}`)}
                  </h2>
                  <span className="grid size-5 shrink-0 place-items-center text-nexo-muted">
                    <NavigationIcon name={section} className="size-4" />
                  </span>
                </div>

                <p className="my-3 font-display text-4xl leading-none font-normal tracking-normal text-nexo-text sm:my-4 sm:text-5xl">
                  <span aria-hidden={source.status !== 'ready'}>{source.status === 'ready' ? numberFormat.format(count) : '—'}</span>
                  {source.status !== 'ready' && <span className="sr-only">{t(source.status === 'loading' ? 'common.loading' : 'dashboard.unavailable')}</span>}
                </p>

                {source.status === 'loading' && <p role="status" className="mb-3 text-sm text-nexo-muted">{t('common.loading')}</p>}
                {source.status === 'error' && (
                  <div role="alert" className="mb-3 text-sm">
                    <p className="wrap-anywhere text-nexo-error">{t(`dashboard.errors.${section}Failed`)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (section === 'opportunities') {
                          setOpportunities({ status: 'loading' })
                          setOpportunitiesAttempt((current) => current + 1)
                        } else {
                          setApplications({ status: 'loading' })
                          setApplicationsAttempt((current) => current + 1)
                        }
                      }}
                      className="mt-2 min-h-11 cursor-pointer rounded-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
                    >
                      {t('dashboard.retry')}
                    </button>
                  </div>
                )}

                <div>
                  <Link
                    to={`/${section}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-nexo-action transition-colors hover:text-nexo-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
                  >
                    {t(`dashboard.${link}`)}
                    <DashboardIcon name="arrow" className="size-4" />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="mb-10 sm:mb-12" aria-labelledby="status-title">
        <h2
          id="status-title"
          className="mb-4 font-display text-xl font-normal tracking-normal text-nexo-text sm:text-2xl"
        >
          {t('dashboard.applicationStatus')}
        </h2>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {applicationCounts.map(({ key, count }) => (
            <article
              key={key}
              aria-labelledby={`dashboard-status-${key}`}
              className="flex min-w-0 items-center justify-between rounded-2xl border border-nexo-border/60 bg-nexo-surface p-4 sm:p-5"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid size-5 shrink-0 place-items-center text-nexo-muted">
                  <DashboardIcon name={key} />
                </span>
                <div>
                  <p className="font-display text-2xl leading-tight font-normal text-nexo-text">
                    <span aria-hidden={applications.status !== 'ready'}>{applications.status === 'ready' ? numberFormat.format(count) : '—'}</span>
                    {applications.status !== 'ready' && <span className="sr-only">{t(applications.status === 'loading' ? 'common.loading' : 'dashboard.unavailable')}</span>}
                  </p>
                  <p id={`dashboard-status-${key}`} className="wrap-anywhere text-xs text-nexo-muted sm:text-sm">
                    {t(`dashboard.${key}`)}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="recent-title">
        <div className="mb-4 flex min-w-0 flex-col items-start justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
          <h2
            id="recent-title"
            className="min-w-0 wrap-anywhere font-display text-xl font-normal leading-tight tracking-normal text-nexo-text sm:text-2xl"
          >
            {t('dashboard.recentApplications')}
          </h2>
          <Link
            to="/applications"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-nexo-action transition-colors hover:text-nexo-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
          >
            {t('dashboard.viewAll')}
            <DashboardIcon name="arrow" className="size-4" />
          </Link>
        </div>

        <div className="rounded-2xl border border-nexo-border/60 bg-nexo-surface px-5 py-4 sm:px-6">
          {applications.status === 'loading' && <p className="text-sm text-nexo-muted">{t('common.loading')}</p>}
          {applications.status === 'error' && <p className="text-sm text-nexo-error">{t('dashboard.errors.applicationsFailed')}</p>}
          {applications.status === 'ready' && recentApplications.length === 0 && (
            <p className="text-sm text-nexo-muted">{t('dashboard.emptyApplications')}</p>
          )}
          {applications.status === 'ready' && recentApplications.length > 0 && (
            <ul className="divide-y divide-nexo-border/40">
              {recentApplications.map((application) => (
                <li key={application.id} className="flex min-w-0 flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link
                      to={`/applications/${encodeURIComponent(application.id)}`}
                      className="group rounded-sm font-semibold wrap-anywhere text-nexo-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
                    >
                      <span className="group-hover:underline">{application.title}</span>
                      <svg
                        className="ml-1 inline-block size-3.5 fill-none stroke-current align-middle"
                        viewBox="0 0 24 24"
                        strokeWidth="1.65"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m9 5 7 7-7 7" />
                      </svg>
                    </Link>
                    {application.company && <p className="mt-1 wrap-anywhere text-xs text-nexo-muted">{application.company}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <ApplicationStatusBadge status={application.status} />
                    <time className="font-mono text-xs text-nexo-muted" dateTime={application.appliedAt}>
                      {formatApplicationDate(application.appliedAt, i18n.resolvedLanguage)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  )
}
