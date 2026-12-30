import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, CreditCard, Lock, ShieldCheck, Ticket } from 'lucide-react'
import { api, getApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from './toast'
import { Alert, Button, Field, Input, Modal } from './ui'
import { accessLabel, cn, formatDate, inr } from '../lib/utils'
import { PriceTag } from './Price'
import type { CheckoutResponse, PaymentQuote, Purchase } from '../lib/types'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, cb: () => void) => void }
  }
}

async function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return true
  return new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function CheckoutModal({
  open,
  onOpenChange,
  courseId,
  courseName,
  onSuccess,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  courseId?: string
  courseName?: string
  onSuccess?: () => void
}) {
  const { user } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const [quote, setQuote] = useState<PaymentQuote | null>(null)
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const [loadingQuote, setLoadingQuote] = useState(false)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const [order, setOrder] = useState<CheckoutResponse | null>(null)
  const [done, setDone] = useState(false)

  const fetchQuote = async (coupon?: string) => {
    if (!courseId) return
    setLoadingQuote(true)
    setQuoteError('')
    try {
      const { data } = await api.post<PaymentQuote>('/payments/quote', { courseId, couponCode: coupon || undefined })
      setQuote(data)
      if (coupon) setAppliedCoupon(coupon.toUpperCase())
      if (!data.canPurchase) setQuoteError(data.message || 'This course is not available for purchase right now.')
    } catch (err) {
      const info = getApiError(err)
      setQuoteError(info.message)
      // Voucher errors should not wipe an existing valid quote.
      if (!quote) setQuote(null)
    } finally {
      setLoadingQuote(false)
    }
  }

  useEffect(() => {
    if (open && courseId) {
      setQuote(null)
      setOrder(null)
      setDone(false)
      setError('')
      setQuoteError('')
      setCouponInput('')
      setAppliedCoupon('')
      void fetchQuote()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, courseId])

  const refreshAfterPayment = async (purchase: Purchase) => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['dashboard'] }),
      qc.invalidateQueries({ queryKey: ['my-courses'] }),
      qc.invalidateQueries({ queryKey: ['available-courses'] }),
      qc.invalidateQueries({ queryKey: ['purchases'] }),
      qc.invalidateQueries({ queryKey: ['course-learn'] }),
      qc.invalidateQueries({ queryKey: ['notifications'] }),
      qc.invalidateQueries({ queryKey: ['course-access'] }),
    ])
    toast.success('Payment successful', `${purchase.courseTitle} is now unlocked${purchase.accessExpiresAt ? ` until ${formatDate(purchase.accessExpiresAt)}` : ''}.`)
    onSuccess?.()
  }

  const completeOrder = async (purchaseId: string) => {
    const { data } = await api.post<Purchase>('/payments/dev/complete', { purchaseId })
    setDone(true)
    await refreshAfterPayment(data)
    setTimeout(() => onOpenChange(false), 1500)
  }

  const startCheckout = async () => {
    if (!courseId || !quote?.canPurchase) return
    setError('')
    setPaying(true)
    try {
      const { data } = await api.post<CheckoutResponse>('/payments/checkout', {
        courseId,
        couponCode: appliedCoupon || undefined,
      })
      if (data.status === 'PAID') {
        setDone(true)
        await refreshAfterPayment({
          id: data.purchaseId,
          courseId,
          courseTitle: data.courseTitle,
          finalAmount: data.amount,
          currency: data.currency,
        } as Purchase)
        setTimeout(() => onOpenChange(false), 1500)
        return
      }
      setOrder(data)
      if (data.devMode || data.provider === 'dev') {
        setPaying(false)
        return
      }
      // Live Razorpay checkout
      const loaded = await loadRazorpay()
      if (!loaded || !window.Razorpay) {
        setError('Could not load the payment window. Check your connection and try again.')
        setPaying(false)
        return
      }
      const rzp = new window.Razorpay({
        key: data.gatewayKeyId,
        amount: Math.round(data.amount * 100),
        currency: data.currency,
        name: 'group2.in',
        description: data.courseTitle,
        order_id: data.providerOrderId,
        prefill: { name: user?.fullName, email: user?.email, contact: user?.phone },
        theme: { color: '#cb5235' },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const { data: purchase } = await api.post<Purchase>('/payments/verify', {
              purchaseId: data.purchaseId,
              providerOrderId: response.razorpay_order_id,
              providerPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            })
            setOrder(null)
            setDone(true)
            await refreshAfterPayment(purchase)
            setTimeout(() => onOpenChange(false), 1500)
          } catch (err) {
            setError(getApiError(err).message)
          } finally {
            setPaying(false)
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
      })
      rzp.on('payment.failed', () => {
        setError('The payment did not go through. No amount was captured — you can try again safely.')
        setPaying(false)
      })
      rzp.open()
    } catch (err) {
      const info = getApiError(err)
      setError(info.message)
      if (appliedCoupon && ((info.code || '').startsWith('COUPON_') || info.code === 'INVALID_COUPON')) {
        setAppliedCoupon('')
        setQuoteError(info.message)
        void fetchQuote()
      }
      setPaying(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(v) => {
        if (!paying) onOpenChange(v)
      }}
      title={done ? 'You are all set' : order ? 'Complete your payment' : 'Unlock this course'}
      description={done ? undefined : courseName || quote?.courseTitle}
      size="md"
    >
      {done ? (
        <div className="flex flex-col items-center py-8 text-center">
          <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success">
            <BadgeCheck size={32} />
          </span>
          <h3 className="font-display text-2xl font-semibold">Course unlocked</h3>
          <p className="mt-2 max-w-sm text-sm text-muted">Your payment is confirmed and the course is now available in My Courses. Closing this window…</p>
        </div>
      ) : (
        <div className="space-y-4">
          {error && <Alert tone="danger" title="Payment could not be completed">{error}</Alert>}

          {!order ? (
            <>
              {!quote && loadingQuote ? (
                <div className="space-y-3">
                  <div className="skeleton h-20 w-full" />
                  <div className="skeleton h-10 w-full" />
                </div>
              ) : quote ? (
                <>
                  <div className="rounded-2xl border border-line bg-surface-2/50 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">Course</p>
                        <p className="mt-1 font-display text-lg font-semibold leading-tight">{quote.courseTitle}</p>
                        <p className="mt-1.5 text-xs text-muted">{accessLabel(quote.accessDays, quote.lifetimeAccess)} · one-time payment</p>
                      </div>
                      <span className="badge badge-accent shrink-0"><ShieldCheck size={12} /> Secure</span>
                    </div>
                    {quote.renewal && (
                      <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-xs font-semibold text-accent">
                        This extends your current access{quote.currentExpiry ? ` from ${formatDate(quote.currentExpiry)}` : ''}.
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-line bg-primary-soft/30 p-4">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">Offer price</p>
                        <PriceTag price={quote.baseAmount} originalPrice={quote.originalPrice} size="md" className="mt-1" />
                      </div>
                      {quote.discountAmount > 0 && (
                        <span className="rounded-lg bg-success-soft px-2.5 py-1 text-xs font-extrabold text-success">
                          You save {inr(quote.discountAmount)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="label" htmlFor="coupon">Apply voucher</label>
                    <div className="flex gap-2">
                      <Input
                        id="coupon"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Enter voucher code"
                        autoComplete="off"
                        aria-invalid={!!quoteError && !!appliedCoupon}
                      />
                      {appliedCoupon ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setCouponInput('')
                            setAppliedCoupon('')
                            setQuoteError('')
                            void fetchQuote()
                          }}
                          disabled={loadingQuote}
                        >
                          Remove
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => fetchQuote(couponInput.trim())}
                          loading={loadingQuote}
                          disabled={!couponInput.trim() || loadingQuote}
                        >
                          <Ticket size={15} /> Apply
                        </Button>
                      )}
                    </div>
                    {quoteError ? (
                      <p className="field-error" role="alert">{quoteError}</p>
                    ) : appliedCoupon ? (
                      <p className="field-hint text-success">Voucher {appliedCoupon} applied{quote.couponDescription ? ` — ${quote.couponDescription}` : ''}.</p>
                    ) : (
                      <p className="field-hint">Enter a valid voucher code above to see your discount.</p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-2xl border border-line p-4 text-sm">
                    <div className="flex justify-between gap-2 text-muted">
                      <span>Course fee (offer price)</span>
                      <span className="text-right font-semibold text-ink">
                        {quote.originalPrice != null && quote.originalPrice > quote.baseAmount && (
                          <span className="mr-2 font-semibold text-muted line-through decoration-danger/70">{inr(quote.originalPrice)}</span>
                        )}
                        {inr(quote.baseAmount)}
                      </span>
                    </div>
                    {quote.discountAmount > 0 && (
                      <div className="flex justify-between gap-2 text-success">
                        <span>Voucher discount{quote.couponCode ? ` (${quote.couponCode})` : ''}</span>
                        <span className="font-semibold">− {inr(quote.discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between border-t border-line pt-2.5">
                      <span className="font-bold">Final payable amount</span>
                      <span className="font-display text-2xl font-semibold">{inr(quote.finalAmount)}</span>
                    </div>
                  </div>

                  {!quote.canPurchase && <Alert tone="warning">{quote.message || 'This course is not open for purchase right now.'}</Alert>}

                  <Button className="w-full" size="lg" onClick={startCheckout} loading={paying || loadingQuote} disabled={!quote.canPurchase || loadingQuote}>
                    <Lock size={15} />
                    {quote.finalAmount <= 0 ? 'Confirm free access' : `Pay ${inr(quote.finalAmount)} securely`}
                  </Button>
                  <p className="text-center text-[0.72rem] leading-relaxed text-muted">
                    Payments are processed by Razorpay. Your access is activated only after the payment is verified on our server.
                  </p>
                </>
              ) : (
                <Alert tone="danger">{quoteError || 'Unable to load the course price. Please try again.'}</Alert>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-warning/40 bg-warning-soft/60 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-warning"><CreditCard size={16} /> Local payment simulator (development mode)</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  Live Razorpay keys are not configured on this server, so this order can be completed with a simulated payment. No real money is charged in development mode.
                </p>
              </div>
              <dl className="space-y-2 rounded-2xl border border-line p-4 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-muted">Course</dt><dd className="text-right font-semibold">{order.courseTitle}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted">Amount</dt><dd className="font-bold">{inr(order.amount)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted">Order reference</dt><dd className="max-w-[16rem] truncate font-mono text-xs">{order.providerOrderId}</dd></div>
              </dl>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setOrder(null)
                    void fetchQuote(appliedCoupon || undefined)
                  }}
                  disabled={paying}
                >
                  Back
                </Button>
                <Button
                  className="flex-1"
                  loading={paying}
                  onClick={async () => {
                    setPaying(true)
                    setError('')
                    try {
                      await completeOrder(order.purchaseId)
                    } catch (err) {
                      setError(getApiError(err).message)
                    } finally {
                      setPaying(false)
                    }
                  }}
                >
                  <CheckCircleIcon /> Simulate successful payment
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function CheckCircleIcon() {
  return <BadgeCheck size={16} />
}

export function CouponHint({ className }: { className?: string }) {
  return <span className={cn('text-xs text-muted', className)}>Coupons are applied at checkout.</span>
}
