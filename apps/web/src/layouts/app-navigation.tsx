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
      <nav className="-m-1 grid min-h-0 gap-2 overflow-y-auto p-1" aria-label={t('navigation.primary')}>
        {sections.map((section) => (
          <NavLink
            key={section}
            to={`/${section}`}
            end={section !== 'applications'}
            title={collapsed ? t(`navigation.${section}`) : undefined}
            aria-label={t(`navigation.${section}`)}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex h-11 w-full items-center border-l-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none ${collapsed ? 'justify-center px-0' : 'gap-3 px-3.5'} ${
                isActive
                  ? 'border-nexo-accent font-semibold text-nexo-text'
                  : 'border-transparent font-medium text-nexo-muted hover:text-nexo-text'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <NavigationIcon
                  name={section}
                  className={`size-5 ${isActive ? 'text-nexo-text' : 'text-nexo-muted group-hover:text-nexo-text'}`}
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
        <hr className="mx-3.5 mb-4 border-nexo-border" />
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
          className={`flex h-11 w-full cursor-pointer items-center border-l-2 border-transparent text-sm font-medium text-nexo-muted transition-colors hover:text-nexo-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none ${collapsed ? 'justify-center' : 'gap-3 px-3.5'}`}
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
