import { Navigate, Route, Routes } from 'react-router'
import { useTranslation } from 'react-i18next'
import { SignUp } from './features/auth/signup'
import { Login } from './features/auth/login'
import { SessionRoute } from './features/auth/session-route'
import { AppLayout } from './layouts/app-layout'
import { Dashboard } from './features/dashboard/dashboard'

export default function App() {
  const { t } = useTranslation()

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route element={<SessionRoute requireSession={false} />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
      </Route>
      <Route element={<SessionRoute requireSession />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route
            path="/opportunities"
            element={<h1 className="font-display text-2xl font-bold">{t('navigation.opportunities')}</h1>}
          />
          <Route
            path="/applications"
            element={<h1 className="font-display text-2xl font-bold">{t('navigation.applications')}</h1>}
          />
          <Route
            path="/resumes"
            element={<h1 className="font-display text-2xl font-bold">{t('navigation.resumes')}</h1>}
          />
        </Route>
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
