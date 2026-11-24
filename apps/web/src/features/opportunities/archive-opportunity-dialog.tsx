import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { archiveOpportunity, type Opportunity } from './opportunities-api'

interface ArchiveOpportunityDialogProps {
  opportunity: Opportunity
  defaultReason?: string
  onClose: () => void
  onArchived: () => void
}

export function ArchiveOpportunityDialog({ opportunity, defaultReason = '', onClose, onArchived }: ArchiveOpportunityDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState(defaultReason)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }

    modal.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      modal.close()
      document.body.style.overflow = previousOverflow
    }
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }

    submitting.current = true
    setPending(true)
    setFailed(false)

    try {
      await archiveOpportunity(opportunity.id, reason.trim() || null)
      onArchived()
    } catch {
      setFailed(true)
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-description`}
      onCancel={(event) => {
        if (pending) {
          event.preventDefault()
        } else {
          onClose()
        }
      }}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <header className="flex items-start justify-between gap-4 pb-6">
        <div className="min-w-0 wrap-anywhere">
          <h2 id={titleId} className="font-display text-xl font-normal leading-tight tracking-normal sm:text-2xl">
            {t('opportunities.archive')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 wrap-anywhere text-sm leading-relaxed text-nexo-muted">
            {t('opportunities.archiveDescription', { title: opportunity.title })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          aria-label={t('opportunities.close')}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
        >
          <NavigationIcon name="close" />
        </button>
      </header>

      <form onSubmit={submit} aria-label={t('opportunities.archive')} aria-busy={pending} className="grid gap-4">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={reasonId} className="text-sm font-medium">
              {t('opportunities.archiveReason')}
            </label>
            <span className="text-xs text-nexo-muted">{t('opportunities.optional')}</span>
          </div>
          <textarea
            id={reasonId}
            value={reason}
            rows={3}
            maxLength={500}
            aria-describedby={`${reasonId}-count`}
            disabled={pending}
            onChange={(event) => {
              setReason(event.target.value)
              setFailed(false)
            }}
            className="w-full resize-y rounded-lg border border-nexo-border-control bg-nexo-surface px-3.5 py-3 text-sm text-nexo-text transition-colors duration-150 enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          />
          <p id={`${reasonId}-count`} className="text-right text-xs text-nexo-muted">
            {reason.length}/500
          </p>
        </div>

        {failed && <p role="alert" className="text-sm text-nexo-error">{t('opportunities.errors.archiveFailed')}</p>}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-center text-sm font-medium text-nexo-text transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t('opportunities.cancel')}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t(pending ? 'opportunities.archiving' : 'opportunities.archive')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
