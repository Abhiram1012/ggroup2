import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  LifeBuoy,
  Mail,
  MailOpen,
  MessageSquareText,
  Search,
  ShieldCheck,
  ShieldOff,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, AdminUser, AdminUserDetail, ContactMessage, Entitlement, Paged, SupportTicket } from '../../lib/types'
import { formatDate, formatDateTime, inr, prettyKey, timeAgo, toIso } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'

type AccessMode = 'DAYS' | 'EXPIRY' | 'LIFETIME'

function StudentDetailModal({ userId, courses, onClose }: { userId: string | null; courses: AdminCourse[]; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [tab, setTab] = useState('access')
  const [courseId, setCourseId] = useState('')
  const [mode, setMode] = useState<AccessMode>('DAYS')
  const [days, setDays] = useState('180')
  const [expiry, setExpiry] = useState('')
  const [notes, setNotes] = useState('')
  const [complimentary, setComplimentary] = useState(true)
  const [grantError, setGrantError] = useState('')
  const [revokeTarget, setRevokeTarget] = useState<Entitlement | null>(null)
  const [statusConfirm, setStatusConfirm] = useState<null | 'disable' | 'enable'>(null)

  useEffect(() => {
    setTab('access'); setCourseId(''); setMode('DAYS'); setDays('180'); setExpiry(''); setNotes(''); setComplimentary(true); setGrantError('')
  }, [userId])

  const detailQuery = useQuery({
    queryKey: ['admin-user', userId],
    queryFn: async () => (await api.get<AdminUserDetail>(`/admin/users/${userId}`)).data,
    enabled: !!userId,
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-user', userId] })
    qc.invalidateQueries({ queryKey: ['admin-users'] })
    qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
  }

  const statusMutation = useMutation({
    mutationFn: async (enabled: boolean) => api.put(`/admin/users/${userId}/status`, { enabled, unlock: false }),
    onSuccess: () => {
      toast.success('Account status updated')
      setStatusConfirm(null)
      refresh()
    },
    onError: (err) => toast.error('Could not update account', getApiError(err).message),
  })

  const grantMutation = useMutation({
    mutationFn: async () => {
      let expiresAt: string | undefined
      if (mode === 'DAYS') {
        const d = Number(days)
        if (!Number.isFinite(d) || d < 1) throw new Error('Enter a number of days of 1 or more.')
        expiresAt = new Date(Date.now() + d * 86400000).toISOString()
      } else if (mode === 'EXPIRY') {
        expiresAt = toIso(expiry)
        if (!expiresAt) throw new Error('Choose an expiry date and time.')
        if (new Date(expiresAt).getTime() <= Date.now()) throw new Error('Expiry must be in the future.')
      }
      return (await api.post(`/admin/users/${userId}/access`, {
        courseId, expiresAt, lifetime: mode === 'LIFETIME', notes: notes.trim() || undefined, complimentary,
      })).data
    },
    onSuccess: () => {
      toast.success('Course access granted', 'The student can use the course immediately, unless the start time is in the future.')
      setNotes(''); setGrantError('')
      refresh()
    },
    onError: (err) => setGrantError(getApiError(err).message),
  })

  const revokeMutation = useMutation({
    mutationFn: async (ent: Entitlement) => api.delete(`/admin/users/${userId}/access/${ent.courseId}`, { params: { note: 'Revoked from admin console' } }),
    onSuccess: () => {
      toast.success('Access revoked', 'The revocation is recorded in the audit log.')
      setRevokeTarget(null)
      refresh()
    },
    onError: (err) => toast.error('Could not revoke access', getApiError(err).message),
  })

  const detail = detailQuery.data
  const account = detail?.account
  const user = account?.user

  return (
    <>
      <Modal
        open={!!userId}
        onOpenChange={(v) => !v && onClose()}
        title={user ? user.fullName : 'Student details'}
        description={user ? `${user.email} · ${user.phone} · joined ${formatDate(user.createdAt)}` : undefined}
        size="xl"
      >
        {detailQuery.isLoading ? (
          <PageLoader label="Loading student…" />
        ) : detailQuery.isError || !detail || !account || !user ? (
          <Alert tone="danger" title="Could not load this student">{getApiError(detailQuery.error).message}</Alert>
        ) : (
          <div className="space-y-5">
            {/* Summary */}
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Account</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone={user.enabled ? 'success' : 'danger'}>{user.enabled ? 'Enabled' : 'Disabled'}</Badge>
                  {account.locked && <Badge tone="warning">Locked</Badge>}
                  {user.roles.map((r) => <Badge key={r} tone="neutral">{r.replace(/_/g, ' ')}</Badge>)}
                </div>
                <p className="mt-2 text-xs text-muted">Last login: {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : 'Never'}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Verification</p>
                <p className="mt-2 text-xs font-semibold">Email: {user.emailVerified ? 'Verified' : 'Not verified'}</p>
                <p className="text-xs font-semibold">Mobile: {user.phoneVerified ? 'Verified' : 'Not verified'}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Payments</p>
                <p className="font-display mt-1 text-2xl font-semibold">{account.purchaseCount}</p>
                <p className="text-xs text-muted">{detail.purchases.filter((p) => p.status === 'PAID').length} paid · {inr(detail.purchases.filter((p) => p.status === 'PAID').reduce((s, p) => s + Number(p.finalAmount), 0))}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Tests taken</p>
                <p className="font-display mt-1 text-2xl font-semibold">{detail.results.length}</p>
                <p className="text-xs text-muted">Linked to this account</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {user.enabled ? (
                <Button variant="secondary" size="sm" onClick={() => setStatusConfirm('disable')}><ShieldOff size={14} /> Disable account</Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setStatusConfirm('enable')}><ShieldCheck size={14} /> Enable account</Button>
              )}
              {account.locked && <Badge tone="warning">Too many failed logins — disable then enable, or ask the student to reset their password.</Badge>}
            </div>

            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="access">Course access ({detail.entitlements.length})</TabsTrigger>
                <TabsTrigger value="purchases">Purchases ({detail.purchases.length})</TabsTrigger>
                <TabsTrigger value="results">Results ({detail.results.length})</TabsTrigger>
                <TabsTrigger value="grant">Grant access</TabsTrigger>
              </TabsList>

              <TabsContent value="access">
                {detail.entitlements.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">This student has no course entitlements yet. Grant complimentary access or wait for a purchase.</div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="table-base">
                      <thead><tr><th>Course</th><th>Source</th><th>Starts</th><th>Expires</th><th>Status</th><th></th></tr></thead>
                      <tbody>
                        {detail.entitlements.map((e) => (
                          <tr key={e.id}>
                            <td className="font-bold">{e.courseName}</td>
                            <td className="text-xs">{prettyKey(e.source)}{e.notes && <p className="mt-0.5 max-w-[12rem] text-[0.68rem] text-muted">{e.notes}</p>}</td>
                            <td className="whitespace-nowrap text-xs">{formatDate(e.startsAt)}</td>
                            <td className="whitespace-nowrap text-xs">{e.expiresAt ? formatDate(e.expiresAt) : 'Lifetime'}</td>
                            <td>
                              {e.usable ? <Badge tone="success">Usable</Badge> : e.active ? <Badge tone="warning">Not yet / expired</Badge> : <Badge tone="danger">{e.revokedAt ? 'Revoked' : 'Inactive'}</Badge>}
                            </td>
                            <td className="text-right">
                              {e.usable && <Button variant="ghost" size="sm" onClick={() => setRevokeTarget(e)}>Revoke</Button>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="purchases">
                {detail.purchases.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No purchases recorded.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="table-base">
                      <thead><tr><th>Date</th><th>Course</th><th>Amount</th><th>Coupon</th><th>Status</th><th>Access until</th></tr></thead>
                      <tbody>
                        {detail.purchases.map((p) => (
                          <tr key={p.id}>
                            <td className="whitespace-nowrap text-xs">{formatDate(p.createdAt)}</td>
                            <td className="text-xs font-semibold">{p.courseTitle}{p.renewal && <Badge tone="accent" className="ml-1.5">Renewal</Badge>}</td>
                            <td className="whitespace-nowrap text-xs font-bold">{inr(p.finalAmount)}</td>
                            <td className="text-xs">{p.couponCode || '—'}</td>
                            <td><StatusBadge status={p.status} /></td>
                            <td className="whitespace-nowrap text-xs">{p.status === 'PAID' && p.accessActive ? (p.accessLifetime ? 'Lifetime' : formatDate(p.accessExpiresAt)) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="results">
                {detail.results.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No submitted tests yet.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="table-base">
                      <thead><tr><th>Test</th><th>Course</th><th>Score</th><th>Accuracy</th><th>Rank</th><th>Submitted</th></tr></thead>
                      <tbody>
                        {detail.results.map((r) => (
                          <tr key={r.attemptId}>
                            <td className="text-xs font-bold">{r.testTitle}</td>
                            <td className="text-xs">{r.courseName}</td>
                            <td className="whitespace-nowrap text-xs tabular-nums">{Number(r.score).toFixed(2)} / {r.maxMarks}</td>
                            <td className="text-xs tabular-nums">{Number(r.accuracy).toFixed(1)}%</td>
                            <td className="text-xs">{r.rank > 0 ? `#${r.rank} / ${r.totalParticipants}` : '—'}</td>
                            <td className="whitespace-nowrap text-xs text-muted">{formatDate(r.submittedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="grant">
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4 sm:p-5">
                  <h3 className="font-display text-lg font-semibold">Grant complimentary or manual access</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">Use this for scholarships, support resolutions or partner access. If the student already has active access to the course, the new period extends from the current expiry date. Every grant is audit-logged.</p>
                  <div className="mt-4 space-y-4">
                    {grantError && <Alert tone="danger">{grantError}</Alert>}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Course" htmlFor="grant-course" required>
                        <Select id="grant-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                          <option value="">Select course…</option>
                          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </Select>
                      </Field>
                      <Field label="Access period" htmlFor="grant-mode" required>
                        <Select id="grant-mode" value={mode} onChange={(e) => setMode(e.target.value as AccessMode)}>
                          <option value="DAYS">Fixed number of days from now</option>
                          <option value="EXPIRY">Until a specific date &amp; time</option>
                          <option value="LIFETIME">Lifetime access</option>
                        </Select>
                      </Field>
                    </div>
                    {mode === 'DAYS' && (
                      <Field label="Number of days" htmlFor="grant-days" required hint="The default course period is 180 days (6 months).">
                        <Input id="grant-days" type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
                      </Field>
                    )}
                    {mode === 'EXPIRY' && (
                      <Field label="Access expires at" htmlFor="grant-expiry" required>
                        <Input id="grant-expiry" type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                      </Field>
                    )}
                    <Field label="Internal note" htmlFor="grant-notes" hint="Visible in the entitlement record and audit log.">
                      <Textarea id="grant-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Scholarship seat approved by programme lead" />
                    </Field>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input type="checkbox" className="h-4 w-4 accent-[var(--c-primary)]" checked={complimentary} onChange={(e) => setComplimentary(e.target.checked)} />
                      Complimentary (no payment) — leave unticked for paid/manual settlement
                    </label>
                    <Button loading={grantMutation.isPending} disabled={!courseId} onClick={() => { setGrantError(''); grantMutation.mutate() }}><CheckCircle2 size={15} /> Grant access</Button>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={statusConfirm === 'disable'}
        onOpenChange={(v) => !v && setStatusConfirm(null)}
        title="Disable this account?"
        description="The student is signed out of all sessions and cannot sign in. Their purchases, results and leaderboard entries are kept. You can enable the account again at any time."
        confirmLabel="Disable account"
        loading={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate(false)}
      />
      <ConfirmDialog
        open={statusConfirm === 'enable'}
        onOpenChange={(v) => !v && setStatusConfirm(null)}
        title="Enable this account?"
        description="The student can sign in again and use their active course access."
        confirmLabel="Enable account"
        tone="primary"
        loading={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate(true)}
      />
      <ConfirmDialog
        open={!!revokeTarget}
        onOpenChange={(v) => !v && setRevokeTarget(null)}
        title={`Revoke access to ${revokeTarget?.courseName}?`}
        description="The student immediately loses access to this course, unless another active entitlement exists for it. Existing results and purchases are preserved. The action is audit-logged."
        confirmLabel="Revoke access"
        loading={revokeMutation.isPending}
        onConfirm={() => revokeTarget && revokeMutation.mutate(revokeTarget)}
      />
    </>
  )
}

export default function AdminStudentsPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canUsers = can('USER_MANAGE')
  const canSupport = can('SUPPORT_MANAGE')

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)

  const [ticketTarget, setTicketTarget] = useState<SupportTicket | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replyStatus, setReplyStatus] = useState('RESOLVED')

  const usersQuery = useQuery({
    queryKey: ['admin-users', searchQuery, page],
    queryFn: async () => (await api.get<Paged<AdminUser>>('/admin/users', { params: { q: searchQuery || undefined, page, size: 20 } })).data,
    enabled: canUsers,
  })
  const coursesQuery = useQuery({ queryKey: ['admin-courses'], queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data, enabled: canUsers })
  const ticketsQuery = useQuery({ queryKey: ['admin-tickets'], queryFn: async () => (await api.get<SupportTicket[]>('/admin/support/tickets')).data, enabled: canSupport })
  const messagesQuery = useQuery({ queryKey: ['admin-contact-messages'], queryFn: async () => (await api.get<ContactMessage[]>('/admin/contact-messages')).data, enabled: canSupport })

  const replyMutation = useMutation({
    mutationFn: async () => (await api.put(`/admin/support/tickets/${ticketTarget!.id}`, { status: replyStatus, response: replyText.trim() || undefined })).data,
    onSuccess: () => {
      toast.success('Ticket updated', replyText.trim() ? 'The student received a notification and email with your reply.' : 'Status updated.')
      setTicketTarget(null)
      setReplyText('')
      qc.invalidateQueries({ queryKey: ['admin-tickets'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => toast.error('Could not update ticket', getApiError(err).message),
  })

  const messageMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => api.put(`/admin/contact-messages/${id}/status`, null, { params: { status } }),
    onSuccess: () => {
      toast.success('Message updated')
      qc.invalidateQueries({ queryKey: ['admin-contact-messages'] })
    },
    onError: (err) => toast.error('Could not update message', getApiError(err).message),
  })

  const openTicket = (t: SupportTicket) => {
    setTicketTarget(t)
    setReplyText(t.adminResponse || '')
    setReplyStatus(t.status === 'OPEN' || t.status === 'IN_PROGRESS' ? 'RESOLVED' : t.status)
  }

  const users = usersQuery.data?.content || []
  const tickets = ticketsQuery.data || []
  const messages = messagesQuery.data || []
  const openTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length
  const newMessages = messages.filter((m) => m.status === 'NEW').length

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Students & support"
        description="Search students, control account status, grant or revoke course access, and respond to support tickets and contact messages."
      />

      <Tabs defaultValue="students">
        <TabsList className="max-w-xl">
          <TabsTrigger value="students"><UsersRound size={14} className="mr-1.5 inline" /> Students</TabsTrigger>
          <TabsTrigger value="tickets"><LifeBuoy size={14} className="mr-1.5 inline" /> Support tickets{openTickets > 0 ? ` (${openTickets} open)` : ''}</TabsTrigger>
          <TabsTrigger value="messages"><Mail size={14} className="mr-1.5 inline" /> Contact messages{newMessages > 0 ? ` (${newMessages} new)` : ''}</TabsTrigger>
        </TabsList>

        <TabsContent value="students">
          {!canUsers ? (
            <Alert tone="warning">You do not have permission to manage students.</Alert>
          ) : (
            <>
              <form className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); setPage(0); setSearchQuery(searchInput.trim()) }}>
                <div className="flex-1">
                  <label className="label" htmlFor="student-search">Search by name, email or mobile</label>
                  <div className="relative">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <Input id="student-search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="e.g. Ananya, ananya@example.com, 98765…" className="pl-9" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" variant="secondary">Search</Button>
                  {searchQuery && <Button type="button" variant="ghost" onClick={() => { setSearchInput(''); setSearchQuery(''); setPage(0) }}>Clear</Button>}
                </div>
              </form>

              {usersQuery.isLoading ? (
                <PageLoader label="Loading students…" />
              ) : usersQuery.isError ? (
                <Alert tone="danger" title="Could not load students">{getApiError(usersQuery.error).message}</Alert>
              ) : users.length === 0 ? (
                <EmptyState icon={<UserRound size={26} />} title="No students found" description={searchQuery ? 'Try a different name, email or mobile number.' : 'Registered students will appear here.'} />
              ) : (
                <>
                  <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="table-base">
                        <thead><tr><th>Student</th><th>Contact</th><th>Roles</th><th>Status</th><th>Purchases</th><th>Entitlements</th><th>Joined</th><th></th></tr></thead>
                        <tbody>
                          {users.map((row) => (
                            <tr key={row.user.id}>
                              <td>
                                <p className="font-bold">{row.user.fullName}</p>
                                <p className="text-xs text-muted">Shown as “{row.user.displayName}”</p>
                              </td>
                              <td className="text-xs">
                                <p>{row.user.email}</p>
                                <p className="text-muted">{row.user.phone}</p>
                              </td>
                              <td>
                                <div className="flex flex-wrap gap-1">
                                  {row.user.roles.map((r) => <Badge key={r} tone={r.includes('ADMIN') ? 'accent' : 'neutral'}>{r.replace(/_/g, ' ')}</Badge>)}
                                </div>
                              </td>
                              <td>
                                <div className="flex flex-wrap gap-1">
                                  <Badge tone={row.user.enabled ? 'success' : 'danger'}>{row.user.enabled ? 'Enabled' : 'Disabled'}</Badge>
                                  {row.locked && <Badge tone="warning">Locked</Badge>}
                                </div>
                              </td>
                              <td className="font-bold tabular-nums">{row.purchaseCount}</td>
                              <td className="font-bold tabular-nums">{row.entitlementCount}</td>
                              <td className="whitespace-nowrap text-xs text-muted">{formatDate(row.user.createdAt)}</td>
                              <td className="text-right"><Button variant="secondary" size="sm" onClick={() => setSelectedUserId(row.user.id)}>Manage</Button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 text-sm">
                    <Button variant="secondary" size="sm" disabled={page <= 0 || usersQuery.isFetching} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Button>
                    <span className="text-xs font-semibold text-muted">{usersQuery.data?.totalElements ?? 0} student(s) · page {page + 1} of {Math.max(1, usersQuery.data?.totalPages || 1)}</span>
                    <Button variant="secondary" size="sm" disabled={page + 1 >= (usersQuery.data?.totalPages || 1) || usersQuery.isFetching} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="tickets">
          {!canSupport ? (
            <Alert tone="warning">You do not have permission to manage support tickets.</Alert>
          ) : ticketsQuery.isLoading ? (
            <PageLoader label="Loading support tickets…" />
          ) : ticketsQuery.isError ? (
            <Alert tone="danger" title="Could not load tickets">{getApiError(ticketsQuery.error).message}</Alert>
          ) : tickets.length === 0 ? (
            <EmptyState icon={<LifeBuoy size={26} />} title="No support tickets" description="When students raise tickets from their dashboard, they appear here for review and reply." />
          ) : (
            <div className="space-y-3">
              {[...tickets].sort((a, b) => (a.status === 'OPEN' || a.status === 'IN_PROGRESS' ? 0 : 1) - (b.status === 'OPEN' || b.status === 'IN_PROGRESS' ? 0 : 1)).map((t) => (
                <article key={t.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-muted">#{t.ticketNumber ?? t.id.slice(0, 6)}</span>
                        <StatusBadge status={t.status} />
                        <Badge tone={t.priority === 'HIGH' ? 'danger' : t.priority === 'LOW' ? 'neutral' : 'warning'}>{t.priority}</Badge>
                        <Badge tone="neutral">{t.category}</Badge>
                      </div>
                      <h3 className="mt-1.5 font-bold leading-snug">{t.subject}</h3>
                      <p className="mt-0.5 text-[0.7rem] text-muted">Opened {formatDateTime(t.createdAt)} · updated {timeAgo(t.updatedAt)}</p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => openTicket(t)}>{t.status === 'OPEN' || t.status === 'IN_PROGRESS' ? 'Reply' : 'View / update'}</Button>
                  </div>
                  <p className="mt-3 whitespace-pre-line rounded-xl bg-surface-2/50 p-3.5 text-sm leading-relaxed text-ink-soft">{t.message}</p>
                  {t.adminResponse && (
                    <div className="mt-3 rounded-xl border border-accent/25 bg-accent-soft/40 p-3.5">
                      <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-accent">Support reply</p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{t.adminResponse}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="messages">
          {!canSupport ? (
            <Alert tone="warning">You do not have permission to view contact messages.</Alert>
          ) : messagesQuery.isLoading ? (
            <PageLoader label="Loading contact messages…" />
          ) : messages.length === 0 ? (
            <EmptyState icon={<MessageSquareText size={26} />} title="No contact messages" description="Messages sent from the public contact options and sign-in help will appear here." />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead><tr><th>From</th><th>Subject &amp; message</th><th>Status</th><th>Received</th><th></th></tr></thead>
                  <tbody>
                    {messages.map((m) => (
                      <tr key={m.id} className={m.status === 'NEW' ? 'bg-primary-soft/25' : undefined}>
                        <td className="align-top text-xs">
                          <p className="font-bold text-ink">{m.name}</p>
                          <p>{m.email}</p>
                          {m.phone && <p className="text-muted">{m.phone}</p>}
                        </td>
                        <td className="max-w-lg align-top">
                          <p className="text-sm font-bold">{m.subject || 'General enquiry'}</p>
                          <p className="mt-1 text-xs leading-relaxed text-muted">{m.message}</p>
                        </td>
                        <td className="align-top"><StatusBadge status={m.status} /></td>
                        <td className="whitespace-nowrap align-top text-xs text-muted">{formatDateTime(m.createdAt)}</td>
                        <td className="align-top text-right">
                          <div className="flex flex-col items-end gap-1">
                            {m.status === 'NEW' && <Button variant="secondary" size="sm" loading={messageMutation.isPending && messageMutation.variables?.id === m.id} onClick={() => messageMutation.mutate({ id: m.id, status: 'READ' })}><MailOpen size={13} /> Mark read</Button>}
                            {m.status !== 'CLOSED' && <Button variant="ghost" size="sm" loading={messageMutation.isPending && messageMutation.variables?.id === m.id} onClick={() => messageMutation.mutate({ id: m.id, status: 'CLOSED' })}>Close</Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <StudentDetailModal userId={selectedUserId} courses={coursesQuery.data || []} onClose={() => setSelectedUserId(null)} />

      {/* Ticket reply modal */}
      <Modal
        open={!!ticketTarget}
        onOpenChange={(v) => !replyMutation.isPending && !v && setTicketTarget(null)}
        title={ticketTarget ? `Ticket #${ticketTarget.ticketNumber ?? ''} — ${ticketTarget.subject}` : 'Ticket'}
        description={ticketTarget ? `From ${ticketTarget.category} · ${ticketTarget.priority} priority · opened ${formatDateTime(ticketTarget.createdAt)}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTicketTarget(null)} disabled={replyMutation.isPending}>Cancel</Button>
            <Button loading={replyMutation.isPending} onClick={() => replyMutation.mutate()}>Save reply &amp; status</Button>
          </>
        }
      >
        {ticketTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface-2/60 p-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted">Student message</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{ticketTarget.message}</p>
            </div>
            <Field label="Status" htmlFor="ticket-status" required>
              <Select id="ticket-status" value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}>
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </Select>
            </Field>
            <Field label="Reply to the student" htmlFor="ticket-reply" hint="Optional when only changing status. Replies send an in-app notification and an email.">
              <Textarea id="ticket-reply" rows={5} maxLength={4000} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write a clear, helpful reply…" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
