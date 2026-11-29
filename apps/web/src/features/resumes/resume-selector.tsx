import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { listResumes, ResumeRequestError, uploadResume, type Resume } from './resumes-api'
import { validateResumeFiles, type ResumeFileError } from './resume-format'
import { ResumeFilePicker } from './resume-file-picker'

export interface ResumeSelectorHandle {
  reload: () => Promise<void>
}

export function ResumeSelector({ ref, value, onChange, disabled, optional = false, onBusyChange }: {
  ref?: Ref<ResumeSelectorHandle>
  value: string | null
  onChange: (id: string | null) => void
  disabled: boolean
  optional?: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [records, setRecords] = useState<Resume[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [removedSelection, setRemovedSelection] = useState(false)
  const [editing, setEditing] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ResumeFileError | 'invalidFile' | 'uploadFailed' | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const select = useRef<HTMLSelectElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const listRequest = useRef<AbortController | null>(null)
  const uploaded = useRef<{ record: Resume; version: number }[]>([])
  const uploadVersion = useRef(0)
  const incomplete = useRef(true)
  const selection = useRef({ value, onChange })
  const submitting = useRef(false)
  const restore = useRef(false)

  useLayoutEffect(() => {
    selection.current = { value, onChange }
  }, [value, onChange])

  const load = useCallback(async () => {
    listRequest.current?.abort()
    const controller = new AbortController()
    listRequest.current = controller
    const version = uploadVersion.current
    try {
      const data = await listResumes(controller.signal)
      if (controller.signal.aborted || listRequest.current !== controller) {
        return
      }
      // Only uploads completed after this request began may be missing from its snapshot.
      uploaded.current = uploaded.current.filter((item) => item.version > version && !data.some((record) => record.id === item.record.id))
      const records = [...uploaded.current.map((item) => item.record), ...data]
      setRecords(records)
      setStatus('ready')
      incomplete.current = false
      const selected = selection.current.value
      if (selected && !records.some((record) => record.id === selected)) {
        setRemovedSelection(true)
        selection.current.onChange(null)
      }
    } catch {
      if (!controller.signal.aborted && listRequest.current === controller) {
        incomplete.current = true
        setStatus('error')
      }
    }
  }, [])

  const reload = useCallback(() => {
    setStatus('loading')
    return load()
  }, [load])

  useImperativeHandle(ref, () => ({ reload }), [reload])

  useEffect(() => {
    void load()
    return () => listRequest.current?.abort()
  }, [load])

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (editing) {
      input.current?.focus()
    } else if (restore.current) {
      restore.current = false
      select.current?.focus()
    }
  }, [editing])

  function finish() {
    submitting.current = false
    setPending(false)
    setEditing(false)
    setFile(null)
    setError(null)
    restore.current = true
    onBusyChange(false)
  }

  async function upload() {
    if (submitting.current || disabled) {
      return
    }
    if (!file) {
      setError('required')
      input.current?.focus()
      return
    }
    const controller = new AbortController()
    request.current = controller
    submitting.current = true
    setPending(true)
    setError(null)
    try {
      const created = await uploadResume(file, controller.signal)
      if (!controller.signal.aborted) {
        uploadVersion.current += 1
        uploaded.current = [{ record: created, version: uploadVersion.current }, ...uploaded.current.filter((item) => item.record.id !== created.id)]
        setRecords((current) => [created, ...current.filter((record) => record.id !== created.id)])
        setRemovedSelection(false)
        selection.current.onChange(created.id)
        finish()
        if (incomplete.current) {
          void reload()
        }
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof ResumeRequestError && failure.status === 413 ? 'tooLarge' : failure instanceof ResumeRequestError && failure.status === 400 ? 'invalidFile' : 'uploadFailed')
        submitting.current = false
        setPending(false)
      }
    }
  }

  return (
    <div className="grid min-w-0 gap-2">
      <label htmlFor={id} className="text-sm font-medium">{t(optional ? 'applicationResume.optional' : 'applicationResume.title')}</label>
      <select
        ref={select}
        id={id}
        value={value ?? ''}
        disabled={disabled || editing}
        aria-busy={status === 'loading'}
        aria-describedby={`${id}-feedback`}
        onChange={(event) => {
          setRemovedSelection(false)
          onChange(event.target.value || null)
        }}
        className="h-11 w-full min-w-0 rounded-lg border border-nexo-border-control bg-nexo-surface px-3.5 text-sm text-nexo-text enabled:hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
      >
        <option value="">{t('applicationResume.noneSelected')}</option>
        {value && !records.some((record) => record.id === value) && <option value={value} disabled>{t(status === 'ready' ? 'applicationResume.unavailable' : status === 'loading' ? 'applicationResume.loading' : 'applicationResume.metadataFailed')}</option>}
        {records.map((record) => <option key={record.id} value={record.id}>{record.fileName}</option>)}
      </select>
      <div id={`${id}-feedback`}>
        {status === 'loading' && <p role="status" className="text-xs text-nexo-muted">{t('applicationResume.loading')}</p>}
        {status === 'ready' && records.length === 0 && <p className="text-xs text-nexo-muted">{t('applicationResume.empty')}</p>}
        {removedSelection && <p role="alert" className="text-xs text-nexo-error">{t(optional ? 'applicationResume.unavailable' : 'applicationResume.unavailableRequired')}</p>}
        {status === 'error' && <div role="alert" className="text-xs text-nexo-error">
          <p>{t(optional ? 'applicationResume.loadFailed' : 'applicationResume.loadFailedRequired')}</p>
          <button
            type="button"
            disabled={disabled || editing}
            onClick={() => { void reload() }}
            className="min-h-11 cursor-pointer rounded-sm text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:text-nexo-muted"
          >{t('applications.retry')}</button>
        </div>}
      </div>
      {!editing ? (
        <button
          ref={add}
          type="button"
          disabled={disabled}
          onClick={() => { onBusyChange(true); setEditing(true) }}
          className="inline-flex min-h-11 w-fit max-w-full cursor-pointer items-center gap-2 rounded-sm text-left text-sm font-medium wrap-anywhere text-nexo-action enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:text-nexo-muted"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4 shrink-0 fill-none stroke-current"
          ><path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" /></svg>
          {t('applicationResume.add')}
        </button>
      ) : (
        <div className="grid min-w-0 gap-3" aria-busy={pending}>
          <ResumeFilePicker
            file={file}
            pending={pending}
            error={Boolean(error)}
            errorId={`${id}-error`}
            inputRef={input}
            onSelect={(files) => {
              if (submitting.current) {
                return
              }
              const invalid = files === null ? null : validateResumeFiles(files)
              setError(invalid)
              setFile(invalid ? null : files?.[0] ?? null)
              if (input.current) {
                input.current.value = ''
              }
            }}
          />
          {error && <p id={`${id}-error`} role="alert" className="text-sm text-nexo-error">{t(`resumes.${error}`)}</p>}
          {pending && <p role="status" className="text-sm text-nexo-muted">{t('resumes.uploading')}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => { request.current?.abort(); finish() }} className="min-h-11 cursor-pointer rounded-lg border border-nexo-border-control px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus">{t('resumes.cancel')}</button>
            <button
              type="button"
              disabled={pending || disabled}
              onClick={() => { void upload() }}
              className="min-h-11 cursor-pointer rounded-lg bg-nexo-action px-4 py-2 text-sm font-semibold text-nexo-on-action enabled:hover:bg-nexo-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
            >{t('resumes.add')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
