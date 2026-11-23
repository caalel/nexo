import { useState } from 'react'
import { useTranslation } from 'react-i18next'

interface AuthFieldProps {
  id: string
  label: string
  type?: 'text' | 'email' | 'password'
  value: string
  placeholder?: string
  autoComplete: string
  error?: string
  disabled?: boolean
  onChange: (value: string) => void
}

export function AuthField({
  id,
  label,
  type = 'text',
  value,
  placeholder,
  autoComplete,
  error,
  disabled,
  onChange,
}: AuthFieldProps) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const password = type === 'password'

  return (
    <div className="grid gap-2">
      <label className="min-h-5 text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={password && visible ? 'text' : type}
          value={value}
          placeholder={password ? '••••••••' : placeholder}
          autoComplete={autoComplete}
          required
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={`h-11 w-full rounded-lg border bg-nexo-surface px-3.5 text-sm leading-normal text-nexo-text caret-nexo-action placeholder:text-nexo-muted transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none ${password ? 'pr-12' : ''} ${
            error
              ? 'border-nexo-error'
              : 'border-nexo-border-control enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus'
          }`}
        />
        {password && (
          <button
            type="button"
            disabled={disabled}
            aria-label={t(visible ? 'common.hidePassword' : 'common.showPassword', {
              field: label.toLowerCase(),
            })}
            aria-controls={id}
            aria-pressed={visible}
            onClick={() => setVisible((current) => !current)}
            className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-nexo-muted transition-colors duration-150 enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            <svg
              className="w-5 fill-none stroke-current"
              viewBox="0 0 24 24"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {visible ? (
                <path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 4.2A10.8 10.8 0 0112 4c5.5 0 9 5.2 9 5.2a15.8 15.8 0 01-2.2 2.7M6.6 6.6C4.4 8 3 10.2 3 10.2s3.5 5.2 9 5.2c1.2 0 2.3-.2 3.2-.6" />
              ) : (
                <>
                  <path d="M3 12s3.5-5.2 9-5.2 9 5.2 9 5.2-3.5 5.2-9 5.2S3 12 3 12z" />
                  <circle cx="12" cy="12" r="2.4" />
                </>
              )}
            </svg>
          </button>
        )}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs leading-snug text-nexo-error"
        >
          {error}
        </p>
      )}
    </div>
  )
}
