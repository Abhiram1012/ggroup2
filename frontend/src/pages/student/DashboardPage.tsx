import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Flame,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AttemptState, Dashboard, LeaderboardResponse } from '../../lib/types'
import { formatDate, formatDuration, inr, timeAgo } from '../../lib/utils'
import { AccuracyDonut, ChartFrame, SubjectBars, TrendLine } from '../../components/Charts'
import { Alert, Badge, Button, EmptyState, PageHeader, PageLoader, ProgressBar, StatCard, StatusBadge } from '../../components/ui'

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get<Dashboard>('/me/dashboard')).data,
  })

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', 'OVERALL', 'ALL', 5],
    queryFn: async () => (await api.get<LeaderboardResponse>('/leaderboard', { params: { scope: 'OVERALL', period: 'ALL', limit: 5 } })).data,
    enabled: dashboardQuery.data?.leaderboardEnabled !== false,
  })

  const startMutation = useMutation({
    mutationFn: async (testId: string) => (await api.post<AttemptState>(`/tests/${testId}/start`)).data,
    onSuccess: (attempt) => navigate(`/app/attempts/${attempt.attemptId}`),
    onError: (err) => toast.error('Could not start the test', getApiError(err).message),
  })
  const restartMutation = useMutation({
    mutationFn: async (testId: string) => (await api.post<AttemptState>(`/tests/${testId}/restart`)).data,
    onSuccess: (attempt) => navigate(`/app/attempts/${attempt.attemptId}`),
    onError: (err) => toast.error('Could not restart the test', getApiError(err).message),
  })
  const startFresh = (testId: string) => {
    if (!window.confirm('Start this test again from the beginning? Your current answers for this attempt will be discarded.')) return
    restartMutation.mutate(testId)
  }

  const data = dashboardQuery.data
  if (dashboardQuery.isLoading) return <PageLoader label="Loading your study desk…" />
  if (dashboardQuery.isError || !data) {
    return (
      <Alert tone="danger" title="Could not load your dashboard">
        {getApiError(dashboardQuery.error).message}{' '}
        <button className="font-bold underline" onClick={() => dashboardQuery.refetch()}>Try again</button>
      </Alert>
    )
  }

  const { stats, myCourses, availableCourses, pendingTests, recentResults, subjectAccuracy, weakTopics, strongTopics, announcements } = data
  const usableCourses = myCourses.filter((c) => c.usable)
  const activeCourses = myCourses.filter((c) => c.usable || c.expired)
  const totalCounts = recentResults.reduce(
    (acc, r) => ({ correct: acc.correct + r.correct, incorrect: acc.incorrect + r.incorrect, unanswered: acc.unanswered + r.unanswered }),
    { correct: 0, incorrect: 0, unanswered: 0 },
  )
  const trendPoints = [...recentResults].reverse().map((r, i) => ({
    label: `T${i + 1}`,
    score: r.maxMarks ? Math.round((r.score / r.maxMarks) * 1000) / 10 : 0,
    accuracy: Math.round(r.accuracy * 10) / 10,
  }))
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const nextTest = pendingTests.find((test) => test.ready) || pendingTests[0]

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: 'easeOut' }} className="space-y-7">
      <PageHeader
        eyebrow={`${today} · Welcome back, ${user?.displayName?.split(' ')[0] || 'aspirant'}`}
        title="Your study desk"
        description="Pick up where you left off, see what is working, and take one focused step today."
        actions={
          <>
            <Link to="/app/courses" className="btn btn-secondary btn-sm"><BookOpen size={15} /> Browse courses</Link>
            <Link to="/app/ai-tutor" className="btn btn-primary btn-sm"><Sparkles size={15} /> Ask AI tutor</Link>
          </>
        }
      />

      {announcements.length > 0 && (
        <Alert tone="info" title={announcements[0].title}>
          {announcements[0].body}
          {announcements[0].publishedAt && <span className="ml-1 opacity-70">· {formatDate(announcements[0].publishedAt)}</span>}
        </Alert>
      )}

      {usableCourses.length === 0 && (
        <section className="card relative overflow-hidden p-6 sm:p-8">
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <Badge tone="primary">Get started</Badge>
              <h2 className="display-title mt-3 text-2xl sm:text-3xl">Unlock your first course to start practising.</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Each course is purchased separately and unlocks all of its mock tests, analytics and explanations for the duration shown. Have a coupon? Apply it at checkout.
              </p>
              {availableCourses[0] && (
                <p className="mt-3 text-sm font-semibold text-ink-soft">
                  Most popular starting point: {availableCourses[0].course.name} · {inr(availableCourses[0].course.price)}
                </p>
              )}
            </div>
            <Link to="/app/courses?tab=explore" className="btn btn-primary btn-lg shrink-0">
              Explore courses <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      )}

      {nextTest && usableCourses.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.06, duration: 0.32, ease: 'easeOut' }}
          className="relative overflow-hidden rounded-2xl border border-line border-l-4 border-l-primary bg-surface p-6 shadow-soft sm:p-7"
        >
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">Continue your preparation</p>
              <h2 className="font-display mt-2 text-2xl font-semibold sm:text-3xl">{nextTest.title}</h2>
              <p className="mt-2 text-sm text-muted">{nextTest.questionCount} questions · {nextTest.durationMinutes} minutes · Your answers save as you go</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                size="lg"
                variant="secondary"
                loading={startMutation.isPending && startMutation.variables === nextTest.testId}
                disabled={!nextTest.ready}
                onClick={() => startMutation.mutate(nextTest.testId)}
              >
                <PlayCircle size={17} /> {nextTest.inProgress ? 'Resume mock test' : nextTest.ready ? 'Start mock test' : 'Not open yet'}
              </Button>
              {nextTest.inProgress && nextTest.ready && (
                <Button
                  size="lg"
                  variant="ghost"
                  loading={restartMutation.isPending && restartMutation.variables === nextTest.testId}
                  onClick={() => startFresh(nextTest.testId)}
                >
                  <RotateCcw size={16} /> Start test again
                </Button>
              )}
            </div>
          </div>
        </motion.section>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Tests completed" value={`${stats.completedTests}/${stats.totalTests}`} hint={stats.pendingTests > 0 ? `${stats.pendingTests} still pending in your courses` : 'All assigned tests attempted'} icon={<CheckCircle2 size={18} />} tone="primary" />
        <StatCard label="Average accuracy" value={`${Number(stats.averageAccuracy ?? 0).toFixed(1)}%`} hint="Across all attempted questions" icon={<Target size={18} />} tone="accent" />
        <StatCard label="Best score" value={`${Number(stats.bestScorePercent ?? 0).toFixed(1)}%`} hint={`${stats.totalAttempts} attempt${stats.totalAttempts === 1 ? '' : 's'} so far`} icon={<TrendingUp size={18} />} tone="gold" />
        <StatCard label="Study time" value={formatDuration(stats.studyTimeSeconds)} hint={stats.avgTimePerQuestionMs ? `About ${Math.round(stats.avgTimePerQuestionMs / 1000)}s per question` : 'Time tracked inside tests'} icon={<Timer size={18} />} tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          {/* Pending tests */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold">Continue preparing</h2>
                <p className="mt-0.5 text-xs text-muted">Tests from your active courses</p>
              </div>
              <Link to="/app/courses" className="btn btn-ghost btn-sm shrink-0 text-primary">All courses <ArrowRight size={14} /></Link>
            </div>
            {pendingTests.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-success-soft text-success"><CheckCircle2 size={22} /></span>
                <p className="font-bold">{usableCourses.length === 0 ? 'No active courses yet' : 'Nothing pending — well prepared!'}</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
                  {usableCourses.length === 0 ? 'Unlock a course to see its mock tests here.' : 'You have attempted every available test in your courses. Review your results to keep sharpening weak topics.'}
                </p>
                {usableCourses.length > 0 && <Link to="/app/results" className="btn btn-secondary btn-sm mt-4">Review results</Link>}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {pendingTests.slice(0, 5).map((t) => (
                  <div key={t.testId} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-2/40 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold leading-snug">{t.title}</p>
                        {t.inProgress && <Badge tone="warning">In progress</Badge>}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-accent">{t.courseName}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1"><BookOpen size={13} /> {t.questionCount} questions</span>
                        <span className="inline-flex items-center gap-1"><Clock3 size={13} /> {t.durationMinutes} min</span>
                        <span className="inline-flex items-center gap-1"><RotateCcw size={13} /> {t.maxAttempts > 0 ? `${t.attemptsUsed}/${t.maxAttempts} attempts used` : 'Unlimited attempts'}</span>
                      </div>
                    </div>
                    {t.ready ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
                        <Button
                          size="sm"
                          variant={t.inProgress ? 'primary' : 'secondary'}
                          loading={startMutation.isPending && startMutation.variables === t.testId}
                          onClick={() => startMutation.mutate(t.testId)}
                        >
                          {t.inProgress ? <PlayCircle size={15} /> : null}
                          {t.inProgress ? 'Resume test' : 'Start test'}
                        </Button>
                        {t.inProgress && (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={restartMutation.isPending && restartMutation.variables === t.testId}
                            onClick={() => startFresh(t.testId)}
                          >
                            <RotateCcw size={14} /> Start test again
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Badge tone="neutral" className="self-start sm:self-center">Opens later</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Analytics row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartFrame title="Score & accuracy trend" subtitle="Your recent attempts, oldest to newest">
              <TrendLine points={trendPoints} />
            </ChartFrame>
            <ChartFrame title="Subject accuracy" subtitle="Where your answers stand across subjects">
              {subjectAccuracy.length > 0 ? (
                <SubjectBars data={subjectAccuracy.map((s) => ({ name: s.name, accuracy: Math.round(s.accuracy * 10) / 10 }))} height={230} />
              ) : (
                <div className="flex h-[230px] flex-col items-center justify-center text-center text-sm text-muted">
                  <BarChart3 className="mb-2 opacity-40" size={26} />
                  Subject accuracy appears after your first submitted test.
                </div>
              )}
            </ChartFrame>
          </div>

          {/* Recent results */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-xl font-semibold">Recent results</h2>
              <Link to="/app/results" className="btn btn-ghost btn-sm text-primary">View all <ArrowRight size={14} /></Link>
            </div>
            {recentResults.length === 0 ? (
              <div className="px-6 py-9 text-center text-sm text-muted">Your submitted tests will appear here with scores, rank and review links.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr><th>Test</th><th>Score</th><th>Accuracy</th><th>Submitted</th><th></th></tr>
                  </thead>
                  <tbody>
                    {recentResults.slice(0, 5).map((r) => (
                      <tr key={r.attemptId}>
                        <td>
                          <p className="font-bold">{r.testTitle}</p>
                          <p className="text-xs text-muted">{r.courseName}</p>
                        </td>
                        <td className="whitespace-nowrap font-bold tabular-nums">{Number(r.score).toFixed(2)} <span className="font-normal text-muted">/ {r.maxMarks}</span></td>
                        <td className="font-semibold tabular-nums">{Number(r.accuracy).toFixed(1)}%</td>
                        <td className="whitespace-nowrap text-xs text-muted">{timeAgo(r.submittedAt)}</td>
                        <td className="text-right"><Link to={`/app/results/${r.attemptId}`} className="link text-xs">Open review</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Courses */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">My courses</h2>
              <Link to="/app/courses" className="text-xs font-bold text-primary hover:underline">Manage</Link>
            </div>
            {activeCourses.length === 0 ? (
              <div className="px-5 py-7 text-center text-sm text-muted">
                No courses yet.{' '}
                <Link to="/app/courses?tab=explore" className="link">Explore courses</Link>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {activeCourses.map((c) => {
                  const pct = c.lifetime ? 100 : Math.max(0, Math.min(100, (c.daysRemaining / Math.max(1, c.accessDays)) * 100))
                  return (
                    <Link key={c.id} to={`/app/courses/${c.slug}`} className="block px-5 py-4 transition-colors hover:bg-surface-2/40">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold">{c.name}</p>
                          <p className="mt-0.5 text-xs text-muted">{c.completedTests}/{c.totalTests} tests completed</p>
                        </div>
                        <Badge tone={c.usable ? 'success' : 'danger'}>{c.usable ? (c.lifetime ? 'Lifetime' : `${c.daysRemaining}d left`) : 'Expired'}</Badge>
                      </div>
                      <ProgressBar value={pct} tone={c.usable ? 'accent' : 'danger'} className="mt-3" />
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Leaderboard */}
          {data.leaderboardEnabled && (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Trophy size={18} className="text-gold" /> Leaderboard</h2>
                <Link to="/app/leaderboard" className="text-xs font-bold text-primary hover:underline">View all</Link>
              </div>
              {(leaderboardQuery.data?.entries || []).length === 0 ? (
                <div className="px-5 py-7 text-center text-sm text-muted">Submit a test to enter the rankings.</div>
              ) : (
                <div className="divide-y divide-line">
                  {(leaderboardQuery.data?.entries || []).map((row) => (
                    <div key={row.rank} className={`flex items-center gap-3 px-5 py-3 ${row.me ? 'bg-primary-soft/50' : ''}`}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${row.rank === 1 ? 'bg-gold-soft text-gold' : row.rank === 2 ? 'bg-surface-2 text-ink-soft' : row.rank === 3 ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-muted'}`}>
                        {row.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{row.displayName} {row.me && <span className="text-[0.65rem] font-extrabold uppercase tracking-wider text-primary">You</span>}</p>
                        <p className="text-[0.7rem] text-muted">{Number(row.accuracy).toFixed(0)}% accuracy · {formatDuration(row.timeTakenSeconds)}</p>
                      </div>
                      <span className="font-display text-base font-semibold tabular-nums">{Number(row.score).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Weak / strong topics */}
          <section className="card p-5">
            <h2 className="font-display text-lg font-semibold">Topic focus</h2>
            <p className="mt-0.5 text-xs text-muted">Based on attempted questions across your tests</p>
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-danger"><Flame size={13} /> Needs revision</p>
              {weakTopics.length === 0 ? (
                <p className="text-sm text-muted">No weak topics identified yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {weakTopics.slice(0, 6).map((t) => (
                    <span key={`${t.subject}-${t.name}`} className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1.5 text-xs font-semibold text-danger" title={`${t.subject} · ${t.correct}/${t.total} correct`}>
                      {t.name} <span className="opacity-75">{Number(t.accuracy).toFixed(0)}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-success"><TrendingUp size={13} /> Strengths</p>
              {strongTopics.length === 0 ? (
                <p className="text-sm text-muted">Attempt more questions to reveal your strengths.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {strongTopics.slice(0, 6).map((t) => (
                    <span key={`${t.subject}-${t.name}`} className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-semibold text-success" title={`${t.subject} · ${t.correct}/${t.total} correct`}>
                      {t.name} <span className="opacity-75">{Number(t.accuracy).toFixed(0)}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Overall donut */}
          {recentResults.length > 0 && (
            <ChartFrame title="Overall answers" subtitle="Across all result snapshots">
              <AccuracyDonut correct={totalCounts.correct} incorrect={totalCounts.incorrect} unanswered={totalCounts.unanswered} />
              <div className="mt-3 flex justify-center gap-4 text-xs font-semibold text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" /> {totalCounts.correct} correct</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" /> {totalCounts.incorrect} incorrect</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-line-strong" /> {totalCounts.unanswered} skipped</span>
              </div>
            </ChartFrame>
          )}
        </div>
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-line-strong px-5 py-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2"><CalendarDays size={15} className="text-primary" /> Scores are calculated on the server using fixed answer keys. Bookmarks saved: <strong className="text-ink">{stats.bookmarkedQuestions}</strong></p>
        <span className="inline-flex items-center gap-1"><Bookmark size={13} /> <Link to="/app/bookmarks" className="link">Open bookmarks</Link></span>
      </motion.div>
    </motion.div>
  )
}
