import { useBranding } from '../lib/branding'
import { cn } from '../lib/utils'

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
      <path d="M5 9c6.6-.8 11.4 1.1 15 5v20.5c-3.8-3.6-8.9-5.2-15-4.5V9Z" stroke="var(--c-primary)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M35 9c-6.6-.8-11.4 1.1-15 5v20.5c3.8-3.6 8.9-5.2 15-4.5V9Z" stroke="var(--c-accent)" strokeWidth="3" strokeLinejoin="round" />
      <path d="m10.6 21.8 6.3 6.2L31.6 10.4" stroke="var(--c-primary)" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m26.4 10.5 5.2-.9-.9 5.2" stroke="var(--c-primary)" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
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
  const { name, tagline } = useBranding()
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={markSize} className="shrink-0 text-ink" />
      <span className={cn('flex min-w-0 flex-col', showTagline ? 'gap-1' : 'justify-center')}>
        <span className={cn('font-display text-[1.35rem] font-semibold leading-[1.05] tracking-tight', textClassName)}>{name}</span>
        {showTagline && tagline && (
          <span className="block text-[0.62rem] font-bold uppercase leading-[1.35] tracking-[0.13em] text-muted">{tagline}</span>
        )}
      </span>
    </span>
  )
}
