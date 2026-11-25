import { useTranslation } from 'react-i18next'
import type { ApplicationField, ApplicationFieldErrors } from './application-validation'

interface ApplicationFieldsProps {
  prefix: string
  values: Record<ApplicationField, string>
  errors: ApplicationFieldErrors
  pending: boolean
  onChange: (field: ApplicationField, value: string) => void
}

export function ApplicationFields({ prefix, values, errors, pending, onChange }: ApplicationFieldsProps) {
  const { t } = useTranslation()

  return (['title', 'company', 'url', 'appliedAt'] as const).map((field) => {
    const optional = field === 'url' || field === 'company'
    const id = `${prefix}-${field}`

    return (
      <div key={field} className="grid gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <label htmlFor={id} className="text-sm font-medium">{t(`applications.${field}`)}</label>
            {!optional && <span aria-hidden="true" className="text-nexo-action">*</span>}
          </div>
          {optional && <span className="text-xs text-nexo-muted">{t('applications.optional')}</span>}
        </div>
        <input
          id={id}
          name={id}
          type={field === 'appliedAt' ? 'date' : field === 'url' ? 'url' : 'text'}
          required={!optional}
          autoComplete="off"
          value={values[field]}
          placeholder={field === 'appliedAt' ? undefined : t(`applications.${field}Placeholder`)}
          onChange={(event) => onChange(field, event.target.value)}
          disabled={pending}
          aria-invalid={Boolean(errors[field])}
          aria-describedby={errors[field] ? `${id}-error` : undefined}
          className={`h-11 w-full min-w-0 rounded-lg border bg-nexo-surface px-3.5 text-sm text-nexo-text transition-colors duration-150 placeholder:text-nexo-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none ${errors[field] ? 'border-nexo-error' : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'}`}
        />
        {errors[field] && (
          <p id={`${id}-error`} role="alert" className="text-xs text-nexo-error">{t(`applications.errors.${errors[field]}`)}</p>
        )}
      </div>
    )
  })
}
