import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { authClient } from '../../lib/auth-client'
import { getApplication, type Application } from './applications-api'
import { ApplicationStatusIndicator } from './application-status-indicator'
import { ApplicationJobLink } from './application-job-link'
import { formatApplicationDate } from './application-date'
import { ApplicationDetailsActions } from './application-details-actions'
import { ApplicationHistory } from './application-history'
import { ApplicationResume } from './application-resume'

export function ApplicationDetails() {
  const { id } = useParams<{ id: string }>()
  const { data: session } = authClient.useSession()

  if (!id) {
    return <Navigate to="/applications" replace />
  }

  // Remount to clear private data immediately when the account or record changes.
  return <ApplicationDetailsContent key={`${session?.user.id}:${session?.session?.id ?? ''}:${id}`} id={id} />
}

function ApplicationDetailsContent({ id }: { id: string }) {
  const { t, i18n } = useTranslation()
  const [application, setApplication] = useState<Application | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'not-found'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [historyRevision, setHistoryRevision] = useState(0)
  const operationRef = useRef(false)
  const noteRefresh = useRef<AbortController | null>(null)
  const [noteRefreshFailed, setNoteRefreshFailed] = useState(false)
  const [operationPending, setOperationPending] = useState(false)

  function beginOperation() {
    if (operationRef.current) {
      return false
    }
    noteRefresh.current?.abort()
    operationRef.current = true
    setOperationPending(true)
    return true
  }

  function endOperation() {
    operationRef.current = false
    setOperationPending(false)
    if (noteRefresh.current?.signal.aborted) {
      refreshApplicationDetails()
    }
  }

  function updateApplication(updated: Application) {
    noteRefresh.current?.abort()
    noteRefresh.current = null
    setNoteRefreshFailed(false)
    setApplication(updated)
    setHistoryRevision((current) => current + 1)
  }

  function refreshAfterNote(created: boolean) {
    setHistoryRevision((current) => current + 1)
    if (!created) {
      return
    }
    refreshApplicationDetails()
  }

  function refreshApplicationDetails() {
    noteRefresh.current?.abort()
    const controller = new AbortController()
    noteRefresh.current = controller
    setNoteRefreshFailed(false)
    void getApplication(id, controller.signal).then((updated) => {
      if (!controller.signal.aborted) {
        noteRefresh.current = null
        if (updated) {
          setApplication(updated)
        } else {
          setNoteRefreshFailed(true)
        }
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        noteRefresh.current = null
        setNoteRefreshFailed(true)
      }
    })
  }

  useEffect(() => () => noteRefresh.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()

    void getApplication(id, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setApplication(data)
        setStatus(data ? 'ready' : 'not-found')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setStatus('error')
      }
    })

    return () => controller.abort()
  }, [id, attempt])

  return (
    <>
      <Link
        to="/applications"
        className="mb-6 inline-flex min-h-6 max-w-full items-center gap-2 rounded-sm text-sm wrap-anywhere text-nexo-muted hover:text-nexo-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
      >
        <svg
          className="size-4 shrink-0 fill-none stroke-current"
          viewBox="0 0 24 24"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m12 5-7 7 7 7M5 12h14" />
        </svg>
        {t('applicationDetails.back')}
      </Link>

      {status === 'loading' && <p role="status" className="text-sm text-nexo-muted">{t('common.loading')}</p>}
      {status === 'error' && (
        <div role="alert" className="rounded-xl border border-nexo-border bg-nexo-surface p-5">
          <p className="text-sm wrap-anywhere text-nexo-error">{t('applicationDetails.loadFailed')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setAttempt((current) => current + 1)
            }}
            className="mt-3 min-h-6 cursor-pointer rounded-sm text-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            {t('applications.retry')}
          </button>
        </div>
      )}
      {status === 'not-found' && (
        <h1 className="font-display text-2xl font-normal wrap-anywhere sm:text-3xl">{t('applicationDetails.notFound')}</h1>
      )}

      {status === 'ready' && application && (
        <>
          <header className="flex min-w-0 flex-col justify-between gap-4 border-b border-nexo-border pb-6 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-normal wrap-anywhere sm:text-3xl">{application.title}</h1>
              {application.company && <p className="mt-2 text-sm wrap-anywhere text-nexo-muted">{application.company}</p>}
            </div>
            <ApplicationDetailsActions application={application} onEdited={updateApplication} unavailable={operationPending} beginOperation={beginOperation} endOperation={endOperation} />
          </header>

          <section aria-labelledby="application-current-status" className="border-b border-nexo-border py-6">
            <h2 id="application-current-status" className="mb-2 text-xs font-medium text-nexo-muted">{t('applicationDetails.currentStatus')}</h2>
            <ApplicationStatusIndicator application={application} onChanged={updateApplication} unavailable={operationPending} beginOperation={beginOperation} endOperation={endOperation} />
          </section>

          <div className="grid min-w-0 grid-cols-1 pt-6 lg:grid-cols-3">
            <section aria-labelledby="application-information" className="min-w-0 border-b border-nexo-border pb-6 lg:order-2 lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
              <h2 id="application-information" className="mb-4 font-display text-xl font-normal sm:text-2xl">{t('applicationDetails.information')}</h2>
              <dl className="min-w-0 divide-y divide-nexo-border text-sm">
                <div className="pb-4">
                  <dt className="text-xs text-nexo-muted">{t('applications.appliedAt')}</dt>
                  <dd className="mt-2 wrap-anywhere">
                    <time className="font-mono text-xs" dateTime={application.appliedAt}>{formatApplicationDate(application.appliedAt, i18n.resolvedLanguage)}</time>
                  </dd>
                </div>
                <div className="py-4">
                  <dt className="text-xs text-nexo-muted">{t('applications.url')}</dt>
                  <dd className="min-w-0 wrap-anywhere">
                    {application.url ? <ApplicationJobLink url={application.url} /> : <p className="mt-2">{t('applicationDetails.notProvided')}</p>}
                  </dd>
                </div>
                <div className="py-4">
                  <dt className="text-xs text-nexo-muted">{t('applications.timeZone')}</dt>
                  <dd className="mt-2 wrap-anywhere">{application.timeZone}</dd>
                </div>
                <div className="pt-4">
                  <dt className="text-xs text-nexo-muted">{t('applicationDetails.updatedAt')}</dt>
                  <dd className="mt-2 wrap-anywhere">
                    <time className="font-mono text-xs" dateTime={application.updatedAt}>
                      {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short', timeZone: application.timeZone }).format(new Date(application.updatedAt))}
                    </time>
                  </dd>
                </div>
              </dl>
              <ApplicationResume application={application} unavailable={operationPending} beginOperation={beginOperation} endOperation={endOperation} onChanged={(updated) => {
                noteRefresh.current?.abort()
                noteRefresh.current = null
                setNoteRefreshFailed(false)
                setApplication(updated)
                if (updated === null) {
                  setStatus('not-found')
                }
              }} />
            </section>
            <section aria-labelledby="application-history" className="min-w-0 pt-6 lg:order-1 lg:col-span-2 lg:pt-0 lg:pr-6">
              <h2 id="application-history" tabIndex={-1} className="font-display text-xl font-normal sm:text-2xl">{t('applicationDetails.history')}</h2>
              {noteRefreshFailed && <div role="alert" className="mt-3 text-sm text-nexo-error">{t('applicationNotes.refreshFailed')} <button type="button" disabled={operationPending} onClick={refreshApplicationDetails} className="min-h-11 rounded-sm text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted">{t('applications.retry')}</button></div>}
              <ApplicationHistory id={id} revision={historyRevision} currentStatus={application.status} unavailable={operationPending} beginOperation={beginOperation} endOperation={endOperation} onUndone={updateApplication} onNotesChanged={refreshAfterNote} />
            </section>
          </div>
        </>
      )}
    </>
  )
}
