import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileQuestion,
  IndianRupee,
  LifeBuoy,
  ListChecks,
  Sparkles,
  TrendingUp,
  UsersRound,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import type { AdminDashboard } from '../../lib/types'
import { formatDateTime, inr, num, prettyKey, timeAgo } from '../../lib/utils'
import { ChartFrame, RevenueBars } from '../../components/Charts'
import { Alert, Badge, PageHeader, PageLoader, StatCard, StatusBadge } from '../../components/ui'

export default function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await api.get<AdminDashboard>('/admin/dashboard')).data,
  })

  if (query.isLoading) return <PageLoader label="Loading operations overview…" />
  if (query.isError || !query.data) return <Alert tone="danger" title="Could not load the admin dashboard">{getApiError(query.error).message}</Alert>

  const d = query.data
  const revBars = (d.revenueByMonth || []).map((p: any) => ({ month: String(p.month ?? ''), revenue: Number(p.revenue ?? 0), purchases: Number(p.purchases ?? 0) }))
  const sales = (d.salesByCourse || []).map((s: any) => ({
    courseId: String(s.courseId ?? ''),
    courseName: String(s.courseName ?? 'Course'),
    purchases: Number(s.purchases ?? 0),
    revenue: Number(s.revenue ?? 0),
  }))
  const maxSaleRevenue = Math.max(1, ...sales.map((s) => s.revenue))

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Admin console"
        title="Operations overview"
        description="Revenue, enrolment, content health and service activity at a glance."
        actions={
          <>
            <Link to="/admin/questions" className="btn btn-secondary btn-sm"><FileQuestion size={15} /> Question bank</Link>
            <Link to="/admin/content" className="btn btn-primary btn-sm"><BookOpenCheck size={15} /> Manage courses</Link>
          </>
        }
      />

      {(d.openTickets > 0 || d.pendingRefundReports > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {d.openTickets > 0 && (
            <Link to="/admin/students" className="card card-hover flex items-center justify-between gap-3 border-warning/40 p-4">
              <span className="flex items-center gap-2.5 text-sm font-bold"><LifeBuoy size={17} className="text-warning" /> {d.openTickets} open support ticket{d.openTickets === 1 ? '' : 's'}</span>
              <ArrowRight size={16} className="text-muted" />
            </Link>
          )}
          {d.pendingRefundReports > 0 && (
            <Link to="/admin/engagement" className="card card-hover flex items-center justify-between gap-3 border-warning/40 p-4">
              <span className="flex items-center gap-2.5 text-sm font-bold"><AlertTriangle size={17} className="text-warning" /> {d.pendingRefundReports} explanation report{d.pendingRefundReports === 1 ? '' : 's'} to review</span>
              <ArrowRight size={16} className="text-muted" />
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total revenue" value={inr(d.totalRevenue)} hint={`${inr(d.revenueThisMonth)} this month`} icon={<IndianRupee size={18} />} tone="primary" />
        <StatCard label="Paid purchases" value={d.paidPurchases} hint={`${d.coursePurchases} orders created`} icon={<CheckCircle2 size={18} />} tone="success" />
        <StatCard label="Students" value={d.totalUsers} hint={`${d.newUsersThisMonth} new this month · ${d.paidUsers} paid`} icon={<UsersRound size={18} />} tone="accent" />
        <StatCard label="Tests taken" value={d.testsTaken} hint={`${d.testsTakenThisMonth} this month`} icon={<ListChecks size={18} />} tone="gold" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <ChartFrame title="Revenue by month" subtitle="Paid transactions over the last six months">
          <RevenueBars data={revBars} />
        </ChartFrame>

        <section className="card flex flex-col p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Sales by course</h2>
              <p className="mt-0.5 text-xs text-muted">Paid revenue per course</p>
            </div>
            <Link to="/admin/finance" className="text-xs font-bold text-primary hover:underline">Payments</Link>
          </div>
          {sales.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-sm text-muted">No paid sales yet.</div>
          ) : (
            <div className="space-y-4">
              {sales.map((s) => (
                <div key={s.courseId || s.courseName}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-bold">{s.courseName}</span>
                    <span className="shrink-0 font-bold tabular-nums">{inr(s.revenue)} <span className="font-normal text-muted">· {s.purchases} sale{s.purchases === 1 ? '' : 's'}</span></span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(s.revenue / maxSaleRevenue) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        {/* Recent transactions */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Recent transactions</h2>
            <Link to="/admin/finance" className="text-xs font-bold text-primary hover:underline">View all <span aria-hidden="true">→</span></Link>
          </div>
          {d.recentTransactions.length === 0 ? (
            <div className="px-5 py-9 text-center text-sm text-muted">No transactions yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Student</th><th>Course</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {d.recentTransactions.map((p) => (
                    <tr key={p.id}>
                      <td><p className="font-bold">{p.studentName}</p><p className="text-xs text-muted">{p.studentEmail}</p></td>
                      <td className="text-xs font-semibold">{p.courseTitle}</td>
                      <td className="whitespace-nowrap font-bold tabular-nums">{inr(p.finalAmount)}</td>
                      <td><StatusBadge status={p.status} /></td>
                      <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Content health + audit */}
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-display text-lg font-semibold">Catalogue &amp; content</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { to: '/admin/content', icon: BookOpenCheck, label: 'Examinations', value: d.examinations },
                { to: '/admin/content', icon: BookOpenCheck, label: 'Courses', value: d.courses },
                { to: '/admin/tests', icon: ListChecks, label: 'Mock tests', value: `${d.publishedMockTests} / ${d.mockTests} live` },
                { to: '/admin/questions', icon: FileQuestion, label: 'Question bank', value: `${d.approvedQuestions} approved`, sub: `${d.questions} total` },
                { to: '/admin/engagement', icon: Sparkles, label: 'AI explanations', value: d.aiExplanations },
                { to: '/admin/engagement', icon: Activity, label: 'Open tickets', value: d.openTickets },
              ].map((c) => (
                <Link key={c.label} to={c.to} className="rounded-xl border border-line bg-surface-2/40 p-3.5 transition-colors hover:border-primary">
                  <span className="flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted"><c.icon size={13} className="text-primary" /> {c.label}</span>
                  <p className="font-display mt-1.5 text-xl font-semibold leading-tight">{c.value}</p>
                  {c.sub && <p className="text-[0.68rem] text-muted">{c.sub}</p>}
                </Link>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><TrendingUp size={17} className="text-accent" /> Latest admin activity</h2>
              <Link to="/admin/settings?tab=audit" className="text-xs font-bold text-primary hover:underline">Audit log</Link>
            </div>
            {d.recentAudit.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No admin actions recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {d.recentAudit.map((log) => (
                  <div key={log.id} className="flex items-start gap-3 border-b border-line pb-3 last:border-0 last:pb-0">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug">{prettyKey(log.action)}</p>
                      <p className="mt-0.5 text-xs text-muted">{log.actorEmail || 'system'} · {log.entityType} · {timeAgo(log.createdAt)}</p>
                      {log.details && Object.keys(log.details).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {Object.entries(log.details).slice(0, 3).map(([k, v]) => (
                            <Badge key={k} tone="neutral">{k}: {typeof v === 'object' ? JSON.stringify(v) : String(v)}</Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <p className="text-xs text-muted">AI service usage and estimated cost are under <Link to="/admin/engagement" className="link">AI &amp; Announcements</Link>. Content previews and verification status for questions are under <Link to="/admin/questions" className="link">Question Bank</Link>. Number formatting: {num(d.totalRevenue)} INR across {d.paidPurchases} paid orders.</p>
    </div>
  )
}
