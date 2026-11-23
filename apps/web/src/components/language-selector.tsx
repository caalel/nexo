import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { changeLanguage, type Language } from '../i18n'

const languages = [
  { code: 'pt-BR', name: 'Português', abbreviation: 'PT' },
  { code: 'en', name: 'English', abbreviation: 'EN' },
] as const

export function LanguageSelector({
  variant = 'page',
  collapsed = false,
}: {
  variant?: 'page' | 'sidebar'
  collapsed?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const activeLanguage = i18n.resolvedLanguage
  const sidebar = variant === 'sidebar'
  const selectedLanguage = languages.find((language) => language.code === activeLanguage)

  useEffect(() => {
    if (!open) {
      return
    }

    container.current
      ?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
      ?.focus()

    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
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

    const options = Array.from(
      container.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    )
    const current = options.findIndex((option) => option === document.activeElement)
    let next = current

    if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = options.length - 1
    } else {
      next = (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    }

    options[next]?.focus()
  }

  async function selectLanguage(language: Language) {
    await changeLanguage(language)
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      ref={container}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
        }
      }}
      className={sidebar ? 'relative mb-2' : 'absolute top-6 right-5 z-10 sm:top-8 sm:right-8'}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={t('common.languageSelector')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={sidebar && collapsed ? t('common.languageSelector') : undefined}
        onClick={() => setOpen((current) => !current)}
        className={sidebar
          ? `flex h-11 w-full cursor-pointer items-center border-l-2 border-transparent text-sm font-medium text-nexo-muted transition-colors hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none ${collapsed ? 'justify-center' : 'gap-3 px-3.5'}`
          : 'flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-nexo-border-control bg-nexo-bg px-3 text-xs font-medium text-nexo-muted transition-colors duration-150 hover:bg-nexo-surface hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none sm:text-sm'
        }
      >
        <svg
          className={`shrink-0 fill-none stroke-current ${sidebar ? 'size-5' : 'size-4'}`}
          viewBox="0 0 24 24"
          strokeWidth="1.65"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.8 9h16.4M3.8 15h16.4M12 3.5c2 2.2 3 5 3 8.5s-1 6.3-3 8.5c-2-2.2-3-5-3-8.5s1-6.3 3-8.5z" />
        </svg>
        <span className={sidebar && collapsed ? 'sr-only' : undefined}>
          {selectedLanguage?.name}
        </span>
        {sidebar && (
          <span
            aria-hidden="true"
            className={`shrink-0 font-mono text-xs ${collapsed ? 'ml-1.5' : 'ml-auto'}`}
          >
            {selectedLanguage?.abbreviation}
          </span>
        )}
        {!sidebar && (
          <svg
            className={`size-3 fill-none stroke-current stroke-2 transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            viewBox="0 0 16 16"
            aria-hidden="true"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        )}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('common.languageMenu')}
          className={`absolute z-50 grid gap-1 rounded-lg border border-nexo-border bg-nexo-surface p-1.5 shadow-sm shadow-nexo-text/15 ${sidebar ? 'bottom-full left-0 mb-2 min-w-52' : 'top-full right-0 mt-2 min-w-36'}`}
        >
          {languages.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              role="menuitemradio"
              aria-checked={code === activeLanguage}
              onClick={() => void selectLanguage(code)}
              tabIndex={-1}
              className={`flex cursor-pointer items-center justify-between gap-4 rounded-md px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none ${
                code === activeLanguage
                  ? 'bg-nexo-surface-muted text-nexo-text'
                  : 'text-nexo-muted hover:bg-nexo-surface-muted hover:text-nexo-text'
              }`}
            >
              <span lang={code}>{name}</span>
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full bg-nexo-accent ${code === activeLanguage ? 'opacity-100' : 'opacity-0'}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
