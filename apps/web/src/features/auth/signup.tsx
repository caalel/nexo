import { useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { authClient } from '../../lib/auth-client'
import { AuthField } from '../../components/auth-field'
import { LanguageSelector } from '../../components/language-selector'
import { Wordmark } from '../../components/wordmark'

type Field = 'name' | 'email' | 'password' | 'confirmPassword'
type Values = Record<Field, string>
type ErrorKey =
  | 'nameRequired'
  | 'emailRequired'
  | 'emailInvalid'
  | 'passwordRequired'
  | 'passwordShort'
  | 'passwordLong'
  | 'confirmationRequired'
  | 'passwordsMismatch'
  | 'emailInUse'
  | 'rateLimited'
  | 'failed'
  | 'network'
type Errors = Partial<Record<Field | 'form', ErrorKey>>

const initialValues: Values = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
}

function validate(values: Values): Errors {
  const errors: Errors = {}

  if (!values.name.trim()) {
    errors.name = 'nameRequired'
  }

  if (!values.email.trim()) {
    errors.email = 'emailRequired'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'emailInvalid'
  }

  if (!values.password) {
    errors.password = 'passwordRequired'
  } else if (values.password.length < 8) {
    errors.password = 'passwordShort'
  } else if (values.password.length > 128) {
    errors.password = 'passwordLong'
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'confirmationRequired'
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'passwordsMismatch'
  }

  return errors
}

function authError(code: string | undefined, status: number): ErrorKey {
  if (status === 429) {
    return 'rateLimited'
  }

  // Raw server messages may expose internal details; map only known public error codes.
  switch (code) {
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'emailInUse'
    case 'INVALID_EMAIL':
      return 'emailInvalid'
    case 'PASSWORD_TOO_SHORT':
      return 'passwordShort'
    case 'PASSWORD_TOO_LONG':
      return 'passwordLong'
    default:
      return 'failed'
  }
}

export function SignUp() {
  const { t } = useTranslation()
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)
  const [created, setCreated] = useState(false)

  // The ref blocks duplicate submissions before React commits the pending state.
  const submitting = useRef(false)

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || created) {
      return
    }

    const nextErrors = validate(values)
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
      const { data, error } = await authClient.signUp.email({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      })

      if (error) {
        setErrors({ form: authError(error.code, error.status) })
      } else if (data) {
        setCreated(true)
        setValues((current) => ({ ...current, password: '', confirmPassword: '' }))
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
    errors[field] ? t(`signup.errors.${errors[field]}`) : undefined

  return (
    <main
      className="relative grid min-h-svh items-start justify-items-center overflow-x-hidden bg-nexo-bg px-5 py-12 font-sans text-nexo-text sm:place-items-center sm:px-7"
    >
      <LanguageSelector />

      <section
        className="w-full max-w-sm animate-enter motion-reduce:animate-none"
        aria-labelledby="signup-title"
      >
        <div className="mb-8 sm:mb-10">
          <Wordmark />
        </div>

        <header className="mb-6 sm:mb-8">
          <h1
            id="signup-title"
            className="max-w-sm font-display text-3xl leading-[1.18] font-normal tracking-normal sm:text-[34px]"
          >
            {t('signup.title')}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-nexo-muted">
            {t('signup.subtitle')}
          </p>
        </header>

        <form
          className="grid gap-4"
          onSubmit={submit}
          noValidate
          aria-busy={pending}
          aria-label={t('signup.title')}
        >
          <AuthField
            id="name"
            label={t('signup.name')}
            placeholder={t('signup.namePlaceholder')}
            autoComplete="name"
            value={values.name}
            onChange={(value) => update('name', value)}
            error={errorMessage('name')}
            disabled={pending || created}
          />
          <AuthField
            id="email"
            label={t('signup.email')}
            type="email"
            placeholder={t('signup.emailPlaceholder')}
            autoComplete="email"
            value={values.email}
            onChange={(value) => update('email', value)}
            error={errorMessage('email')}
            disabled={pending || created}
          />
          <AuthField
            id="password"
            label={t('signup.password')}
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(value) => update('password', value)}
            error={errorMessage('password')}
            disabled={pending || created}
          />
          <AuthField
            id="confirmPassword"
            label={t('signup.confirmPassword')}
            type="password"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={(value) => update('confirmPassword', value)}
            error={errorMessage('confirmPassword')}
            disabled={pending || created}
          />

          {errors.form && (
            <p
              role="alert"
              className="-mt-1 border-l-2 border-nexo-error py-px pl-3 text-xs leading-normal text-nexo-muted"
            >
              {t(`signup.errors.${errors.form}`)}
            </p>
          )}
          {created && (
            <p role="status" className="text-sm text-nexo-text">
              {t('signup.success')}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || created}
            className="mt-2 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent bg-nexo-action text-sm font-semibold text-nexo-on-action transition-[background-color,transform,box-shadow,opacity] duration-150 enabled:hover:bg-nexo-action-hover enabled:active:translate-y-px enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted motion-reduce:transition-none"
          >
            {pending && (
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-none"
              />
            )}
            {t(pending ? 'signup.pending' : created ? 'signup.created' : 'signup.submit')}
          </button>
        </form>

        <p className="mt-7 text-left text-sm leading-relaxed text-nexo-muted">
          {t('signup.footer')}{' '}
          <Link
            to="/login"
            className="font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('signup.login')}
          </Link>
        </p>
      </section>
    </main>
  )
}
