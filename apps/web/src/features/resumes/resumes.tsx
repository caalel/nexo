import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { authClient } from '../../lib/auth-client'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { downloadResume, listResumes, type Resume } from './resumes-api'
import { formatResumeDate, formatResumeSize } from './resume-format'
import { ResumeDialog } from './resume-dialog'
import { ResumeMenu } from './resume-menu'

export function Resumes() {
  const { data, isPending } = authClient.useSession()
  if (isPending || !data) {
    return null
  }
  // A new session must never inherit records, drafts, or pending work from the previous one.
  return <ResumeLibrary key={`${data.user.id}:${data.session?.id ?? ''}`} />
}

function ResumeLibrary() {
  const { t, i18n } = useTranslation()
  const [resumes, setResumes] = useState<Resume[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [modal, setModal] = useState<'upload' | Resume | null>(null)
  const [downloads, setDownloads] = useState<string[]>([])
  const [downloadErrors, setDownloadErrors] = useState<Record<string, string>>({})
  const requests = useRef(new Map<string, AbortController>())
  const origin = useRef<HTMLButtonElement | null>(null)
  const restoreFocus = useRef<HTMLElement | null>(null)
  const add = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    void listResumes(controller.signal).then((records) => {
      if (!controller.signal.aborted) {
        const ids = new Set(records.map((record) => record.id))
        requests.current.forEach((request, id) => {
          if (!ids.has(id)) {
            request.abort()
            requests.current.delete(id)
          }
        })
        setDownloads((current) => current.filter((id) => ids.has(id)))
        setDownloadErrors((current) => Object.fromEntries(Object.entries(current).filter(([id]) => ids.has(id))))
        setResumes(records)
        setStatus('ready')
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setResumes([])
        setStatus('error')
      }
    })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    const active = requests.current
    return () => {
      active.forEach((controller) => controller.abort())
      active.clear()
    }
  }, [])

  useEffect(() => {
    if (!modal) {
      restoreFocus.current?.focus()
      restoreFocus.current = null
    }
  }, [modal])

  function refresh() {
    setStatus('loading')
    setResumes([])
    setAttempt((value) => value + 1)
  }

  function close(saved = false) {
    const deleted = saved && modal !== 'upload'
    restoreFocus.current = deleted ? heading.current : origin.current
    setModal(null)
    if (saved) {
      refresh()
    }
  }

  async function download(resume: Resume) {
    if (requests.current.has(resume.id)) {
      return
    }
    const controller = new AbortController()
    requests.current.set(resume.id, controller)
    setDownloads((current) => [...current, resume.id])
    setDownloadErrors((current) => {
      const next = { ...current }
      delete next[resume.id]
      return next
    })
    try {
      await downloadResume(resume, controller.signal)
    } catch {
      if (!controller.signal.aborted) {
        setDownloadErrors((current) => ({ ...current, [resume.id]: resume.fileName }))
      }
    } finally {
      if (!controller.signal.aborted) {
        requests.current.delete(resume.id)
        setDownloads((current) => current.filter((id) => id !== resume.id))
      }
    }
  }

  return (
    <>
      <header className="mb-8 flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h1 ref={heading} id="resumes-title" tabIndex={-1} className="rounded-sm font-display text-2xl font-normal sm:text-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus">{t('navigation.resumes')}</h1>
          <p className="mt-1 text-sm leading-relaxed text-nexo-muted">{t('resumes.description')}</p>
        </div>
        <button
          ref={add}
          type="button"
          aria-haspopup="dialog"
          onClick={() => { origin.current = add.current; setModal('upload') }}
          className="inline-flex min-h-11 min-w-0 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-nexo-action px-5 py-2 text-sm font-semibold wrap-anywhere text-nexo-on-action enabled:hover:bg-nexo-action-hover enabled:active:bg-nexo-action-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="2.2" strokeLinecap="round" className="size-4 shrink-0 fill-none stroke-current"><path d="M12 5v14M5 12h14" /></svg>
          {t('resumes.add')}
        </button>
      </header>

      {status === 'loading' && <p role="status" className="text-sm text-nexo-muted">{t('common.loading')}</p>}
      {status === 'error' && (
        <div role="alert" className="rounded-xl border border-nexo-border bg-nexo-surface p-5">
          <p className="text-sm text-nexo-error">{t('resumes.loadFailed')}</p>
          <button type="button" onClick={refresh} className="mt-3 min-h-11 cursor-pointer rounded-sm text-sm font-semibold text-nexo-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus">{t('resumes.retry')}</button>
        </div>
      )}
      {Object.entries(downloadErrors).map(([id, name]) => (
        <p key={id} role="alert" className="mb-4 text-sm wrap-anywhere text-nexo-error">{t('resumes.downloadFailed', { name })}</p>
      ))}
      {status === 'ready' && (
        <>
          <p className="mb-3 text-xs text-nexo-muted">{t('resumes.count', { count: resumes.length })}</p>
          {resumes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-nexo-border/50 bg-nexo-surface/30 px-6 py-16 text-center sm:py-20">
              <h2 className="font-display text-lg font-normal sm:text-xl">{t('resumes.empty')}</h2>
            </div>
          ) : (
            <div role="region" aria-label={t('navigation.resumes')} tabIndex={0} className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-nexo-border/60 bg-nexo-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus">
              <table aria-labelledby="resumes-title" className="w-full table-fixed text-left text-sm">
                <thead className="border-b border-nexo-border/60 bg-nexo-bg/30 text-nexo-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium sm:px-6">{t('resumes.file')}</th>
                    <th scope="col" className="hidden w-40 px-4 py-3 font-medium sm:table-cell sm:px-6">{t('resumes.date')}</th>
                    <th scope="col" className="w-32 px-3 py-3 font-medium"><span className="sr-only">{t('resumes.actions')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-nexo-border/40">
                  {resumes.map((resume) => {
                    const pending = downloads.includes(resume.id)
                    return (
                      <tr key={resume.id}>
                        <td className="px-4 py-3.5 sm:px-6 sm:py-4">
                          <div className="flex min-w-0 items-start gap-3">
                            <NavigationIcon name="resumes" className="mt-0.5 size-5 text-nexo-muted" />
                            <div className="min-w-0">
                              <p className="font-medium wrap-anywhere text-nexo-text">{resume.fileName}</p>
                              <p className="mt-1 text-xs text-nexo-muted">PDF · {formatResumeSize(resume.fileSize, i18n.resolvedLanguage)}</p>
                              <time dateTime={resume.createdAt} className="mt-1 block font-mono text-xs text-nexo-muted sm:hidden">{formatResumeDate(resume.createdAt, i18n.resolvedLanguage)}</time>
                              {pending && <p role="status" className="mt-1 text-xs wrap-anywhere text-nexo-muted">{t('resumes.downloading', { name: resume.fileName })}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="hidden px-4 py-4 text-xs text-nexo-muted sm:table-cell sm:px-6"><time dateTime={resume.createdAt} className="font-mono">{formatResumeDate(resume.createdAt, i18n.resolvedLanguage)}</time></td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={pending}
                              aria-label={t('resumes.download', { name: resume.fileName })}
                              onClick={() => { void download(resume) }}
                              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-muted enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted"
                            >
                              <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="size-5 fill-none stroke-current"><path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" /></svg>
                            </button>
                            <ResumeMenu fileName={resume.fileName} unavailable={pending} onSelect={(trigger) => { origin.current = trigger; setModal(resume) }} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {modal && <ResumeDialog resume={modal === 'upload' ? undefined : modal} onClose={() => close()} onSaved={() => close(true)} />}
    </>
  )
}
