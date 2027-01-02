import { useEffect } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Loader2, LogIn, ShieldCheck } from 'lucide-react'
import { useAuth } from './lib/auth'
import { useBranding } from './lib/branding'
import { AppShell } from './components/AppShell'
import { AdminShell } from './components/AdminShell'
import { ThemeToggle } from './components/PublicChrome'
import LandingPage from './pages/public/LandingPage'
import PublicCoursePage from './pages/public/PublicCoursePage'
import { DisclaimerPage, PrivacyPage, TermsPage } from './pages/public/LegalPages'
import { ForgotPasswordPage, LoginPage, RegisterPage, VerifyPage } from './pages/auth/AuthPages'
import DashboardPage from './pages/student/DashboardPage'
import CoursesPage from './pages/student/CoursesPage'
import CoursePage from './pages/student/CoursePage'
import PurchasesPage from './pages/student/PurchasesPage'
import ResultsPage from './pages/student/ResultsPage'
import ResultPage from './pages/student/ResultPage'
import LeaderboardPage from './pages/student/LeaderboardPage'
import TutorPage from './pages/student/TutorPage'
import BookmarksPage from './pages/student/BookmarksPage'
import SupportPage from './pages/student/SupportPage'
import ProfilePage from './pages/student/ProfilePage'
import ExamPage from './pages/ExamPage'
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import AdminContentPage from './pages/admin/AdminContentPage'
import AdminTestsPage from './pages/admin/AdminTestsPage'
import AdminQuestionsPage from './pages/admin/AdminQuestionsPage'
import AdminQuestionImagesPage from './pages/admin/AdminQuestionImagesPage'
import AdminStudentsPage from './pages/admin/AdminStudentsPage'
import AdminFinancePage from './pages/admin/AdminFinancePage'
import AdminEngagementPage from './pages/admin/AdminEngagementPage'
import AdminSettingsPage from './pages/admin/AdminSettingsPage'
import AdminIssuesPage from './pages/admin/AdminIssuesPage'
import MyIssuesPage from './pages/student/MyIssuesPage'
import { Button } from './components/ui'

function FullScreenLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted">
      <span className="font-display text-2xl font-semibold text-primary">group2.in</span>
      <Loader2 className="animate-spin text-primary" size={22} />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  )
}

function ScrollManager() {
  const location = useLocation()
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.slice(1)
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id)
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
      return () => window.clearTimeout(timer)
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname, location.hash, location.key])
  return null
}

function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { setting, name } = useBranding()
  const { user, loading } = useAuth()
  const location = useLocation()
  const maintenance = setting('maintenance.enabled', 'false') === 'true'
  const allowed =
    location.pathname === '/login' ||
    location.pathname === '/admin' ||
    location.pathname.startsWith('/admin/')
  if (loading) return <FullScreenLoader label="Starting your study space…" />
  if (maintenance && !user?.admin && !allowed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
        <div className="card w-full max-w-lg p-8 sm:p-10">
          <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-soft text-warning"><AlertTriangle size={26} /></span>
          <p className="eyebrow justify-center">Scheduled maintenance</p>
          <h1 className="display-title mt-3 text-3xl">We will be right back.</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted">{setting('maintenance.message', 'We are making a few improvements. Please check back shortly.')}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <Button onClick={() => window.location.reload()}>Refresh the page</Button>
            <Link to="/login" className="btn btn-secondary"><LogIn size={15} /> Admin sign in</Link>
          </div>
          <p className="mt-6 text-xs text-muted">{name} · APPSC Group 2 preparation.</p>
        </div>
        <div className="mt-4"><ThemeToggle /></div>
      </div>
    )
  }
  return <>{children}</>
}

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader label="Checking your session…" />
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  return <Outlet />
}

function RequireAdmin() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader label="Checking your permissions…" />
  if (!user) return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />
  if (!user.admin) return <Navigate to="/app" replace />
  return <Outlet />
}

function RequireStudent() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader label="Checking your session…" />
  if (!user) return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />
  if (user.admin) return <Navigate to="/admin" replace />
  return <Outlet />
}

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary"><ShieldCheck size={26} /></span>
      <p className="eyebrow mt-5 justify-center">404 · Page not found</p>
      <h1 className="display-title mt-3 text-4xl">This step is not on the map.</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">The page you were looking for may have moved, or the link may be incomplete. Your courses and results are safe in your dashboard.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Link to="/" className="btn btn-primary"><ArrowLeft size={15} /> Back to home</Link>
        <Link to="/app" className="btn btn-secondary">Go to dashboard</Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <>
      <ScrollManager />
      <MaintenanceGate>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/courses/:slug" element={<PublicCoursePage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/disclaimer" element={<DisclaimerPage />} />

          {/* Auth */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ForgotPasswordPage />} />

          {/* Student (authenticated) */}
          <Route element={<RequireStudent />}>
            <Route path="/app/attempts/:attemptId" element={<ExamPage />} />
            <Route path="/app" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="courses/:slug" element={<CoursePage />} />
              <Route path="purchases" element={<PurchasesPage />} />
              <Route path="results" element={<ResultsPage />} />
              <Route path="results/:attemptId" element={<ResultPage />} />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              <Route path="ai-tutor" element={<TutorPage />} />
              <Route path="bookmarks" element={<BookmarksPage />} />
              <Route path="support" element={<SupportPage />} />
              <Route path="issues" element={<MyIssuesPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>

          </Route>

          {/* Admin */}
          <Route path="/admin" element={<RequireAdmin />}>
            <Route element={<AdminShell />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="content" element={<AdminContentPage />} />
                <Route path="tests" element={<AdminTestsPage />} />
                <Route path="questions" element={<AdminQuestionsPage />} />
                <Route path="question-images" element={<AdminQuestionImagesPage />} />
                <Route path="issues" element={<Navigate to="/admin/questions?tab=issues" replace />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="finance" element={<AdminFinancePage />} />
                <Route path="engagement" element={<AdminEngagementPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MaintenanceGate>
    </>
  )
}
