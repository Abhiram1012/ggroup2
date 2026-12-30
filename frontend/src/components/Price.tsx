import { inr } from '../lib/utils'
import { cn } from '../lib/utils'

/**
 * Shows the offer price prominently and the original list price struck through.
 * The payable amount is always recalculated on the server at checkout.
 */
export function PriceTag({
  price,
  originalPrice,
  size = 'md',
  className,
}: {
  price: number
  originalPrice?: number | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}) {
  const hasOffer = originalPrice != null && Number(originalPrice) > Number(price)
  const priceClass = size === 'sm' ? 'text-xl' : size === 'md' ? 'text-2xl' : size === 'lg' ? 'text-3xl' : 'text-5xl'
  const oldClass = size === 'sm' ? 'text-xs' : size === 'md' ? 'text-sm' : 'text-base'
  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5', className)}>
      <span className={cn('font-display font-semibold leading-none tracking-tight text-ink', priceClass)}>{inr(price)}</span>
      {hasOffer && (
        <span className={cn('font-semibold text-muted line-through decoration-danger/70 decoration-2', oldClass)} aria-label={`Original price ${inr(originalPrice)}`}>
          {inr(originalPrice)}
        </span>
      )}
    </span>
  )
}
