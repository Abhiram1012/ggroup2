import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, IndianRupee, Pencil, Plus, RotateCcw, Ticket } from 'lucide-react'
import { api, downloadFile, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, Coupon, Purchase } from '../../lib/types'
import { formatDate, formatDateTime, inr, toIso, toLocalInput } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatCard, StatusBadge, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'

interface CouponDraft {
  code: string
  description: string
  discountType: 'PERCENT' | 'FIXED'
  discountValue: string
  maxDiscount: string
  courseId: string
  maxUses: string
  perUserLimit: string
  validFrom: string
  validUntil: string
  active: boolean
}

const emptyCoupon: CouponDraft = {
  code: '', description: '', discountType: 'PERCENT', discountValue: '', maxDiscount: '', courseId: '',
  maxUses: '100', perUserLimit: '1', validFrom: '', validUntil: '', active: true,
}

export default function AdminFinancePage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canManage = can('PAYMENT_MANAGE')
  const canPricing = can('PRICING_MANAGE')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [refundTarget, setRefundTarget] = useState<Purchase | null>(null)
  const [refundReason, setRefundReason] = useState('')
  const [couponOpen, setCouponOpen] = useState(false)
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null)
  const [draft, setDraft] = useState<CouponDraft>(emptyCoupon)
  const [couponError, setCouponError] = useState('')
  const [disableTarget, setDisableTarget] = useState<Coupon | null>(null)
  const [exporting, setExporting] = useState(false)

  const paymentsQuery = useQuery({
    queryKey: ['admin-payments', statusFilter],
    queryFn: async () => (await api.get<Purchase[]>('/admin/payments', { params: statusFilter === 'ALL' ? {} : { status: statusFilter } })).data,
    enabled: canManage,
  })
  const couponsQuery = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await api.get<Coupon[]>('/admin/coupons')).data,
    enabled: canPricing,
  })
  const coursesQuery = useQuery({
    queryKey: ['admin-courses'],
    queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data,
    enabled: couponOpen && canPricing,
  })

  const payments = paymentsQuery.data || []
  const paid = payments.filter((p) => p.status === 'PAID')
  const revenue = paid.reduce((s, p) => s + Number(p.finalAmount), 0)
  const refunded = payments.filter((p) => p.status === 'REFUNDED')

  const refundMutation = useMutation({
    mutationFn: async () => (await api.post(`/admin/payments/${refundTarget!.id}/refund`, { reason: refundReason.trim() })).data,
    onSuccess: () => {
      toast.success('Payment refunded', 'The purchase is marked refunded and course access from it is revoked.')
      setRefundTarget(null)
      setRefundReason('')
      qc.invalidateQueries({ queryKey: ['admin-payments'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => toast.error('Refund failed', getApiError(err).message),
  })

  const saveCouponMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: draft.code.trim().toUpperCase(),
        description: draft.description.trim() || undefined,
        discountType: draft.discountType,
        discountValue: Number(draft.discountValue),
        maxDiscount: draft.maxDiscount ? Number(draft.maxDiscount) : undefined,
        courseId: draft.courseId || undefined,
        maxUses: draft.maxUses.trim() === '' ? 100 : Number(draft.maxUses),
        perUserLimit: Number(draft.perUserLimit || 1),
        validFrom: toIso(draft.validFrom),
        validUntil: toIso(draft.validUntil),
        active: draft.active,
      }
      if (editingCoupon) return (await api.put(`/admin/coupons/${editingCoupon.id}`, payload)).data
      return (await api.post('/admin/coupons', payload)).data
    },
    onSuccess: () => {
      toast.success(editingCoupon ? 'Coupon updated' : 'Coupon created')
      setCouponOpen(false)
      setCouponError('')
      qc.invalidateQueries({ queryKey: ['admin-coupons'] })
    },
    onError: (err) => setCouponError(getApiError(err).message),
  })

  const disableMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/coupons/${id}`)).data,
    onSuccess: () => {
      toast.success('Coupon disabled')
      setDisableTarget(null)
      qc.invalidateQueries({ queryKey: ['admin-coupons'] })
    },
    onError: (err) => toast.error('Could not disable coupon', getApiError(err).message),
  })

  const openNewCoupon = () => {
    setEditingCoupon(null)
    setDraft(emptyCoupon)
    setCouponError('')
    setCouponOpen(true)
  }
  const openEditCoupon = (c: Coupon) => {
    setEditingCoupon(c)
    setDraft({
      code: c.code, description: c.description || '', discountType: c.discountType, discountValue: String(c.discountValue),
      maxDiscount: c.maxDiscount ? String(c.maxDiscount) : '', courseId: c.courseId || '', maxUses: String(c.maxUses),
      perUserLimit: String(c.perUserLimit), validFrom: toLocalInput(c.validFrom), validUntil: toLocalInput(c.validUntil), active: c.active,
    })
    setCouponError('')
    setCouponOpen(true)
  }

  const submitCoupon = () => {
    setCouponError('')
    if (!draft.code.trim()) return setCouponError('Coupon code is required.')
    const value = Number(draft.discountValue)
    if (!Number.isFinite(value) || value <= 0) return setCouponError('Enter a discount value greater than zero.')
    if (draft.discountType === 'PERCENT' && value > 100) return setCouponError('Percentage discount cannot be more than 100%.')
    const maxUses = draft.maxUses.trim() === '' ? 100 : Number(draft.maxUses)
    if (!Number.isFinite(maxUses) || maxUses < 0 || !Number.isInteger(maxUses)) return setCouponError('Maximum redemptions must be a whole number of 0 or more.')
    if (draft.validFrom && draft.validUntil && new Date(draft.validUntil) <= new Date(draft.validFrom)) return setCouponError('Expiry must be after the start date.')
    saveCouponMutation.mutate()
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      await downloadFile('/admin/payments/export', 'group2-payments.csv')
      toast.success('Export downloaded')
    } catch (err) {
      toast.error('Could not export payments', getApiError(err).message)
    } finally {
      setExporting(false)
    }
  }

  const courseOptions = useMemo(() => (coursesQuery.data || []).map((c) => ({ id: c.id, name: c.name })), [coursesQuery.data])

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Payments & vouchers"
        description="Track course purchases, issue refunds with an audit trail, export transactions and manage discount vouchers."
        actions={canManage ? <Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting}><Download size={15} /> Export CSV</Button> : undefined}
      />

      <Tabs defaultValue="payments">
        <TabsList className="max-w-md">
          <TabsTrigger value="payments">Transactions</TabsTrigger>
          <TabsTrigger value="coupons">Vouchers</TabsTrigger>
        </TabsList>

        <TabsContent value="payments">
          {!canManage ? (
            <Alert tone="warning">You do not have permission to view payments.</Alert>
          ) : (
            <>
              <div className="mb-5 grid gap-4 sm:grid-cols-3">
                <StatCard label="Revenue in view" value={inr(revenue)} hint={`${paid.length} paid order${paid.length === 1 ? '' : 's'}`} icon={<IndianRupee size={17} />} tone="primary" />
                <StatCard label="Orders in view" value={payments.length} hint={`${payments.filter((p) => p.status === 'PENDING').length} pending payment`} icon={<Ticket size={17} />} tone="accent" />
                <StatCard label="Refunded" value={refunded.length} hint={refunded.length ? inr(refunded.reduce((s, p) => s + Number(p.finalAmount), 0)) + ' refunded' : 'No refunds in this view'} icon={<RotateCcw size={17} />} tone="gold" />
              </div>

              <div className="card mb-4 flex flex-wrap items-end justify-between gap-3 p-4">
                <div className="w-full sm:w-52">
                  <label className="label" htmlFor="pay-status">Payment status</label>
                  <Select id="pay-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="ALL">All statuses</option>
                    <option value="PAID">Paid</option>
                    <option value="PENDING">Pending</option>
                    <option value="REFUNDED">Refunded</option>
                    <option value="FAILED">Failed</option>
                  </Select>
                </div>
                <p className="text-xs text-muted">Refunds revoke the course access granted by that purchase. The action is recorded in the audit log.</p>
              </div>

              {paymentsQuery.isLoading ? (
                <PageLoader label="Loading transactions…" />
              ) : paymentsQuery.isError ? (
                <Alert tone="danger" title="Could not load payments">{getApiError(paymentsQuery.error).message}</Alert>
              ) : payments.length === 0 ? (
                <EmptyState icon={<IndianRupee size={26} />} title="No payments in this view" description="Try a different status filter. New purchases appear here as soon as a student checks out." />
              ) : (
                <div className="card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="table-base">
                      <thead><tr><th>Order</th><th>Student</th><th>Course</th><th>Amount</th><th>Coupon</th><th>Status</th><th>Access until</th><th></th></tr></thead>
                      <tbody>
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <p className="font-mono text-[0.7rem] font-bold">{p.id.slice(0, 8).toUpperCase()}</p>
                              <p className="text-[0.68rem] text-muted">{formatDateTime(p.createdAt)}</p>
                            </td>
                            <td><p className="font-bold">{p.studentName}</p><p className="text-xs text-muted">{p.studentEmail}</p></td>
                            <td>
                              <p className="text-xs font-semibold">{p.courseTitle}</p>
                              {p.renewal && <Badge tone="accent" className="mt-1">Renewal</Badge>}
                            </td>
                            <td className="whitespace-nowrap font-bold tabular-nums">
                              {inr(p.finalAmount)}
                              {p.discountAmount > 0 && <p className="text-[0.68rem] font-semibold text-success">−{inr(p.discountAmount)} discount</p>}
                            </td>
                            <td className="text-xs">{p.couponCode ? <Badge tone="gold">{p.couponCode}</Badge> : <span className="text-muted">—</span>}</td>
                            <td><StatusBadge status={p.status} /></td>
                            <td className="whitespace-nowrap text-xs">{p.status === 'PAID' && p.accessActive ? (p.accessLifetime ? 'Lifetime' : formatDate(p.accessExpiresAt)) : '—'}</td>
                            <td className="text-right">
                              {p.status === 'PAID' && (
                                <Button variant="secondary" size="sm" onClick={() => { setRefundTarget(p); setRefundReason('') }}>Refund</Button>
                              )}
                              {p.status === 'REFUNDED' && <span className="text-[0.7rem] text-muted">{formatDate(p.refundedAt)}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="coupons">
          {!canPricing ? (
            <Alert tone="warning">You do not have permission to manage coupons.</Alert>
          ) : couponsQuery.isLoading ? (
            <PageLoader label="Loading coupons…" />
          ) : couponsQuery.isError ? (
            <Alert tone="danger" title="Could not load coupons">{getApiError(couponsQuery.error).message}</Alert>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted"><strong className="text-ink">{(couponsQuery.data || []).length}</strong> voucher{(couponsQuery.data || []).length === 1 ? '' : 's'} configured. The default campaign limit is 100 redemptions per voucher and can be changed per voucher.</p>
                <Button size="sm" onClick={openNewCoupon}><Plus size={15} /> New voucher</Button>
              </div>
              {(couponsQuery.data || []).length === 0 ? (
                <EmptyState icon={<Ticket size={26} />} title="No vouchers yet" description="Create a launch offer or a partner voucher. You control the discount, course scope, redemption limit and validity window." action={<Button onClick={openNewCoupon}><Plus size={15} /> Create voucher</Button>} />
              ) : (
                <div className="card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="table-base">
                      <thead><tr><th>Code</th><th>Discount</th><th>Applies to</th><th>Usage</th><th>Validity</th><th>Status</th><th></th></tr></thead>
                      <tbody>
                        {(couponsQuery.data || []).map((c) => (
                          <tr key={c.id}>
                            <td>
                              <p className="font-mono text-sm font-extrabold">{c.code}</p>
                              {c.description && <p className="mt-0.5 max-w-[14rem] text-xs text-muted">{c.description}</p>}
                            </td>
                            <td className="whitespace-nowrap font-bold">
                              {c.discountType === 'PERCENT' ? `${Number(c.discountValue)}% off` : `${inr(c.discountValue)} off`}
                              {c.maxDiscount ? <p className="text-[0.68rem] font-semibold text-muted">max {inr(c.maxDiscount)}</p> : null}
                            </td>
                            <td className="text-xs font-semibold">{c.courseName || 'All courses'}</td>
                            <td className="whitespace-nowrap text-xs">
                              <span className="font-bold">{c.usedCount}</span> / {c.maxUses === 0 ? '∞' : c.maxUses}
                              <p className="text-[0.68rem] text-muted">
                                {c.maxUses === 0 ? 'Unlimited redemptions' : `${Math.max(0, c.remainingUses ?? c.maxUses - c.usedCount)} remaining`} · {c.perUserLimit}/student
                              </p>
                            </td>
                            <td className="whitespace-nowrap text-xs text-muted">
                              {c.validFrom ? formatDate(c.validFrom) : 'Now'} → {c.validUntil ? formatDate(c.validUntil) : 'No expiry'}
                            </td>
                            <td>
                              <div className="flex flex-col items-start gap-1">
                                <Badge tone={c.active ? 'success' : 'neutral'}>{c.active ? 'Active' : 'Disabled'}</Badge>
                                {c.active && c.maxUses > 0 && c.usedCount >= c.maxUses && <Badge tone="warning">Offer closed</Badge>}
                                {c.active && c.validUntil && new Date(c.validUntil).getTime() < Date.now() && <Badge tone="danger">Expired</Badge>}
                              </div>
                            </td>
                            <td className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="sm" onClick={() => openEditCoupon(c)}><Pencil size={14} /> Edit</Button>
                                {c.active && <Button variant="ghost" size="sm" onClick={() => setDisableTarget(c)}>Disable</Button>}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Refund dialog */}
      <Modal
        open={!!refundTarget}
        onOpenChange={(v) => { if (!v && !refundMutation.isPending) { setRefundTarget(null); setRefundReason('') } }}
        title="Refund this payment?"
        description={refundTarget ? `${inr(refundTarget.finalAmount)} · ${refundTarget.courseTitle} · ${refundTarget.studentEmail}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundTarget(null)} disabled={refundMutation.isPending}>Cancel</Button>
            <Button variant="danger" loading={refundMutation.isPending} disabled={refundReason.trim().length < 3} onClick={() => refundMutation.mutate()}>Confirm refund</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="warning" title="This revokes course access">The refund marks the purchase as refunded and revokes the entitlement created by it. The gateway refund is recorded through the configured payment provider. This action is written to the audit log.</Alert>
          <Field label="Reason for refund" htmlFor="refund-reason" required>
            <Textarea id="refund-reason" rows={3} maxLength={500} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Duplicate payment reported by student" />
          </Field>
        </div>
      </Modal>

      {/* Coupon dialog */}
      <Modal
        open={couponOpen}
        onOpenChange={(v) => { if (!v && !saveCouponMutation.isPending) setCouponOpen(false) }}
        title={editingCoupon ? `Edit voucher ${editingCoupon.code}` : 'Create a voucher'}
        description="Set the discount, scope, redemption limit and validity. Students apply the voucher at checkout."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCouponOpen(false)} disabled={saveCouponMutation.isPending}>Cancel</Button>
            <Button loading={saveCouponMutation.isPending} onClick={submitCoupon}>{editingCoupon ? 'Save voucher' : 'Create voucher'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {couponError && <Alert tone="danger">{couponError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Voucher code" htmlFor="c-code" required hint="Students enter this at checkout. Letters and numbers work best.">
              <Input id="c-code" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/\s+/g, '') })} placeholder="e.g. GROUP2LAUNCH" maxLength={40} />
            </Field>
            <Field label="Description (internal)" htmlFor="c-desc">
              <Input id="c-desc" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="e.g. Launch offer for APPSC students" maxLength={255} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Discount type" htmlFor="c-type" required>
              <Select id="c-type" value={draft.discountType} onChange={(e) => setDraft({ ...draft, discountType: e.target.value as 'PERCENT' | 'FIXED' })}>
                <option value="PERCENT">Percentage (%)</option>
                <option value="FIXED">Fixed amount (₹)</option>
              </Select>
            </Field>
            <Field label={draft.discountType === 'PERCENT' ? 'Discount (%)' : 'Discount (₹)'} htmlFor="c-value" required>
              <Input id="c-value" type="number" min={1} max={draft.discountType === 'PERCENT' ? 100 : undefined} step="0.01" value={draft.discountValue} onChange={(e) => setDraft({ ...draft, discountValue: e.target.value })} placeholder={draft.discountType === 'PERCENT' ? '10' : '50'} />
            </Field>
            <Field label="Max discount (₹)" htmlFor="c-max" hint="Optional cap for percentage coupons.">
              <Input id="c-max" type="number" min={0} step="1" value={draft.maxDiscount} onChange={(e) => setDraft({ ...draft, maxDiscount: e.target.value })} placeholder="No cap" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Applies to" htmlFor="c-course">
              <Select id="c-course" value={draft.courseId} onChange={(e) => setDraft({ ...draft, courseId: e.target.value })}>
                <option value="">All courses</option>
                {courseOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Maximum redemptions" htmlFor="c-maxuses" hint="Default 100 per campaign. Enter 0 for unlimited.">
              <Input id="c-maxuses" type="number" min={0} step={1} value={draft.maxUses} onChange={(e) => setDraft({ ...draft, maxUses: e.target.value })} />
            </Field>
            <Field label="Uses per student" htmlFor="c-peruser">
              <Input id="c-peruser" type="number" min={1} max={100} step={1} value={draft.perUserLimit} onChange={(e) => setDraft({ ...draft, perUserLimit: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valid from" htmlFor="c-from" hint="Leave empty to start immediately.">
              <Input id="c-from" type="datetime-local" value={draft.validFrom} onChange={(e) => setDraft({ ...draft, validFrom: e.target.value })} />
            </Field>
            <Field label="Valid until" htmlFor="c-until" hint="Leave empty for no expiry.">
              <Input id="c-until" type="datetime-local" value={draft.validUntil} onChange={(e) => setDraft({ ...draft, validUntil: e.target.value })} />
            </Field>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2/50 px-4 py-3">
            <div>
              <p className="text-sm font-bold">Voucher active</p>
              <p className="text-xs text-muted">Inactive vouchers are rejected at checkout.</p>
            </div>
            <Switch checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} label={draft.active ? 'Active' : 'Inactive'} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!disableTarget}
        onOpenChange={(v) => !v && setDisableTarget(null)}
        title={`Disable voucher ${disableTarget?.code}?`}
        description="Students will no longer be able to apply this voucher. Existing purchases that used it are not affected."
        confirmLabel="Disable voucher"
        loading={disableMutation.isPending}
        onConfirm={() => disableTarget && disableMutation.mutate(disableTarget.id)}
      />
    </div>
  )
}
