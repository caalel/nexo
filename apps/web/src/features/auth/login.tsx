import { useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { authClient } from '../../lib/auth-client'
import { AuthField } from '../../components/auth-field'
import { LanguageSelector } from '../../components/language-selector'
import { Wordmark } from '../../components/wordmark'

type Field = 'email' | 'password'
type ErrorKey =
  | 'emailRequired'
  | 'emailInvalid'
  | 'passwordRequired'
  | 'invalidCredentials'
  | 'rateLimited'
  | 'failed'
  | 'network'
type Errors = Partial<Record<Field | 'form', ErrorKey>>

function authError(code: string | undefined, status: number): ErrorKey {
  if (status === 429) {
    return 'rateLimited'
  }

  // Map public error codes instead of exposing raw server messages.
  return code === 'INVALID_EMAIL_OR_PASSWORD' ? 'invalidCredentials' : 'failed'
}

export function Login() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)

  // Block duplicate submissions before React commits the pending state.
  const submitting = useRef(false)

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting.current) {
      return
    }

    const nextErrors: Errors = {}

    if (!values.email.trim()) {
      nextErrors.email = 'emailRequired'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      nextErrors.email = 'emailInvalid'
    }

    if (!values.password) {
      nextErrors.password = 'passwordRequired'
    }

    setErrors(nextErrors)

    const invalid = (Object.keys(nextErrors) as Field[])[0]
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(invalid)
      if (input instanceof HTMLInputElement) {
        input.focus()
      }
      return
    }

    submitting.current = true
    setPending(true)

    try {
      const { data, error } = await authClient.signIn.email({
        email: values.email.trim(),
        password: values.password,
      })

      if (error) {
        setErrors({ form: authError(error.code, error.status) })
      } else if (data) {
        navigate('/dashboard', { replace: true })
      } else {
        setErrors({ form: 'failed' })
      }
    } catch {
      setErrors({ form: 'network' })
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  const errorMessage = (field: Field) =>
    errors[field] ? t(`login.errors.${errors[field]}`) : undefined

  return (
    <main className="relative grid min-h-svh items-start justify-items-center overflow-x-hidden bg-nexo-bg px-5 py-12 font-sans text-nexo-text sm:place-items-center sm:px-7">
      <LanguageSelector />

      <section
        className="w-full max-w-sm animate-enter motion-reduce:animate-none"
        aria-labelledby="login-title"
      >
        <div className="mb-8 sm:mb-10">
          <Wordmark />
        </div>

        <header className="mb-6 sm:mb-8">
          <h1
            id="login-title"
            className="max-w-sm font-display text-3xl leading-[1.18] font-normal tracking-normal sm:text-[34px]"
          >
            {t('login.title')}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-nexo-muted">
            {t('login.subtitle')}
          </p>
        </header>

        <form
          className="grid gap-4"
          onSubmit={submit}
          noValidate
          aria-busy={pending}
          aria-label={t('login.title')}
        >
          <AuthField
            id="email"
            label={t('login.email')}
            type="email"
            placeholder={t('login.emailPlaceholder')}
            autoComplete="email"
            value={values.email}
            onChange={(value) => update('email', value)}
            error={errorMessage('email')}
            disabled={pending}
          />
          <AuthField
            id="password"
            label={t('login.password')}
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={(value) => update('password', value)}
            error={errorMessage('password')}
            disabled={pending}
          />

          {errors.form && (
            <p
              role="alert"
              className="-mt-1 border-l-2 border-nexo-error py-px pl-3 text-xs leading-normal text-nexo-muted"
            >
              {t(`login.errors.${errors.form}`)}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="mt-2 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent bg-nexo-action text-sm font-semibold text-nexo-on-action transition-[background-color,transform,box-shadow,opacity] duration-150 enabled:hover:bg-nexo-action-hover enabled:active:translate-y-px enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {pending && (
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-none"
              />
            )}
            {t(pending ? 'login.pending' : 'login.submit')}
          </button>
        </form>

        <p className="mt-7 text-left text-sm leading-relaxed text-nexo-muted">
          {t('login.footer')}{' '}
          <Link
            to="/signup"
            className="font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('login.signup')}
          </Link>
        </p>
      </section>
    </main>
  )
}
