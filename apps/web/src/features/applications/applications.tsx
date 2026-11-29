import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { listApplications, type Application, type ApplicationStatus } from './applications-api'
import { ApplicationStatusBadge } from './application-status-badge'
import { statusPresentation } from './application-status'
import { ApplicationJobLink } from './application-job-link'
import { formatApplicationDate } from './application-date'
import { CreateApplicationDialog } from './create-application-dialog'
import { ApplicationOpportunityActions } from '../opportunities/application-opportunity-actions'
import type { Opportunity } from '../opportunities/opportunities-api'

export function Applications() {
  const { t, i18n } = useTranslation()
  const [applications, setApplications] = useState<Application[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [creating, setCreating] = useState(false)
  const [createdApplicationTarget, setCreatedApplicationTarget] = useState<Opportunity | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('')
  const searchInput = useRef<HTMLInputElement>(null)
  const searchTerm = search.trim().toLowerCase()
  const filteredApplications = applications.filter((application) => {
    const matchesSearch = !searchTerm
      || application.title.toLowerCase().includes(searchTerm)
      || (application.company?.toLowerCase().includes(searchTerm) ?? false)
    const matchesStatus = !statusFilter || application.status === statusFilter

    return matchesSearch && matchesStatus
  })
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

  function created(opportunity?: Opportunity) {
    setCreating(false)
    setCreatedApplicationTarget(opportunity ?? null)
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  return (
    <>
      <header className="mb-8 flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h1 id="applications-title" className="font-display text-2xl font-normal tracking-normal sm:text-3xl">
            {t('navigation.applications')}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('applications.description')}</p>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setCreating(true)}
          className="inline-flex min-h-11 min-w-0 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
        >
          <svg
            className="size-4 shrink-0 fill-none stroke-current"
            viewBox="0 0 24 24"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t('applications.new')}
        </button>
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
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setCreating(true)}
            className="mt-6 inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
          >
            {t('applications.createFirst')}
          </button>
        </div>
      )}

      {status === 'ready' && applications.length > 0 && (
        <div className="mb-6 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end">
          <div className="grid min-w-0 flex-1 gap-2">
            <label htmlFor="applications-search" className="text-sm font-medium">{t('applications.search')}</label>
            <div className="relative min-w-0">
              <svg
                className="pointer-events-none absolute top-3.5 left-3.5 size-4 fill-none stroke-current text-nexo-muted"
                viewBox="0 0 24 24"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                ref={searchInput}
                id="applications-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('applications.searchPlaceholder')}
                className="h-11 w-full min-w-0 rounded-lg border border-nexo-border-control bg-nexo-surface pr-3.5 pl-10 text-sm text-nexo-text placeholder:text-nexo-muted hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
              />
            </div>
          </div>
          <div className="grid w-full min-w-0 gap-2 sm:w-auto sm:shrink-0">
            <label htmlFor="applications-status-filter" className="text-sm font-medium">{t('applications.filterStatus')}</label>
            <select
              id="applications-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as ApplicationStatus | '')}
              className="h-11 w-full min-w-0 rounded-lg border border-nexo-border-control bg-nexo-surface px-3.5 text-sm text-nexo-text hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
            >
              <option value="">{t('applications.allStatuses')}</option>
              {(Object.keys(statusPresentation) as ApplicationStatus[]).map((value) => (
                <option key={value} value={value}>{t(`applications.statuses.${value}`)}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {status === 'ready' && applications.length > 0 && filteredApplications.length === 0 && (
        <div className="rounded-xl border border-nexo-border bg-nexo-surface px-6 py-16 text-center">
          <div role="status">
            <h2 className="font-display text-lg font-normal sm:text-xl">{t('applications.noResults')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-nexo-muted">{t('applications.noResultsDescription')}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setStatusFilter('')
              searchInput.current?.focus()
            }}
            className="mt-6 inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border border-nexo-border-control bg-nexo-surface px-5 py-2 text-sm font-medium wrap-anywhere text-nexo-text hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('applications.clearFilters')}
          </button>
        </div>
      )}

      {status === 'ready' && filteredApplications.length > 0 && (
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
              {filteredApplications.map((application) => (
                <tr key={application.id}>
                  <td className="px-4 py-3.5 sm:px-6 sm:py-4">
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
                    <p className="mt-1 wrap-anywhere text-xs text-nexo-muted">
                      {application.company}
                      <span className="sm:hidden">
                        {application.company && <span aria-hidden="true"> • </span>}
                        <time className="font-mono" dateTime={application.appliedAt}>
                          {formatApplicationDate(application.appliedAt, i18n.resolvedLanguage)}
                        </time>
                      </span>
                    </p>
                    {application.url && (
                      <ApplicationJobLink url={application.url} />
                    )}
                  </td>
                  <td className="px-4 py-3.5 sm:px-6 sm:py-4">
                    <ApplicationStatusBadge status={application.status} />
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-4 text-nexo-muted tabular-nums sm:table-cell sm:px-6">
                    <time className="font-mono" dateTime={application.appliedAt}>
                      {formatApplicationDate(application.appliedAt, i18n.resolvedLanguage)}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateApplicationDialog open={creating} allowOpportunitySelection onClose={() => setCreating(false)} onCreated={created} />
      {createdApplicationTarget && (
        <ApplicationOpportunityActions
          opportunity={createdApplicationTarget}
          onClose={() => setCreatedApplicationTarget(null)}
        />
      )}
    </>
  )
}
