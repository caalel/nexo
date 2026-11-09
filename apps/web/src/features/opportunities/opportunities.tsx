import { useEffect, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { CreateOpportunityDialog } from './create-opportunity-dialog'
import { listOpportunities, type Opportunity } from './opportunities-api'

type Tab = 'open' | 'archived'
const tabs = ['open', 'archived'] as const

export function Opportunities() {
  const { t, i18n } = useTranslation()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState<Tab>('open')
  const [creating, setCreating] = useState(false)
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' })

  useEffect(() => {
    const controller = new AbortController()

    void listOpportunities(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        // Preserve opportunities created while this list request was in flight.
        const ids = new Set(data.map((opportunity) => opportunity.id))
        setOpportunities((current) => [...current.filter((opportunity) => !ids.has(opportunity.id)), ...data])
        setStatus('ready')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setStatus('error')
      }
    })

    return () => controller.abort()
  }, [attempt])

  function created(opportunity: Opportunity) {
    setOpportunities((current) => [opportunity, ...current.filter((item) => item.id !== opportunity.id)])
    setTab('open')
    setCreating(false)
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, current: Tab) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return
    }

    event.preventDefault()
    let next: Tab
    if (event.key === 'Home') {
      next = 'open'
    } else if (event.key === 'End') {
      next = 'archived'
    } else {
      next = current === 'open' ? 'archived' : 'open'
    }
    setTab(next)
    document.getElementById(`opportunities-${next}-tab`)?.focus()
  }

  return (
    <>
      <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('navigation.opportunities')}</h1>
          <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('opportunities.description')}</p>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setCreating(true)}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-nexo-accent px-4.5 text-sm font-semibold text-nexo-bg shadow-xs transition-all hover:bg-nexo-accent-hover active:translate-y-px active:bg-nexo-accent-active focus-visible:outline-2 focus-visible:outline-nexo-text/30 motion-reduce:transition-none"
        >
          <svg
            className="size-4 fill-none stroke-current"
            viewBox="0 0 24 24"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t('opportunities.new')}
        </button>
      </header>

      <div role="tablist" aria-label={t('opportunities.tabs')} className="mb-6 flex items-center gap-8 border-b border-nexo-border/50">
        {tabs.map((value) => (
          <button
            key={value}
            id={`opportunities-${value}-tab`}
            type="button"
            role="tab"
            aria-label={t(`opportunities.${value}`)}
            aria-selected={tab === value}
            aria-controls={`opportunities-${value}-panel`}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => setTab(value)}
            onKeyDown={(event) => handleTabKey(event, value)}
            className={`relative cursor-pointer pb-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent motion-reduce:transition-none ${tab === value ? 'font-semibold text-nexo-text' : 'font-medium text-nexo-muted hover:text-nexo-text'}`}
          >
            {t(`opportunities.${value}`)}
            {status === 'ready' && (
              <span className="ml-2 text-xs font-normal text-nexo-muted/70">
                ({opportunities.filter((item) => value === 'open' ? item.archivedAt === null : item.archivedAt !== null).length})
              </span>
            )}
            {tab === value && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-nexo-accent" />}
          </button>
        ))}
      </div>

      {status === 'loading' && <p role="status" className="mb-4 text-sm text-nexo-muted">{t('common.loading')}</p>}
      {status === 'error' && (
        <div role="alert" className="mb-4 rounded-xl border border-nexo-border bg-nexo-surface p-5">
          <p className="text-sm text-nexo-muted">{t('opportunities.errors.loadFailed')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setAttempt((current) => current + 1)
            }}
            className="mt-3 cursor-pointer rounded-sm text-sm font-semibold text-nexo-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
          >
            {t('opportunities.retry')}
          </button>
        </div>
      )}

      {tabs.map((value) => {
        const records = opportunities.filter((opportunity) =>
          value === 'open' ? opportunity.archivedAt === null : opportunity.archivedAt !== null,
        )

        return (
          <section
            key={value}
            id={`opportunities-${value}-panel`}
            role="tabpanel"
            aria-labelledby={`opportunities-${value}-tab`}
            hidden={tab !== value}
            tabIndex={0}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
          >
            {status === 'ready' && records.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-nexo-border/50 bg-nexo-surface/30 px-6 py-16 text-center sm:py-20">
                <span className="mb-4 grid size-13 place-items-center rounded-2xl border border-nexo-border/60 bg-nexo-surface text-nexo-accent shadow-xs">
                  {value === 'open' ? (
                    <NavigationIcon name="applications" className="size-6" />
                  ) : (
                    <svg
                      className="size-6 fill-none stroke-current"
                      viewBox="0 0 24 24"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="4" width="18" height="4" rx="1.5" />
                      <path d="M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8M10 12h4" />
                    </svg>
                  )}
                </span>
                <h2 className="font-display text-lg font-bold sm:text-xl">
                  {t(value === 'open' ? 'opportunities.emptyOpen' : 'opportunities.emptyArchived')}
                </h2>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-nexo-muted">
                  {t(value === 'open' ? 'opportunities.emptyOpenDescription' : 'opportunities.emptyArchivedDescription')}
                </p>
                {value === 'open' && (
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="mt-6 inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-nexo-accent px-4 py-2 text-sm font-semibold text-nexo-bg transition-colors hover:bg-nexo-accent-hover active:bg-nexo-accent-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent motion-reduce:transition-none"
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
                    {t('opportunities.createFirst')}
                  </button>
                )}
              </div>
            )}
            <div className="grid gap-3">
              {records.map((opportunity) => (
                <article
                  key={opportunity.id}
                  aria-labelledby={`opportunity-${opportunity.id}-title`}
                  className="group flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-nexo-border/60 bg-nexo-surface p-4 transition-colors hover:border-nexo-accent/40 motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-6 sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 id={`opportunity-${opportunity.id}-title`} className="wrap-anywhere font-sans text-base font-semibold transition-colors group-hover:text-nexo-accent motion-reduce:transition-none">
                        {opportunity.title}
                      </h2>
                      {opportunity.company && (
                        <span className="wrap-anywhere text-xs text-nexo-muted sm:text-sm">
                          <span aria-hidden="true">• </span>
                          <span>{opportunity.company}</span>
                        </span>
                      )}
                    </div>
                    {opportunity.url && (
                      <a
                        href={opportunity.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('opportunities.openLink', { domain: new URL(opportunity.url).hostname })}
                        className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-sm text-xs font-medium text-nexo-muted transition-colors hover:text-nexo-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent motion-reduce:transition-none"
                      >
                        <svg
                          className="size-3.5 shrink-0 fill-none stroke-current"
                          viewBox="0 0 24 24"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
                        </svg>
                        <span className="wrap-anywhere">{new URL(opportunity.url).hostname}</span>
                      </a>
                    )}
                  </div>
                  <p className="border-t border-nexo-border/30 pt-2.5 text-xs text-nexo-muted sm:border-t-0 sm:pt-0 sm:text-right">
                    <time dateTime={opportunity.createdAt}>
                      {t('opportunities.createdOn', { date: dateFormat.format(new Date(opportunity.createdAt)) })}
                    </time>
                  </p>
                </article>
              ))}
            </div>
          </section>
        )
      })}

      <CreateOpportunityDialog open={creating} onClose={() => setCreating(false)} onCreated={created} />
    </>
  )
}
