import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import type { Opportunity } from './opportunities-api'

interface ApplicationOpportunityDialogProps {
  opportunity: Opportunity
  onClose: () => void
  onArchive: () => void
  onDelete: () => void
}

export function ApplicationOpportunityDialog({ opportunity, onClose, onArchive, onDelete }: ApplicationOpportunityDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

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

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-description`}
      onCancel={onClose}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <header className="flex items-start justify-between gap-4 pb-6">
        <div className="min-w-0 wrap-anywhere">
          <h2 id={titleId} className="font-display text-xl font-normal leading-tight tracking-normal sm:text-2xl">
            {t('opportunities.applicationCreated')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 text-sm leading-relaxed text-nexo-muted">
            {t('opportunities.applicationCreatedDescription', { title: opportunity.title })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('opportunities.close')}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted transition-colors duration-150 hover:bg-nexo-surface-muted hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
        >
          <NavigationIcon name="close" />
        </button>
      </header>

      <div className="flex flex-col gap-3 pt-2">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onArchive}
          className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 hover:bg-nexo-action-hover active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
        >
          {t('opportunities.archive')}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onDelete}
          className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-center text-sm font-medium wrap-anywhere text-nexo-error transition-colors duration-150 hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
        >
          {t('opportunities.delete')}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-center text-sm font-medium wrap-anywhere text-nexo-text transition-colors duration-150 hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
        >
          {t('opportunities.keep')}
        </button>
      </div>
    </dialog>
  )
}
