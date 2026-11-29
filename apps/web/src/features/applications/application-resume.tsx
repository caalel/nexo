import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../../layouts/navigation-icon'
import { downloadResume, getResume, ResumeRequestError, type Resume } from '../resumes/resumes-api'
import { getApplication, type Application } from './applications-api'
import { ApplicationResumeDialog } from './application-resume-dialog'
import { ApplicationResumeMenu } from './application-resume-menu'

export function ApplicationResume({ application, unavailable, beginOperation, endOperation, onChanged }: {
  application: Application
  unavailable: boolean
  beginOperation: () => boolean
  endOperation: () => void
  onChanged: (application: Application | null) => void
}) {
  const { t } = useTranslation()
  const [metadata, setMetadata] = useState<{ scope: string; record: Resume | null; status: 'loading' | 'ready' | 'error' }>({ scope: '', record: null, status: 'loading' })
  const cache = useRef<{ scope: string; version: number } | null>(null)
  const [check, setCheck] = useState<{ version: number; scope: string | null }>({ version: 0, scope: null })
  const [modal, setModal] = useState<'select' | 'unlink' | null>(null)
  const [downloadState, setDownloadState] = useState<{ scope: string; name: string; status: 'pending' | 'error' } | null>(null)
  const downloadRequest = useRef<AbortController | null>(null)
  const origin = useRef<HTMLButtonElement | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const restore = useRef(false)
  const reconciled = useEffectEvent((updated: Application | null) => {
    if (!unavailable) {
      onChanged(updated)
    }
  })
  const resumeId = application.resumeId
  const scope = `${application.id}:${resumeId ?? ''}`
  const { record, status } = metadata.scope === scope ? metadata : { record: null, status: 'loading' }

  if (downloadState && downloadState.scope !== scope) {
    setDownloadState(null)
  }

  useEffect(() => () => {
    downloadRequest.current?.abort()
    downloadRequest.current = null
  }, [scope])

  useEffect(() => {
    if (!resumeId || unavailable) {
      return
    }
    // Completed metadata remains reusable while unrelated dialogs are open.
    if (cache.current?.scope === scope && cache.current.version === check.version) {
      return
    }
    const controller = new AbortController()
    cache.current = null

    async function reconcile() {
      const updated = await getApplication(application.id, controller.signal)
      if (controller.signal.aborted) {
        return false
      }
      reconciled(updated)
      return updated !== null && updated.resumeId === resumeId
    }

    async function load() {
      if (check.scope === scope && !await reconcile()) {
        return
      }
      try {
        const data = await getResume(resumeId!, controller.signal)
        if (!controller.signal.aborted) {
          setMetadata({ scope, record: data, status: 'ready' })
          cache.current = { scope, version: check.version }
        }
      } catch (failure) {
        if (controller.signal.aborted) {
          return
        }
        if (check.scope !== scope && failure instanceof ResumeRequestError && failure.status === 404 && !await reconcile()) {
          return
        }
        if (!controller.signal.aborted) {
          setMetadata({ scope, record: null, status: 'error' })
        }
      }
    }

    void load().catch(() => {
      if (!controller.signal.aborted) {
        setMetadata({ scope, record: null, status: 'error' })
      }
    })
    return () => controller.abort()
  }, [application.id, resumeId, scope, unavailable, check])

  useEffect(() => {
    if (!modal && restore.current) {
      restore.current = false
      const element = origin.current
      if (element?.isConnected && !element.disabled) {
        element.focus()
      } else {
        heading.current?.focus()
      }
    }
  }, [modal, unavailable])

  function open(kind: 'select' | 'unlink', trigger: HTMLButtonElement) {
    if (beginOperation()) {
      origin.current = trigger
      setModal(kind)
    }
  }

  function close() {
    restore.current = true
    setModal(null)
    endOperation()
  }

  function verify() {
    cache.current = null
    setMetadata({ scope, record: null, status: 'loading' })
    setCheck((current) => ({ version: current.version + 1, scope }))
  }

  async function download() {
    if (status !== 'ready' || !record || downloadRequest.current) {
      return
    }
    const controller = new AbortController()
    downloadRequest.current = controller
    setDownloadState({ scope, name: record.fileName, status: 'pending' })
    try {
      await downloadResume(record, controller.signal)
      if (!controller.signal.aborted && downloadRequest.current === controller) {
        setDownloadState(null)
      }
    } catch (failure) {
      if (!controller.signal.aborted && downloadRequest.current === controller) {
        if (failure instanceof ResumeRequestError && failure.status === 404) {
          setDownloadState(null)
          verify()
        } else {
          setDownloadState({ scope, name: record.fileName, status: 'error' })
        }
      }
    } finally {
      if (downloadRequest.current === controller) {
        downloadRequest.current = null
      }
    }
  }

  return (
    <section aria-labelledby="application-resume-title" className="mt-6 min-w-0 border-t border-nexo-border pt-5">
      <h3
        ref={heading}
        id="application-resume-title"
        tabIndex={-1}
        className="rounded-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
      >{t('applicationResume.title')}</h3>
      {!resumeId ? <>
        <p className="mt-2 text-sm text-nexo-muted">{t('applicationResume.none')}</p>
        <button
          type="button"
          disabled={unavailable}
          aria-haspopup="dialog"
          onClick={(event) => open('select', event.currentTarget)}
          className="mt-1 inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-sm text-left text-sm font-medium wrap-anywhere text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 shrink-0 fill-none stroke-current"
            strokeWidth="1.65"
            strokeLinecap="round"
          ><path d="M12 5v14M5 12h14" /></svg>{t('applicationResume.associate')}
        </button>
      </> : <>
        {status === 'loading' && <p role="status" className="mt-2 text-xs text-nexo-muted">{t('applicationResume.loading')}</p>}
        {status === 'error' && <div role="alert" className="mt-2 text-sm text-nexo-error">
          <p>{t('applicationResume.metadataFailed')}</p>
          <button
            type="button"
            disabled={unavailable}
            onClick={verify}
            className="min-h-11 cursor-pointer rounded-sm text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:text-nexo-muted"
          >{t('applications.retry')}</button>
          <button
            type="button"
            disabled={unavailable}
            onClick={(event) => open('select', event.currentTarget)}
            className="ml-3 min-h-11 cursor-pointer rounded-sm text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:text-nexo-muted"
          >{t('applicationResume.replace')}</button>
          <button
            type="button"
            disabled={unavailable}
            onClick={(event) => open('unlink', event.currentTarget)}
            className="ml-3 min-h-11 cursor-pointer rounded-sm text-nexo-error enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
          >{t('applicationResume.unlink')}</button>
        </div>}
        {status === 'ready' && record && record.id === resumeId && <div className="mt-2 flex w-fit max-w-full items-start gap-2">
          <NavigationIcon name="resumes" className="mt-3 size-4 text-nexo-muted" />
          <p className="min-w-0 py-3 text-sm wrap-anywhere">{record.fileName}</p>
          <button
            type="button"
            disabled={downloadState?.status === 'pending'}
            aria-label={t('resumes.download', { name: record.fileName })}
            onClick={() => { void download() }}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-nexo-action enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-4 fill-none stroke-current"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            ><path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" /></svg>
          </button>
          <ApplicationResumeMenu fileName={record.fileName} unavailable={unavailable} onSelect={(action, trigger) => open(action === 'unlink' ? 'unlink' : 'select', trigger)} />
        </div>}
        {downloadState?.status === 'pending' && <p role="status" className="mt-2 text-xs wrap-anywhere text-nexo-muted">{t('resumes.downloading', { name: downloadState.name })}</p>}
        {downloadState?.status === 'error' && <p role="alert" className="mt-2 text-sm wrap-anywhere text-nexo-error">{t('resumes.downloadFailed', { name: downloadState.name })}</p>}
      </>}
      {modal && <ApplicationResumeDialog
        application={application}
        unlink={modal === 'unlink'}
        onClose={close}
        onChanged={onChanged}
      />}
    </section>
  )
}
