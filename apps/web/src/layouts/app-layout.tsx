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
    <div className="flex min-h-svh overflow-x-clip bg-nexo-bg font-sans text-nexo-text">
      <aside
        aria-label={t('navigation.desktop')}
        className={`sticky top-0 hidden h-svh shrink-0 flex-col border-r border-nexo-border/50 bg-nexo-bg transition-[width] duration-300 ease-out motion-reduce:transition-none md:flex ${collapsed ? 'w-20' : 'w-60'}`}
      >
        <div className={`flex h-20 shrink-0 items-center ${collapsed ? 'justify-center px-3' : 'px-6'}`}>
          <Wordmark size={collapsed ? 'sm' : 'sidebar'} />
        </div>
        <button
          type="button"
          aria-label={t(collapsed ? 'navigation.expand' : 'navigation.collapse')}
          aria-expanded={!collapsed}
          onClick={toggleSidebar}
          className="absolute top-7 -right-3.5 z-20 grid size-7 cursor-pointer place-items-center rounded-full border border-nexo-border/70 bg-nexo-surface text-nexo-muted shadow-md transition-colors hover:border-nexo-accent/60 hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent"
        >
          <NavigationIcon name={collapsed ? 'expand' : 'collapse'} className="size-3.5" />
        </button>
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <AppNavigation collapsed={collapsed} onSignOut={signOut} signOutFailed={signOutFailed} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-nexo-border/50 bg-nexo-bg px-5 md:hidden">
          <Wordmark size="sm" />
          <button
            type="button"
            aria-label={t('navigation.open')}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? menuId : undefined}
            onClick={() => setMobileOpen(true)}
            className="grid size-10 cursor-pointer place-items-center rounded-xl border border-nexo-border/70 bg-nexo-surface text-nexo-muted hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-nexo-accent"
          >
            <NavigationIcon name="menu" />
          </button>
        </header>
        <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 sm:py-10 md:px-10 lg:px-12 xl:px-16">
          <div className="mx-auto w-full max-w-5xl">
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
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0 text-nexo-text backdrop:bg-black/60 backdrop:backdrop-blur-xs md:hidden"
      >
        {mobileOpen && (
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-full flex-col border-r border-nexo-border/60 bg-nexo-bg p-6 shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between pb-6">
              <Wordmark size="sidebar" />
              <button
                type="button"
                aria-label={t('navigation.close')}
                onClick={() => setMobileOpen(false)}
                className="grid size-9 cursor-pointer place-items-center rounded-lg text-nexo-muted hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-nexo-accent"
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
