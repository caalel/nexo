import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { createApplicationNote, updateApplicationNote } from './applications-api'

const APPLICATION_NOTE_MAX_LENGTH = 5000

export function ApplicationNoteForm({ id, note, unavailable, beginOperation, endOperation, onSaved, onCancel }: {
  id: string
  note?: { id: string; content: string }
  unavailable: boolean
  beginOperation: () => boolean
  endOperation: () => void
  onSaved: () => void
  onCancel?: () => void
}) {
  const { t, i18n } = useTranslation()
  const [content, setContent] = useState(note?.content ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<'required' | 'failed' | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const errorId = useId()
  const count = content.trim().length
  const overLimit = count > APPLICATION_NOTE_MAX_LENGTH
  const number = new Intl.NumberFormat(i18n.resolvedLanguage)

  useEffect(() => {
    if (note) {
      textarea.current?.focus()
    }
    return () => request.current?.abort()
  }, [note])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }
    if (!content.trim()) {
      setError('required')
      textarea.current?.focus()
      return
    }
    if (overLimit) {
      textarea.current?.focus()
      return
    }
    if (!note && !beginOperation()) {
      return
    }

    submitting.current = true
    setPending(true)
    setError(null)
    const controller = new AbortController()
    request.current = controller
    try {
      if (note) {
        await updateApplicationNote(id, note.id, content, controller.signal)
      } else {
        await createApplicationNote(id, content, controller.signal)
      }
      if (!controller.signal.aborted) {
        setContent('')
        onSaved()
      }
    } catch {
      if (!controller.signal.aborted) {
        setError('failed')
      }
    } finally {
      if (!controller.signal.aborted) {
        submitting.current = false
        setPending(false)
        if (!note) {
          endOperation()
        }
      }
    }
  }

  return (
    <form onSubmit={submit} aria-label={t(note ? 'applicationNotes.edit' : 'applicationNotes.add')} aria-busy={pending} className={`min-w-0 rounded-lg border bg-nexo-surface p-3 ${note ? 'border-nexo-border-control' : 'border-nexo-border'}`}>
      <textarea
        ref={textarea}
        aria-label={t(note ? 'applicationNotes.edit' : 'applicationNotes.content')}
        placeholder={t('applicationNotes.placeholder')}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        rows={3}
        disabled={pending || (!note && unavailable)}
        aria-invalid={overLimit || error === 'required'}
        aria-describedby={`${errorId}-count${overLimit || error ? ` ${errorId}` : ''}`}
        className="block min-h-11 w-full min-w-0 resize-y rounded-sm border-0 bg-transparent p-1 text-sm leading-relaxed wrap-anywhere text-nexo-text placeholder:text-nexo-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
      />
      {(overLimit || error) && <p id={errorId} role="alert" className="mt-2 text-sm text-nexo-error">{overLimit ? t('applicationNotes.tooLong', { limit: number.format(APPLICATION_NOTE_MAX_LENGTH) }) : error && t(`applicationNotes.${error}`)}</p>}
      {pending && <p role="status" className="mt-2 text-sm text-nexo-muted">{t('applicationNotes.saving')}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span id={`${errorId}-count`} className={`text-xs ${overLimit ? 'text-nexo-error' : 'text-nexo-muted'}`}>{number.format(count)} / {number.format(APPLICATION_NOTE_MAX_LENGTH)}</span>
        <div className="ml-auto flex flex-wrap justify-end gap-3">
        {note && <button type="button" disabled={pending} onClick={onCancel} className="min-h-11 cursor-pointer rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted">{t('applications.cancel')}</button>}
        <button type="submit" disabled={pending || overLimit || (!note && unavailable)} className="min-h-11 cursor-pointer rounded-lg bg-nexo-action px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action enabled:hover:bg-nexo-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted">{t(pending ? 'applicationNotes.saving' : note ? 'applicationNotes.save' : 'applicationNotes.add')}</button>
        </div>
      </div>
    </form>
  )
}
