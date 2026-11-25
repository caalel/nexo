import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { ApplicationMutationError, deleteApplication, type Application } from './applications-api'

interface DeleteApplicationDialogProps {
  application: Application
  onClose: () => void
  onDeleted: () => void
}

export function DeleteApplicationDialog({ application, onClose, onDeleted }: DeleteApplicationDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<'deleteFailed' | 'applicationUnavailable' | null>(null)
  const submitting = useRef(false)
  const request = useRef<AbortController | null>(null)
  const cancel = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }

    const returnFocus = document.activeElement
    modal.showModal()
    cancel.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      request.current?.abort()
      modal.close()
      document.body.style.overflow = previousOverflow
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) {
        returnFocus.focus()
      }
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
      await deleteApplication(application.id, controller.signal)
      if (!controller.signal.aborted) {
        onDeleted()
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof ApplicationMutationError ? 'applicationUnavailable' : 'deleteFailed')
      }
    } finally {
      submitting.current = false
      if (!controller.signal.aborted) {
        setPending(false)
      }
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
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <header className="flex items-start justify-between gap-4 pb-6">
        <div className="min-w-0 wrap-anywhere">
          <h2 id={titleId} className="font-display text-xl font-normal leading-tight tracking-normal sm:text-2xl">
            {t('applicationDetails.delete')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 wrap-anywhere text-sm leading-relaxed text-nexo-muted">
            {t('applicationDetails.deleteDescription', { title: application.title })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          aria-label={t('applications.close')}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
        >
          <NavigationIcon name="close" />
        </button>
      </header>

      <form onSubmit={submit} aria-label={t('applicationDetails.delete')} aria-busy={pending} className="grid gap-4">
        {error && <p role="alert" className="text-sm text-nexo-error">{t(`applications.errors.${error}`)}</p>}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            ref={cancel}
            type="button"
            onClick={onClose}
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-center text-sm font-medium text-nexo-text transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t('applications.cancel')}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-error px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-error-hover enabled:active:bg-nexo-error-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t(pending ? 'applicationDetails.deleting' : 'applicationDetails.delete')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
