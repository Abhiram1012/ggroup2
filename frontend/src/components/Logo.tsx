import { useBranding } from '../lib/branding'
import { useTheme } from '../lib/theme'
import { cn } from '../lib/utils'

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 72 64" fill="none" aria-hidden="true" className={className}>
      <path d="M5 9c9-2 19 0 28 7v37C24 46 15 44 5 47V9Z" stroke="var(--c-primary)" strokeWidth="5.5" strokeLinejoin="round" />
      <path d="M67 9c-9-2-19 0-28 7v37c9-7 18-9 28-6V9Z" stroke="var(--c-primary)" strokeWidth="5.5" strokeLinejoin="round" />
      <path d="M45 24c5 2 10 3 15 3v15c-5-2-10-2-15 1V24Z" fill="var(--c-accent)" />
      <path d="M34 27c9-11 18-16 28-17v9c-9 1-17 5-24 13l-4-5Z" fill="var(--c-accent)" />
      <path d="M22 32l12 11L66 8" stroke="var(--c-primary)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52 8h14v14" stroke="var(--c-primary)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Logo({
  className,
  markSize = 36,
  showTagline = false,
  textClassName,
}: {
  className?: string
  markSize?: number
  showTagline?: boolean
  textClassName?: string
}) {
  const { name, tagline, setting } = useBranding()
  const { theme } = useTheme()
  const lightLogo = setting('brand.logoUrl')
  const darkLogo = setting('brand.logoDarkUrl')
  const customLogo = theme === 'dark' ? darkLogo || lightLogo : lightLogo
  if (customLogo) {
    return (
      <span className={cn('inline-flex items-center', className)}>
        <img
          src={customLogo}
          alt={name}
          className="w-auto max-w-[11rem] object-contain"
          style={{ height: Math.round(markSize * 1.15) }}
        />
      </span>
    )
  }
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const suffix = dot > 0 ? name.slice(dot) : ''
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark size={markSize} className="shrink-0" />
      <span className={cn('flex min-w-0 flex-col', showTagline ? 'gap-1' : 'justify-center')}>
        <span className={cn('font-display text-[1.35rem] font-semibold leading-[1.05] tracking-tight', textClassName ?? 'text-primary')}>
          {base}
          {suffix && <span className={textClassName ? '' : 'text-accent'}>{suffix}</span>}
        </span>
        {showTagline && tagline && (
          <span className="block text-[0.62rem] font-bold uppercase leading-[1.35] tracking-[0.13em] text-muted">{tagline}</span>
        )}
      </span>
    </span>
  )
}
