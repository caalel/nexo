import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getApplicationTimeline, type Application, type ApplicationStatus, type ApplicationTimelineEvent, type ApplicationTimelineResponse } from './applications-api'
import { formatApplicationDate } from './application-date'
import { statusColors, statusPresentation } from './application-status'
import { UndoApplicationStatusDialog } from './undo-application-status-dialog'
import { ApplicationNoteForm } from './application-note-form'
import { ApplicationNoteMenu } from './application-note-menu'
import { DeleteApplicationNoteDialog } from './delete-application-note-dialog'

export function ApplicationHistory({ id, revision, currentStatus, unavailable, beginOperation, endOperation, onUndone, onNotesChanged }: {
  id: string
  revision: number
  currentStatus: ApplicationStatus
  unavailable: boolean
  beginOperation: () => boolean
  endOperation: () => void
  onUndone: (application: Application) => void
  onNotesChanged: (created: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const [attempt, setAttempt] = useState(0)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const focusHistory = useRef(false)
  const [activeNote, setActiveNote] = useState<{ action: 'edit' | 'delete'; note: Extract<ApplicationTimelineEvent, { type: 'NOTE_CREATED' }> } | null>(null)
  const [undoEvent, setUndoEvent] = useState<Extract<ApplicationTimelineEvent, { type: 'STATUS_CHANGED' }> | null>(null)
  const [result, setResult] = useState<{
    id: string
    revision: number
    attempt: number
    state: 'ready' | 'error'
    data?: ApplicationTimelineResponse
  } | null>(null)
  const current = result?.id === id && result.revision === revision && result.attempt === attempt ? result : null
  const state = current?.state ?? 'loading'
  const data = current?.data
  const latestChange = data?.events.filter((event) => event.type === 'STATUS_CHANGED').reduce((latest, event) => Math.max(latest, event.sequence), -1)

  function closeUndo() {
    setUndoEvent(null)
    endOperation()
  }

  function closeNote() {
    setActiveNote(null)
    endOperation()
  }

  function noteSaved(created: boolean) {
    focusHistory.current = !created
    if (!created) {
      closeNote()
    }
    onNotesChanged(created)
  }

  useEffect(() => {
    if (undoEvent || activeNote || unavailable) {
      return
    }

    if (focusHistory.current) {
      focusHistory.current = false
      returnFocus.current = null
      document.getElementById('application-history')?.focus()
    } else if (returnFocus.current) {
      const trigger = returnFocus.current
      returnFocus.current = null
      if (trigger.isConnected && !trigger.disabled) {
        trigger.focus()
      }
    }
  }, [undoEvent, activeNote, unavailable])

  useEffect(() => {
    const controller = new AbortController()
    void getApplicationTimeline(id, controller.signal).then((timeline) => {
      if (!controller.signal.aborted) {
        setResult({ id, revision, attempt, state: 'ready', data: timeline })
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setResult({ id, revision, attempt, state: 'error' })
      }
    })
    return () => controller.abort()
  }, [id, revision, attempt])

  return (
    <div className="mt-4 min-w-0">
      <div className="mb-6">
        <ApplicationNoteForm id={id} unavailable={unavailable} beginOperation={beginOperation} endOperation={endOperation} onSaved={() => noteSaved(true)} />
      </div>
      {state === 'loading' && <p role="status" className="text-sm text-nexo-muted">{t('applicationDetails.historyLoading')}</p>}
      {state === 'error' && (
        <div role="alert">
          <p className="text-sm text-nexo-error">{t('applicationDetails.historyFailed')}</p>
          <button
            type="button"
            onClick={() => setAttempt((current) => current + 1)}
            className="mt-2 min-h-11 cursor-pointer rounded-sm text-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('applications.retry')}
          </button>
        </div>
      )}
      {state === 'ready' && data && (data.events.length === 0
        ? <p className="text-sm text-nexo-muted">{t('applicationDetails.historyEmpty')}</p>
        : (
          <ol aria-label={t('applicationDetails.history')} className="min-w-0">
            {/* Sequence is the API's shared temporal order, including events with equal timestamps. */}
            {[...data.events].sort((left, right) => right.sequence - left.sequence).map((event, index, events) => (
              <li key={event.sequence} className="relative min-w-0 pb-7 pl-10 last:pb-0">
                {index < events.length - 1 && <span aria-hidden="true" className="absolute top-6 bottom-0 left-3 border-l border-nexo-border" />}
                <span aria-hidden="true" className="absolute top-0 left-0 grid size-6 place-items-center rounded-full border border-nexo-border bg-nexo-sidebar text-xs text-nexo-muted">
                  <svg className="size-4 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                    <path d={event.type === 'APPLICATION_APPLIED' ? 'm5 12 4 4L19 6' : event.type === 'STATUS_CHANGED' ? 'M4 12h16m-6-6 6 6-6 6' : 'M4 4h16v12h-8l-5 4v-4H4z'} />
                  </svg>
                </span>
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-sm font-semibold wrap-anywhere">
                    {t(`applicationDetails.${event.type === 'APPLICATION_APPLIED' ? 'appliedEvent' : event.type === 'STATUS_CHANGED' ? 'statusEvent' : 'noteEvent'}`)}
                  </h3>
                  <div className="flex min-w-0 items-center gap-1">
                  <time dateTime={event.type === 'APPLICATION_APPLIED' ? event.appliedAt : event.createdAt} className="font-mono text-xs wrap-anywhere text-nexo-muted">
                    {event.type === 'APPLICATION_APPLIED'
                      ? formatApplicationDate(event.appliedAt, i18n.resolvedLanguage)
                      : new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short', timeStyle: 'short', timeZone: data.timeZone }).format(new Date(event.createdAt))}
                  </time>
                  {event.type === 'NOTE_CREATED' && <span hidden={activeNote?.action === 'edit' && activeNote.note.id === event.id}><ApplicationNoteMenu unavailable={unavailable} onSelect={(action, trigger) => {
                    if (beginOperation()) {
                      returnFocus.current = trigger
                      setActiveNote({ action, note: event })
                    }
                  }} /></span>}
                  </div>
                </div>
                {event.type === 'APPLICATION_APPLIED' && (
                  // Creation always starts at AWAITING_RESPONSE; never use the current status here.
                  <p className="mt-1 text-xs wrap-anywhere text-nexo-muted">
                    {t('applicationDetails.initialStatus', { status: t('applications.statuses.AWAITING_RESPONSE') })}
                  </p>
                )}
                {event.type === 'STATUS_CHANGED' && (
                  <div className="mt-2">
                  <p className="sr-only">{t('applicationDetails.statusTransition', {
                    from: t(`applications.statuses.${event.fromStatus}`),
                    to: t(`applications.statuses.${event.toStatus}`),
                  })}</p>
                  <div aria-hidden="true" className="flex min-w-0 flex-wrap items-center gap-2">
                    {[event.fromStatus, event.toStatus].map((status, position) => {
                      const colors = statusColors[statusPresentation[status].tone]
                      return <span key={position} className="contents">
                        {position === 1 && <span className="text-nexo-muted">→</span>}
                        <span className={`max-w-full rounded-md border border-nexo-border px-3 py-1 text-xs wrap-anywhere ${colors.background} ${colors.text}`}>{t(`applications.statuses.${status}`)}</span>
                      </span>
                    })}
                  </div>
                  {event.sequence === latestChange && (
                    <button
                      type="button"
                      disabled={unavailable}
                      aria-haspopup="dialog"
                      onClick={(clickEvent) => {
                        const trigger = clickEvent.currentTarget
                        if (beginOperation()) {
                          returnFocus.current = trigger
                          setUndoEvent(event)
                        }
                      }}
                      className="mt-2 inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-sm text-left text-sm font-medium wrap-anywhere text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
                    >
                      <svg className="size-4 shrink-0 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 4-6 6 6 6M3 10h10a8 8 0 0 1 8 8" /></svg>
                      {t('applicationDetails.undo')}
                    </button>
                  )}
                  </div>
                )}
                {event.type === 'NOTE_CREATED' && (activeNote?.action === 'edit' && activeNote.note.id === event.id
                  ? <div className="mt-2"><ApplicationNoteForm id={id} note={activeNote.note} unavailable={unavailable} beginOperation={beginOperation} endOperation={endOperation} onCancel={closeNote} onSaved={() => noteSaved(false)} /></div>
                  : <p className="mt-2 rounded-lg border border-nexo-border bg-nexo-surface p-3 whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere">{event.content}</p>)}
              </li>
            ))}
          </ol>
        ))}
      {undoEvent && (
        <UndoApplicationStatusDialog
          id={id}
          currentStatus={currentStatus}
          restoredStatus={undoEvent.fromStatus}
          onClose={closeUndo}
          onUndone={(updated) => {
            focusHistory.current = true
            closeUndo()
            onUndone(updated)
          }}
        />
      )}
      {activeNote?.action === 'delete' && <DeleteApplicationNoteDialog id={id} noteId={activeNote.note.id} onClose={closeNote} onDeleted={() => noteSaved(false)} />}
    </div>
  )
}
