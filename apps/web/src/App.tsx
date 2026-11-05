import { useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { SignUp } from './features/auth/signup'
import { Login } from './features/auth/login'
import { SessionRoute } from './features/auth/session-route'
import { authClient } from './lib/auth-client'

export default function App() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [signOutFailed, setSignOutFailed] = useState(false)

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
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route element={<SessionRoute requireSession={false} />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
      </Route>
      <Route element={<SessionRoute requireSession />}>
        <Route
          path="/dashboard"
          element={
            <main>
              <p>{t('dashboard.placeholder')}</p>
              <button type="button" onClick={signOut}>{t('dashboard.signOut')}</button>
              {signOutFailed && <p role="alert">{t('dashboard.signOutFailed')}</p>}
            </main>
          }
        />
      </Route>
      <Route
        path="*"
        element={
          <main className="grid min-h-svh place-items-center bg-nexo-bg px-5 text-nexo-text">
            <h1 className="font-display text-3xl font-bold">{t('notFound.title')}</h1>
          </main>
        }
      />
    </Routes>
  )
}
