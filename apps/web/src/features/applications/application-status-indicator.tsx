import { useEffect, useLayoutEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { changeApplicationStatus, type Application, type ApplicationStatus } from './applications-api'
import { statusColors, statusPresentation } from './application-status'

// Selection groups are independent of the list's summary groups.
const groups: { label: 'openStatuses' | 'closedStatuses'; statuses: ApplicationStatus[] }[] = [
  { label: 'openStatuses', statuses: ['AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED'] },
  { label: 'closedStatuses', statuses: ['HIRED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE'] },
]

export function ApplicationStatusIndicator({ application, onChanged, unavailable, beginOperation, endOperation }: {
  application: Application
  onChanged: (application: Application) => void
  unavailable: boolean
  beginOperation: () => boolean
  endOperation: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const menuId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [continuity, setContinuity] = useState({ above: false, below: false })

  function updateContinuity() {
    const element = menu.current
    if (element) {
      const overflowing = element.scrollHeight > element.clientHeight + 1
      setContinuity({ above: overflowing && element.scrollTop > 1, below: overflowing && element.scrollTop + element.clientHeight < element.scrollHeight - 1 })
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      return
    }
    const position = () => {
      const element = menu.current
      const anchor = trigger.current
      const panel = popup.current
      if (!element || !anchor || !panel) {
        return
      }
      const rect = anchor.getBoundingClientRect()
      const viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const above = Math.max(0, rect.top - top - 16)
      const below = Math.max(0, bottom - rect.bottom - 16)
      const opensAbove = element.scrollHeight > below && above > below
      element.style.maxHeight = `${opensAbove ? above : below}px`
      panel.style.top = opensAbove ? 'auto' : 'calc(100% + 8px)'
      panel.style.bottom = opensAbove ? 'calc(100% + 8px)' : 'auto'
      updateContinuity()
    }
    position()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position)
    if (menu.current) {
      observer?.observe(menu.current)
    }
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    window.visualViewport?.addEventListener('resize', position)
    window.visualViewport?.addEventListener('scroll', position)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      window.visualViewport?.removeEventListener('resize', position)
      window.visualViewport?.removeEventListener('scroll', position)
    }
  }, [open])
  const { tone } = statusPresentation[application.status]
  const colors = statusColors[tone]

  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    if (!open) {
      return
    }

    const selected = container.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
    selected?.focus()
    selected?.scrollIntoView?.({ block: 'nearest' })
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (submitting.current || unavailable) {
      return
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      return
    }

    event.preventDefault()
    if (!open) {
      setOpen(true)
      return
    }

    const options = Array.from(container.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])
    const current = options.findIndex((option) => option === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    options[next]?.focus()
    options[next]?.scrollIntoView?.({ block: 'nearest' })
  }

  async function select(status: ApplicationStatus) {
    if (submitting.current) {
      return
    }

    setOpen(false)
    trigger.current?.focus()
    if (status === application.status) {
      return
    }

    if (!beginOperation()) {
      return
    }

    submitting.current = true
    setPending(true)
    setError(false)
    const controller = new AbortController()
    request.current = controller
    try {
      const updated = await changeApplicationStatus(application.id, status, controller.signal)
      if (!controller.signal.aborted) {
        onChanged(updated)
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(true)
      }
    } finally {
      if (!controller.signal.aborted) {
        submitting.current = false
        setPending(false)
        endOperation()
      }
    }
  }

  return (
    <div className="min-w-0">
      <div
        ref={container}
        className="relative w-64 max-w-full"
        onKeyDown={handleKey}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false)
          }
        }}
      >
        <button
          ref={trigger}
          type="button"
          aria-label={t('applicationDetails.selectStatus', { status: t(`applications.statuses.${application.status}`) })}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-disabled={pending || unavailable}
          aria-busy={pending}
          onClick={() => {
            if (!submitting.current && !unavailable) {
              setOpen((current) => !current)
            }
          }}
          className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-md border border-nexo-border-control px-3 py-2 text-sm ${colors.background} ${colors.text} ${tone === 'inactive' ? 'font-normal' : 'font-medium'} ${pending || unavailable ? 'cursor-wait' : 'cursor-pointer hover:border-nexo-border-hover'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus`}
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
          <span className="min-w-0 wrap-anywhere">{t(`applications.statuses.${application.status}`)}</span>
          <svg className="ml-2 size-3.5 shrink-0 fill-none stroke-current stroke-2" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
        </button>
        {open && (
          <div ref={popup} className="absolute left-0 z-30 w-full">
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={t('applicationDetails.currentStatus')}
            onScroll={updateContinuity}
            style={{ scrollPaddingBlock: '2rem' }}
            className="w-full overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-1.5 shadow-sm"
          >
            {groups.map((group, index) => (
              <div
                key={group.label}
                role="group"
                aria-labelledby={`${menuId}-${group.label}`}
                className={index ? 'mt-2 border-t border-nexo-border pt-2' : undefined}
              >
                <p id={`${menuId}-${group.label}`} className="px-3 py-2 text-xs font-semibold text-nexo-muted">{t(`applicationDetails.${group.label}`)}</p>
                {group.statuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="menuitemradio"
                    aria-checked={status === application.status}
                    tabIndex={-1}
                    onClick={() => void select(status)}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm ${statusColors[statusPresentation[status].tone].text} ${statusPresentation[status].tone === 'inactive' ? 'bg-nexo-surface hover:underline' : status === application.status ? 'bg-nexo-surface-muted' : 'hover:bg-nexo-surface-muted'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus`}
                  >
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
                    <span className="min-w-0 flex-1 wrap-anywhere">{t(`applications.statuses.${status}`)}</span>
                    {status === application.status && <svg className="size-4 shrink-0 fill-none stroke-current stroke-2" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>}
                  </button>
                ))}
              </div>
            ))}
          </div>
            {continuity.above && <p aria-hidden="true" className="pointer-events-none absolute inset-x-1.5 top-1.5 z-10 bg-nexo-surface text-center text-xs text-nexo-muted">↑ {t('applicationDetails.moreAbove')}</p>}
            {continuity.below && <p aria-hidden="true" className="pointer-events-none absolute inset-x-1.5 bottom-1.5 z-10 bg-nexo-surface text-center text-xs text-nexo-muted">{t('applicationDetails.moreBelow')} ↓</p>}
          </div>
        )}
      </div>
      {pending && <p role="status" className="mt-2 text-sm text-nexo-muted">{t('applicationDetails.changingStatus')}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-nexo-error">{t('applicationDetails.statusFailed')}</p>}
    </div>
  )
}
