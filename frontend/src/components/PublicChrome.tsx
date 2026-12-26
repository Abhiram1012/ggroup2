import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ArrowRight, LayoutDashboard, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { useBranding } from '../lib/branding'
import { Logo } from './Logo'
import { Button } from './ui'
import { cn } from '../lib/utils'

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  return (
    <button
      onClick={toggleTheme}
      className={cn('btn btn-ghost btn-icon text-ink-soft', className)}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

export function PublicNav() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => setOpen(false), [location.pathname, location.hash])

  const links = [
    { label: 'Courses', to: '/#courses' },
    { label: 'Exams', to: '/#exams' },
    { label: 'How it works', to: '/#how' },
    { label: 'FAQ', to: '/#faq' },
  ]

  const isHome = location.pathname === '/'
  return (
    <header
      className={cn(
        'no-print sticky top-0 z-40 transition-all duration-200',
        scrolled || !isHome ? 'border-b border-line bg-bg/85 backdrop-blur-xl' : 'border-b border-transparent bg-transparent',
      )}
    >
      <div className="section-shell flex h-[4.4rem] items-center justify-between gap-4">
        <Link to="/" aria-label="group2.in home" className="shrink-0">
          <Logo markSize={34} />
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {links.map((l) =>
            l.to.startsWith('/#') && isHome ? (
              <a key={l.to} href={l.to} className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink">
                {l.label}
              </a>
            ) : (
              <Link key={l.to} to={l.to} className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink">
                {l.label}
              </Link>
            ),
          )}
        </nav>
        <div className="hidden items-center gap-1.5 md:flex">
          <ThemeToggle />
          {user ? (
            <>
              {user.admin && (
                <Link to="/admin" className="btn btn-ghost btn-sm">
                  <ShieldCheck size={15} /> Admin
                </Link>
              )}
              <Link to="/app" className="btn btn-primary btn-sm">
                <LayoutDashboard size={15} /> Go to dashboard
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Start preparing <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <button className="btn btn-ghost btn-icon" onClick={() => setOpen((v) => !v)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-line bg-bg/95 backdrop-blur-xl md:hidden">
          <div className="section-shell flex flex-col gap-1 py-4">
            {links.map((l) => (
              <a key={l.to} href={l.to} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface-2">
                {l.label}
              </a>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
              {user ? (
                <>
                  {user.admin && (
                    <Link to="/admin" className="btn btn-secondary w-full">
                      <ShieldCheck size={15} /> Admin console
                    </Link>
                  )}
                  <Link to="/app" className="btn btn-primary w-full">
                    Go to dashboard
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary w-full">
                    Log in
                  </Link>
                  <Link to="/register" className="btn btn-primary w-full">
                    Create free account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

export function PublicFooter() {
  const { setting } = useBranding()
  return (
    <footer className="no-print mt-20 border-t border-line bg-surface/60">
      <div className="section-shell grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo markSize={34} showTagline />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            A focused preparation space for APPSC Group 2 aspirants. Take realistic mocks, review every answer and build confidence one attempt at a time.
          </p>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">Explore</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li><a className="hover:text-ink" href="/#courses">Courses</a></li>
            <li><a className="hover:text-ink" href="/#exams">Exams</a></li>
            <li><a className="hover:text-ink" href="/#how">How it works</a></li>
            <li><a className="hover:text-ink" href="/#faq">FAQ</a></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">Account</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/login">Log in</Link></li>
            <li><Link className="hover:text-ink" to="/register">Create account</Link></li>
            <li><Link className="hover:text-ink" to="/app">Student dashboard</Link></li>
            <li><Link className="hover:text-ink" to="/app/support">Support</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">Contact</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li>{setting('brand.supportEmail', 'support@group2.in')}</li>
            <li>{setting('brand.supportPhone', '+91 90000 00000')}</li>
            <li><Link className="hover:text-ink" to="/privacy">Privacy policy</Link></li>
            <li><Link className="hover:text-ink" to="/terms">Terms of use</Link></li>
          </ul>
        </div>
      </div>
      <div className="section-shell flex flex-col gap-2 border-t border-line py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} {useBranding().name}. All rights reserved.</p>
        <p>Independent practice platform for APPSC Group 2 preparation.</p>
      </div>
    </footer>
  )
}
