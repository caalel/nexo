import { useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { AuthField } from '../../components/auth-field'
import { LanguageSelector } from '../../components/language-selector'
import { Wordmark } from '../../components/wordmark'

type Field = 'email' | 'password'
type ErrorKey = 'emailRequired' | 'emailInvalid' | 'passwordRequired'
type Errors = Partial<Record<Field, ErrorKey>>

export function Login() {
  const { t } = useTranslation()
  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<Errors>({})

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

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
            className="max-w-sm font-display text-3xl leading-[1.18] font-bold tracking-[-0.037em] sm:text-[34px]"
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
          />
          <AuthField
            id="password"
            label={t('login.password')}
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={(value) => update('password', value)}
            error={errorMessage('password')}
          />

          <button
            type="submit"
            className="mt-2 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent bg-nexo-accent text-sm font-semibold text-nexo-bg transition-[background-color,transform,box-shadow,opacity] duration-150 enabled:hover:bg-nexo-accent-hover enabled:hover:shadow-nexo-button enabled:active:translate-y-px enabled:active:bg-nexo-accent-active focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-nexo-text/30 motion-reduce:transition-none"
          >
            {t('login.submit')}
          </button>
        </form>

        <p className="mt-7 text-left text-sm leading-relaxed text-nexo-muted">
          {t('login.footer')}{' '}
          <Link
            to="/signup"
            className="font-semibold text-nexo-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
          >
            {t('login.signup')}
          </Link>
        </p>
      </section>
    </main>
  )
}
