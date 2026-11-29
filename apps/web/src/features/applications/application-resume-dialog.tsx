import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ResumeSelector, type ResumeSelectorHandle } from '../resumes/resume-selector'
import { ApplicationMutationError, associateApplicationResume, getApplication, type Application } from './applications-api'

export function ApplicationResumeDialog({ application, unlink, onClose, onChanged }: {
  application: Application
  unlink: boolean
  onClose: () => void
  onChanged: (application: Application | null) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const uploadBusy = useRef(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState(application.resumeId)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const resumeSelector = useRef<ResumeSelectorHandle>(null)
  const action = unlink ? 'applicationResume.unlink' : application.resumeId ? 'applicationResume.replace' : 'applicationResume.associate'

  useEffect(() => {
    const element = dialog.current
    if (!element) { return }
    const overflow = document.body.style.overflow
    element.showModal()
    cancel.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      request.current?.abort()
      element.close()
      document.body.style.overflow = overflow
    }
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || uploadBusy.current || (!unlink && !selected)) { return }
    const resumeId = unlink ? null : selected
    if (resumeId === application.resumeId) {
      onClose()
      return
    }
    const controller = new AbortController()
    request.current = controller
    submitting.current = true
    setPending(true)
    setFailed(false)
    try {
      const updated = await associateApplicationResume(application.id, resumeId, controller.signal)
      if (!controller.signal.aborted) {
        onChanged(updated)
        onClose()
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setFailed(true)
        if (failure instanceof ApplicationMutationError) {
          // A missing selected resume and a deleted application share the same HTTP status.
          const [, updated] = await Promise.all([
            resumeSelector.current?.reload(),
            getApplication(application.id, controller.signal).catch(() => undefined),
          ])
          if (!controller.signal.aborted && updated !== undefined) {
            onChanged(updated)
          }
        }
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
      aria-labelledby={id}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting.current && !uploadBusy.current) { onClose() }
      }}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <h2 id={id} className="font-display text-xl font-normal sm:text-2xl">{t(unlink ? 'applicationResume.unlinkTitle' : action)}</h2>
      <p id={`${id}-description`} className="mt-2 text-sm leading-relaxed text-nexo-muted">{t(unlink ? 'applicationResume.unlinkDescription' : 'applicationResume.selectDescription')}</p>
      <form
        aria-label={t(action)}
        aria-busy={pending}
        onSubmit={submit}
        className="mt-6 grid gap-4"
      >
        {!unlink && <ResumeSelector
          ref={resumeSelector}
          value={selected}
          onChange={setSelected}
          disabled={pending}
          onBusyChange={(busy) => { uploadBusy.current = busy; setEditing(busy) }}
        />}
        {failed && <p role="alert" className="text-sm text-nexo-error">{t('applicationResume.failed')}</p>}
        {pending && <p role="status" className="text-sm text-nexo-muted">{t('applicationResume.saving')}</p>}
        {!editing && (
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              ref={cancel}
              type="button"
              disabled={pending || editing}
              onClick={onClose}
              className="min-h-11 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
            >{t('resumes.cancel')}</button>
            <button type="submit" disabled={pending || editing || (!unlink && !selected)} className={`min-h-11 cursor-pointer rounded-lg px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted ${unlink ? 'bg-nexo-error enabled:hover:bg-nexo-error-hover' : 'bg-nexo-action enabled:hover:bg-nexo-action-hover'}`}>{t(action)}</button>
          </div>
        )}
      </form>
    </dialog>
  )
}
