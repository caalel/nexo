import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { deleteResume, ResumeRequestError, uploadResume, type Resume } from './resumes-api'
import { validateResumeFiles, type ResumeFileError } from './resume-format'
import { ResumeFilePicker } from './resume-file-picker'

type FileError = ResumeFileError

export function ResumeDialog({ resume, onClose, onSaved }: {
  resume?: Resume
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<FileError | 'invalidFile' | 'uploadFailed' | 'deleteFailed' | null>(null)
  const titleId = useId()
  const title = t(resume ? 'resumes.deleteTitle' : 'resumes.add')

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }
    const overflow = document.body.style.overflow
    modal.showModal()
    if (resume) {
      cancel.current?.focus()
    } else {
      input.current?.focus()
    }
    document.body.style.overflow = 'hidden'
    return () => {
      request.current?.abort()
      modal.close()
      document.body.style.overflow = overflow
    }
  }, [resume])

  function select(files: FileList | File[] | null) {
    if (submitting.current) {
      return
    }
    const selected = files?.[0]
    const invalid = validateResumeFiles(files)
    setError(invalid)
    setFile(invalid ? null : selected ?? null)
    if (input.current) {
      input.current.value = ''
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }
    if (!resume && !file) {
      setError('required')
      input.current?.focus()
      return
    }
    const controller = new AbortController()
    request.current = controller
    submitting.current = true
    setPending(true)
    setError(null)
    try {
      if (resume) {
        await deleteResume(resume.id, controller.signal)
      } else if (file) {
        await uploadResume(file, controller.signal)
      }
      if (!controller.signal.aborted) {
        onSaved()
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (resume) {
          setError('deleteFailed')
        } else if (failure instanceof ResumeRequestError && failure.status === 413) {
          setError('tooLarge')
        } else if (failure instanceof ResumeRequestError && failure.status === 400) {
          setError('invalidFile')
        } else {
          setError('uploadFailed')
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
          <h2 id={titleId} className="font-display text-xl font-normal leading-tight sm:text-2xl">{title}</h2>
          <p id={`${titleId}-description`} className="mt-1 text-sm leading-relaxed text-nexo-muted">
            {t(resume ? 'resumes.deleteDescription' : 'resumes.uploadDescription')}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          aria-label={t('resumes.close')}
          onClick={onClose}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted"
        >
          <NavigationIcon name="close" />
        </button>
      </header>
      <form onSubmit={submit} aria-label={title} aria-busy={pending} className="grid gap-4">
        {!resume && (
          <ResumeFilePicker file={file} pending={pending} error={Boolean(error)} errorId={`${titleId}-error`} inputRef={input} onSelect={(files) => {
            if (files === null) {
              setFile(null)
              setError(null)
            } else {
              select(files)
            }
          }} />
        )}
        {error && <p id={`${titleId}-error`} role="alert" className="text-sm text-nexo-error">{t(`resumes.${error}`)}</p>}
        {pending && <p role="status" className="text-sm text-nexo-muted">{t(resume ? 'resumes.deleting' : 'resumes.uploading')}</p>}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            ref={cancel}
            type="button"
            disabled={pending}
            onClick={onClose}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium wrap-anywhere text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
          >{t('resumes.cancel')}</button>
          <button
            type="submit"
            disabled={pending}
            className={`min-h-11 min-w-0 cursor-pointer rounded-lg px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted ${resume ? 'bg-nexo-error enabled:hover:bg-nexo-error-hover enabled:active:bg-nexo-error-hover' : 'bg-nexo-action enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active'}`}
          >{t(resume ? pending ? 'resumes.deleting' : 'resumes.delete' : pending ? 'resumes.uploading' : 'resumes.add')}</button>
        </div>
      </form>
    </dialog>
  )
}
