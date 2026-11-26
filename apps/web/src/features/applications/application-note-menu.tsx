import { Fragment, useEffect, useLayoutEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

export function ApplicationNoteMenu({ unavailable, onSelect }: { unavailable: boolean; onSelect: (action: 'edit' | 'delete', trigger: HTMLButtonElement) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [previousUnavailable, setPreviousUnavailable] = useState(unavailable)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()

  if (previousUnavailable !== unavailable) {
    setPreviousUnavailable(unavailable)
    if (unavailable) {
      setOpen(false)
    }
  }

  useLayoutEffect(() => {
    if (!open || unavailable) {
      return
    }
    const viewport = window.visualViewport
    const position = () => {
      const element = menu.current
      const anchor = trigger.current
      if (!element || !anchor) {
        return
      }
      const rect = anchor.getBoundingClientRect()
      const left = (viewport?.offsetLeft ?? 0) + 8
      const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - 8
      const top = (viewport?.offsetTop ?? 0) + 8
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 8
      const width = Math.max(0, Math.min(160, right - left))
      element.style.width = `${width}px`
      element.style.left = `${Math.max(left, Math.min(rect.right - width, right - width))}px`
      const below = Math.max(0, bottom - Math.max(top, rect.bottom + 8))
      const above = Math.max(0, Math.min(bottom, rect.top - 8) - top)
      const opensAbove = element.scrollHeight > below && above > below
      const space = opensAbove ? above : below
      element.style.maxHeight = `${space}px`
      const height = Math.min(element.scrollHeight, space)
      element.style.top = `${Math.max(top, Math.min(opensAbove ? rect.top - 8 - height : rect.bottom + 8, bottom - height))}px`
    }
    position()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position)
    if (menu.current) {
      observer?.observe(menu.current)
    }
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
    }
  }, [open, unavailable])

  useEffect(() => {
    if (!open || unavailable) {
      return
    }
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
    }
  }, [open, unavailable])

  function keyboard(event: KeyboardEvent) {
    if (unavailable) {
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      const index = items.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
      items[next]?.scrollIntoView?.({ block: 'nearest' })
    }
  }

  return (
    <div ref={container} onKeyDown={keyboard} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false) } }} className="relative shrink-0">
      <button ref={trigger} type="button" disabled={unavailable} aria-label={t('applicationNotes.actions')} aria-haspopup="menu" aria-expanded={open && !unavailable} aria-controls={open && !unavailable ? menuId : undefined} onClick={() => { if (!unavailable) { setOpen((value) => !value) } }} className="grid size-11 cursor-pointer place-items-center rounded-lg text-nexo-muted enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current"><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>
      </button>
      {open && !unavailable && <div ref={menu} id={menuId} role="menu" aria-label={t('applicationNotes.actions')} className="fixed z-30 box-border w-40 overflow-y-auto rounded-xl border border-nexo-border bg-nexo-surface p-1 shadow-sm">
        {(['edit', 'delete'] as const).map((action) => <Fragment key={action}>
          {action === 'delete' && <div role="separator" className="my-1 border-t border-nexo-border" />}
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => {
          const source = trigger.current
          if (unavailable) {
            return
          }
          setOpen(false)
          if (source) {
            onSelect(action, source)
          }
        }} className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm wrap-anywhere hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus ${action === 'delete' ? 'text-nexo-error' : 'text-nexo-text'}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 fill-none stroke-current"><path d={action === 'edit' ? 'M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z' : 'M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6'} /></svg>
          {t(action === 'edit' ? 'applicationDetails.edit' : 'applicationNotes.deleteAction')}
        </button></Fragment>)}
      </div>}
    </div>
  )
}
