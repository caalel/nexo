import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { listOpportunities, type Opportunity } from '../opportunities/opportunities-api'
import { ApplicationMutationError, createApplication } from './applications-api'
import { ResumeSelector, type ResumeSelectorHandle } from '../resumes/resume-selector'
import { ApplicationFields } from './application-fields'
import { currentCalendarDate, validateApplication, type ApplicationFieldErrors } from './application-validation'

type Field = 'title' | 'url' | 'company' | 'appliedAt' | 'timeZone'

type Errors = ApplicationFieldErrors & { form?: 'createFailed' }

interface CreateApplicationDialogProps {
  open: boolean
  allowOpportunitySelection?: boolean
  opportunity?: {
    title: string
    company: string | null
    url: string | null
  }
  onClose: () => void
  onCreated: (opportunity?: Opportunity) => void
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

export function CreateApplicationDialog({ open, opportunity, allowOpportunitySelection = false, onClose, onCreated }: CreateApplicationDialogProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const opportunityId = useId()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [opportunitiesStatus, setOpportunitiesStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [opportunitiesAttempt, setOpportunitiesAttempt] = useState(0)
  const [form, setForm] = useState(() => ({
    values: {
      ...defaultValues(),
      ...(opportunity && { title: opportunity.title, company: opportunity.company ?? '', url: opportunity.url ?? '' }),
    },
    selectedOpportunity: null as Opportunity | null,
  }))
  const { values, selectedOpportunity } = form
  const showOpportunitySelection = allowOpportunitySelection && !opportunity
  const selectableOpportunities = opportunitiesStatus === 'ready'
    ? opportunities
    : selectedOpportunity ? [selectedOpportunity] : []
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
  const request = useRef<AbortController | null>(null)
  const resumeBusy = useRef(false)
  const [resumeEditing, setResumeEditing] = useState(false)
  const [resumeId, setResumeId] = useState<string | null>(null)
  const resumeSelector = useRef<ResumeSelectorHandle>(null)

  useEffect(() => {
    const modal = dialog.current
    if (!open || !modal) {
      return
    }

    modal.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      request.current?.abort()
      modal.close()
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (!open || !showOpportunitySelection) {
      return
    }

    const controller = new AbortController()
    void listOpportunities(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        const available = data.filter((item) => item.archivedAt === null)
        setOpportunities(available)
        setForm((current) => {
          if (current.selectedOpportunity && !available.some((item) => item.id === current.selectedOpportunity?.id)) {
            return {
              ...current,
              selectedOpportunity: null,
            }
          }

          return current
        })
        setOpportunitiesStatus('ready')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setOpportunitiesStatus('error')
      }
    })

    return () => controller.abort()
  }, [open, showOpportunitySelection, opportunitiesAttempt])

  function close() {
    setOpportunitiesStatus('loading')
    onClose()
  }

  function selectOpportunity(id: string) {
    const selected = opportunities.find((item) => item.id === id) ?? null
    setForm((current) => ({
      selectedOpportunity: selected,
      values: {
        ...current.values,
        title: selected?.title ?? '',
        company: selected?.company ?? '',
        url: selected?.url ?? '',
      },
    }))
    setErrors((current) => ({ ...current, title: undefined, company: undefined, url: undefined, form: undefined }))
  }

  function update(field: Field, value: string) {
    setForm((current) => ({ ...current, values: { ...current.values, [field]: value } }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || resumeBusy.current) {
      return
    }

    const { input, errors: nextErrors } = validateApplication(values, timeZones)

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

    const controller = new AbortController()
    request.current = controller
    try {
      await createApplication({ ...input, ...(resumeId ? { resumeId } : {}) }, controller.signal)
      if (controller.signal.aborted) {
        return
      }
      setResumeId(null)
      setForm({ values: defaultValues(), selectedOpportunity: null })
      setOpportunitiesStatus('loading')
      onCreated(selectedOpportunity ?? undefined)
    } catch (failure) {
      if (controller.signal.aborted) { return }
      setErrors({ form: 'createFailed' })
      if (failure instanceof ApplicationMutationError && resumeId) {
        await resumeSelector.current?.reload()
      }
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
        if (submitting.current || resumeBusy.current) {
          event.preventDefault()
        } else {
          close()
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
          onClick={close}
          disabled={pending || resumeEditing}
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
        {showOpportunitySelection && (
          <>
            <div className="grid min-w-0 gap-2">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={opportunityId} className="text-sm font-medium">{t('applications.opportunity')}</label>
                <span className="text-xs text-nexo-muted">{t('applications.optional')}</span>
              </div>
              <select
                id={opportunityId}
                value={selectedOpportunity?.id ?? ''}
                onChange={(event) => selectOpportunity(event.target.value)}
                disabled={pending || selectableOpportunities.length === 0}
                aria-describedby={`${opportunityId}-help ${opportunityId}-status`}
                aria-busy={opportunitiesStatus === 'loading'}
                className="h-11 w-full min-w-0 rounded-lg border border-nexo-border-control bg-nexo-surface px-3.5 text-sm text-nexo-text enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
              >
                <option value="">{t('applications.noOpportunity')}</option>
                {selectableOpportunities.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.company ? `${item.title} · ${item.company}` : item.title}
                  </option>
                ))}
              </select>
              <p id={`${opportunityId}-help`} className="text-xs leading-relaxed text-nexo-muted">
                {t('applications.opportunityHelp')}
              </p>
              <div id={`${opportunityId}-status`}>
                {opportunitiesStatus === 'loading' && <p role="status" className="text-xs text-nexo-muted">{t('applications.opportunitiesLoading')}</p>}
                {opportunitiesStatus === 'ready' && opportunities.length === 0 && <p role="status" className="text-xs text-nexo-muted">{t('applications.opportunitiesEmpty')}</p>}
                {opportunitiesStatus === 'error' && (
                  <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-nexo-error">
                    <p>{t('applications.opportunitiesFailed')}</p>
                    <button
                      type="button"
                      disabled={pending || resumeEditing}
                      onClick={() => {
                        setOpportunitiesStatus('loading')
                        setOpportunitiesAttempt((current) => current + 1)
                      }}
                      className="cursor-pointer rounded-sm font-medium text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
                    >
                      {t('applications.retry')}
                    </button>
                  </div>
                )}
              </div>
            </div>
            <hr className="border-nexo-border/30" />
          </>
        )}
        <ApplicationFields prefix="application" values={values} errors={errors} pending={pending} onChange={update} />
        <div className="grid gap-2">
          <div className="flex items-center gap-1">
            <label htmlFor="application-timeZone" className="text-sm font-medium">{t('applications.timeZone')}</label>
            <span aria-hidden="true" className="text-nexo-action">*</span>
          </div>
          <select
            id="application-timeZone"
            name="application-timeZone"
            required
            value={values.timeZone}
            onChange={(event) => update('timeZone', event.target.value)}
            disabled={pending || resumeEditing}
            aria-invalid={Boolean(errors.timeZone)}
            aria-describedby={errors.timeZone ? 'application-timeZone-help application-timeZone-error' : 'application-timeZone-help'}
            className={`h-11 w-full min-w-0 rounded-lg border bg-nexo-surface px-3.5 text-sm text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:bg-nexo-surface-muted disabled:text-nexo-muted ${errors.timeZone ? 'border-nexo-error' : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'}`}
          >
            <option value="" disabled>{t('applications.timeZoneSelect')}</option>
            {timeZones.map((zone) => (
              <option key={zone} value={zone}>{zone}</option>
            ))}
          </select>
          <p id="application-timeZone-help" className="text-xs leading-relaxed text-nexo-muted">{t('applications.timeZoneHelp')}</p>
          {errors.timeZone && (
            <p id="application-timeZone-error" role="alert" className="text-xs text-nexo-error">{t(`applications.errors.${errors.timeZone}`)}</p>
          )}
        </div>

        {open && <ResumeSelector
          ref={resumeSelector}
          value={resumeId}
          onChange={setResumeId}
          disabled={pending}
          optional
          onBusyChange={(busy) => {
            resumeBusy.current = busy
            setResumeEditing(busy)
          }}
        />}

        {errors.form && <p role="alert" className="text-sm text-nexo-error">{t(`applications.errors.${errors.form}`)}</p>}

        {!resumeEditing && (
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={close}
              disabled={pending || resumeEditing}
              className="min-h-11 min-w-0 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-center text-sm font-medium text-nexo-text transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
            >
              {t('applications.cancel')}
            </button>
            <button
              type="submit"
              disabled={pending || resumeEditing}
              className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-center text-sm font-semibold wrap-anywhere text-nexo-on-action transition-colors duration-150 enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
            >
              {t(pending ? 'applications.saving' : 'applications.save')}
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}
