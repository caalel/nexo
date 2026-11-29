import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '../../components/search-field'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { CreateApplicationDialog } from '../applications/create-application-dialog'
import { ApplicationOpportunityActions } from './application-opportunity-actions'
import { CreateOpportunityDialog } from './create-opportunity-dialog'
import { ArchiveOpportunityDialog } from './archive-opportunity-dialog'
import { DeleteOpportunityDialog } from './delete-opportunity-dialog'
import { EditOpportunityDialog } from './edit-opportunity-dialog'
import { OpportunityCard } from './opportunity-card'
import { listOpportunities, type Opportunity } from './opportunities-api'

type Tab = 'open' | 'archived'
const tabs = ['open', 'archived'] as const

export function Opportunities() {
  const { t } = useTranslation()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState<Tab>('open')
  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const searchTerm = search.trim().toLowerCase()
  const [creating, setCreating] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<Opportunity | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Opportunity | null>(null)
  const [editTarget, setEditTarget] = useState<Opportunity | null>(null)
  const [applicationTarget, setApplicationTarget] = useState<Opportunity | null>(null)
  const [createdApplicationTarget, setCreatedApplicationTarget] = useState<Opportunity | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    void listOpportunities(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setOpportunities(data)
        setStatus('ready')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setStatus('error')
      }
    })

    return () => controller.abort()
  }, [attempt])

  function created() {
    setTab('open')
    setCreating(false)
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  function archived() {
    setArchiveTarget(null)
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  function refresh() {
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  function deleted() {
    setDeleteTarget(null)
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  function edited() {
    setEditTarget(null)
    setStatus('loading')
    setAttempt((current) => current + 1)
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
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h1 className="font-display text-2xl font-normal tracking-normal sm:text-3xl">{t('navigation.opportunities')}</h1>
          <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('opportunities.description')}</p>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setCreating(true)}
          className="inline-flex min-h-11 shrink-0 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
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
            className={`relative cursor-pointer pb-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none ${tab === value ? 'font-semibold text-nexo-text' : 'font-medium text-nexo-muted hover:text-nexo-text'}`}
          >
            {t(`opportunities.${value}`)}
            {status === 'ready' && (
              <span className="ml-2 text-xs font-normal text-nexo-muted">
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
          <p className="wrap-anywhere text-sm text-nexo-error">{t('opportunities.errors.loadFailed')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setAttempt((current) => current + 1)
            }}
            className="mt-3 cursor-pointer rounded-sm text-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('opportunities.retry')}
          </button>
        </div>
      )}

      {status === 'ready' && (
        <div className="mb-6 flex min-w-0">
          <SearchField
            id="opportunities-search"
            label={t('opportunities.search')}
            placeholder={t('opportunities.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            inputRef={searchInput}
          />
        </div>
      )}

      {tabs.map((value) => {
        const records = opportunities.filter((opportunity) =>
          value === 'open' ? opportunity.archivedAt === null : opportunity.archivedAt !== null,
        )
        const filteredRecords = records.filter((opportunity) => !searchTerm
          || opportunity.title.toLowerCase().includes(searchTerm)
          || (opportunity.company?.toLowerCase().includes(searchTerm) ?? false),
        )

        return (
          <section
            key={value}
            id={`opportunities-${value}-panel`}
            role="tabpanel"
            aria-labelledby={`opportunities-${value}-tab`}
            hidden={tab !== value}
            tabIndex={0}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {status === 'ready' && records.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-nexo-border/50 bg-nexo-surface/30 px-6 py-16 text-center sm:py-20">
                <span className="mb-4 grid size-6 place-items-center text-nexo-muted">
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
                <h2 className="wrap-anywhere font-display text-lg font-normal leading-tight sm:text-xl">
                  {t(value === 'open' ? 'opportunities.emptyOpen' : 'opportunities.emptyArchived')}
                </h2>
                <p className="mt-2 max-w-sm wrap-anywhere text-sm leading-relaxed text-nexo-muted">
                  {t(value === 'open' ? 'opportunities.emptyOpenDescription' : 'opportunities.emptyArchivedDescription')}
                </p>
                {value === 'open' && (
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="mt-6 inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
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
            {status === 'ready' && records.length > 0 && filteredRecords.length === 0 && (
              <div className="rounded-xl border border-nexo-border bg-nexo-surface px-6 py-16 text-center">
                <div role="status">
                  <h2 className="font-display text-lg font-normal sm:text-xl">{t('opportunities.noResults')}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-nexo-muted">{t('opportunities.noResultsDescription')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    searchInput.current?.focus()
                  }}
                  className="mt-6 inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border border-nexo-border-control bg-nexo-surface px-5 py-2 text-sm font-medium wrap-anywhere text-nexo-text hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
                >
                  {t('opportunities.clearSearch')}
                </button>
              </div>
            )}
            <div className="grid gap-3">
              {filteredRecords.map((opportunity) => (
                <OpportunityCard
                  key={opportunity.id}
                  opportunity={opportunity}
                  onArchive={setArchiveTarget}
                  onDelete={setDeleteTarget}
                  onEdit={setEditTarget}
                  onReopened={refresh}
                  onRegisterApplication={setApplicationTarget}
                />
              ))}
            </div>
          </section>
        )
      })}

      <CreateOpportunityDialog open={creating} onClose={() => setCreating(false)} onCreated={created} />
      {applicationTarget && (
        <CreateApplicationDialog
          open
          opportunity={applicationTarget}
          onClose={() => setApplicationTarget(null)}
          onCreated={() => {
            setCreatedApplicationTarget(applicationTarget)
            setApplicationTarget(null)
          }}
        />
      )}
      {createdApplicationTarget && (
        <ApplicationOpportunityActions
          opportunity={createdApplicationTarget}
          onClose={() => setCreatedApplicationTarget(null)}
          onChanged={refresh}
        />
      )}
      {archiveTarget && (
        <ArchiveOpportunityDialog
          opportunity={archiveTarget}
          onClose={() => setArchiveTarget(null)}
          onArchived={archived}
        />
      )}
      {deleteTarget && (
        <DeleteOpportunityDialog
          opportunity={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={deleted}
        />
      )}
      {editTarget && (
        <EditOpportunityDialog
          opportunity={editTarget}
          onClose={() => setEditTarget(null)}
          onEdited={edited}
        />
      )}
    </>
  )
}
