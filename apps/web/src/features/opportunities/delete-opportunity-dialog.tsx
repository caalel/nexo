import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { deleteOpportunity, type Opportunity } from './opportunities-api'

interface DeleteOpportunityDialogProps {
  opportunity: Opportunity
  onClose: () => void
  onDeleted: () => void
}

export function DeleteOpportunityDialog({ opportunity, onClose, onDeleted }: DeleteOpportunityDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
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
      await deleteOpportunity(opportunity.id)
      onDeleted()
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
        event.preventDefault()
        if (!submitting.current) {
          onClose()
        }
      }}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-2xl border border-nexo-border/80 bg-nexo-surface p-6 text-nexo-text shadow-2xl backdrop:bg-nexo-overlay sm:p-7"
    >
      <header className="flex items-start justify-between gap-4 pb-5">
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-xl font-normal tracking-normal sm:text-2xl">
            {t('opportunities.delete')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 wrap-anywhere text-xs text-nexo-muted sm:text-sm">
            {t('opportunities.deleteDescription', { title: opportunity.title })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          aria-label={t('opportunities.close')}
          className="-mt-1.5 -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:opacity-60"
        >
          <NavigationIcon name="close" />
        </button>
      </header>

      <form onSubmit={submit} aria-label={t('opportunities.delete')} aria-busy={pending}>
        {failed && <p role="alert" className="text-sm text-nexo-error">{t('opportunities.errors.deleteFailed')}</p>}

        <div className="mt-2 flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="h-10 cursor-pointer rounded-xl border border-nexo-border-control px-4 text-sm font-medium text-nexo-muted transition-colors enabled:hover:bg-nexo-bg/40 enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
          >
            {t('opportunities.cancel')}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="h-10 cursor-pointer rounded-xl bg-nexo-error px-5 text-sm font-semibold text-nexo-on-action transition-colors enabled:hover:bg-nexo-error-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t(pending ? 'opportunities.deleting' : 'opportunities.delete')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
