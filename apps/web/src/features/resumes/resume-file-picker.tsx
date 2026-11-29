import { useId, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { formatResumeSize } from './resume-format'

export function ResumeFilePicker({ file, pending, error, errorId, inputRef, onSelect }: {
  file: File | null
  pending: boolean
  error: boolean
  errorId: string
  inputRef: RefObject<HTMLInputElement | null>
  onSelect: (files: FileList | File[] | null) => void
}) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  return (
    <div
      role="group"
      aria-label={t('resumes.drop')}
      onDragOver={(event) => { event.preventDefault() }}
      onDrop={(event) => {
        event.preventDefault()
        if (!pending) {
          onSelect(event.dataTransfer.files)
        }
      }}
      className="min-w-0 rounded-xl border border-dashed border-nexo-border-control p-6 text-center"
    >
      {file ? (
        <div className="min-w-0">
          <p className="wrap-anywhere text-sm font-medium">{file.name}</p>
          <p className="mt-1 text-xs text-nexo-muted">{formatResumeSize(file.size, i18n.resolvedLanguage)}</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              onSelect(null)
              inputRef.current?.focus()
            }}
            className="mt-3 min-h-11 cursor-pointer rounded-lg px-3 text-sm text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
          >{t('resumes.remove')}</button>
        </div>
      ) : (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mx-auto mb-3 size-6 fill-none stroke-current text-nexo-muted"
          ><path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" /></svg>
          <p className="text-sm">{t('resumes.drop')}</p>
        </>
      )}
      <label className={`relative mt-1 inline-flex min-h-11 max-w-full items-center rounded-lg px-2 text-sm font-medium wrap-anywhere focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-nexo-focus ${pending ? 'cursor-not-allowed text-nexo-muted' : 'cursor-pointer text-nexo-action'}`}>
        {t('resumes.select')}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          disabled={pending}
          aria-invalid={Boolean(error)}
          aria-describedby={`${titleId}-hint${error ? ` ${errorId}` : ''}`}
          onChange={(event) => onSelect(event.currentTarget.files)}
          className="absolute inset-0 w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </label>
      <p id={`${titleId}-hint`} className="mt-2 text-xs text-nexo-muted">{t('resumes.hint')}</p>
    </div>
  )
}
