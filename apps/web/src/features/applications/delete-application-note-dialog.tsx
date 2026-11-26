import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { deleteApplicationNote } from './applications-api'

export function DeleteApplicationNoteDialog({ id, noteId, onClose, onDeleted }: { id: string; noteId: string; onClose: () => void; onDeleted: () => void }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const titleId = useId()

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }
    const overflow = document.body.style.overflow
    modal.showModal()
    cancel.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      request.current?.abort()
      modal.close()
      document.body.style.overflow = overflow
    }
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }
    submitting.current = true
    setPending(true)
    setError(false)
    const controller = new AbortController()
    request.current = controller
    try {
      await deleteApplicationNote(id, noteId, controller.signal)
      if (!controller.signal.aborted) {
        onDeleted()
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(true)
      }
    } finally {
      if (!controller.signal.aborted) {
        submitting.current = false
        setPending(false)
      }
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={`${titleId}-description`} onCancel={(event) => {
      event.preventDefault()
      if (!submitting.current) {
        onClose()
      }
    }} className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6">
      <h2 id={titleId} className="font-display text-xl font-normal sm:text-2xl">{t('applicationNotes.deleteTitle')}</h2>
      <p id={`${titleId}-description`} className="mt-4 text-sm leading-relaxed text-nexo-muted">{t('applicationNotes.deleteDescription')}</p>
      <form onSubmit={submit} aria-label={t('applicationNotes.deleteTitle')} aria-busy={pending} className="mt-4 grid gap-4">
        {error && <p role="alert" className="text-sm text-nexo-error">{t('applicationNotes.failed')}</p>}
        {pending && <p role="status" className="text-sm text-nexo-muted">{t('applicationNotes.deleting')}</p>}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button ref={cancel} type="button" disabled={pending} onClick={onClose} className="min-h-11 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted">{t('applications.cancel')}</button>
          <button type="submit" disabled={pending} className="min-h-11 cursor-pointer rounded-lg bg-nexo-error px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action enabled:hover:bg-nexo-error-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted">{t(pending ? 'applicationNotes.deleting' : 'applicationNotes.delete')}</button>
        </div>
      </form>
    </dialog>
  )
}
