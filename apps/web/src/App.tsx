import { Navigate, Route, Routes } from 'react-router'
import { useTranslation } from 'react-i18next'
import { SignUp } from './features/auth/signup'
import { Login } from './features/auth/login'
import { SessionRoute } from './features/auth/session-route'
import { AppLayout } from './layouts/app-layout'
import { Dashboard } from './features/dashboard/dashboard'
import { Opportunities } from './features/opportunities/opportunities'
import { Applications } from './features/applications/applications'
import { ApplicationDetails } from './features/applications/application-details'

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
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/applications" element={<Applications />} />
          <Route path="/applications/:id" element={<ApplicationDetails />} />
          <Route
            path="/resumes"
            element={<h1 className="wrap-anywhere font-display text-2xl font-normal leading-tight sm:text-3xl">{t('navigation.resumes')}</h1>}
          />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <main className="grid min-h-svh min-w-0 grid-cols-1 place-items-center bg-nexo-bg px-4 text-center text-nexo-text">
            <h1 className="wrap-anywhere font-display text-2xl font-normal leading-tight sm:text-3xl">{t('notFound.title')}</h1>
          </main>
        }
      />
    </Routes>
  )
}
