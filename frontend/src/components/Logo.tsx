import { useBranding } from '../lib/branding'
import { cn } from '../lib/utils'

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
      <path d="M4.5 8.5c6.8-.8 11.8 1.2 15.5 5.2v21c-4-3.7-9.2-5.4-15.5-4.7v-21.5Z" stroke="var(--c-primary)" strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M35.5 8.5c-6.8-.8-11.8 1.2-15.5 5.2v21c4-3.7 9.2-5.4 15.5-4.7v-21.5Z" stroke="var(--c-accent)" strokeWidth="3.2" strokeLinejoin="round" />
      <path d="m10.5 22 6.7 6L31.5 10" stroke="var(--c-primary)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m26.8 10.2 5-.9-.9 5" stroke="var(--c-primary)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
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
      <span className="flex flex-col leading-none">
        <span className={cn('font-display text-[1.35rem] font-semibold tracking-tight', textClassName)}>{name}</span>
        {showTagline && <span className="mt-1 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-muted">{tagline}</span>}
      </span>
    </span>
  )
}
