import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Award, BarChart3, CheckCircle2, ClipboardList, Target, Timer, TrendingUp } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import type { ResultSummary } from '../../lib/types'
import { formatDate, formatDuration, num } from '../../lib/utils'
import { ChartFrame, TrendLine } from '../../components/Charts'
import { Alert, Badge, EmptyState, PageHeader, PageLoader, StatCard, StatusBadge } from '../../components/ui'

export default function ResultsPage() {
  const query = useQuery({
    queryKey: ['results'],
    queryFn: async () => (await api.get<ResultSummary[]>('/results/mine')).data,
  })

  if (query.isLoading) return <PageLoader label="Loading your results…" />
  if (query.isError) return <Alert tone="danger" title="Could not load results">{getApiError(query.error).message}</Alert>

  const results = [...(query.data || [])].sort((a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime())
  const totalScorePct = results.length ? results.reduce((s, r) => s + (r.maxMarks ? (r.score / r.maxMarks) * 100 : 0), 0) / results.length : 0
  const avgAccuracy = results.length ? results.reduce((s, r) => s + Number(r.accuracy), 0) / results.length : 0
  const best = results.reduce<ResultSummary | null>((b, r) => (!b || (r.maxMarks ? r.score / r.maxMarks : 0) > (b.maxMarks ? b.score / b.maxMarks : 0) ? r : b), null)
  const totalTime = results.reduce((s, r) => s + (r.timeTakenSeconds || 0), 0)
  const trend = [...results].reverse().map((r, i) => ({
    label: `T${i + 1}`,
    score: r.maxMarks ? Math.round((r.score / r.maxMarks) * 1000) / 10 : 0,
    accuracy: Math.round(Number(r.accuracy) * 10) / 10,
  }))

  return (
    <div>
      <PageHeader
        eyebrow="Performance"
        title="Results & analytics"
        description="Every attempt is scored on the server and stored as an immutable snapshot. Open any result to review answers, explanations and topic-level analytics."
        actions={<Link to="/app/courses" className="btn btn-secondary btn-sm"><ClipboardList size={15} /> Take another test</Link>}
      />

      {results.length === 0 ? (
        <EmptyState
          icon={<BarChart3 size={26} />}
          title="No test results yet"
          description="Sit your first mock test from an active course. Your score, rank, subject breakdown and answer review will appear here."
          action={<Link to="/app/courses" className="btn btn-primary">Go to my courses <ArrowRight size={15} /></Link>}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard label="Tests attempted" value={results.length} hint={`${results.reduce((s, r) => s + r.totalQuestions, 0)} questions seen`} icon={<ClipboardList size={18} />} tone="primary" />
            <StatCard label="Average score" value={`${totalScorePct.toFixed(1)}%`} hint="Score as a share of maximum marks" icon={<TrendingUp size={18} />} tone="accent" />
            <StatCard label="Average accuracy" value={`${avgAccuracy.toFixed(1)}%`} hint="Correct answers among all questions" icon={<Target size={18} />} tone="gold" />
            <StatCard label="Time in tests" value={formatDuration(totalTime)} hint={best ? `Best: ${best.testTitle}` : undefined} icon={<Timer size={18} />} tone="success" />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <ChartFrame title="Score & accuracy trend" subtitle="Oldest to newest attempt">
              <TrendLine points={trend} />
            </ChartFrame>
            {best && (
              <div className="card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-soft text-gold"><Award size={18} /></span>
                    <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">Personal best</p>
                  </div>
                  <h3 className="font-display mt-3 text-xl font-semibold leading-tight">{best.testTitle}</h3>
                  <p className="mt-1 text-xs text-muted">{best.courseName} · {formatDate(best.submittedAt)}</p>
                  <div className="mt-5 flex items-end gap-5">
                    <div>
                      <p className="font-display text-4xl font-semibold leading-none">{num(best.score)}<span className="text-lg font-normal text-muted"> / {best.maxMarks}</span></p>
                      <p className="mt-1 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">Score</p>
                    </div>
                    <div>
                      <p className="font-display text-4xl font-semibold leading-none">{Number(best.accuracy).toFixed(1)}%</p>
                      <p className="mt-1 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">Accuracy</p>
                    </div>
                  </div>
                </div>
                <Link to={`/app/results/${best.attemptId}`} className="btn btn-primary mt-5 w-full">Review your best attempt <ArrowRight size={15} /></Link>
              </div>
            )}
          </div>

          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-xl font-semibold">All attempts</h2>
              <p className="mt-0.5 text-xs text-muted">Newest first · rank is against everyone who submitted the same test</p>
            </div>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr><th>Test</th><th>Submitted</th><th>Score</th><th>Accuracy</th><th>Breakdown</th><th>Rank</th><th>Time</th><th></th></tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.attemptId}>
                      <td>
                        <p className="font-bold">{r.testTitle}</p>
                        <p className="mt-0.5 text-xs text-muted">{r.courseName}</p>
                        {r.status !== 'SUBMITTED' && <Badge tone="warning" className="mt-1.5">{r.status === 'AUTO_SUBMITTED' ? 'Auto-submitted at deadline' : r.status}</Badge>}
                      </td>
                      <td className="whitespace-nowrap text-xs">{formatDate(r.submittedAt)}</td>
                      <td className="whitespace-nowrap font-bold tabular-nums">{num(r.score)} <span className="font-normal text-muted">/ {r.maxMarks}</span></td>
                      <td className="font-semibold tabular-nums">{Number(r.accuracy).toFixed(1)}%</td>
                      <td className="whitespace-nowrap text-xs">
                        <span className="font-bold text-success">{r.correct}</span> correct · <span className="font-bold text-danger">{r.incorrect}</span> wrong · {r.unanswered} skipped
                      </td>
                      <td className="whitespace-nowrap text-xs">{r.rank > 0 ? <><span className="font-bold">#{r.rank}</span> <span className="text-muted">/ {r.totalParticipants}</span></> : '—'}</td>
                      <td className="whitespace-nowrap text-xs">{formatDuration(r.timeTakenSeconds)}</td>
                      <td className="text-right"><Link to={`/app/results/${r.attemptId}`} className="btn btn-secondary btn-sm">Review <ArrowRight size={13} /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
