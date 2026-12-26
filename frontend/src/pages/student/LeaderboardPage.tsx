import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock3, Crown, Info, Medal, Target, Trophy, Users } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { AvailableCourse, LeaderboardResponse, MyCourse } from '../../lib/types'
import { cn, formatDate, formatDuration, initials } from '../../lib/utils'
import { Alert, Badge, EmptyState, PageHeader, PageLoader, Select } from '../../components/ui'

type Scope = 'OVERALL' | 'COURSE'
type Period = 'ALL' | 'WEEKLY' | 'MONTHLY'

export default function LeaderboardPage() {
  const { user } = useAuth()
  const [scope, setScope] = useState<Scope>('OVERALL')
  const [scopeId, setScopeId] = useState<string>('')
  const [period, setPeriod] = useState<Period>('ALL')

  const availableQuery = useQuery({ queryKey: ['available-courses'], queryFn: async () => (await api.get<AvailableCourse[]>('/courses/available')).data })
  const mineQuery = useQuery({ queryKey: ['my-courses'], queryFn: async () => (await api.get<MyCourse[]>('/courses/mine')).data })

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    ;(availableQuery.data || []).forEach((a) => map.set(a.course.id, a.course.name))
    ;(mineQuery.data || []).forEach((c) => map.set(c.id, c.name))
    return [...map.entries()].map(([id, name]) => ({ id, name }))
  }, [availableQuery.data, mineQuery.data])

  useEffect(() => {
    if (scope === 'COURSE' && !scopeId && courseOptions.length > 0) setScopeId(courseOptions[0].id)
  }, [scope, scopeId, courseOptions])

  const enabled = scope === 'OVERALL' || !!scopeId
  const query = useQuery({
    queryKey: ['leaderboard', scope, scopeId, period, 50],
    queryFn: async () => (await api.get<LeaderboardResponse>('/leaderboard', { params: { scope, scopeId: scope === 'COURSE' ? scopeId : undefined, period, limit: 50 } })).data,
    enabled,
    retry: false,
  })

  if (query.isLoading && enabled) return <PageLoader label="Calculating rankings…" />

  const data = query.data
  const errorInfo = query.isError ? getApiError(query.error) : null
  const entries = data?.entries || []
  const podium = entries.slice(0, 3)
  const rest = entries.slice(3)
  const myInList = entries.some((e) => e.me)
  const podiumOrder = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium

  return (
    <div>
      <PageHeader
        eyebrow="Merit"
        title="Leaderboard"
        description="Rankings are computed live from each candidate's best eligible attempt. Tie-breaks: higher score, then higher accuracy, then faster time, then earlier submission."
      />

      <div className="card mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <span className="label">Scope</span>
          <div className="flex flex-wrap gap-2">
            {(['OVERALL', 'COURSE'] as Scope[]).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={cn('rounded-xl border px-4 py-2 text-sm font-bold transition-colors', scope === s ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink-soft hover:border-line-strong')}
                aria-pressed={scope === s}
              >
                {s === 'OVERALL' ? 'All courses' : 'One course'}
              </button>
            ))}
          </div>
        </div>
        {scope === 'COURSE' && (
          <div className="sm:w-64">
            <label className="label" htmlFor="lb-course">Course</label>
            <Select id="lb-course" value={scopeId} onChange={(e) => setScopeId(e.target.value)}>
              {courseOptions.length === 0 && <option value="">No courses available</option>}
              {courseOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        )}
        <div className="sm:w-44">
          <label className="label" htmlFor="lb-period">Period</label>
          <Select id="lb-period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="ALL">All time</option>
            <option value="WEEKLY">This week</option>
            <option value="MONTHLY">This month</option>
          </Select>
        </div>
      </div>

      {errorInfo ? (
        <Alert tone="danger" title="Leaderboard unavailable">{errorInfo.message}</Alert>
      ) : !data ? null : entries.length === 0 ? (
        <EmptyState
          icon={<Trophy size={26} />}
          title="No ranked attempts yet"
          description={scope === 'COURSE' ? 'Nobody has submitted an eligible attempt in this course for the selected period. Be the first to set the benchmark.' : 'Submit a mock test to enter the rankings. Only your best eligible attempt counts.'}
        />
      ) : (
        <div className="space-y-6">
          {/* Podium */}
          <section className="grid gap-4 sm:grid-cols-3 sm:items-end">
            {podiumOrder.map((row) => {
              const first = row.rank === 1
              return (
                <div
                  key={row.rank}
                  className={cn(
                    'card relative flex flex-col items-center px-5 pb-6 text-center',
                    first ? 'border-gold/60 bg-gradient-to-b from-gold-soft/70 to-surface pt-8 sm:order-2 sm:py-9' : 'pt-6 sm:order-1',
                    row.rank === 3 && 'sm:order-3',
                    row.me && 'ring-2 ring-primary',
                  )}
                >
                  {first && <Crown size={26} className="mb-2 text-gold" />}
                  <div className={cn('relative flex items-center justify-center rounded-full font-display font-semibold', first ? 'h-20 w-20 bg-gold text-white text-2xl' : 'h-16 w-16 bg-surface-2 text-ink text-xl')}>
                    {initials(row.displayName)}
                    <span className={cn('absolute -bottom-2 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border-2 border-surface text-xs font-extrabold', first ? 'bg-ink text-bg' : 'bg-primary text-on-primary')}>
                      {row.rank}
                    </span>
                  </div>
                  <p className="mt-5 font-display text-xl font-semibold leading-tight">{row.displayName}{row.me && <span className="ml-1.5 text-[0.65rem] font-extrabold uppercase tracking-wider text-primary">You</span>}</p>
                  <p className="mt-1 text-[0.7rem] font-bold uppercase tracking-[0.1em] text-muted">{first ? 'Topper' : row.rank === 2 ? 'Second place' : 'Third place'}</p>
                  <div className="mt-4 flex w-full items-center justify-center gap-4 border-t border-line pt-4 text-xs">
                    <div><p className="font-display text-2xl font-semibold leading-none">{Number(row.score).toFixed(2)}</p><p className="mt-1 text-[0.65rem] font-bold uppercase tracking-wider text-muted">Score / {row.maxMarks}</p></div>
                    <div className="h-8 w-px bg-line" />
                    <div><p className="font-display text-2xl font-semibold leading-none">{Number(row.accuracy).toFixed(1)}%</p><p className="mt-1 text-[0.65rem] font-bold uppercase tracking-wider text-muted">Accuracy</p></div>
                  </div>
                  <p className="mt-3 inline-flex items-center gap-1 text-[0.7rem] font-semibold text-muted"><Clock3 size={12} /> {formatDuration(row.timeTakenSeconds)}</p>
                </div>
              )
            })}
          </section>

          {data.myEntry && !myInList && (
            <div className="card flex flex-wrap items-center justify-between gap-3 border-primary/40 bg-primary-soft/40 p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-on-primary">{initials(user?.displayName)}</span>
                <div>
                  <p className="text-sm font-bold">Your rank: #{data.myEntry.rank}</p>
                  <p className="text-xs text-muted">Outside the displayed top {entries.length}. Score {Number(data.myEntry.score).toFixed(2)}/{data.myEntry.maxMarks} · {Number(data.myEntry.accuracy).toFixed(1)}% accuracy</p>
                </div>
              </div>
              <Badge tone="primary">You</Badge>
            </div>
          )}

          {/* Table */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-lg font-semibold">{data.scopeName} · {data.period === 'ALL' ? 'All time' : data.period === 'WEEKLY' ? 'This week' : 'This month'}</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted"><Users size={13} /> Top {entries.length} shown · updated {formatDate(data.generatedAt)}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr><th>Rank</th><th>Candidate</th><th>Score</th><th>Accuracy</th><th>Time</th></tr>
                </thead>
                <tbody>
                  {rest.length === 0 ? (
                    <tr><td colSpan={5} className="py-6 text-center text-sm text-muted">Only the podium has entries so far.</td></tr>
                  ) : rest.map((row) => (
                    <tr key={row.rank} className={row.me ? 'bg-primary-soft/50' : undefined}>
                      <td className="font-display text-base font-semibold">#{row.rank}</td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[0.68rem] font-extrabold text-ink-soft">{initials(row.displayName)}</span>
                          <span className="font-bold">{row.displayName}</span>
                          {row.me && <Badge tone="primary">You</Badge>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap font-bold tabular-nums">{Number(row.score).toFixed(2)} <span className="font-normal text-muted">/ {row.maxMarks}</span></td>
                      <td className="tabular-nums"><span className="inline-flex items-center gap-1.5 font-semibold"><Target size={13} className="text-accent" /> {Number(row.accuracy).toFixed(1)}%</span></td>
                      <td className="whitespace-nowrap text-xs tabular-nums text-muted">{formatDuration(row.timeTakenSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="card flex items-start gap-3 p-4 text-xs leading-relaxed text-muted">
            <Info size={16} className="mt-0.5 shrink-0 text-accent" />
            <p><strong className="font-bold text-ink">How ranking works.</strong> {data.rules || 'Each candidate is represented by their best eligible submitted attempt in scope. Rank order: score (descending), accuracy (descending), time taken (ascending), then earliest submission.'} Auto-submitted attempts at the deadline are eligible. Leaderboards can be switched off by the administrator at any time.</p>
          </div>
        </div>
      )}
    </div>
  )
}
