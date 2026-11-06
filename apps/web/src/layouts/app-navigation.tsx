import { NavLink } from 'react-router'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './navigation-icon'
import { LanguageSelector } from '../components/language-selector'

const sections = ['dashboard', 'opportunities', 'applications', 'resumes'] as const

interface AppNavigationProps {
  collapsed?: boolean
  onNavigate?: () => void
  onSignOut: () => Promise<void>
  signOutFailed: boolean
}

export function AppNavigation({
  collapsed = false,
  onNavigate,
  onSignOut,
  signOutFailed,
}: AppNavigationProps) {
  const { t } = useTranslation()

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${collapsed ? 'px-3' : 'px-4'}`}>
      <nav className="grid min-h-0 gap-2 overflow-y-auto" aria-label={t('navigation.primary')}>
        {sections.map((section) => (
          <NavLink
            key={section}
            to={`/${section}`}
            end
            title={collapsed ? t(`navigation.${section}`) : undefined}
            aria-label={t(`navigation.${section}`)}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex h-11 w-full items-center rounded-xl border text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent motion-reduce:transition-none ${collapsed ? 'justify-center px-0' : 'gap-3 px-3.5'} ${
                isActive
                  ? 'border-nexo-border/80 bg-nexo-surface text-nexo-text shadow-xs'
                  : 'border-transparent text-nexo-muted hover:bg-nexo-surface/40 hover:text-nexo-text'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <NavigationIcon
                  name={section}
                  className={`size-5 ${isActive ? 'text-nexo-accent' : 'text-nexo-muted group-hover:text-nexo-text'}`}
                />
                <span className={collapsed ? 'sr-only' : 'whitespace-nowrap'}>
                  {t(`navigation.${section}`)}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto shrink-0 pt-6 pb-6">
        {signOutFailed && (
          <p role="alert" className="mb-3 text-xs text-nexo-error">
            {t('navigation.signOutFailed')}
          </p>
        )}
        <LanguageSelector variant="sidebar" collapsed={collapsed} />
        <button
          type="button"
          onClick={onSignOut}
          aria-label={t('navigation.signOut')}
          title={collapsed ? t('navigation.signOut') : undefined}
          className={`flex h-11 w-full cursor-pointer items-center rounded-xl text-sm font-medium text-nexo-muted transition-colors hover:bg-nexo-surface/40 hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-accent motion-reduce:transition-none ${collapsed ? 'justify-center' : 'gap-3 px-3.5'}`}
        >
          <NavigationIcon name="signOut" />
          <span className={collapsed ? 'sr-only' : 'whitespace-nowrap'}>
            {t('navigation.signOut')}
          </span>
        </button>
      </div>
    </div>
  )
}
