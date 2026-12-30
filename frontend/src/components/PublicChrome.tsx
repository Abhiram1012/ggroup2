import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ArrowRight, Languages, LayoutDashboard, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { useLanguage } from '../lib/language'
import { useBranding } from '../lib/branding'
import { Logo } from './Logo'
import { Button } from './ui'
import { cn } from '../lib/utils'

function InstagramIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FacebookIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5h1.65V4.6c-.3-.04-1.3-.13-2.45-.13-2.4 0-4.05 1.47-4.05 4.17v2.26H7.5V14h2.7v8h3.3z" />
    </svg>
  )
}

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

export function LanguageToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const { language, toggleLanguage } = useLanguage()
  return (
    <button
      onClick={toggleLanguage}
      className={cn('btn btn-ghost btn-sm text-ink-soft', !showLabel && 'btn-icon', className)}
      aria-label={language === 'en' ? 'Switch interface to Telugu' : 'Switch interface to English'}
      title={language === 'en' ? 'Switch interface to Telugu' : 'Switch interface to English'}
    >
      <Languages size={17} />
      {showLabel && <span className="text-xs font-bold">{language === 'en' ? 'తెలుగు' : 'English'}</span>}
    </button>
  )
}

export function PublicNav() {
  const { user } = useAuth()
  const { t } = useLanguage()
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
    { label: t('Courses', 'కోర్సులు'), to: '/#courses' },
    { label: t('Exams', 'పరీక్షలు'), to: '/#exams' },
    { label: t('How it works', 'ఇది ఎలా పనిచేస్తుంది'), to: '/#how' },
    { label: t('FAQ', 'ప్రశ్నలు'), to: '/#faq' },
    { label: t('Disclaimer', 'డిస్క్లెయిమర్'), to: '/disclaimer' },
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
          <LanguageToggle />
          <ThemeToggle />
          {user ? (
            <>
              {user.admin && (
                <Link to="/admin" className="btn btn-ghost btn-sm">
                  <ShieldCheck size={15} /> {t('Admin', 'అడ్మిన్')}
                </Link>
              )}
              <Link to="/app" className="btn btn-primary btn-sm">
                <LayoutDashboard size={15} /> {t('Go to dashboard', 'డాష్‌బోర్డ్‌కు వెళ్లండి')}
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                {t('Log in', 'లాగిన్')}
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                {t('Start preparing', 'ప్రారంభించండి')} <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 md:hidden">
          <LanguageToggle />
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
                      <ShieldCheck size={15} /> {t('Admin console', 'అడ్మిన్ కన్సోల్')}
                    </Link>
                  )}
                  <Link to="/app" className="btn btn-primary w-full">
                    {t('Go to dashboard', 'డాష్‌బోర్డ్‌కు వెళ్లండి')}
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary w-full">
                    {t('Log in', 'లాగిన్')}
                  </Link>
                  <Link to="/register" className="btn btn-primary w-full">
                    {t('Create free account', 'ఉచిత ఖాతా సృష్టించండి')}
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
  const { setting, name } = useBranding()
  const { t } = useLanguage()
  return (
    <footer className="no-print mt-16 border-t border-line bg-surface/60 sm:mt-20">
      <div className="section-shell grid gap-8 py-10 sm:gap-10 sm:py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo markSize={38} showTagline className="items-start gap-3" />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted">
            {t(
              'A focused preparation space for APPSC Group 2 aspirants. Take realistic mocks, review every answer and build confidence one attempt at a time.',
              'APPSC గ్రూప్ 2 అభ్యర్థుల కోసం ఒక కేంద్రీకృత సాధన వేదిక. వాస్తవిక మాక్ పరీక్షలు రాయండి, ప్రతి సమాధానాన్ని సమీక్షించండి.',
            )}
          </p>
          <div className="mt-5 flex items-center gap-2">
            <a
              href="https://www.instagram.com/group2.in/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="group2.in on Instagram"
              title="Instagram"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-soft transition-colors hover:border-primary hover:text-primary"
            >
              <InstagramIcon size={18} />
            </a>
            <a
              href="https://www.facebook.com/group2.in"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="group2.in on Facebook"
              title="Facebook"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-soft transition-colors hover:border-primary hover:text-primary"
            >
              <FacebookIcon size={18} />
            </a>
          </div>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">{t('Explore', 'అన్వేషించండి')}</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/#courses">{t('Courses', 'కోర్సులు')}</Link></li>
            <li><Link className="hover:text-ink" to="/#exams">{t('Exams', 'పరీక్షలు')}</Link></li>
            <li><Link className="hover:text-ink" to="/#how">{t('How it works', 'ఇది ఎలా పనిచేస్తుంది')}</Link></li>
            <li><Link className="hover:text-ink" to="/#faq">{t('FAQ', 'ప్రశ్నలు')}</Link></li>
            <li><Link className="hover:text-ink" to="/disclaimer">{t('Disclaimer', 'డిస్క్లెయిమర్')}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">{t('Account', 'ఖాతా')}</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/login">{t('Log in', 'లాగిన్')}</Link></li>
            <li><Link className="hover:text-ink" to="/register">{t('Create account', 'ఖాతా సృష్టించండి')}</Link></li>
            <li><Link className="hover:text-ink" to="/app">{t('Student dashboard', 'విద్యార్థి డాష్‌బోర్డ్')}</Link></li>
            <li><Link className="hover:text-ink" to="/app/support">{t('Support', 'సహాయం')}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink">{t('Contact', 'సంప్రదించండి')}</h4>
          <ul className="space-y-2 text-sm text-muted">
            <li>{setting('brand.supportEmail', 'support@group2.in')}</li>
            <li>{setting('brand.supportPhone', '+91 90000 00000')}</li>
            <li><Link className="hover:text-ink" to="/privacy">{t('Privacy policy', 'గోప్యతా విధానం')}</Link></li>
            <li><Link className="hover:text-ink" to="/terms">{t('Terms of use', 'వినియోగ నిబంధనలు')}</Link></li>
            <li><Link className="hover:text-ink" to="/disclaimer">{t('Disclaimer', 'డిస్క్లెయిమర్')}</Link></li>
          </ul>
        </div>
      </div>
      <div className="section-shell flex flex-col gap-2 border-t border-line py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} {name}. {t('All rights reserved.', 'సర్వహక్కులు రక్షితం.')}</p>
        <p>{t('Independent practice platform for APPSC Group 2 preparation.', 'APPSC గ్రూప్ 2 తయారీ కోసం స్వతంత్ర సాధన వేదిక.')}</p>
      </div>
    </footer>
  )
}
