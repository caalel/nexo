import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import type { Application } from './applications-api'
import { EditApplicationDialog } from './edit-application-dialog'
import { DeleteApplicationDialog } from './delete-application-dialog'

export function ApplicationDetailsActions({ application, onEdited, unavailable, beginOperation, endOperation }: {
  application: Application
  onEdited: (application: Application) => void
  unavailable: boolean
  beginOperation: () => boolean
  endOperation: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const item = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  function closeDialog() {
    setDialog(null)
    endOperation()
  }

  useEffect(() => {
    if (!menuOpen) {
      return
    }

    item.current?.focus()
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [menuOpen])

  function handleMenuKey(event: KeyboardEvent<HTMLButtonElement | HTMLDivElement>) {
    if (event.key === 'Escape' && menuOpen) {
      event.preventDefault()
      event.stopPropagation()
      setMenuOpen(false)
      trigger.current?.focus()
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      setMenuOpen(true)
      item.current?.focus()
    }
  }

  return (
    <>
      <div
        ref={container}
        onBlur={(event) => {
          if (event.relatedTarget !== trigger.current && !menu.current?.contains(event.relatedTarget)) {
            setMenuOpen(false)
          }
        }}
        className="relative flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0"
      >
        <button
          type="button"
          disabled={unavailable}
          aria-haspopup="dialog"
          onClick={() => {
            if (beginOperation()) {
              setDialog('edit')
            }
          }}
          className="inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-nexo-border-control bg-nexo-surface px-4 py-2 text-sm font-medium wrap-anywhere text-nexo-text enabled:hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted sm:flex-none"
        >
          <svg
            className="size-4 shrink-0 fill-none stroke-current"
            viewBox="0 0 24 24"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
          {t('applicationDetails.edit')}
        </button>
        <button
          ref={trigger}
          disabled={unavailable}
          type="button"
          aria-label={t('applicationDetails.moreActions')}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => setMenuOpen((current) => !current)}
          onKeyDown={handleMenuKey}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-nexo-border-control bg-nexo-surface text-nexo-muted enabled:hover:bg-nexo-surface-muted enabled:hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus disabled:cursor-not-allowed disabled:bg-nexo-surface-muted disabled:text-nexo-muted"
        >
          <svg className="size-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="5" cy="12" r="1" />
            <circle cx="12" cy="12" r="1" />
            <circle cx="19" cy="12" r="1" />
          </svg>
        </button>
        {menuOpen && (
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={t('applicationDetails.actionsMenu')}
            onKeyDown={handleMenuKey}
            className="absolute top-full right-0 z-20 mt-2 w-48 max-w-full rounded-xl border border-nexo-border bg-nexo-surface shadow-sm sm:max-w-none"
          >
            <button
              ref={item}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setMenuOpen(false)
                trigger.current?.focus()
                if (beginOperation()) {
                  setDialog('delete')
                }
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-normal text-nexo-error hover:bg-nexo-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
            >
              <svg
                className="size-3.5 shrink-0 fill-none stroke-current"
                viewBox="0 0 24 24"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
              </svg>
              <span className="min-w-0 wrap-anywhere">{t('applicationDetails.delete')}</span>
            </button>
          </div>
        )}
      </div>
      {dialog === 'edit' && (
        <EditApplicationDialog
          application={application}
          onClose={closeDialog}
          onEdited={(updated) => {
            closeDialog()
            onEdited(updated)
          }}
        />
      )}
      {dialog === 'delete' && (
        <DeleteApplicationDialog
          application={application}
          onClose={closeDialog}
          onDeleted={() => navigate('/applications', { replace: true })}
        />
      )}
    </>
  )
}
