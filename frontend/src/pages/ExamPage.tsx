import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  Circle,
  Clock3,
  CloudCheck,
  CloudOff,
  Eraser,
  Flag,
  Grid3X3,
  Loader2,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react'
import { api, getApiError, resolveAssetUrl } from '../lib/api'
import { useToast } from '../components/toast'
import type { AnswerSaveResponse, AttemptQuestion, AttemptState } from '../lib/types'
import { cn, formatClock, languageLabel, num } from '../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, Modal, ProgressBar } from '../components/ui'
import { LanguageToggle, ThemeToggle } from '../components/PublicChrome'
import { useLanguage } from '../lib/language'
import { IssueReportModal, mockTestNumberFromTitle } from '../components/IssueReportModal'

type QuestionStatus = AttemptQuestion['status']

function computeStatus(selected: string | undefined, marked: boolean, visits: number): QuestionStatus {
  if (selected) return marked ? 'ANSWERED_MARKED' : 'ANSWERED'
  if (marked) return 'MARKED'
  return visits > 0 ? 'NOT_ANSWERED' : 'NOT_VISITED'
}

function paletteClass(status: QuestionStatus, current: boolean) {
  const base =
    status === 'ANSWERED'
      ? 'border-success bg-success text-white'
      : status === 'ANSWERED_MARKED'
        ? 'border-primary bg-primary text-on-primary'
        : status === 'MARKED'
          ? 'border-warning bg-warning-soft text-warning'
          : status === 'NOT_ANSWERED'
            ? 'border-danger bg-danger-soft text-danger'
            : 'border-line bg-surface text-muted'
  return cn(base, current && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')
}

function countStatuses(questions: AttemptQuestion[]) {
  let answered = 0
  let answeredMarked = 0
  let marked = 0
  let notAnswered = 0
  let notVisited = 0
  for (const q of questions) {
    if (q.status === 'ANSWERED') answered++
    else if (q.status === 'ANSWERED_MARKED') answeredMarked++
    else if (q.status === 'MARKED') marked++
    else if (q.status === 'NOT_ANSWERED') notAnswered++
    else notVisited++
  }
  return { answered, answeredMarked, marked, notAnswered, notVisited, total: questions.length }
}

interface SectionGroup {
  name: string
  startIndex: number
  questions: { q: AttemptQuestion; index: number }[]
  answered: number
  marked: number
}

function buildSections(questions: AttemptQuestion[]): SectionGroup[] {
  const map = new Map<string, SectionGroup>()
  questions.forEach((q, index) => {
    const name = q.subjectName || 'General Studies'
    let group = map.get(name)
    if (!group) {
      group = { name, startIndex: index, questions: [], answered: 0, marked: 0 }
      map.set(name, group)
    }
    group.questions.push({ q, index })
    if (q.status === 'ANSWERED' || q.status === 'ANSWERED_MARKED') group.answered++
    if (q.status === 'MARKED' || q.status === 'ANSWERED_MARKED') group.marked++
  })
  return [...map.values()]
}

export default function ExamPage() {
  const reduceMotion = useReducedMotion()
  const { attemptId = '' } = useParams()
  const { t } = useLanguage()
  const [reportOpen, setReportOpen] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()

  const stateQuery = useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: async () => (await api.get<AttemptState>(`/attempts/${attemptId}`)).data,
    enabled: !!attemptId,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const [attempt, setAttempt] = useState<AttemptState | null>(null)
  const [questions, setQuestions] = useState<AttemptQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [remaining, setRemaining] = useState(0)
  const [saving, setSaving] = useState(0)
  const [syncError, setSyncError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [finishing, setFinishing] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [examLang, setExamLang] = useState<'en' | 'te'>('en')
  const [zoomImage, setZoomImage] = useState('')

  const currentIdRef = useRef<string>('')
  const tickRef = useRef<number>(Date.now())
  const baselineRef = useRef<{ remaining: number; at: number }>({ remaining: 0, at: Date.now() })
  const initializedRef = useRef(false)
  const autoSubmitRef = useRef(false)
  const submittedRef = useRef(false)
  const questionsRef = useRef<AttemptQuestion[]>([])
  const currentIndexRef = useRef(0)
  const pausedRef = useRef(false)
  const hiddenStartRef = useRef(0)
  const resumeRef = useRef<(hiddenMs: number) => void>(() => {})

  questionsRef.current = questions
  currentIndexRef.current = currentIndex

  /* ---- hydrate local state from server snapshot ---- */
  useEffect(() => {
    const data = stateQuery.data
    if (!data || initializedRef.current) return
    if (data.submitted || data.status !== 'IN_PROGRESS') {
      submittedRef.current = true
      navigate(`/app/results/${attemptId}`, { replace: true })
      return
    }
    initializedRef.current = true
    const sorted = [...data.questions].sort((a, b) => a.order - b.order)
    setAttempt(data)
    setQuestions(sorted)
    baselineRef.current = { remaining: data.remainingSeconds, at: performance.now() }
    setRemaining(data.remainingSeconds)
    currentIdRef.current = sorted[0]?.questionId || ''
    tickRef.current = Date.now()
  }, [stateQuery.data, attemptId, navigate])

  /* ---- helpers ---- */
  const patchQuestion = useCallback((questionId: string, patch: Partial<AttemptQuestion>) => {
    setQuestions((list) => list.map((q) => (q.questionId === questionId ? { ...q, ...patch } : q)))
  }, [])

  const applyServerResponse = useCallback((res: AnswerSaveResponse) => {
    if (res.expired || res.attemptStatus !== 'IN_PROGRESS') {
      baselineRef.current = { remaining: 0, at: performance.now() }
      return
    }
    baselineRef.current = { remaining: res.remainingSeconds, at: performance.now() }
    patchQuestion(res.questionId, { status: res.status, markedForReview: res.markedForReview, timeSpentMs: res.timeSpentMs, visitCount: res.visitCount })
  }, [patchQuestion])

  const flushTime = useCallback(async (questionId: string, deltaMs: number) => {
    if (!questionId || deltaMs <= 0) return
    try {
      const { data } = await api.post<AnswerSaveResponse>(`/attempts/${attemptId}/heartbeat`, { questionId, timeDeltaMs: Math.min(15000, Math.round(deltaMs)) })
      if (data.expired || data.attemptStatus !== 'IN_PROGRESS') {
        baselineRef.current = { remaining: 0, at: performance.now() }
        setRemaining(0)
        return
      }
      baselineRef.current = { remaining: data.remainingSeconds, at: performance.now() }
      patchQuestion(data.questionId, { timeSpentMs: data.timeSpentMs, visitCount: data.visitCount })
    } catch {
      // Heartbeat failures are retried on the next interval; the server deadline remains authoritative.
    }
  }, [attemptId, patchQuestion])

  /* ---- answer saving ---- */
  const saveAnswer = useCallback(
    async (questionId: string, payload: { selectedOptionKey?: string | null; markedForReview?: boolean; clearResponse?: boolean; visit?: boolean }) => {
      setSaving((n) => n + 1)
      setSyncError('')
      try {
        const { data } = await api.put<AnswerSaveResponse>(`/attempts/${attemptId}/answers/${questionId}`, {
          selectedOptionKey: payload.selectedOptionKey ?? undefined,
          markedForReview: payload.markedForReview,
          clearResponse: payload.clearResponse ?? false,
          visit: payload.visit ?? false,
          timeDeltaMs: 0,
        })
        applyServerResponse(data)
        setLastSavedAt(new Date())
        if (data.expired || data.attemptStatus !== 'IN_PROGRESS') {
          submittedRef.current = true
          navigate(`/app/results/${attemptId}`, { replace: true })
        }
        return data
      } catch (err) {
        const info = getApiError(err)
        if (info.code === 'ATTEMPT_SUBMITTED') {
          submittedRef.current = true
          navigate(`/app/results/${attemptId}`, { replace: true })
        } else {
          setSyncError(info.message)
        }
        return null
      } finally {
        setSaving((n) => Math.max(0, n - 1))
      }
    },
    [attemptId, applyServerResponse, navigate],
  )

  /* ---- visit first question once ---- */
  useEffect(() => {
    if (!initializedRef.current || !questions.length) return
    const first = questions[0]
    if (first.status === 'NOT_VISITED') {
      patchQuestion(first.questionId, { status: 'NOT_ANSWERED', visitCount: first.visitCount + 1 })
      void saveAnswer(first.questionId, { visit: true, markedForReview: first.markedForReview, selectedOptionKey: first.selectedOptionKey ?? null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions.length > 0])

  /* ---- countdown ---- */
  const submitRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (!attempt) return
    const timer = window.setInterval(() => {
      if (pausedRef.current) return
      const left = Math.max(0, baselineRef.current.remaining - (performance.now() - baselineRef.current.at) / 1000)
      setRemaining(left)
      if (left <= 0 && !submittedRef.current && !autoSubmitRef.current) {
        autoSubmitRef.current = true
        submitRef.current()
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [attempt])

  /* ---- pause timer while the exam tab is hidden, then resume ---- */
  useEffect(() => {
    if (!attempt) return
    resumeRef.current = (hiddenMs: number) => {
      void api.post<{ remainingSeconds: number; attemptStatus: string; expired: boolean }>(`/attempts/${attemptId}/resume`, {
        hiddenMs: Math.round(hiddenMs),
      }).then(({ data }) => {
        if (submittedRef.current) return
        if (data.expired || data.attemptStatus !== 'IN_PROGRESS') {
          baselineRef.current = { remaining: 0, at: performance.now() }
          setRemaining(0)
          submittedRef.current = true
          navigate(`/app/results/${attemptId}`, { replace: true })
          return
        }
        baselineRef.current = { remaining: data.remainingSeconds, at: performance.now() }
        setRemaining(data.remainingSeconds)
      }).catch(() => {
        // Keep the locally shifted countdown if the resume call fails.
      })
    }
  }, [attempt, attemptId, navigate])

  /* ---- heartbeat: count visible time only ---- */
  useEffect(() => {
    if (!attempt) return
    const id = window.setInterval(() => {
      if (submittedRef.current || document.visibilityState !== 'visible') {
        tickRef.current = Date.now()
        return
      }
      const now = Date.now()
      const delta = now - tickRef.current
      tickRef.current = now
      const qid = currentIdRef.current
      if (qid && delta > 500) void flushTime(qid, delta)
    }, 10000)
    const onVisibility = () => {
      const now = Date.now()
      if (document.visibilityState === 'visible') {
        const hiddenMs = hiddenStartRef.current ? now - hiddenStartRef.current : 0
        hiddenStartRef.current = 0
        pausedRef.current = false
        if (hiddenMs > 0) baselineRef.current.at += hiddenMs
        tickRef.current = now
        if (hiddenMs > 0 && !submittedRef.current) resumeRef.current(hiddenMs)
        return
      }
      pausedRef.current = true
      hiddenStartRef.current = now
      if (currentIdRef.current) {
        const delta = now - tickRef.current
        tickRef.current = now
        if (delta > 500) void flushTime(currentIdRef.current, delta)
      }
    }
    if (document.visibilityState !== 'visible') {
      pausedRef.current = true
      hiddenStartRef.current = Date.now()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [attempt, flushTime])

  /* ---- warn before leaving a live test ---- */
  useEffect(() => {
    if (!attempt || submittedRef.current) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [attempt])

  /* ---- submit ---- */
  const submitMutation = useMutation({
    mutationFn: async () => (await api.post<{ attemptId: string; status: string }>(`/attempts/${attemptId}/submit`)).data,
    onSuccess: () => {
      submittedRef.current = true
      setFinishing(true)
      setConfirmOpen(false)
      void Promise.all([
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
        qc.invalidateQueries({ queryKey: ['results'] }),
        qc.invalidateQueries({ queryKey: ['my-courses'] }),
        qc.invalidateQueries({ queryKey: ['course-learn'] }),
        qc.invalidateQueries({ queryKey: ['leaderboard'] }),
        qc.invalidateQueries({ queryKey: ['notifications'] }),
      ])
      navigate(`/app/results/${attemptId}`, { replace: true })
    },
    onError: (err) => {
      const info = getApiError(err)
      if (info.code === 'ATTEMPT_SUBMITTED') {
        submittedRef.current = true
        navigate(`/app/results/${attemptId}`, { replace: true })
        return
      }
      autoSubmitRef.current = false
      setSubmitError(info.message)
    },
  })

  const handleSubmit = useCallback(() => {
    if (submittedRef.current || submitMutation.isPending) return
    setSubmitError('')
    submitMutation.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitMutation.isPending])

  submitRef.current = handleSubmit

  /* ---- navigation ---- */
  const goTo = useCallback((index: number) => {
    const list = questionsRef.current
    if (index < 0 || index >= list.length) return
    if (currentIndexRef.current === index) {
      setPaletteOpen(false)
      return
    }
    const now = Date.now()
    if (currentIdRef.current) {
      const delta = now - tickRef.current
      if (delta > 500) void flushTime(currentIdRef.current, delta)
    }
    tickRef.current = now
    const next = list[index]
    currentIdRef.current = next.questionId
    setCurrentIndex(index)
    setPaletteOpen(false)
    if (next.status === 'NOT_VISITED') {
      patchQuestion(next.questionId, { status: 'NOT_ANSWERED', visitCount: next.visitCount + 1 })
      void saveAnswer(next.questionId, { visit: true, markedForReview: next.markedForReview, selectedOptionKey: next.selectedOptionKey ?? null })
    }
  }, [flushTime, patchQuestion, saveAnswer])

  /* ---- actions on current question ---- */
  const current = questions[currentIndex]
  const hasData = !!attempt && questions.length > 0

  const chooseOption = (key: string) => {
    if (!current || finishing) return
    const marked = current.markedForReview
    const selected = current.selectedOptionKey === key ? key : key
    patchQuestion(current.questionId, { selectedOptionKey: selected, status: computeStatus(selected, marked, current.visitCount) })
    void saveAnswer(current.questionId, { selectedOptionKey: selected, markedForReview: marked })
  }

  const toggleMark = () => {
    if (!current) return
    const nextMarked = !current.markedForReview
    patchQuestion(current.questionId, { markedForReview: nextMarked, status: computeStatus(current.selectedOptionKey, nextMarked, current.visitCount) })
    void saveAnswer(current.questionId, { markedForReview: nextMarked, selectedOptionKey: current.selectedOptionKey ?? null })
  }

  const clearResponse = () => {
    if (!current) return
    patchQuestion(current.questionId, { selectedOptionKey: undefined, status: computeStatus(undefined, current.markedForReview, current.visitCount) })
    void saveAnswer(current.questionId, { clearResponse: true, markedForReview: current.markedForReview })
  }

  const saveAndNext = async () => {
    if (!current) return
    setSyncError('')
    if (currentIndex === questions.length - 1) {
      // Persist the current selection before showing the final submit dialog.
      const res = await saveAnswer(current.questionId, { selectedOptionKey: current.selectedOptionKey ?? null, markedForReview: current.markedForReview })
      if (res) setConfirmOpen(true)
      return
    }
    const res = await saveAnswer(current.questionId, { selectedOptionKey: current.selectedOptionKey ?? null, markedForReview: current.markedForReview })
    if (res) goTo(currentIndex + 1)
  }

  const counts = useMemo(() => countStatuses(questions), [questions])
  const answeredTotal = counts.answered + counts.answeredMarked
  const sections = useMemo(() => buildSections(questions), [questions])
  const currentSectionName = current?.subjectName || 'General Studies'
  const currentSectionGroup = sections.find((s) => s.name === currentSectionName)
  const currentSectionNumber = Math.max(1, sections.findIndex((s) => s.name === currentSectionName) + 1)

  if (stateQuery.isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted">
        <Loader2 className="animate-spin text-primary" size={30} />
        <p className="text-sm font-semibold">Preparing your test paper…</p>
      </div>
    )
  }

  if (stateQuery.isError || !attempt) {
    const info = getApiError(stateQuery.error)
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-5 text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger"><ShieldAlert size={26} /></span>
        <h1 className="font-display text-3xl font-semibold">Test could not be opened</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{info.message}</p>
        <Button className="mt-6" onClick={() => navigate('/app/courses')}><ArrowLeft size={15} /> Back to my courses</Button>
      </div>
    )
  }

  if (finishing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted">
        <Loader2 className="animate-spin text-primary" size={30} />
        <p className="font-display text-xl font-semibold text-ink">Scoring your answers…</p>
        <p className="text-sm">Your result will open in a moment.</p>
      </div>
    )
  }

  if (!hasData || !current) return null

  const lowTime = remaining <= 300
  const criticalTime = remaining <= 60
  const unanswered = counts.notVisited + counts.notAnswered + counts.marked

  const palettePanel = (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">Question palette</h2>
        <Badge tone="neutral">{counts.total} questions</Badge>
      </div>
      <div className="mb-4 space-y-2 border-b border-line pb-4">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">Sections</p>
        {sections.map((section) => {
          const pct = section.questions.length ? Math.round((section.answered / section.questions.length) * 100) : 0
          const active = section.name === currentSectionName
          return (
            <button
              key={section.name}
              type="button"
              onClick={() => goTo(section.startIndex)}
              className={cn('w-full rounded-xl border px-3 py-2 text-left transition-colors', active ? 'border-primary bg-primary-soft/60' : 'border-line bg-surface hover:border-line-strong')}
            >
              <span className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="truncate">{section.name}</span>
                <span className="shrink-0 text-muted">{section.answered}/{section.questions.length}</span>
              </span>
              <ProgressBar value={pct} tone={pct === 100 ? 'success' : 'primary'} className="mt-1.5 h-1.5" />
            </button>
          )
        })}
      </div>
      {currentSectionGroup && (
        <div className="mb-3">
          <p className="mb-2 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-primary">{currentSectionGroup.name} questions</p>
          <div className="grid grid-cols-5 gap-2">
            {currentSectionGroup.questions.map(({ q, index: idx }) => (
              <button
                key={q.questionId}
                onClick={() => goTo(idx)}
                className={cn('relative flex h-9 w-full items-center justify-center rounded-xl border text-xs font-extrabold transition-transform hover:scale-105', paletteClass(q.status, idx === currentIndex))}
                aria-label={`Question ${idx + 1}, ${q.status.replace(/_/g, ' ').toLowerCase()}`}
                aria-current={idx === currentIndex ? 'true' : undefined}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>
      )}
      <details className="mb-4">
        <summary className="cursor-pointer text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">All questions ({questions.length})</summary>
        <div className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-6">
          {questions.map((q, idx) => (
            <button
              key={q.questionId}
              onClick={() => goTo(idx)}
              className={cn('relative flex h-8 w-full items-center justify-center rounded-lg border text-[0.7rem] font-extrabold transition-transform hover:scale-105', paletteClass(q.status, idx === currentIndex))}
              aria-label={`Question ${idx + 1}, ${q.status.replace(/_/g, ' ').toLowerCase()}`}
              aria-current={idx === currentIndex ? 'true' : undefined}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </details>
      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-4 text-[0.72rem] font-semibold text-muted">
        <span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-md border border-success bg-success text-[0.6rem] font-extrabold text-white">{counts.answered}</span> Answered</span>
        <span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-md border border-primary bg-primary text-[0.6rem] font-extrabold text-on-primary">{counts.answeredMarked}</span> Answered &amp; marked</span>
        <span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-md border border-warning bg-warning-soft text-[0.55rem] font-extrabold text-warning">{counts.marked}</span> Marked for review</span>
        <span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-md border border-danger bg-danger-soft text-[0.6rem] font-extrabold text-danger">{counts.notAnswered}</span> Not answered</span>
        <span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-md border border-line bg-surface text-[0.55rem] font-extrabold text-muted">{counts.notVisited}</span> Not visited</span>
        <span className="flex items-center gap-2"><span className="h-5 w-5 rounded-md border-2 border-ink" /> Current</span>
      </div>
      <Button className="mt-5 w-full" variant="secondary" onClick={() => setConfirmOpen(true)}>
        <Send size={15} /> Submit test
      </Button>
    </div>
  )

  return (
    <div className="min-h-screen bg-bg-soft">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.2rem] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button className="btn btn-ghost btn-icon shrink-0 lg:hidden" onClick={() => setPaletteOpen(true)} aria-label="Open question palette">
              <Grid3X3 size={19} />
            </button>
            <div className="min-w-0">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-primary">{attempt.courseName}</p>
              <h1 className="truncate font-display text-lg font-semibold leading-tight sm:text-xl">{attempt.testTitle}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 text-[0.7rem] font-semibold text-muted md:flex">
              {syncError ? (
                <span className="inline-flex items-center gap-1.5 text-danger"><CloudOff size={14} /> Not saved</span>
              ) : saving > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-warning"><Loader2 size={14} className="animate-spin" /> Saving…</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-success"><CloudCheck size={15} /> {lastSavedAt ? `Saved ${lastSavedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Autosave on'}</span>
              )}
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setExamLang((v) => (v === 'en' ? 'te' : 'en'))} aria-label="Switch question language">
              {examLang === 'en' ? 'తెలుగు' : 'English'}
            </button>
            <LanguageToggle />
            <ThemeToggle />
            <div className={cn('flex items-center gap-2 rounded-xl border px-3 py-2', criticalTime ? 'animate-pulse border-danger bg-danger-soft' : lowTime ? 'border-warning bg-warning-soft' : 'border-line bg-surface')} role="timer" aria-label={`Time remaining ${formatClock(remaining)}`}>
              <Clock3 size={17} className={cn(criticalTime ? 'text-danger' : lowTime ? 'text-warning' : 'text-primary')} />
              <div className="leading-none">
                <p className="text-[0.55rem] font-bold uppercase tracking-[0.1em] text-muted">Time left</p>
                <p className={cn('mt-0.5 font-mono text-lg font-extrabold tabular-nums sm:text-xl', criticalTime ? 'text-danger' : lowTime ? 'text-warning' : 'text-ink')}>{formatClock(remaining)}</p>
              </div>
            </div>
            <Button size="sm" className="hidden sm:inline-flex" onClick={() => setConfirmOpen(true)}><Send size={14} /> Submit</Button>
          </div>
        </div>
      </header>

      {(syncError || submitError || lowTime) && (
        <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6">
          {syncError && (
            <Alert tone="danger" title="Answer not saved" className="mb-2">
              {syncError} Your selection is kept on this screen — press “Save &amp; next” to try again, or check your connection.
            </Alert>
          )}
          {submitError && (
            <Alert tone="danger" title="Submission did not go through" className="mb-2">
              {submitError}{' '}
              <button className="font-bold underline" onClick={handleSubmit}>Retry submit</button>
            </Alert>
          )}
          {lowTime && !criticalTime && (
            <Alert tone="warning" className="mb-2">Only {formatClock(remaining)} left. Review your marked questions and submit before the timer ends — the test auto-submits at zero.</Alert>
          )}
          {criticalTime && (
            <Alert tone="danger" className="mb-2">Less than a minute left. The test will be submitted automatically when the timer reaches zero.</Alert>
          )}
        </div>
      )}

      <div className="mx-auto grid max-w-[1440px] gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* Main question area */}
        <main className="min-w-0">

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-8 items-center rounded-lg bg-ink px-3 text-xs font-extrabold text-bg">Question {current.order} of {counts.total}</span>
                <Badge tone="primary">{current.subjectName}</Badge>
                {current.topicName && <Badge tone="neutral">{current.topicName}</Badge>}
                <Badge tone="neutral">{examLang === 'en' ? 'English' : 'తెలుగు'}</Badge>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="rounded-md bg-success-soft px-2 py-1 text-success">+{num(current.marks)}</span>
                <span className="rounded-md bg-danger-soft px-2 py-1 text-danger">−{num(current.negativeMarks)}</span>
                {current.markedForReview && <Badge tone="warning"><Flag size={11} /> Marked</Badge>}
              </div>
            </div>

            <div className="px-4 py-6 sm:px-8 sm:py-8">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.questionId}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduceMotion ? 0 : -5 }}
                  transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                >
                  <div className={cn(/[\u0C00-\u0C7F]/.test(current.questionText) && 'font-telugu')}>
                    <p className={cn('text-pretty text-[1.12rem] font-semibold leading-relaxed sm:text-xl', examLang === 'te' && /[\u0C00-\u0C7F]/.test(current.translatedQuestionText || current.questionText) && 'font-telugu')}>
                      {examLang === 'te' ? (current.translatedQuestionText || current.questionText) : current.questionText}
                    </p>
                    {current.questionImageUrl && (
                      <button
                        type="button"
                        onClick={() => setZoomImage(resolveAssetUrl(current.questionImageUrl))}
                        className="mt-4 block max-w-full cursor-zoom-in rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        aria-label="Open question image larger"
                        title="Click to enlarge"
                      >
                        <img
                          src={resolveAssetUrl(current.questionImageUrl)}
                          alt="Question figure"
                          loading="lazy"
                          onError={(e) => { e.currentTarget.style.display = 'none' }}
                          className="max-h-80 w-auto max-w-full rounded-xl border border-line object-contain"
                        />
                      </button>
                    )}
                  </div>

                  <div className="mt-6 grid gap-3" role="radiogroup" aria-label="Answer options">
                    {current.options.map((opt) => {
                      const selected = current.selectedOptionKey === opt.key
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => chooseOption(opt.key)}
                          className={cn(
                            'flex w-full items-start gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left text-[0.92rem] transition-all sm:text-base',
                            selected ? 'border-primary bg-primary-soft/70 shadow-sm' : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50',
                          )}
                        >
                          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-colors', selected ? 'border-primary bg-primary text-on-primary' : 'border-line-strong bg-surface text-muted')}>
                            {selected ? <Check size={15} /> : opt.key}
                          </span>
                          <span className="min-w-0 flex-1 pt-0.5 leading-relaxed">
                            <span className={cn('block', examLang === 'te' && 'font-telugu')}>{examLang === 'te' ? (current.translatedOptions?.find((translated) => translated.key === opt.key)?.text || opt.text) : opt.text}</span>
                          </span>
                          <span className="pt-0.5 text-[0.65rem] font-extrabold uppercase tracking-wider text-muted">{opt.key}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>Marks for this question: <strong className="text-ink">+{num(current.marks)}</strong> if correct, <strong className="text-ink">−{num(current.negativeMarks)}</strong> if incorrect. Unanswered questions carry no penalty.</span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer actions */}
            <div className="flex flex-col gap-3 border-t border-line bg-surface-2/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" onClick={clearResponse} disabled={!current.selectedOptionKey || finishing}><Eraser size={14} /> Clear response</Button>
                <Button variant={current.markedForReview ? 'primary' : 'secondary'} size="sm" onClick={toggleMark} disabled={finishing}>
                  <Flag size={14} /> {current.markedForReview ? 'Unmark review' : 'Mark for review'}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0 || finishing}><ChevronLeft size={15} /> Previous</Button>
                <Button size="sm" onClick={saveAndNext} loading={saving > 0 && !finishing} disabled={finishing}>
                  {currentIndex === questions.length - 1 ? <>Save &amp; review <Send size={14} /></> : <>Save &amp; next <ArrowRight size={15} /></>}
                </Button>
              </div>
            </div>
          </section>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-dashed border-line-strong px-4 py-3 text-xs leading-relaxed text-muted">
            <Bookmark size={15} className="mt-0.5 shrink-0 text-primary" />
            <p>Your answers and time on each question are saved automatically to the server. If you refresh or lose connection, reopen this test from your dashboard to resume exactly here. Do not use the AI tutor during a live test — it is locked until you submit.</p>
          </div>
        </main>

        {/* Palette sidebar */}
        <aside className="hidden lg:block">
          <div className="card sticky top-[5.4rem] p-5">{palettePanel}</div>
        </aside>
      </div>

      {/* Mobile palette */}
      <Modal open={paletteOpen} onOpenChange={setPaletteOpen} title={attempt.testTitle} description="Tap a question number to jump to it." size="md">
        {palettePanel}
      </Modal>

      {/* Report a question issue */}
      {current && (
        <IssueReportModal
          open={reportOpen}
          onOpenChange={setReportOpen}
          attemptId={attemptId}
          questionId={current.questionId}
          questionRef={current.sourceRef || current.questionId}
          mockTestNumber={mockTestNumberFromTitle(attempt.testTitle)}
          mockTestTitle={attempt.testTitle}
        />
      )}

      {/* Question image zoom */}
      <Modal
        open={!!zoomImage}
        onOpenChange={(v) => !v && setZoomImage('')}
        title="Question image"
        size="xl"
        footer={<Button variant="secondary" onClick={() => setZoomImage('')}>Close</Button>}
      >
        {zoomImage && (
          <div className="flex justify-center rounded-xl border border-line bg-surface-2/40 p-3">
            <img src={zoomImage} alt="Question figure" className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain" />
          </div>
        )}
      </Modal>

      {/* Submit confirmation */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(v) => !submitMutation.isPending && setConfirmOpen(v)}
        title="Submit your test?"
        description="Once submitted, your answers are scored and cannot be changed. Make sure you have reviewed your marked questions."
        confirmLabel={submitMutation.isPending ? 'Submitting…' : 'Submit test'}
        tone="primary"
        loading={submitMutation.isPending}
        onConfirm={handleSubmit}
      >
        <div className="grid grid-cols-2 gap-2.5 text-sm">
          <div className="rounded-xl bg-success-soft/70 px-3 py-2.5"><p className="text-lg font-extrabold text-success">{answeredTotal}</p><p className="text-xs font-semibold text-ink-soft">Answered</p></div>
          <div className="rounded-xl bg-warning-soft/70 px-3 py-2.5"><p className="text-lg font-extrabold text-warning">{counts.marked + counts.answeredMarked}</p><p className="text-xs font-semibold text-ink-soft">Marked for review</p></div>
          <div className="rounded-xl bg-surface-2 px-3 py-2.5"><p className="text-lg font-extrabold">{unanswered}</p><p className="text-xs font-semibold text-ink-soft">Unanswered</p></div>
          <div className="rounded-xl bg-surface-2 px-3 py-2.5"><p className="text-lg font-extrabold">{formatClock(remaining)}</p><p className="text-xs font-semibold text-ink-soft">Time left</p></div>
        </div>
        {unanswered > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2.5 text-xs font-semibold leading-relaxed text-warning">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" /> You still have {unanswered} unanswered question{unanswered === 1 ? '' : 's'}. Unanswered questions carry no negative marks.
          </p>
        )}
      </ConfirmDialog>
    </div>
  )
}
