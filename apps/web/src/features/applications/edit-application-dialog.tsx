import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { ApplicationMutationError, updateApplication, type Application } from './applications-api'
import { ApplicationFields } from './application-fields'
import { validateApplication, type ApplicationField, type ApplicationFieldErrors } from './application-validation'

type Errors = ApplicationFieldErrors & { form?: 'editFailed' | 'applicationUnavailable' | 'editTimeZoneInvalid' }

interface EditApplicationDialogProps {
  application: Application
  onClose: () => void
  onEdited: (application: Application) => void
}

export function EditApplicationDialog({ application, onClose, onEdited }: EditApplicationDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [values, setValues] = useState({
    title: application.title,
    url: application.url ?? '',
    company: application.company ?? '',
    appliedAt: application.appliedAt,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    const modal = dialog.current
    if (!modal) {
      return
    }

    const returnFocus = document.activeElement
    modal.showModal()
    modal.querySelector('input')?.focus()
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

  useEffect(() => {
    if (!pending && errors.appliedAt === 'appliedAtAfterEvents') {
      dialog.current?.querySelector<HTMLInputElement>('[name="edit-application-appliedAt"]')?.focus()
    }
  }, [pending, errors.appliedAt])

  function update(field: ApplicationField, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }

    const { input, errors: nextErrors } = validateApplication({ ...values, timeZone: application.timeZone })

    const { timeZone: timeZoneError, ...fieldErrors } = nextErrors
    setErrors(timeZoneError ? { ...fieldErrors, form: 'editTimeZoneInvalid' } : fieldErrors)
    const invalid = (Object.keys(fieldErrors) as ApplicationField[])[0]
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(`edit-application-${invalid}`)
      if (input instanceof HTMLInputElement) {
        input.focus()
      }
      return
    }

    if (timeZoneError) {
      return
    }

    // The ref prevents a second submit before React commits the pending state.
    submitting.current = true
    setPending(true)
    const controller = new AbortController()
    request.current = controller

    try {
      const updated = await updateApplication(application.id, {
        title: input.title,
        company: input.company,
        url: input.url,
        appliedAt: input.appliedAt,
      }, controller.signal)
      if (!controller.signal.aborted) {
        onEdited(updated)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApplicationMutationError && error.reason === 'date-after-events') {
          setErrors({ appliedAt: 'appliedAtAfterEvents' })
        } else {
          setErrors({ form: error instanceof ApplicationMutationError ? 'applicationUnavailable' : 'editFailed' })
        }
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
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting.current) {
          onClose()
        }
      }}
      aria-describedby={`${titleId}-description`}
      className="fixed inset-0 m-auto max-h-11/12 w-11/12 max-w-lg overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-5 text-nexo-text shadow-sm backdrop:bg-nexo-overlay sm:p-6"
    >
      <header className="flex items-start justify-between gap-4 pb-6">
        <div className="min-w-0 wrap-anywhere">
          <h2 id={titleId} className="font-display text-xl font-normal leading-tight tracking-normal sm:text-2xl">
            {t('applicationDetails.editTitle')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 text-sm leading-relaxed text-nexo-muted">
            {t('applicationDetails.editDescription')}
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

      <form
        className="grid gap-4"
        noValidate
        onSubmit={submit}
        aria-label={t('applicationDetails.editTitle')}
        aria-busy={pending}
      >
        <ApplicationFields prefix="edit-application" values={values} errors={errors} pending={pending} onChange={update} />

        {errors.form && <p role="alert" className="text-sm text-nexo-error">{t(`applications.errors.${errors.form}`)}</p>}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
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
            className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {t(pending ? 'applications.saving' : 'applicationDetails.saveChanges')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
