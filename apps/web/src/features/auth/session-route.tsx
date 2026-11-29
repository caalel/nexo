import { Navigate, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { authClient } from '../../lib/auth-client'

export function SessionRoute({ requireSession }: { requireSession: boolean }) {
  const { data: session, isPending } = authClient.useSession()
  const { t } = useTranslation()

  if (isPending) {
    return (
      <main className="grid min-h-svh min-w-0 grid-cols-1 place-items-center bg-nexo-bg px-4 text-center text-nexo-text">
        <p role="status" className="wrap-anywhere text-sm text-nexo-muted">{t('common.loading')}</p>
      </main>
    )
  }

  if (Boolean(session) !== requireSession) {
    return <Navigate to={requireSession ? '/login' : '/dashboard'} replace />
  }

  // A different session must not inherit private form drafts from the previous one.
  return <Outlet key={`${session?.user.id}:${session?.session?.id ?? ''}`} />
}
