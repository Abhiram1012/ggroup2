import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  FileQuestion,
  Images,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { cn, initials } from '../lib/utils'
import { Logo } from './Logo'
import { LanguageToggle, ThemeToggle } from './PublicChrome'
import { useLanguage } from '../lib/language'

const ITEMS = [
  { to: '/admin', label: 'Overview', labelTe: 'ఓవర్‌వ్యూ', icon: LayoutDashboard, end: true },
  { to: '/admin/content', label: 'Exams & Courses', labelTe: 'పరీక్షలు & కోర్సులు', icon: BookOpenCheck },
  { to: '/admin/tests', label: 'Mock Tests', labelTe: 'మాక్ టెస్ట్‌లు', icon: ListChecks },
  { to: '/admin/questions', label: 'Question Bank', labelTe: 'ప్రశ్న బ్యాంక్', icon: FileQuestion },
  { to: '/admin/question-images', label: 'Question Images', labelTe: 'ప్రశ్న చిత్రాలు', icon: Images },
  { to: '/admin/students', label: 'Students & Support', labelTe: 'విద్యార్థులు & సహాయం', icon: UsersRound },
  { to: '/admin/finance', label: 'Payments & Coupons', labelTe: 'చెల్లింపులు & వౌచర్లు', icon: IndianRupee },
  { to: '/admin/engagement', label: 'AI & Announcements', labelTe: 'AI & ప్రకటనలు', icon: Sparkles },
  { to: '/admin/settings', label: 'Settings & Audit', labelTe: 'సెట్టింగ్‌లు & ఆడిట్', icon: Settings },
]

function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[4.4rem] items-center gap-2 px-5">
        <Link to="/admin" onClick={onNavigate} className="flex items-center gap-2.5">
          <Logo markSize={32} />
        </Link>
      </div>
      <div className="mx-4 mb-4 flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-xs font-bold text-accent">
        <ShieldCheck size={15} /> {t('Admin console', 'అడ్మిన్ కన్సోల్')}
      </div>
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3" aria-label="Admin navigation">
        <div className="space-y-0.5">
          {ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                  isActive ? 'bg-primary-soft text-primary' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <item.icon size={17} strokeWidth={2.1} />
              {t(item.label, item.labelTe)}
            </NavLink>
          ))}
        </div>
      </nav>
      <div className="space-y-2 border-t border-line p-3">
        <Link to="/app" onClick={onNavigate} className="btn btn-secondary btn-sm w-full justify-start">
          <ArrowLeft size={15} /> {t('Back to student view', 'విద్యార్థి వీక్షణకు తిరిగి')}
        </Link>
        <div className="flex items-center gap-2.5 rounded-xl bg-surface-2/70 p-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[0.68rem] font-extrabold text-bg">
            {initials(user?.fullName || user?.displayName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold">{user?.fullName}</p>
            <p className="truncate text-[0.68rem] text-muted">{user?.roles.join(', ').replace(/_/g, ' ')}</p>
          </div>
          <button
            className="btn btn-ghost btn-icon shrink-0"
            aria-label="Log out"
            title="Log out"
            onClick={async () => {
              if (!window.confirm('Log out of the admin account?')) return
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

export function AdminShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { t } = useLanguage()
  useEffect(() => setMobileOpen(false), [location.pathname])
  return (
    <div className="min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[16.5rem] border-r border-line bg-surface/80 backdrop-blur-xl lg:block">
        <AdminSidebar />
      </aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[17rem] border-r border-line bg-surface shadow-2xl">
            <button className="btn btn-ghost btn-icon absolute right-2 top-3 z-10" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
              <X size={18} />
            </button>
            <AdminSidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="lg:pl-[16.5rem]">
        <header className="no-print sticky top-0 z-20 flex h-[4.4rem] items-center justify-between gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <button className="btn btn-ghost btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu size={20} />
            </button>
            <span className="text-sm font-semibold text-muted">{t('Operations & content management', 'ఆపరేషన్స్ & కంటెంట్ నిర్వహణ')}</span>
          </div>
          <div className="flex items-center gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
