import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Flag,
  HelpCircle,
  Lightbulb,
  MinusCircle,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react'
import { api, getApiError, resolveAssetUrl } from '../../lib/api'
import { useToast } from '../../components/toast'
import type { BookmarkView, ExplanationView, ResultView, ReviewQuestion } from '../../lib/types'
import { cn, formatDateTime, formatDuration, formatMs, num } from '../../lib/utils'
import { AccuracyDonut, ChartFrame, SubjectBars, TimeByOutcome } from '../../components/Charts'
import { Alert, Badge, Button, Field, MarkdownLite, Modal, PageLoader, ProgressBar, StatCard, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'
import { IssueReportModal, mockTestNumberFromTitle } from '../../components/IssueReportModal'

type Filter = 'all' | 'correct' | 'incorrect' | 'unanswered'

function ReviewCard({
  q,
  attemptId,
  mockTestTitle,
  bookmarked,
  onToggleBookmark,
  bookmarkPending,
}: {
  q: ReviewQuestion
  attemptId: string
  mockTestTitle: string
  bookmarked: boolean
  onToggleBookmark: () => void
  bookmarkPending: boolean
}) {
  const toast = useToast()
  const [expanded, setExpanded] = useState(true)
  const [language, setLanguage] = useState<'en' | 'te'>('en')
  const [ai, setAi] = useState<ExplanationView | null>(null)
  const [aiError, setAiError] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [questionReportOpen, setQuestionReportOpen] = useState(false)

  const aiMutation = useMutation({
    mutationFn: async (lang: 'en' | 'te') => (await api.get<ExplanationView>(`/ai/questions/${q.questionId}/explanation`, { params: { language: lang } })).data,
    onSuccess: (data) => {
      setAi(data)
      setAiError('')
    },
    onError: (err) => setAiError(getApiError(err).message),
  })

  const reportMutation = useMutation({
    mutationFn: async () => api.post(`/ai/explanations/${ai?.id}/report`, { reason: reportReason.trim() }),
    onSuccess: () => {
      toast.success('Report submitted', 'Our review team will check this explanation.')
      setReportOpen(false)
      setReportReason('')
    },
    onError: (err) => toast.error('Could not submit report', getApiError(err).message),
  })

  const statusTone = q.status === 'CORRECT' ? 'success' : q.status === 'INCORRECT' ? 'danger' : 'neutral'
  const statusLabel = q.status === 'CORRECT' ? 'Correct' : q.status === 'INCORRECT' ? 'Incorrect' : 'Unanswered'

  return (
    <article className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-ink px-2 text-xs font-extrabold text-bg">Q{q.order}</span>
          <Badge tone={statusTone}>{statusLabel}</Badge>
          <span className="text-xs font-semibold text-muted">+{num(q.marksAwarded)} marks</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{q.subjectName}{q.topicName ? ` · ${q.topicName}` : ''}</Badge>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted"><Clock3 size={13} /> {formatMs(q.timeSpentMs)}</span>
          <Button variant="ghost" size="sm" onClick={() => setQuestionReportOpen(true)}><Flag size={13} /> Report question</Button>
          <button
            className={cn('btn btn-ghost btn-icon', bookmarked && 'text-primary')}
            onClick={onToggleBookmark}
            disabled={bookmarkPending}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this question'}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this question'}
          >
            <Bookmark size={17} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="px-4 py-5 sm:px-5">
        <div className={cn(/[\u0C00-\u0C7F]/.test(q.questionText) && 'font-telugu')}>
          <p className="text-pretty text-[0.98rem] font-semibold leading-relaxed sm:text-base">{q.questionText}</p>
          {q.questionImageUrl && <img src={resolveAssetUrl(q.questionImageUrl)} alt="Question figure" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} className="mt-3 max-h-72 w-auto max-w-full rounded-xl border border-line object-contain" />}
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {q.options.map((opt) => {
            const isCorrect = q.correctKeys.includes(opt.key)
            const isSelected = q.selectedOptionKey === opt.key
            return (
              <div
                key={opt.key}
                className={cn(
                  'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm',
                  isCorrect && 'border-success/60 bg-success-soft/60',
                  isSelected && !isCorrect && 'border-danger/60 bg-danger-soft/60',
                  !isCorrect && !isSelected && 'border-line bg-surface',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-extrabold',
                    isCorrect ? 'bg-success text-white' : isSelected ? 'bg-danger text-white' : 'bg-surface-2 text-ink-soft',
                  )}
                >
                  {opt.key}
                </span>
                <div className={cn('min-w-0 flex-1 leading-relaxed', /[\u0C00-\u0C7F]/.test(opt.text) && 'font-telugu')}>
                  {opt.text}
                  {opt.imageUrl && <img src={opt.imageUrl} alt={`Option ${opt.key}`} className="mt-2 max-h-40 rounded-lg border border-line" />}
                </div>
                <span className="ml-auto flex shrink-0 items-center gap-1.5 pt-0.5 text-[0.68rem] font-extrabold uppercase tracking-wide">
                  {isCorrect && <><Check size={15} className="text-success" /> <span className="text-success">Correct</span></>}
                  {isSelected && !isCorrect && <><X size={15} className="text-danger" /> <span className="text-danger">Your answer</span></>}
                  {isSelected && isCorrect && <span className="text-success">Your answer</span>}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>Correct answer: <strong className="text-success">{q.correctKeys.join(', ')}</strong></span>
          {q.selectedOptionKey ? <span>Your answer: <strong className={q.status === 'CORRECT' ? 'text-success' : 'text-danger'}>{q.selectedOptionKey}</strong></span> : <span>You did not answer this question.</span>}
          <span>Visits: {q.visitCount} · Time: {formatMs(q.timeSpentMs)}</span>
          {q.sourceRef && <span>Source: {q.sourceRef}</span>}
        </div>

        <button className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
          {expanded ? 'Hide explanation' : 'Show explanation'} <ChevronDown size={14} className={cn('transition-transform', expanded && 'rotate-180')} />
        </button>

        {expanded && (
          <div className="mt-3 space-y-4">
            {q.explanation ? (
              <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted"><Lightbulb size={14} className="text-gold" /> Curated explanation</p>
                <MarkdownLite text={q.explanation} />
              </div>
            ) : (
              <p className="text-xs text-muted">No curated explanation is attached to this question yet. You can ask the AI study companion for one.</p>
            )}

            <div className="rounded-2xl border border-dashed border-line-strong p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary"><Sparkles size={16} /></span>
                  <div>
                    <p className="text-sm font-bold">AI study companion</p>
                    <p className="text-[0.7rem] text-muted">Step-by-step rationale in your language. Never changes the official key.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-line bg-surface p-0.5">
                    {(['en', 'te'] as const).map((lang) => (
                      <button
                        key={lang}
                        className={cn('rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors', language === lang ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink')}
                        onClick={() => {
                          setLanguage(lang)
                          if (ai && ai.language !== lang) {
                            setAi(null)
                            setAiError('')
                          }
                        }}
                        aria-pressed={language === lang}
                      >
                        {lang === 'en' ? 'English' : 'తెలుగు'}
                      </button>
                    ))}
                  </div>
                  <Button size="sm" variant={ai ? 'secondary' : 'primary'} loading={aiMutation.isPending} onClick={() => aiMutation.mutate(language)}>
                    <Sparkles size={14} /> {ai ? (ai.language === language ? 'Explain again' : 'Get explanation') : 'Explain this question'}
                  </Button>
                </div>
              </div>

              {aiError && <Alert tone="danger" className="mt-3" title="AI explanation unavailable">{aiError} You can still use the curated explanation above.</Alert>}

              {aiMutation.isPending && (
                <div className="mt-4 space-y-2">
                  <div className="skeleton h-3.5 w-11/12" />
                  <div className="skeleton h-3.5 w-full" />
                  <div className="skeleton h-3.5 w-3/4" />
                </div>
              )}

              {ai && !aiMutation.isPending && (
                <div className="mt-4 rounded-xl border border-line bg-surface p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {ai.aiGenerated ? <Badge tone="primary"><Sparkles size={11} /> AI-generated explanation</Badge> : <Badge tone="accent">Study guide fallback</Badge>}
                    {ai.cached && <Badge tone="neutral">Cached</Badge>}
                    <Badge tone="neutral">{ai.language === 'te' ? 'తెలుగు' : 'English'}</Badge>
                    <span className="text-[0.68rem] font-semibold text-muted">{ai.provider}{ai.model ? ` · ${ai.model}` : ''}</span>
                  </div>
                  {!ai.aiGenerated && (
                    <p className="mb-2 text-xs leading-relaxed text-muted">
                      The live AI provider is not configured or did not respond for this request, so {ai.provider === 'local' ? 'a curated study guide' : 'a reviewed explanation'} is shown instead. It does not change the official answer.
                    </p>
                  )}
                  <MarkdownLite text={ai.body} />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <p className="text-[0.7rem] text-muted">AI can make mistakes. Always cross-check with standard textbooks and official sources.</p>
                    {ai.aiGenerated && (
                      <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}><Flag size={13} /> Report an issue</Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <IssueReportModal
        open={questionReportOpen}
        onOpenChange={setQuestionReportOpen}
        attemptId={attemptId}
        questionId={q.questionId}
        questionRef={q.sourceRef || q.questionId}
        mockTestNumber={mockTestNumberFromTitle(mockTestTitle)}
        mockTestTitle={mockTestTitle}
      />

      <Modal
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="Report this AI explanation"
        description="Tell us what looks wrong. Reported explanations are reviewed by the content team."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReportOpen(false)} disabled={reportMutation.isPending}>Cancel</Button>
            <Button loading={reportMutation.isPending} disabled={reportReason.trim().length < 5} onClick={() => reportMutation.mutate()}>Submit report</Button>
          </>
        }
      >
        <Field label="What is wrong or confusing?" htmlFor="report-reason" required>
          <Textarea id="report-reason" rows={4} value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="e.g. The explanation confuses Article 356 with Article 355..." maxLength={1000} />
        </Field>
      </Modal>
    </article>
  )
}

export default function ResultPage() {
  const { attemptId = '' } = useParams()
  const toast = useToast()
  const qc = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')

  const resultQuery = useQuery({
    queryKey: ['result', attemptId],
    queryFn: async () => (await api.get<ResultView>(`/attempts/${attemptId}/result`)).data,
    enabled: !!attemptId,
  })
  const bookmarksQuery = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => (await api.get<BookmarkView[]>('/bookmarks')).data,
  })

  const bookmarkMutation = useMutation({
    mutationFn: async ({ questionId, saved }: { questionId: string; saved: boolean }) => {
      if (saved) await api.delete(`/bookmarks/${questionId}`)
      else await api.post(`/bookmarks/${questionId}`)
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.saved ? 'Bookmark removed' : 'Question bookmarked', vars.saved ? undefined : 'Find it later under Bookmarks.')
      qc.invalidateQueries({ queryKey: ['bookmarks'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => toast.error('Could not update bookmark', getApiError(err).message),
  })

  const bookmarkedIds = useMemo(() => new Set((bookmarksQuery.data || []).map((b) => b.questionId)), [bookmarksQuery.data])

  if (resultQuery.isLoading) return <PageLoader label="Loading your result…" />
  if (resultQuery.isError || !resultQuery.data) {
    return (
      <div className="space-y-4">
        <Alert tone="danger" title="Could not load this result">{getApiError(resultQuery.error).message}</Alert>
        <Link to="/app/results" className="btn btn-secondary"><ArrowLeft size={15} /> Back to results</Link>
      </div>
    )
  }

  const r = resultQuery.data
  const questions = [...r.questions].sort((a, b) => a.order - b.order)
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: r.totalQuestions },
    { key: 'correct', label: 'Correct', count: r.correct },
    { key: 'incorrect', label: 'Incorrect', count: r.incorrect },
    { key: 'unanswered', label: 'Unanswered', count: r.unanswered },
  ]
  const visible = questions.filter((q) => {
    if (filter === 'all') return true
    if (filter === 'correct') return q.status === 'CORRECT'
    if (filter === 'incorrect') return q.status === 'INCORRECT'
    return q.status === 'UNANSWERED'
  })
  const subjectData = Object.entries(r.subjectBreakdown).map(([name, v]) => ({ name, accuracy: Math.round((v.accuracy || 0) * 10) / 10, total: v.total }))
  const topicRows = Object.entries(r.topicBreakdown).map(([name, v]) => ({ name, ...v })).sort((a, b) => a.accuracy - b.accuracy)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/results" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft size={15} /> Back to all results
        </Link>
        <Link to={`/app/ai-tutor`} className="btn btn-secondary btn-sm"><Sparkles size={15} /> Ask the AI tutor about this test</Link>
      </div>

      {/* Score hero */}
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{r.courseName}</Badge>
              <Badge tone={r.status === 'AUTO_SUBMITTED' ? 'warning' : 'success'}>{r.status === 'AUTO_SUBMITTED' ? 'Auto-submitted at deadline' : 'Submitted'}</Badge>
            </div>
            <h1 className="display-title mt-3 text-3xl sm:text-[2.5rem]">{r.testTitle}</h1>
            <p className="mt-2 text-sm text-muted">Submitted {formatDateTime(r.submittedAt)} · Time taken {formatDuration(r.timeTakenSeconds)}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-lg bg-success-soft px-3 py-1.5 text-xs font-bold text-success">{r.correct} correct</span>
              <span className="rounded-lg bg-danger-soft px-3 py-1.5 text-xs font-bold text-danger">{r.incorrect} incorrect</span>
              <span className="rounded-lg bg-surface-2 px-3 py-1.5 text-xs font-bold text-muted">{r.unanswered} unanswered</span>
              <span className="rounded-lg bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning">{num(r.negativeMarks)} marks lost to negative marking</span>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
            <div className="rounded-2xl bg-primary px-5 py-4 text-on-primary">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] opacity-80">Final score</p>
              <p className="font-display mt-1 text-4xl font-semibold leading-none">{num(r.score)}<span className="text-lg font-normal opacity-75"> / {num(r.maxMarks)}</span></p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 px-5 py-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">Accuracy</p>
              <p className="font-display mt-1 text-4xl font-semibold leading-none">{Number(r.accuracy).toFixed(1)}%</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 px-5 py-4">
              <p className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted"><Trophy size={12} /> Rank</p>
              <p className="font-display mt-1 text-3xl font-semibold leading-none">{r.rank > 0 ? `#${r.rank}` : '—'}<span className="text-sm font-normal text-muted"> / {r.totalParticipants}</span></p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 px-5 py-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted">Percentile</p>
              <p className="font-display mt-1 text-3xl font-semibold leading-none">{Number(r.percentile ?? 0).toFixed(1)}<span className="text-sm font-normal text-muted">th</span></p>
            </div>
          </div>
        </div>
      </section>

      <Tabs defaultValue="review">
        <TabsList className="max-w-md">
          <TabsTrigger value="review">Review answers ({r.totalQuestions})</TabsTrigger>
          <TabsTrigger value="analytics">Analytics &amp; time</TabsTrigger>
        </TabsList>

        <TabsContent value="review">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {filters.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors',
                  filter === f.key ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink-soft hover:border-line-strong',
                )}
                aria-pressed={filter === f.key}
              >
                {f.label} <span className="opacity-75">{f.count}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <div className="card px-6 py-10 text-center text-sm text-muted">
              <HelpCircle className="mx-auto mb-2 opacity-40" size={24} /> No questions match this filter.
            </div>
          ) : (
            <div className="space-y-5">
              {visible.map((q) => (
                <ReviewCard
                  key={q.questionId}
                  q={q}
                  attemptId={attemptId}
                  mockTestTitle={r.testTitle}
                  bookmarked={bookmarkedIds.has(q.questionId)}
                  bookmarkPending={bookmarkMutation.isPending && bookmarkMutation.variables?.questionId === q.questionId}
                  onToggleBookmark={() => bookmarkMutation.mutate({ questionId: q.questionId, saved: bookmarkedIds.has(q.questionId) })}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="analytics">
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartFrame title="Answer distribution" subtitle="How your responses break down">
              <AccuracyDonut correct={r.correct} incorrect={r.incorrect} unanswered={r.unanswered} />
              <div className="mt-2 flex justify-center gap-4 text-xs font-semibold text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" /> {r.correct} correct</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" /> {r.incorrect} incorrect</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-line-strong" /> {r.unanswered} skipped</span>
              </div>
            </ChartFrame>
            <ChartFrame title="Subject accuracy" subtitle="Percentage of correct answers by subject">
              <SubjectBars data={subjectData} height={250} />
            </ChartFrame>
            <ChartFrame title="Where your time went" subtitle={`Average ${Math.round((r.avgTimePerQuestionMs || 0) / 1000)}s per question`}>
              <TimeByOutcome correctMs={r.timeBreakdown.correctMs} incorrectMs={r.timeBreakdown.incorrectMs} unansweredMs={r.timeBreakdown.unansweredMs} />
              <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-success-soft/60 px-3 py-3">
                  <p className="font-bold uppercase tracking-[0.08em] text-success">Fastest answer</p>
                  <p className="mt-1 font-display text-xl font-semibold">{formatMs(r.timeBreakdown.fastestMs)}</p>
                  {r.timeBreakdown.fastestOrder && <p className="text-muted">Question {r.timeBreakdown.fastestOrder}</p>}
                </div>
                <div className="rounded-xl bg-warning-soft/60 px-3 py-3">
                  <p className="font-bold uppercase tracking-[0.08em] text-warning">Slowest answer</p>
                  <p className="mt-1 font-display text-xl font-semibold">{formatMs(r.timeBreakdown.slowestMs)}</p>
                  {r.timeBreakdown.slowestOrder && <p className="text-muted">Question {r.timeBreakdown.slowestOrder}</p>}
                </div>
              </div>
            </ChartFrame>
            <ChartFrame title="Topic performance" subtitle="Lowest accuracy first — start revision here">
              <div className="max-h-[320px] space-y-3 overflow-y-auto pr-1">
                {topicRows.map((t) => (
                  <div key={t.name}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-bold">{t.name}</span>
                      <span className="shrink-0 font-semibold text-muted">{t.correct}/{t.total} · {Number(t.accuracy).toFixed(0)}%</span>
                    </div>
                    <ProgressBar value={t.accuracy} tone={t.accuracy >= 70 ? 'success' : t.accuracy >= 40 ? 'warning' : 'danger'} />
                  </div>
                ))}
              </div>
            </ChartFrame>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Marks from correct answers" value={`+${num(r.totalMarks)}`} icon={<CheckCircle2 size={18} />} tone="success" />
            <StatCard label="Penalty from negative marking" value={`−${num(r.negativeMarks)}`} icon={<MinusCircle size={18} />} tone="primary" />
            <StatCard label="Net score" value={`${num(r.score)} / ${num(r.maxMarks)}`} icon={<Award size={18} />} tone="gold" />
          </div>
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-3.5 text-xs text-muted">
        <AlertTriangle size={15} className="shrink-0 text-warning" />
        <p>This result is an immutable snapshot of the test as it was when you started. Later edits to the question bank never change this score.</p>
        <Link to="/app/leaderboard" className="link ml-auto inline-flex items-center gap-1"><BarChart3 size={13} /> Compare on leaderboard</Link>
      </div>
    </div>
  )
}
