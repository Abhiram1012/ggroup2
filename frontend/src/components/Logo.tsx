import { resolveAssetUrl } from '../lib/api'
import { useBranding } from '../lib/branding'
import { useTheme } from '../lib/theme'
import { cn } from '../lib/utils'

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
          src={resolveAssetUrl(customLogo)}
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
    <span className={cn('inline-flex items-center', className)}>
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
