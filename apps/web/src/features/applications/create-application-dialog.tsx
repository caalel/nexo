import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { createApplication, type Application } from './applications-api'

type Field = 'title' | 'url' | 'company' | 'appliedAt' | 'timeZone'

type ErrorKey = 'titleRequired' | 'titleLong' | 'companyLong' | 'urlInvalid' | 'urlLong' | 'appliedAtInvalid' | 'timeZoneInvalid' | 'createFailed'

type Errors = Partial<Record<Field | 'form', ErrorKey>>

interface CreateApplicationDialogProps {
  open: boolean
  opportunity?: {
    title: string
    company: string | null
    url: string | null
  }
  onClose: () => void
  onCreated: (application: Application) => void
}

function currentCalendarDate(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((part) => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

function defaultValues() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  return {
    title: '',
    url: '',
    company: '',
    appliedAt: currentCalendarDate(timeZone),
    timeZone,
  }
}

export function CreateApplicationDialog({ open, opportunity, onClose, onCreated }: CreateApplicationDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [values, setValues] = useState(() => ({
    ...defaultValues(),
    ...(opportunity && { title: opportunity.title, company: opportunity.company ?? '', url: opportunity.url ?? '' }),
  }))
  const [timeZones] = useState(() => {
    const available = Intl.supportedValuesOf('timeZone')
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    try {
      if (detected && !available.includes(detected) && !/^[+-]\d/.test(detected)) {
        new Intl.DateTimeFormat('en-US', { timeZone: detected })
        return [...available, detected].sort()
      }
    } catch {
      // Only valid detected zones may extend the predefined list.
    }
    return [...available].sort()
  })
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    const modal = dialog.current
    if (!open || !modal) {
      return
    }

    modal.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      modal.close()
      document.body.style.overflow = previousOverflow
    }
  }, [open])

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
    const { appliedAt, timeZone } = values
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

    let today: string | undefined
    try {
      if (!timeZones.includes(timeZone)) {
        throw new RangeError('Invalid IANA time zone')
      }

      today = currentCalendarDate(timeZone)
    } catch {
      nextErrors.timeZone = 'timeZoneInvalid'
    }

    // Compare calendar days in the supplied zone; appliedAt is never a local timestamp.
    const date = new Date(`${appliedAt}T00:00:00.000Z`)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(appliedAt)
      || appliedAt.startsWith('0000-')
      || Number.isNaN(date.getTime())
      || date.toISOString().slice(0, 10) !== appliedAt
      || (today !== undefined && appliedAt > today)
    ) {
      nextErrors.appliedAt = 'appliedAtInvalid'
    }

    setErrors(nextErrors)
    const invalid = (Object.keys(nextErrors) as Field[])[0]
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(`application-${invalid}`)
      if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) {
        input.focus()
      }
      return
    }

    // Guard repeated submit events before React commits the pending state.
    submitting.current = true
    setPending(true)

    try {
      const application = await createApplication({ title, url, company, appliedAt, timeZone })
      setValues(defaultValues())
      onCreated(application)
    } catch {
      setErrors({ form: 'createFailed' })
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
            {t('applications.new')}
          </h2>
          <p id={`${titleId}-description`} className="mt-1 text-sm leading-relaxed text-nexo-muted">
            {t('applications.createDescription')}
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
        aria-label={t('applications.new')}
        aria-busy={pending}
      >
        {(['title', 'url', 'company', 'appliedAt', 'timeZone'] as const).map((field) => {
          const optional = field === 'url' || field === 'company'

          return (
            <div key={field} className="grid gap-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  <label htmlFor={`application-${field}`} className="text-sm font-medium">
                    {t(`applications.${field}`)}
                  </label>
                  {!optional && <span aria-hidden="true" className="text-nexo-action">*</span>}
                </div>
                {optional && <span className="text-xs text-nexo-muted">{t('applications.optional')}</span>}
              </div>
              {field === 'timeZone' ? (
                <select
                  id="application-timeZone"
                  name="application-timeZone"
                  required
                  value={values.timeZone}
                  onChange={(event) => update('timeZone', event.target.value)}
                  disabled={pending}
                  aria-invalid={Boolean(errors.timeZone)}
                  aria-describedby={errors.timeZone ? 'application-timeZone-help application-timeZone-error' : 'application-timeZone-help'}
                  className={`h-11 w-full min-w-0 rounded-lg border bg-nexo-surface px-3.5 text-sm text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:bg-nexo-surface-muted disabled:text-nexo-muted ${errors.timeZone ? 'border-nexo-error' : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'}`}
                >
                  <option value="" disabled>{t('applications.timeZoneSelect')}</option>
                  {timeZones.map((zone) => (
                    <option key={zone} value={zone}>{zone}</option>
                  ))}
                </select>
              ) : <input
                id={`application-${field}`}
                name={`application-${field}`}
                type={field === 'appliedAt' ? 'date' : field === 'url' ? 'url' : 'text'}
                required={!optional}
                autoComplete="off"
                value={values[field]}
                placeholder={field === 'appliedAt' ? undefined : t(`applications.${field}Placeholder`)}
                onChange={(event) => update(field, event.target.value)}
                disabled={pending}
                aria-invalid={Boolean(errors[field])}
                aria-describedby={errors[field] ? `application-${field}-error` : undefined}
                className={`h-11 w-full min-w-0 rounded-lg border bg-nexo-surface px-3.5 text-sm text-nexo-text transition-colors duration-150 placeholder:text-nexo-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none ${errors[field] ? 'border-nexo-error' : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'}`}
              />}
              {field === 'timeZone' && (
                <p id="application-timeZone-help" className="text-xs leading-relaxed text-nexo-muted">
                  {t('applications.timeZoneHelp')}
                </p>
              )}
              {errors[field] && (
                <p id={`application-${field}-error`} role="alert" className="text-xs text-nexo-error">
                  {t(`applications.errors.${errors[field]}`)}
                </p>
              )}
            </div>
          )
        })}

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
            {t(pending ? 'applications.saving' : 'applications.save')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
