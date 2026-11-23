import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { reopenOpportunity, type Opportunity } from './opportunities-api'

interface OpportunityCardProps {
  opportunity: Opportunity
  onArchive: (opportunity: Opportunity) => void
  onDelete: (opportunity: Opportunity) => void
  onEdit: (opportunity: Opportunity) => void
  onReopened: () => void
}

export function OpportunityCard({ opportunity, onArchive, onDelete, onEdit, onReopened }: OpportunityCardProps) {
  const { t, i18n } = useTranslation()
  const [reasonOpen, setReasonOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const reopening = useRef(false)
  const archived = opportunity.archivedAt !== null
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short' })
  const titleId = `opportunity-${opportunity.id}-title`
  const reasonId = `opportunity-${opportunity.id}-reason`
  const errorId = `opportunity-${opportunity.id}-reopen-error`

  async function reopen() {
    if (reopening.current) {
      return
    }

    reopening.current = true
    setPending(true)
    setFailed(false)

    try {
      await reopenOpportunity(opportunity.id)
      onReopened()
    } catch {
      setFailed(true)
    } finally {
      reopening.current = false
      setPending(false)
    }
  }

  return (
    <article
      aria-labelledby={titleId}
      className="group min-w-0 rounded-xl border border-nexo-border/60 bg-nexo-surface p-4 transition-colors hover:border-nexo-accent/40 motion-reduce:transition-none sm:p-5"
    >
      <div className={`flex justify-between gap-3 sm:items-center sm:gap-6 ${archived ? 'flex-row items-start' : 'flex-col sm:flex-row'}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 id={titleId} className="wrap-anywhere font-sans text-base font-semibold transition-colors group-hover:text-nexo-action motion-reduce:transition-none">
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
              className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-sm text-xs font-medium text-nexo-muted transition-colors hover:text-nexo-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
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

        <div className={`flex items-center justify-between gap-4 sm:justify-end ${archived ? 'shrink-0' : 'border-t border-nexo-border/30 pt-2.5 sm:border-t-0 sm:pt-0'}`}>
          {!archived && (
            <p className="text-xs text-nexo-muted sm:text-right">
              <time dateTime={opportunity.createdAt}>
                {t('opportunities.createdOn', { date: dateFormat.format(new Date(opportunity.createdAt)) })}
              </time>
            </p>
          )}
          <div className="flex items-center gap-1.5">
            {!archived && (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={t('opportunities.editAction', { title: opportunity.title })}
                title={t('opportunities.edit')}
                onClick={() => onEdit(opportunity)}
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-nexo-border-control text-nexo-muted transition-colors hover:border-nexo-border-hover hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
              >
                <svg
                  className="size-3.5 fill-none stroke-current"
                  viewBox="0 0 24 24"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </button>
            )}
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              aria-describedby={failed ? errorId : undefined}
              aria-haspopup={archived ? undefined : 'dialog'}
              aria-label={t(archived ? 'opportunities.reopenAction' : 'opportunities.archiveAction', { title: opportunity.title })}
              title={pending ? t('opportunities.reopening') : t(archived ? 'opportunities.reopen' : 'opportunities.archive')}
              onClick={archived ? reopen : () => onArchive(opportunity)}
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-nexo-border-control text-nexo-muted transition-colors enabled:hover:border-nexo-border-hover enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
            >
              <svg
                className="size-4 fill-none stroke-current"
                viewBox="0 0 24 24"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="4" rx="1.5" />
                <path d="M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8" />
                <path d={archived ? 'M12 11v6M9 14l3-3 3 3' : 'M10 12h4'} />
              </svg>
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t('opportunities.deleteAction', { title: opportunity.title })}
              title={t('opportunities.delete')}
              onClick={() => onDelete(opportunity)}
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-nexo-border-control text-nexo-muted transition-colors hover:border-nexo-error hover:text-nexo-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
            >
              <svg
                className="size-3.5 fill-none stroke-current"
                viewBox="0 0 24 24"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                <path d="M10 11v6M14 11v6" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {failed && (
        <p id={errorId} role="alert" className="mt-3 text-sm text-nexo-error">
          {t('opportunities.errors.reopenFailed')}
        </p>
      )}

      {opportunity.archivedAt !== null && (
        <>
          <hr className="my-3 border-nexo-border/30" />
          <div className="flex items-start justify-between gap-4 text-xs">
            <time dateTime={opportunity.archivedAt} className="text-nexo-muted">
              {t('opportunities.archivedOn', { date: dateFormat.format(new Date(opportunity.archivedAt)) })}
            </time>
            {opportunity.archiveReason && (
              <button
                type="button"
                aria-expanded={reasonOpen}
                aria-controls={reasonId}
                onClick={() => setReasonOpen((current) => !current)}
                className="shrink-0 cursor-pointer rounded-sm font-medium text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
              >
                {t(reasonOpen ? 'opportunities.hideReason' : 'opportunities.showReason')}
              </button>
            )}
          </div>
          {opportunity.archiveReason && (
            <p id={reasonId} hidden={!reasonOpen} className="mt-3 wrap-anywhere rounded-lg bg-nexo-bg/40 p-3 text-sm leading-relaxed whitespace-pre-wrap text-nexo-muted">
              {opportunity.archiveReason}
            </p>
          )}
        </>
      )}
    </article>
  )
}
