import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Bell,
  Bookmark,
  BookOpen,
  ChevronDown,
  ClipboardList,
  CreditCard,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
  X,
} from 'lucide-react'
import { api, getApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { cn, initials, timeAgo } from '../lib/utils'
import type { NotificationList } from '../lib/types'
import { Logo } from './Logo'
import { LanguageToggle, ThemeToggle } from './PublicChrome'
import { useLanguage } from '../lib/language'

const NAV = [
  {
    label: 'Your preparation',
    labelTe: 'మీ సన్నద్ధత',
    items: [
      { to: '/app', label: 'Study desk', labelTe: 'స్టడీ డెస్క్', icon: LayoutDashboard, end: true },
      { to: '/app/courses', label: 'Mock tests', labelTe: 'మాక్ టెస్ట్‌లు', icon: BookOpen },
      { to: '/app/results', label: 'My results', labelTe: 'నా ఫలితాలు', icon: ClipboardList },
      { to: '/app/bookmarks', label: 'Saved questions', labelTe: 'సేవ్ చేసిన ప్రశ్నలు', icon: Bookmark },
      { to: '/app/ai-tutor', label: 'Study help', labelTe: 'స్టడీ సహాయం', icon: Sparkles },
      { to: '/app/leaderboard', label: 'Leaderboard', labelTe: 'లీడర్‌బోర్డ్', icon: Trophy },
    ],
  },
  {
    label: 'Account',
    labelTe: 'ఖాతా',
    items: [
      { to: '/app/purchases', label: 'Purchases', labelTe: 'కొనుగోళ్లు', icon: CreditCard },
      { to: '/app/issues', label: 'My reports', labelTe: 'నా రిపోర్ట్‌లు', icon: AlertTriangle },
      { to: '/app/support', label: 'Support', labelTe: 'సహాయం', icon: LifeBuoy },
      { to: '/app/profile', label: 'Profile', labelTe: 'ప్రొఫైల్', icon: UserRound },
    ],
  },
]

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[4.4rem] items-center px-5">
        <Link to="/app" onClick={onNavigate} aria-label="group2.in dashboard">
          <Logo markSize={32} />
        </Link>
      </div>
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4" aria-label="Student navigation">
        {NAV.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted">{t(group.label, group.labelTe)}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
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
          </div>
        ))}
        {user?.admin && (
          <div className="mb-3 border-t border-line px-1 pt-4">
            <Link to="/admin" onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface-2 hover:text-ink">
              <ShieldCheck size={17} /> {t('Admin console', 'అడ్మిన్ కన్సోల్')}
            </Link>
          </div>
        )}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-xl bg-surface-2/70 p-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-on-primary">
            {initials(user?.displayName || user?.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{user?.displayName || user?.fullName}</p>
            <p className="truncate text-[0.7rem] text-muted">{user?.email}</p>
          </div>
          <button
            className="btn btn-ghost btn-icon shrink-0"
            aria-label="Log out"
            title="Log out"
            onClick={async () => {
              if (!window.confirm('Log out of your Group 2 account?')) return
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<NotificationList>('/notifications')).data,
    refetchInterval: 60000,
  })
  const unread = query.data?.unread ?? 0
  const items = query.data?.items ?? []

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const markRead = useMutation({
    mutationFn: async (id: string) => api.post(`/notifications/${id}/read`),
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ['notifications'] })
      const previous = qc.getQueryData<NotificationList>(['notifications'])
      qc.setQueryData<NotificationList>(['notifications'], (old) => {
        if (!old) return old
        return {
          ...old,
          unread: Math.max(0, old.unread - (old.items.find((n) => n.id === id && !n.readAt) ? 1 : 0)),
          items: old.items.map((n) => (n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n)),
        }
      })
      return { previous }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(['notifications'], ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const markAll = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-ghost btn-icon relative" onClick={() => setOpen((v) => !v)} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}>
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[1.1rem] min-w-[1.1rem] items-center justify-center rounded-full bg-primary px-1 text-[0.62rem] font-extrabold text-on-primary">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-bold">Notifications</p>
            {unread > 0 && (
              <button className="text-xs font-bold text-primary hover:underline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted">
                <Bell className="mx-auto mb-2 opacity-40" size={22} />
                You are all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div key={n.id} className={cn('flex gap-2 border-b border-line px-4 py-3 transition-colors last:border-0 hover:bg-surface-2', !n.readAt && 'bg-primary-soft/40')}>
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 gap-3 text-left"
                    onClick={() => {
                      if (!n.readAt) markRead.mutate(n.id)
                      setOpen(false)
                      if (n.link) navigate(n.link)
                    }}
                  >
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-line-strong' : 'bg-primary')} />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-snug">{n.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{n.message}</span>
                      <span className="mt-1 block text-[0.68rem] font-semibold text-muted">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                  {!n.readAt && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon shrink-0"
                      aria-label="Mark notification as read"
                      onClick={(e) => {
                        e.stopPropagation()
                        markRead.mutate(n.id)
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t } = useLanguage()
  const reduceMotion = useReducedMotion()
  useEffect(() => setMobileOpen(false), [location.pathname])

  return (
    <div className="min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[16.5rem] border-r border-line bg-surface/80 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[17rem] border-r border-line bg-surface shadow-2xl">
            <button className="btn btn-ghost btn-icon absolute right-2 top-3 z-10" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
              <X size={18} />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="lg:pl-[16.5rem]">
        <header className="no-print sticky top-0 z-20 flex h-[4.4rem] items-center justify-between gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <button className="btn btn-ghost btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu size={20} />
            </button>
            <div className="hidden items-center gap-2 text-sm font-semibold text-muted sm:flex">
              <GraduationCap size={16} className="text-primary" />
              <span>{t('APPSC Group 2 study desk', 'APPSC గ్రూప్ 2 స్టడీ డెస్క్')}</span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Link to="/" className="btn btn-ghost btn-sm hidden sm:inline-flex">{t('Home', 'హోమ్')}</Link>
            <LanguageToggle />
            <ThemeToggle />
            <NotificationBell />
            <details className="relative ml-1">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 text-sm font-bold hover:border-line-strong">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[0.68rem] font-extrabold text-on-primary">
                  {initials(user?.displayName || user?.fullName)}
                </span>
                <span className="hidden max-w-[8rem] truncate sm:inline">{user?.displayName}</span>
                <ChevronDown size={13} className="text-muted" />
              </summary>
              <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-44 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
                <Link to="/app/profile" className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface-2 hover:text-ink">
                  <UserRound size={15} /> Profile
                </Link>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-danger hover:bg-danger-soft"
                  onClick={async () => {
                    if (!window.confirm('Log out of your Group 2 account?')) return
                    await logout()
                    navigate('/login', { replace: true })
                  }}
                >
                  <LogOut size={15} /> Log out
                </button>
              </div>
            </details>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

export function useGlobalErrorToast() {
  return getApiError
}

export { BookMarked as BookmarkIcon, Headphones as HeadphonesIcon, MessageSquareText as MessageIcon } from 'lucide-react'
