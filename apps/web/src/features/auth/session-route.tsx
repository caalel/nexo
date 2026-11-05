import { Navigate, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { authClient } from '../../lib/auth-client'

export function SessionRoute({ requireSession }: { requireSession: boolean }) {
  const { data: session, isPending } = authClient.useSession()
  const { t } = useTranslation()

  if (isPending) {
    return (
      <main className="grid min-h-svh place-items-center bg-nexo-bg px-5 text-nexo-text">
        <p role="status">{t('common.loading')}</p>
      </main>
    )
  }

  if (Boolean(session) !== requireSession) {
    return <Navigate to={requireSession ? '/login' : '/dashboard'} replace />
  }

  return <Outlet />
}
