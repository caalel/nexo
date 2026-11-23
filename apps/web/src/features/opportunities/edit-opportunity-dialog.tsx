import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { updateOpportunity, type Opportunity } from './opportunities-api'

type Field = 'title' | 'url' | 'company'
type ErrorKey = 'titleRequired' | 'titleLong' | 'companyLong' | 'urlInvalid' | 'urlLong' | 'editFailed'
type Errors = Partial<Record<Field | 'form', ErrorKey>>

interface EditOpportunityDialogProps {
  opportunity: Opportunity
  onClose: () => void
  onEdited: () => void
}

export function EditOpportunityDialog({ opportunity, onClose, onEdited }: EditOpportunityDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [values, setValues] = useState({
    title: opportunity.title,
    url: opportunity.url ?? '',
    company: opportunity.company ?? '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)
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

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }

    const title = values.title.trim()
    const url = values.url.trim() || null
    const company = values.company.trim() || null
    const nextErrors: Errors = {}

    if (!title) {
      nextErrors.title = 'titleRequired'
    } else if (title.length > 200) {
      nextErrors.title = 'titleLong'
    }

    if (url !== null) {
      const parsed = URL.canParse(url) ? new URL(url) : null
      if (url.length > 2048) {
        nextErrors.url = 'urlLong'
      } else if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || !/^https?:\/\//i.test(url)) {
        nextErrors.url = 'urlInvalid'
      }
    }

    if (company !== null && company.length > 200) {
      nextErrors.company = 'companyLong'
    }

    setErrors(nextErrors)
    const invalid = (Object.keys(nextErrors) as Field[])[0]
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(`edit-opportunity-${invalid}`)
      if (input instanceof HTMLInputElement) {
        input.focus()
      }
      return
    }

    // The ref prevents a second submit before React commits the pending state.
    submitting.current = true
    setPending(true)

    try {
      await updateOpportunity(opportunity.id, { title, url, company })
      onEdited()
    } catch {
      setErrors({ form: 'editFailed' })
    } finally {
      submitting.current = false
      setPending(false)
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
            {t('opportunities.edit')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 text-sm leading-relaxed text-nexo-muted">
            {t('opportunities.editDescription')}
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

      <form
        className="grid gap-4"
        noValidate
        onSubmit={submit}
        aria-label={t('opportunities.edit')}
        aria-busy={pending}
      >
        {(['title', 'url', 'company'] as const).map((field) => (
          <div key={field} className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1">
                <label htmlFor={`edit-opportunity-${field}`} className="text-sm font-medium">
                  {t(`opportunities.${field}`)}
                </label>
                {field === 'title' && <span aria-hidden="true" className="text-nexo-action">*</span>}
              </div>
              {field !== 'title' && <span className="text-xs text-nexo-muted">{t('opportunities.optional')}</span>}
            </div>
            <input
              id={`edit-opportunity-${field}`}
              name={`edit-opportunity-${field}`}
              type={field === 'url' ? 'url' : 'text'}
              required={field === 'title'}
              autoComplete="off"
              value={values[field]}
              placeholder={t(`opportunities.${field}Placeholder`)}
              onChange={(event) => update(field, event.target.value)}
              disabled={pending}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? `edit-opportunity-${field}-error` : undefined}
              className={`h-11 w-full rounded-lg border bg-nexo-surface px-3.5 text-sm text-nexo-text transition-colors duration-150 placeholder:text-nexo-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none ${errors[field] ? 'border-nexo-error' : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'}`}
            />
            {errors[field] && (
              <p id={`edit-opportunity-${field}-error`} role="alert" className="text-xs text-nexo-error">
                {t(`opportunities.errors.${errors[field]}`)}
              </p>
            )}
          </div>
        ))}

        {errors.form && <p role="alert" className="text-sm text-nexo-error">{t(`opportunities.errors.${errors.form}`)}</p>}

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
            {t(pending ? 'opportunities.saving' : 'opportunities.saveChanges')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
