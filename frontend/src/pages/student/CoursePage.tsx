import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ListChecks,
  Lock,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useToast } from '../../components/toast'
import type { AttemptState, CourseLearn, TestCard } from '../../lib/types'
import { accessLabel, formatDate, formatDateTime, inr } from '../../lib/utils'
import { PriceTag } from '../../components/Price'
import { Alert, Badge, Button, EmptyState, PageLoader, ProgressBar, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui'
import { CheckoutModal } from '../../components/CheckoutModal'

function TestRow({
  test,
  hasAccess,
  onStart,
  starting,
  onRestart,
  restarting,
  onUnlock,
}: {
  test: TestCard
  hasAccess: boolean
  onStart: (id: string) => void
  starting: boolean
  onRestart: (id: string) => void
  restarting: boolean
  onUnlock: () => void
}) {
  const exhausted = test.maxAttempts > 0 && test.attemptsUsed >= test.maxAttempts && !test.hasInProgressAttempt
  const notYetOpen = test.availableFrom && new Date(test.availableFrom).getTime() > Date.now()
  const closed = test.availableUntil && new Date(test.availableUntil).getTime() < Date.now()

  return (
    <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold leading-snug">{test.title}</h3>
          {test.hasInProgressAttempt && <Badge tone="warning">In progress</Badge>}
          {exhausted && <Badge tone="neutral">Attempts complete</Badge>}
          {closed && <Badge tone="danger">Closed</Badge>}
          {notYetOpen && <Badge tone="neutral">Opens {formatDateTime(test.availableFrom)}</Badge>}
        </div>
        {test.description && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{test.description}</p>}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1"><BookOpen size={13} /> {test.questionCount} questions</span>
          <span className="inline-flex items-center gap-1"><Timer size={13} /> {test.durationMinutes} min</span>
          <span className="inline-flex items-center gap-1">+{test.marksPerCorrect} / −{test.negativeMarks} per question</span>
          <span className="inline-flex items-center gap-1"><RotateCcw size={13} /> {test.maxAttempts > 0 ? `${test.attemptsUsed}/${test.maxAttempts} attempts used` : 'Unlimited attempts'}</span>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {!hasAccess ? (
          <Button variant="secondary" size="sm" onClick={onUnlock}><Lock size={14} /> Unlock to start</Button>
        ) : exhausted ? (
          <Link to="/app/results" className="btn btn-secondary btn-sm">View results</Link>
        ) : notYetOpen || closed ? (
          <Button variant="secondary" size="sm" disabled>{closed ? 'Closed' : 'Not yet open'}</Button>
        ) : (
          <>
            <Button size="sm" variant={test.hasInProgressAttempt ? 'primary' : 'secondary'} loading={starting} onClick={() => onStart(test.id)}>
              {test.hasInProgressAttempt ? <PlayCircle size={15} /> : null}
              {test.hasInProgressAttempt ? 'Resume test' : 'Start test'}
            </Button>
            {test.hasInProgressAttempt && (
              <Button size="sm" variant="ghost" loading={restarting} onClick={() => onRestart(test.id)}>
                <RotateCcw size={14} /> Start test again
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function paperGroups(tests: TestCard[]) {
  const grouped = new Map<string, { title: string; tests: TestCard[] }>()
  for (const test of tests) {
    const match = test.title.match(/^(.*) · (English|తెలుగు)$/)
    const title = match?.[1] ?? test.title
    const current = grouped.get(title) ?? { title, tests: [] }
    current.tests.push(test)
    grouped.set(title, current)
  }
  return [...grouped.values()]
}

function MockPaperRow({
  title,
  tests,
  hasAccess,
  startingId,
  onStart,
  onUnlock,
}: {
  title: string
  tests: TestCard[]
  hasAccess: boolean
  startingId?: string
  onStart: (id: string) => void
  onUnlock: () => void
}) {
  const first = tests[0]
  return (
    <article className="px-5 py-5 sm:px-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-semibold leading-snug">{title}</h3>
            <Badge tone="primary">Full-length mock</Badge>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            {tests.length > 1 || title.startsWith('Mock Test ')
              ? 'Each question and answer option is shown in English and Telugu together.'
              : 'Full-length English practice paper.'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-ink-soft">
            <span className="inline-flex items-center gap-1.5"><BookOpen size={14} className="text-primary" /> {first.questionCount} questions</span>
            <span className="inline-flex items-center gap-1.5"><Timer size={14} className="text-primary" /> {first.durationMinutes} minutes</span>
            <span>+{first.marksPerCorrect} correct · −{first.negativeMarks} incorrect</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {tests.length === 1 && title.startsWith('Mock Test ') && hasAccess ? (
            <Button variant="primary" loading={startingId === first.id} onClick={() => onStart(first.id)}>
              <PlayCircle size={15} /> Start mock test
            </Button>
          ) : tests.map((test) => {
            const language = test.title.endsWith('తెలుగు') ? 'తెలుగు' : 'English'
            return hasAccess ? (
              <Button key={test.id} variant={language === 'English' ? 'primary' : 'secondary'} loading={startingId === test.id} onClick={() => onStart(test.id)}>
                <PlayCircle size={15} /> Start in {language}
              </Button>
            ) : (
              <Button key={test.id} variant="secondary" onClick={onUnlock}><Lock size={14} /> {language}</Button>
            )
          })}
        </div>
      </div>
    </article>
  )
}

export default function CoursePage() {
  const { slug = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [tab, setTab] = useState('tests')

  const learnQuery = useQuery({
    queryKey: ['course-learn', slug],
    queryFn: async () => (await api.get<CourseLearn>(`/courses/${slug}/learn`)).data,
    enabled: !!slug,
  })

  const data = learnQuery.data
  const hasAccess = !!data?.access.hasAccess

  useEffect(() => {
    if (params.get('buy') === '1' && data) {
      if (data.access.hasAccess) {
        toast.info('You already have access', 'This course is active on your account. You can extend it below if you want more time.')
        setParams({}, { replace: true })
      } else if (data.detail.course.purchaseEnabled) {
        setCheckoutOpen(true)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, data])

  const startMutation = useMutation({
    mutationFn: async (testId: string) => (await api.post<AttemptState>(`/tests/${testId}/start`)).data,
    onSuccess: (attempt) => navigate(`/app/attempts/${attempt.attemptId}`),
    onError: (err) => {
      const info = getApiError(err)
      if (info.code === 'COURSE_ACCESS_REQUIRED') {
        toast.error('Access required', info.message)
        setCheckoutOpen(true)
      } else {
        toast.error('Could not start the test', info.message)
      }
    },
  })

  const restartMutation = useMutation({
    mutationFn: async (testId: string) => (await api.post<AttemptState>(`/tests/${testId}/restart`)).data,
    onSuccess: (attempt) => navigate(`/app/attempts/${attempt.attemptId}`),
    onError: (err) => {
      const info = getApiError(err)
      if (info.code === 'COURSE_ACCESS_REQUIRED') {
        toast.error('Access required', info.message)
        setCheckoutOpen(true)
      } else {
        toast.error('Could not restart the test', info.message)
      }
    },
  })
  const startFresh = (id: string) => {
    if (!window.confirm('Start this test again from the beginning? Your current answers for this attempt will be discarded.')) return
    restartMutation.mutate(id)
  }

  if (learnQuery.isLoading) return <PageLoader label="Opening course…" />
  if (learnQuery.isError || !data) {
    return (
      <div className="space-y-4">
        <Alert tone="danger" title="Could not open this course">{getApiError(learnQuery.error).message}</Alert>
        <Link to="/app/courses" className="btn btn-secondary"><ArrowLeft size={15} /> Back to my courses</Link>
      </div>
    )
  }

  const { detail, access } = data
  const { course, subjects, tests } = detail
  const publishedTests = tests.filter((t) => t.published)
  const fullMockCount = paperGroups(publishedTests.filter((t) => t.questionCount >= 100)).length
  const groups = publishedTests.reduce<Record<string, TestCard[]>>((acc, t) => {
    const key = t.seriesTitle || 'Practice sets & mock tests'
    acc[key] = acc[key] || []
    acc[key].push(t)
    return acc
  }, {})
  const groupNames = Object.keys(groups)
  const daysLeft = access.expiresAt ? Math.max(0, Math.ceil((new Date(access.expiresAt).getTime() - Date.now()) / 86400000)) : 0
  const totalDuration = course.accessDays
  const progressPct = access.lifetime ? 100 : Math.min(100, (daysLeft / Math.max(1, totalDuration)) * 100)

  return (
    <div className="space-y-6">
      <Link to="/app/courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft size={15} /> Back to my courses
      </Link>

      {/* Hero */}
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="relative grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{course.examName}</Badge>
              <Badge tone="neutral">{course.level}</Badge>
              {course.badge && <Badge tone="gold">{course.badge}</Badge>}
            </div>
            <h1 className="display-title mt-4 text-3xl sm:text-[2.6rem]">{course.name}</h1>
            <p className="mt-3 max-w-2xl text-pretty text-sm leading-relaxed text-ink-soft sm:text-base">{course.summary}</p>
            {course.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-muted">{course.description}</p>}
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5"><ListChecks size={14} className="text-primary" /> {fullMockCount} full-length mocks</span>
              <span className="inline-flex items-center gap-1.5"><BookOpen size={14} className="text-primary" /> {subjects.length} subjects</span>
              <span className="inline-flex items-center gap-1.5"><Clock3 size={14} className="text-primary" /> {accessLabel(course.accessDays, course.lifetimeAccess)}</span>
            </div>
          </div>

          <div className={`rounded-2xl border p-5 ${access.hasAccess ? 'border-success/35 bg-success-soft/45' : 'border-line bg-surface-2/60'}`}>
            {access.hasAccess ? (
              <>
                <div className="flex items-center gap-2 text-success">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success/15"><CheckCircle2 size={19} /></span>
                  <div>
                    <p className="text-sm font-extrabold">{access.lifetime ? 'Lifetime access active' : 'Course access active'}</p>
                    <p className="text-xs font-semibold opacity-80">{access.lifetime ? 'No expiry' : `Valid until ${formatDate(access.expiresAt)}`}</p>
                  </div>
                </div>
                {!access.lifetime && (
                  <>
                    <div className="mt-4 flex justify-between text-xs font-semibold text-ink-soft">
                      <span>Access remaining</span>
                      <span>{daysLeft} of {totalDuration} days</span>
                    </div>
                    <ProgressBar value={progressPct} tone="success" className="mt-2" />
                  </>
                )}
                <div className="mt-4 rounded-xl bg-surface/70 px-3 py-2.5 text-xs leading-relaxed text-ink-soft">
                  Every test in this course is unlocked. Scores and analytics update as soon as you submit.
                </div>
                {course.purchaseEnabled && (
                  <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={() => { setParams({ buy: '1' }); setCheckoutOpen(true) }}>
                    <RefreshCw size={14} /> Extend access
                  </Button>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-primary"><Lock size={18} /></span>
                  <div>
                    <p className="text-sm font-extrabold">{access.revoked ? 'Access revoked' : access.owned ? 'Access expired' : 'This course is locked'}</p>
                    <p className="text-xs text-muted">{access.message || 'Purchase this course to start its tests.'}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">One-time offer price</p>
                    <PriceTag price={course.price} originalPrice={course.originalPrice} size="lg" />
                  </div>
                  <p className="pb-1 text-right text-xs font-semibold text-muted">{accessLabel(course.accessDays, course.lifetimeAccess)}<br />per course</p>
                </div>
                {course.purchaseEnabled ? (
                  <Button className="mt-4 w-full" onClick={() => { setParams({ buy: '1' }); setCheckoutOpen(true) }}>
                    {access.owned ? 'Renew access' : 'Unlock this course'} <ArrowRight size={15} />
                  </Button>
                ) : (
                  <p className="mt-4 rounded-xl bg-warning-soft px-3 py-2 text-xs font-semibold text-warning">Enrolment for this course is currently closed.</p>
                )}
                <p className="mt-3 flex items-start gap-1.5 text-[0.7rem] leading-relaxed text-muted">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0" /> Unlocks only this course. Coupons apply at checkout.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {!hasAccess && (
        <Alert tone="info" title="Preview mode">
          You can browse every test and topic in this course. Tests unlock as soon as your purchase is confirmed on the server.
        </Alert>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="max-w-md">
          <TabsTrigger value="tests">Tests ({publishedTests.length})</TabsTrigger>
          <TabsTrigger value="syllabus">Syllabus ({subjects.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="tests">
          {publishedTests.length === 0 ? (
            <EmptyState icon={<ListChecks size={26} />} title="Tests are on their way" description="The exam team is preparing mock tests for this course. They will appear here once published." />
          ) : (
            <div className="space-y-6">
              {groupNames.map((group) => (
                <section key={group} className="card overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2/40 px-5 py-3.5 sm:px-6">
                    <h2 className="font-display text-lg font-semibold">{group === 'Full-length Screening Mocks' ? 'Full-length mock tests' : group}</h2>
                    <span className="text-xs font-bold text-muted">{group === 'Full-length Screening Mocks' ? `${paperGroups(groups[group]).length} papers` : `${groups[group].length} practice set${groups[group].length === 1 ? '' : 's'}`}</span>
                  </div>
                  <div className="divide-y divide-line">
                    {group === 'Full-length Screening Mocks'
                      ? paperGroups(groups[group]).map((paper) => (
                          <MockPaperRow
                            key={paper.title}
                            title={paper.title}
                            tests={paper.tests}
                            hasAccess={hasAccess}
                            startingId={startMutation.isPending ? startMutation.variables : undefined}
                            onStart={(id) => startMutation.mutate(id)}
                            onUnlock={() => { if (course.purchaseEnabled) { setParams({ buy: '1' }); setCheckoutOpen(true) } }}
                          />
                        ))
                      : groups[group].map((t) => (
                          <TestRow
                            key={t.id}
                            test={t}
                            hasAccess={hasAccess}
                            starting={startMutation.isPending && startMutation.variables === t.id}
                            onStart={(id) => startMutation.mutate(id)}
                            restarting={restartMutation.isPending && restartMutation.variables === t.id}
                            onRestart={startFresh}
                            onUnlock={() => { if (course.purchaseEnabled) { setParams({ buy: '1' }); setCheckoutOpen(true) } }}
                          />
                        ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="syllabus">
          {subjects.length === 0 ? (
            <EmptyState icon={<BookOpen size={26} />} title="Syllabus is being mapped" description="Subjects and topics for this course will be listed here soon." />
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {subjects.map((s, idx) => (
                <details key={s.id} className="card group p-5" open={idx === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-xs font-extrabold text-muted">{String(idx + 1).padStart(2, '0')}</span>
                      <span>
                        <span className="block font-display text-lg font-semibold leading-tight">{s.name}</span>
                        <span className="mt-0.5 block text-xs text-muted">{s.questionCount} questions · {s.topics.length} topics</span>
                      </span>
                    </span>
                    <ChevronDown size={17} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
                  </summary>
                  {s.description && <p className="mt-3 pl-11 text-sm leading-relaxed text-muted">{s.description}</p>}
                  <div className="mt-4 flex flex-wrap gap-2 pl-11">
                    {s.topics.length > 0 ? s.topics.map((t) => (
                      <span key={t.id} className="rounded-full border border-line bg-surface-2/60 px-3 py-1.5 text-xs font-semibold text-ink-soft">{t.name}</span>
                    )) : <span className="text-xs text-muted">No topic tags yet.</span>}
                  </div>
                </details>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={(open) => {
          setCheckoutOpen(open)
          if (!open && params.get('buy')) setParams({}, { replace: true })
        }}
        courseId={course.id}
        courseName={course.name}
        onSuccess={() => {
          qc.invalidateQueries({ queryKey: ['course-learn', slug] })
          setParams({}, { replace: true })
        }}
      />
    </div>
  )
}
