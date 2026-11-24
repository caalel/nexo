import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { DashboardIcon } from './dashboard-icon'

const summaryCards = [
  { title: 'openOpportunities', link: 'viewOpportunities', section: 'opportunities' },
  { title: 'activeApplications', link: 'viewApplications', section: 'applications' },
] as const

const statuses = ['awaitingResponse', 'inSelection', 'offerReceived'] as const

export function Dashboard() {
  const { t } = useTranslation()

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
          {summaryCards.map(({ title, link, section }) => (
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
                —
              </p>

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
          ))}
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
          {statuses.map((status) => (
            <article
              key={status}
              aria-labelledby={`dashboard-status-${status}`}
              className="flex min-w-0 items-center justify-between rounded-2xl border border-nexo-border/60 bg-nexo-surface p-4 sm:p-5"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid size-5 shrink-0 place-items-center text-nexo-muted">
                  <DashboardIcon name={status} />
                </span>
                <div>
                  <p className="font-display text-2xl leading-tight font-normal text-nexo-text">—</p>
                  <p id={`dashboard-status-${status}`} className="wrap-anywhere text-xs text-nexo-muted sm:text-sm">
                    {t(`dashboard.${status}`)}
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
          <p className="text-sm text-nexo-muted">{t('dashboard.emptyApplications')}</p>
        </div>
      </section>
    </>
  )
}
