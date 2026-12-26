import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CreditCard, Download, Printer, ReceiptText } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useAuth } from '../../lib/auth'
import type { Purchase } from '../../lib/types'
import { formatDate, formatDateTime, inr } from '../../lib/utils'
import { Alert, Badge, Button, EmptyState, Modal, PageHeader, PageLoader, StatusBadge } from '../../components/ui'

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string)
}

function printReceipt(purchase: Purchase, brandName: string, supportEmail: string) {
  const win = window.open('', '_blank', 'width=760,height=900')
  if (!win) return
  win.document.write(`<!doctype html><html><head><title>Receipt ${escapeHtml(purchase.id)}</title>
  <style>
    body{font-family:Georgia,serif;color:#17231f;padding:40px;max-width:720px;margin:auto;line-height:1.5}
    h1{font-size:26px;margin:0 0 4px} .muted{color:#66726c;font-size:13px;font-family:Arial,sans-serif}
    table{width:100%;border-collapse:collapse;margin-top:24px;font-size:14px;font-family:Arial,sans-serif}
    td,th{padding:10px 0;border-bottom:1px solid #e2dbcd;text-align:left} th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#66726c}
    .right{text-align:right}.total{font-size:20px;font-weight:bold;border-top:2px solid #17231f}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #17231f;padding-bottom:16px}
    .foot{margin-top:36px;font-size:12px;color:#66726c;font-family:Arial,sans-serif}
  </style></head><body>
  <div class="head"><div><h1>${escapeHtml(brandName)}</h1><p class="muted">Payment receipt</p></div>
  <div class="muted right">Receipt no.<br><strong>${escapeHtml(purchase.id.slice(0, 8).toUpperCase())}</strong><br>${escapeHtml(formatDateTime(purchase.paidAt || purchase.createdAt))}</div></div>
  <p class="muted" style="margin-top:18px">Billed to<br><strong style="color:#17231f;font-size:15px">${escapeHtml(purchase.studentName)}</strong><br>${escapeHtml(purchase.studentEmail)}</p>
  <table><thead><tr><th>Description</th><th class="right">Amount</th></tr></thead><tbody>
  <tr><td><strong>${escapeHtml(purchase.courseTitle)}</strong><br><span class="muted">${purchase.renewal ? 'Access extension' : 'Course access'} · ${purchase.accessLifetime ? 'Lifetime' : `valid until ${escapeHtml(formatDate(purchase.accessExpiresAt))}`}</span></td><td class="right">${inr(purchase.baseAmount, { decimals: true })}</td></tr>
  ${purchase.discountAmount > 0 ? `<tr><td>Coupon discount${purchase.couponCode ? ` (${escapeHtml(purchase.couponCode)})` : ''}</td><td class="right">− ${inr(purchase.discountAmount, { decimals: true })}</td></tr>` : ''}
  <tr><td class="total">Total paid</td><td class="right total">${inr(purchase.finalAmount, { decimals: true })}</td></tr>
  </tbody></table>
  <p class="muted" style="margin-top:20px">Payment status: ${escapeHtml(purchase.status)} · Payment reference: ${escapeHtml(purchase.providerPaymentId || purchase.providerOrderId || '—')} · Method: ${escapeHtml(purchase.provider)}</p>
  <p class="foot">This is a computer-generated receipt for a course purchased on ${escapeHtml(brandName)}. For billing questions write to ${escapeHtml(supportEmail)}.<br>Access to a course is granted only for the course listed above.</p>
  <script>window.onload=function(){window.print()}<\/script></body></html>`)
  win.document.close()
}

export default function PurchasesPage() {
  const { user } = useAuth()
  const { name, setting } = useBranding()
  const [selected, setSelected] = useState<Purchase | null>(null)
  const query = useQuery({
    queryKey: ['purchases'],
    queryFn: async () => (await api.get<Purchase[]>('/payments/mine')).data,
  })

  if (query.isLoading) return <PageLoader label="Loading your purchases…" />
  if (query.isError) return <Alert tone="danger" title="Could not load purchases">{getApiError(query.error).message}</Alert>

  const purchases = [...(query.data || [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  const paid = purchases.filter((p) => p.status === 'PAID')
  const totalPaid = paid.reduce((sum, p) => sum + Number(p.finalAmount), 0)

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Purchases & receipts"
        description="Every course purchase, renewal and receipt in one place. Each payment is verified on the server before access is granted."
        actions={<Link to="/app/courses?tab=explore" className="btn btn-secondary btn-sm"><CreditCard size={15} /> Explore courses</Link>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-4"><p className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-muted">Successful payments</p><p className="font-display mt-1.5 text-2xl font-semibold">{paid.length}</p></div>
        <div className="card p-4"><p className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-muted">Total paid</p><p className="font-display mt-1.5 text-2xl font-semibold">{inr(totalPaid)}</p></div>
        <div className="card p-4"><p className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-muted">Awaiting payment</p><p className="font-display mt-1.5 text-2xl font-semibold">{purchases.filter((p) => p.status === 'PENDING').length}</p></div>
      </div>

      {purchases.length === 0 ? (
        <EmptyState
          icon={<ReceiptText size={26} />}
          title="No purchases yet"
          description="When you unlock a course, your payment record and receipt will appear here."
          action={<Link to="/app/courses?tab=explore" className="btn btn-primary">Explore courses <ArrowRight size={15} /></Link>}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Course</th><th>Date</th><th>Amount</th><th>Type</th><th>Status</th><th>Access</th><th></th></tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <p className="font-bold">{p.courseTitle}</p>
                      <p className="text-xs text-muted">Order {p.providerOrderId || p.id.slice(0, 8)}</p>
                    </td>
                    <td className="whitespace-nowrap text-xs">{formatDate(p.createdAt)}</td>
                    <td className="whitespace-nowrap font-bold tabular-nums">
                      {inr(p.finalAmount)}
                      {p.discountAmount > 0 && <p className="text-[0.68rem] font-semibold text-success">Saved {inr(p.discountAmount)}</p>}
                    </td>
                    <td><Badge tone={p.renewal ? 'accent' : 'neutral'}>{p.renewal ? 'Renewal' : 'New'}</Badge></td>
                    <td><StatusBadge status={p.status} /></td>
                    <td className="whitespace-nowrap text-xs">
                      {p.status === 'PAID' && p.accessActive ? (
                        <span className="font-semibold text-success">{p.accessLifetime ? 'Lifetime' : `Until ${formatDate(p.accessExpiresAt)}`}</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(p)}><ReceiptText size={14} /> Receipt</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="mt-4 text-xs leading-relaxed text-muted">
        Need help with a payment? Raise a ticket from <Link to="/app/support" className="link">Support</Link> and include the order reference. Refunds are reviewed by our team and, when approved, revoke access to the refunded course.
      </p>

      <Modal
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
        title="Payment receipt"
        description={selected ? `Receipt for ${selected.courseTitle}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            {selected && (
              <>
                <Button variant="secondary" onClick={() => printReceipt(selected, name, setting('brand.supportEmail', 'support@group2.in'))}>
                  <Printer size={15} /> Print
                </Button>
                <Button onClick={() => printReceipt(selected, name, setting('brand.supportEmail', 'support@group2.in'))}>
                  <Download size={15} /> Save as PDF
                </Button>
              </>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <p className="font-display text-2xl font-semibold">{name}</p>
                <p className="text-xs text-muted">Payment receipt</p>
              </div>
              <div className="text-right text-xs text-muted">
                <p>Receipt no.</p>
                <p className="font-mono font-bold text-ink">{selected.id.slice(0, 8).toUpperCase()}</p>
                <p className="mt-1">{formatDateTime(selected.paidAt || selected.createdAt)}</p>
              </div>
            </div>
            <div className="text-sm">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Billed to</p>
              <p className="mt-1 font-bold">{selected.studentName || user?.fullName}</p>
              <p className="text-xs text-muted">{selected.studentEmail || user?.email}</p>
            </div>
            <div className="rounded-2xl border border-line p-4 text-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-bold">{selected.courseTitle}</p>
                  <p className="mt-0.5 text-xs text-muted">{selected.renewal ? 'Access extension' : 'Course access'} · {selected.accessLifetime ? 'Lifetime' : selected.accessExpiresAt ? `valid until ${formatDate(selected.accessExpiresAt)}` : 'not active'}</p>
                </div>
                <p className="font-semibold tabular-nums">{inr(selected.baseAmount, { decimals: true })}</p>
              </div>
              {selected.discountAmount > 0 && (
                <div className="mt-2 flex justify-between text-success">
                  <span className="text-xs font-semibold">Coupon discount{selected.couponCode ? ` (${selected.couponCode})` : ''}</span>
                  <span className="text-xs font-bold tabular-nums">− {inr(selected.discountAmount, { decimals: true })}</span>
                </div>
              )}
              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                <span className="font-bold">Total {selected.status === 'PAID' ? 'paid' : 'payable'}</span>
                <span className="font-display text-2xl font-semibold">{inr(selected.finalAmount, { decimals: true })}</span>
              </div>
            </div>
            <dl className="grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5"><dt className="font-bold text-muted">Status</dt><dd className="mt-1"><StatusBadge status={selected.status} /></dd></div>
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5"><dt className="font-bold text-muted">Payment reference</dt><dd className="mt-1 break-all font-mono">{selected.providerPaymentId || selected.providerOrderId || '—'}</dd></div>
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5"><dt className="font-bold text-muted">Method</dt><dd className="mt-1 font-semibold capitalize">{selected.provider === 'dev' ? 'Development simulator' : selected.provider}</dd></div>
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5"><dt className="font-bold text-muted">Access starts</dt><dd className="mt-1 font-semibold">{selected.accessStartsAt ? formatDate(selected.accessStartsAt) : 'After payment confirmation'}</dd></div>
            </dl>
            {selected.status === 'REFUNDED' && (
              <Alert tone="warning">This payment was refunded{selected.refundedAt ? ` on ${formatDate(selected.refundedAt)}` : ''}. Course access granted by this purchase has been revoked.</Alert>
            )}
            {selected.status === 'PENDING' && (
              <Alert tone="warning">This order is awaiting payment confirmation. If you were charged and access is still locked, contact support with the order reference.</Alert>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
