import { useEffect, useId, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Wordmark } from '../components/wordmark'
import { authClient } from '../lib/auth-client'
import { AppNavigation } from './app-navigation'
import { NavigationIcon } from './navigation-icon'

export function AppLayout() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('nexo.sidebar.collapsed') === 'true')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const mobileMenu = useRef<HTMLDialogElement>(null)
  const menuId = useId()

  useEffect(() => {
    const dialog = mobileMenu.current
    if (!mobileOpen || !dialog) {
      return
    }

    dialog.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const desktop = window.matchMedia('(min-width: 48rem)')
    const closeOnDesktop = () => {
      if (desktop.matches) {
        setMobileOpen(false)
      }
    }
    closeOnDesktop()
    desktop.addEventListener('change', closeOnDesktop)

    return () => {
      desktop.removeEventListener('change', closeOnDesktop)
      dialog.close()
      document.body.style.overflow = previousOverflow
    }
  }, [mobileOpen])

  function toggleSidebar() {
    const next = !collapsed
    setCollapsed(next)
    localStorage.setItem('nexo.sidebar.collapsed', String(next))
  }

  async function signOut() {
    setSignOutFailed(false)

    try {
      const { data, error } = await authClient.signOut()
      if (error || !data?.success) {
        setSignOutFailed(true)
        return
      }

      navigate('/login', { replace: true })
    } catch {
      setSignOutFailed(true)
    }
  }

  return (
    <div className="flex min-h-svh w-full min-w-0 bg-nexo-bg font-sans text-nexo-text">
      <aside
        aria-label={t('navigation.desktop')}
        className={`sticky top-0 hidden h-svh shrink-0 flex-col border-r border-nexo-border bg-nexo-sidebar transition-[width] duration-300 ease-out motion-reduce:transition-none md:flex ${collapsed ? 'w-20' : 'w-60'}`}
      >
        <div className={`flex h-20 shrink-0 items-center ${collapsed ? 'justify-center px-3' : 'px-6'}`}>
          <Wordmark size={collapsed ? 'sm' : 'sidebar'} />
        </div>
        <button
          type="button"
          aria-label={t(collapsed ? 'navigation.expand' : 'navigation.collapse')}
          aria-expanded={!collapsed}
          onClick={toggleSidebar}
          className="absolute top-7 -right-3.5 z-20 grid size-7 cursor-pointer place-items-center rounded-full border border-nexo-border-control bg-nexo-sidebar text-nexo-muted transition-colors hover:border-nexo-border-hover hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
        >
          <NavigationIcon name={collapsed ? 'expand' : 'collapse'} className="size-3.5" />
        </button>
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <AppNavigation collapsed={collapsed} onSignOut={signOut} signOutFailed={signOutFailed} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 min-w-0 shrink-0 items-center justify-between gap-3 border-b border-nexo-border bg-nexo-sidebar px-4 sm:px-8 md:hidden">
          <Wordmark size="sm" />
          <button
            type="button"
            aria-label={t('navigation.open')}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? menuId : undefined}
            onClick={() => setMobileOpen(true)}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-nexo-border-control bg-nexo-sidebar text-nexo-muted hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
          >
            <NavigationIcon name="menu" />
          </button>
        </header>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 sm:py-10 md:px-10 lg:px-12 xl:px-16">
          <div className="mx-auto w-full min-w-0 max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>

      <dialog
        ref={mobileMenu}
        id={menuId}
        aria-label={t('navigation.mobile')}
        onCancel={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setMobileOpen(false)
          }
        }}
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0 text-nexo-text backdrop:bg-nexo-overlay md:hidden"
      >
        {mobileOpen && (
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-full flex-col border-r border-nexo-border bg-nexo-sidebar p-6"
          >
            <div className="flex shrink-0 items-center justify-between pb-6">
              <Wordmark size="sidebar" />
              <button
                type="button"
                aria-label={t('navigation.close')}
                onClick={() => setMobileOpen(false)}
                className="grid size-9 cursor-pointer place-items-center rounded-lg text-nexo-muted hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
              >
                <NavigationIcon name="close" />
              </button>
            </div>
            <div className="-mx-4 -mb-6 mt-2 flex min-h-0 flex-1 flex-col">
              <AppNavigation
                onNavigate={() => setMobileOpen(false)}
                onSignOut={signOut}
                signOutFailed={signOutFailed}
              />
            </div>
          </aside>
        )}
      </dialog>
    </div>
  )
}
