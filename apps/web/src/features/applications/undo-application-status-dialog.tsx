import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApplicationMutationError, undoApplicationStatus, type Application, type ApplicationStatus } from './applications-api'
import { statusColors, statusPresentation } from './application-status'

export function UndoApplicationStatusDialog({ id, currentStatus, restoredStatus, onClose, onUndone }: {
  id: string
  currentStatus: ApplicationStatus
  restoredStatus: ApplicationStatus
  onClose: () => void
  onUndone: (application: Application) => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<'undoFailed' | 'applicationUnavailable' | null>(null)
  const titleId = useId()

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }
    const previousOverflow = document.body.style.overflow
    modal.showModal()
    cancel.current?.focus()
    document.body.style.overflow = 'hidden'

    return () => {
      request.current?.abort()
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
    setError(null)
    const controller = new AbortController()
    request.current = controller

    try {
      const updated = await undoApplicationStatus(id, controller.signal)
      if (!controller.signal.aborted) {
        onUndone(updated)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof ApplicationMutationError ? 'applicationUnavailable' : 'undoFailed')
      }
    } finally {
      if (!controller.signal.aborted) {
        submitting.current = false
        setPending(false)
      }
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-description ${titleId}-transition ${titleId}-removal`}
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting.current) {
          onClose()
        }
      }}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <h2 id={titleId} className="font-display text-xl font-normal leading-tight sm:text-2xl">{t('applicationDetails.undoTitle')}</h2>
      <p id={`${titleId}-description`} className="mt-4 text-sm leading-relaxed text-nexo-muted">{t('applicationDetails.undoDescription')}</p>
      <p id={`${titleId}-transition`} className="sr-only">{t('applicationDetails.statusTransition', { from: t(`applications.statuses.${currentStatus}`), to: t(`applications.statuses.${restoredStatus}`) })}</p>
      <div aria-hidden="true" className="my-4 flex min-w-0 flex-wrap items-center gap-2">
        {[currentStatus, restoredStatus].map((status, index) => {
          const colors = statusColors[statusPresentation[status].tone]
          return (
            <span key={index} className="contents">
              {index === 1 && <span className="text-nexo-muted">→</span>}
              <span className={`max-w-full rounded-md border border-nexo-border px-3 py-1 text-xs wrap-anywhere ${colors.background} ${colors.text}`}>{t(`applications.statuses.${status}`)}</span>
            </span>
          )
        })}
      </div>
      <p id={`${titleId}-removal`} className="text-sm leading-relaxed text-nexo-muted">{t('applicationDetails.undoRemoval')}</p>
      <form onSubmit={submit} aria-label={t('applicationDetails.undoTitle')} aria-busy={pending} className="mt-4 grid gap-4">
        {error && <p role="alert" className="text-sm text-nexo-error">{t(`applications.errors.${error}`)}</p>}
        {pending && <p role="status" className="text-sm text-nexo-muted">{t('applicationDetails.undoPending')}</p>}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            ref={cancel}
            type="button"
            onClick={onClose}
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
          >{t('applications.cancel')}</button>
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
          >{t(pending ? 'applicationDetails.undoPending' : 'applicationDetails.undo')}</button>
        </div>
      </form>
    </dialog>
  )
}
