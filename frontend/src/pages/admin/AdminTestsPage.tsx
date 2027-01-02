import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, CheckSquare, FileUp, ListChecks, Pencil, Plus, Search, Square, X } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, AdminQuestion, TestCard } from '../../lib/types'
import { cn, formatDateTime, num, toIso, toLocalInput } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, Switch, Textarea } from '../../components/ui'

interface TestSeries {
  id: string
  courseId: string
  title: string
  description?: string
  published: boolean
  sortOrder: number
}

interface TestDraft {
  courseId: string
  testSeriesId: string
  title: string
  description: string
  durationMinutes: string
  questionCount: string
  marksPerCorrect: string
  negativeMarks: string
  randomizeQuestions: boolean
  randomizeOptions: boolean
  maxAttempts: string
  availableFrom: string
  availableUntil: string
  published: boolean
  sectionTargets: Record<string, string>
}

const emptyTest: TestDraft = {
  courseId: '', testSeriesId: '', title: '', description: '', durationMinutes: '25', questionCount: '10', marksPerCorrect: '1',
  negativeMarks: '0.33', randomizeQuestions: false, randomizeOptions: false, maxAttempts: '0', availableFrom: '', availableUntil: '', published: false,
  sectionTargets: {},
}

function testToDraft(t: TestCard): TestDraft {
  const targets: Record<string, string> = {}
  for (const [key, value] of Object.entries(t.sectionTargets || {})) targets[key] = String(value)
  return {
    courseId: t.courseId, testSeriesId: t.testSeriesId || '', title: t.title, description: t.description || '',
    durationMinutes: String(t.durationMinutes), questionCount: String(t.configuredQuestionCount ?? t.questionCount), marksPerCorrect: String(t.marksPerCorrect),
    negativeMarks: String(t.negativeMarks), randomizeQuestions: t.randomizeQuestions, randomizeOptions: t.randomizeOptions,
    maxAttempts: String(t.maxAttempts), availableFrom: toLocalInput(t.availableFrom), availableUntil: toLocalInput(t.availableUntil), published: t.published,
    sectionTargets: targets,
  }
}

function StatusPill({ published }: { published: boolean }) {
  return <Badge tone={published ? 'success' : 'neutral'}>{published ? 'Published' : 'Draft'}</Badge>
}

interface TestSubject { id: string; courseId: string; name: string; sortOrder: number }
function mockTestPayload(t: TestCard, overrides: { questionCount?: number } = {}) {
  return {
    courseId: t.courseId, testSeriesId: t.testSeriesId || undefined, title: t.title, description: t.description || undefined,
    durationMinutes: t.durationMinutes, questionCount: overrides.questionCount ?? t.configuredQuestionCount ?? t.questionCount,
    marksPerCorrect: t.marksPerCorrect, negativeMarks: t.negativeMarks, randomizeQuestions: t.randomizeQuestions,
    randomizeOptions: t.randomizeOptions, maxAttempts: t.maxAttempts, availableFrom: t.availableFrom, availableUntil: t.availableUntil,
    published: t.published,
  }
}

export default function AdminTestsPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { can } = useAuth()
  const canTest = can('TEST_MANAGE')
  const canView = canTest || can('QUESTION_MANAGE')

  const [courseId, setCourseId] = useState('')
  const [seriesOpen, setSeriesOpen] = useState(false)
  const [editingSeries, setEditingSeries] = useState<TestSeries | null>(null)
  const [seriesDraft, setSeriesDraft] = useState({ title: '', description: '', published: true, sortOrder: '0' })
  const [seriesError, setSeriesError] = useState('')
  const [archiveSeries, setArchiveSeries] = useState<TestSeries | null>(null)

  const [testOpen, setTestOpen] = useState(false)
  const [editingTest, setEditingTest] = useState<TestCard | null>(null)
  const [testDraft, setTestDraft] = useState<TestDraft>(emptyTest)
  const [testError, setTestError] = useState('')
  const [archiveTest, setArchiveTest] = useState<TestCard | null>(null)
  const [assignTest, setAssignTest] = useState<TestCard | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [questionSearch, setQuestionSearch] = useState('')

  const coursesQuery = useQuery({ queryKey: ['admin-courses'], queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data })
  useEffect(() => {
    if (!courseId && coursesQuery.data?.length) setCourseId(coursesQuery.data[0].id)
  }, [coursesQuery.data, courseId])

  const seriesQuery = useQuery({
    queryKey: ['admin-test-series', courseId],
    queryFn: async () => (await api.get<TestSeries[]>('/admin/test-series', { params: { courseId } })).data,
    enabled: !!courseId && canView,
  })
  const testsQuery = useQuery({
    queryKey: ['admin-mock-tests', courseId],
    queryFn: async () => (await api.get<TestCard[]>('/admin/mock-tests', { params: { courseId } })).data,
    enabled: !!courseId && canView,
  })
  const testSubjectsQuery = useQuery({
    queryKey: ['admin-subjects', testDraft.courseId],
    queryFn: async () => (await api.get<TestSubject[]>('/admin/subjects', { params: { courseId: testDraft.courseId } })).data,
    enabled: testOpen && !!testDraft.courseId,
  })

  /* ----- series mutations ----- */
  const saveSeries = useMutation({
    mutationFn: async () => {
      const payload = { courseId, title: seriesDraft.title.trim(), description: seriesDraft.description.trim() || undefined, published: seriesDraft.published, sortOrder: Number(seriesDraft.sortOrder || 0) }
      if (editingSeries) return (await api.put(`/admin/test-series/${editingSeries.id}`, payload)).data
      return (await api.post('/admin/test-series', payload)).data
    },
    onSuccess: () => {
      toast.success(editingSeries ? 'Test series updated' : 'Test series created')
      setSeriesOpen(false)
      setSeriesError('')
      qc.invalidateQueries({ queryKey: ['admin-test-series', courseId] })
    },
    onError: (err) => setSeriesError(getApiError(err).message),
  })
  const deleteSeries = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/test-series/${id}`),
    onSuccess: () => {
      toast.success('Test series archived')
      setArchiveSeries(null)
      qc.invalidateQueries({ queryKey: ['admin-test-series', courseId] })
      qc.invalidateQueries({ queryKey: ['admin-mock-tests', courseId] })
    },
    onError: (err) => toast.error('Could not archive test series', getApiError(err).message),
  })

  /* ----- test mutations ----- */
  const saveTest = useMutation({
    mutationFn: async () => {
      const payload = {
        courseId: testDraft.courseId, testSeriesId: testDraft.testSeriesId || undefined, title: testDraft.title.trim(),
        description: testDraft.description.trim() || undefined, durationMinutes: Number(testDraft.durationMinutes),
        questionCount: Number(testDraft.questionCount || 0), marksPerCorrect: Number(testDraft.marksPerCorrect),
        negativeMarks: Number(testDraft.negativeMarks || 0), randomizeQuestions: testDraft.randomizeQuestions,
        randomizeOptions: testDraft.randomizeOptions, maxAttempts: Number(testDraft.maxAttempts || 0),
        availableFrom: toIso(testDraft.availableFrom), availableUntil: toIso(testDraft.availableUntil), published: testDraft.published,
        sectionTargets: Object.fromEntries(Object.entries(testDraft.sectionTargets).map(([k, v]) => [k, Number(v || 0)]).filter(([, v]) => Number(v) > 0)),
      }
      if (editingTest) return (await api.put(`/admin/mock-tests/${editingTest.id}`, payload)).data
      return (await api.post('/admin/mock-tests', payload)).data
    },
    onSuccess: () => {
      toast.success(editingTest ? 'Mock test updated' : 'Mock test created', 'Assign questions before publishing so students see a complete paper.')
      setTestOpen(false)
      setTestError('')
      qc.invalidateQueries({ queryKey: ['admin-mock-tests', courseId] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => setTestError(getApiError(err).message),
  })
  const quickPublish = useMutation({
    mutationFn: async (t: TestCard) => (await api.put(`/admin/mock-tests/${t.id}`, {
      ...mockTestPayload(t), published: !t.published,
    })).data,
    onSuccess: () => {
      toast.success('Test visibility updated')
      qc.invalidateQueries({ queryKey: ['admin-mock-tests', courseId] })
    },
    onError: (err) => toast.error('Could not update test', getApiError(err).message),
  })
  const deleteTest = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/mock-tests/${id}`),
    onSuccess: () => {
      toast.success('Mock test archived')
      setArchiveTest(null)
      qc.invalidateQueries({ queryKey: ['admin-mock-tests', courseId] })
    },
    onError: (err) => toast.error('Could not archive test', getApiError(err).message),
  })

  /* ----- assignment ----- */
  const assignedQuery = useQuery({
    queryKey: ['assigned-questions', assignTest?.id],
    queryFn: async () => (await api.get<{ questionIds: string[] }>(`/admin/mock-tests/${assignTest!.id}/questions`)).data,
    enabled: !!assignTest,
  })
  const bankQuery = useQuery({
    queryKey: ['admin-questions-pick', assignTest?.courseId],
    queryFn: async () => (await api.get<AdminQuestion[]>('/admin/questions', { params: assignTest?.courseId ? { courseId: assignTest.courseId } : {} })).data,
    enabled: !!assignTest,
  })
  const assignSubjectsQuery = useQuery({
    queryKey: ['admin-subjects', assignTest?.courseId],
    queryFn: async () => (await api.get<TestSubject[]>('/admin/subjects', { params: { courseId: assignTest!.courseId } })).data,
    enabled: !!assignTest,
  })
  useEffect(() => {
    if (assignTest && assignedQuery.data) setSelectedIds(new Set(assignedQuery.data.questionIds))
  }, [assignTest, assignedQuery.data])

  const assignSummary = useMemo(() => {
    if (!assignTest) return []
    const targets = assignTest.sectionTargets || {}
    const targetIds = Object.keys(targets).filter((key) => Number(targets[key] || 0) > 0)
    const hasTargets = targetIds.length > 0
    const bank = bankQuery.data || []
    const questionsById = new Map(bank.map((q) => [q.id, q]))
    const counts = new Map<string, number>()
    const names = new Map<string, string>()
    for (const id of selectedIds) {
      const q = questionsById.get(id)
      if (!q) continue
      counts.set(q.subjectId, (counts.get(q.subjectId) || 0) + 1)
      names.set(q.subjectId, q.subjectName)
    }
    for (const s of assignSubjectsQuery.data || []) names.set(s.id, s.name)
    const ordered: string[] = []
    for (const s of assignSubjectsQuery.data || []) {
      if ((counts.get(s.id) || 0) > 0 || Number(targets[s.id] || 0) > 0) ordered.push(s.id)
    }
    for (const id of counts.keys()) if (!ordered.includes(id)) ordered.push(id)
    for (const id of targetIds) if (!ordered.includes(id)) ordered.push(id)
    return ordered.map((id) => {
      const uploaded = counts.get(id) || 0
      const required = hasTargets ? Number(targets[id] || 0) : null
      const status = !hasTargets ? 'COUNTED' : uploaded === required ? 'COMPLETE' : uploaded < (required || 0) ? 'INSUFFICIENT' : 'EXCESS'
      return { id, name: names.get(id) || 'Subject', uploaded, required, status }
    })
  }, [assignTest, bankQuery.data, assignSubjectsQuery.data, selectedIds])

  // ... existing assignment block continues
  const assignMutation = useMutation({
    mutationFn: async () => (await api.put(`/admin/mock-tests/${assignTest!.id}/questions`, { questionIds: [...selectedIds] })).data,
    onSuccess: (data: { questionIds: string[] }) => {
      toast.success('Questions assigned', `${data.questionIds?.length ?? selectedIds.size} question(s) are now part of this test.`)
      qc.invalidateQueries({ queryKey: ['assigned-questions', assignTest?.id] })
      qc.invalidateQueries({ queryKey: ['admin-mock-tests', courseId] })
      setAssignTest(null)
    },
    onError: (err) => toast.error('Could not assign questions', getApiError(err).message),
  })

  const openNewTest = () => {
    setEditingTest(null)
    setTestDraft({ ...emptyTest, sectionTargets: {}, courseId, testSeriesId: seriesQuery.data?.[0]?.id || '' })
    setTestError('')
    setTestOpen(true)
  }
  const openEditTest = (t: TestCard) => {
    setEditingTest(t)
    setTestDraft(testToDraft(t))
    setTestError('')
    setTestOpen(true)
  }
  const submitTest = () => {
    setTestError('')
    if (!testDraft.courseId) return setTestError('Choose a course.')
    if (testDraft.title.trim().length < 3) return setTestError('Test title is required.')
    const dur = Number(testDraft.durationMinutes)
    if (!Number.isInteger(dur) || dur < 1 || dur > 360) return setTestError('Duration must be between 1 and 360 minutes.')
    if (!Number.isFinite(Number(testDraft.marksPerCorrect)) || Number(testDraft.marksPerCorrect) <= 0) return setTestError('Marks per correct answer must be greater than zero.')
    if (Number(testDraft.negativeMarks) < 0) return setTestError('Negative marks cannot be below zero.')
    if (testDraft.availableFrom && testDraft.availableUntil && new Date(testDraft.availableUntil) <= new Date(testDraft.availableFrom)) return setTestError('Available-until must be after available-from.')
    const targetTotal = Object.values(testDraft.sectionTargets).reduce((sum, v) => sum + Number(v || 0), 0)
    const configured = Number(testDraft.questionCount || 0)
    if (configured > 0 && targetTotal > configured) return setTestError(`Section targets add up to ${targetTotal}, but the question count is ${configured}.`)
    saveTest.mutate()
  }

  const courses = coursesQuery.data || []
  const currentCourse = courses.find((c) => c.id === courseId)
  const series = seriesQuery.data || []
  const tests = testsQuery.data || []

  const pickQuestions = useMemo(() => {
    const q = questionSearch.trim().toLowerCase()
    const list = bankQuery.data || []
    if (!q) return list
    return list.filter((item) => item.questionText.toLowerCase().includes(q) || item.subjectName.toLowerCase().includes(q) || (item.topicName || '').toLowerCase().includes(q))
  }, [bankQuery.data, questionSearch])

  const togglePick = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div>
      <PageHeader
        eyebrow="Assessment"
        title="Mock tests"
        description="Build timed tests, group them into series and assign approved questions. Students only see published tests in their unlocked courses."
        actions={canTest && <Button size="sm" disabled={!courseId} onClick={openNewTest}><Plus size={15} /> New mock test</Button>}
      />

      <div className="card mb-6 flex flex-wrap items-end justify-between gap-3 p-4">
        <div className="w-full sm:w-80">
          <label className="label" htmlFor="tests-course">Course</label>
          <Select id="tests-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        {currentCourse && (
          <p className="text-xs text-muted">{currentCourse.published ? 'Published' : 'Draft'} course · {series.length} series · {tests.length} tests · {currentCourse.testCount} published tests shown to students</p>
        )}
      </div>

      {!canView ? (
        <Alert tone="warning">You do not have permission to view or manage tests.</Alert>
      ) : !courseId ? (
        <EmptyState icon={<ListChecks size={26} />} title="No courses yet" description="Create a course under Exams & Courses first." />
      ) : (
        <div className="space-y-8">
          {/* Test series */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold">Test series</h2>
                <p className="text-xs text-muted">Optional groups such as “Full-length mocks” or “Sectional practice”.</p>
              </div>
              {canTest && (
                <Button variant="secondary" size="sm" onClick={() => { setEditingSeries(null); setSeriesDraft({ title: '', description: '', published: true, sortOrder: String(series.length + 1) }); setSeriesError(''); setSeriesOpen(true) }}>
                  <Plus size={14} /> Add series
                </Button>
              )}
            </div>
            {seriesQuery.isLoading ? (
              <div className="skeleton h-20 w-full" />
            ) : series.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">No series yet. Tests without a series appear under “Practice sets &amp; mock tests”.</div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {series.map((s) => (
                  <div key={s.id} className="card flex flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold leading-snug">{s.title}</h3>
                      <StatusPill published={s.published} />
                    </div>
                    {s.description && <p className="mt-1.5 text-xs leading-relaxed text-muted">{s.description}</p>}
                    <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                      <span className="text-xs text-muted">{tests.filter((t) => t.testSeriesId === s.id).length} test(s) · order {s.sortOrder}</span>
                      {canTest && (
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => { setEditingSeries(s); setSeriesDraft({ title: s.title, description: s.description || '', published: s.published, sortOrder: String(s.sortOrder) }); setSeriesError(''); setSeriesOpen(true) }}><Pencil size={12} /> Edit</Button>
                          <Button variant="ghost" size="sm" onClick={() => setArchiveSeries(s)}><Archive size={12} /></Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Tests */}
          <section>
            <div className="mb-3">
              <h2 className="font-display text-xl font-semibold">Mock tests &amp; practice sets</h2>
              <p className="text-xs text-muted">Assign at least as many questions as the configured question count. Published tests are visible to students with active access.</p>
            </div>
            {testsQuery.isLoading ? (
              <PageLoader label="Loading tests…" />
            ) : testsQuery.isError ? (
              <Alert tone="danger" title="Could not load tests">{getApiError(testsQuery.error).message}</Alert>
            ) : tests.length === 0 ? (
              <EmptyState icon={<ListChecks size={26} />} title="No tests in this course" description="Create a mock test, set the duration and marking, then assign questions from the bank." action={canTest ? <Button onClick={openNewTest}><Plus size={15} /> Create test</Button> : undefined} />
            ) : (
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr><th>Test</th><th>Series</th><th>Questions</th><th>Duration</th><th>Marking</th><th>Attempts</th><th>Status</th><th></th></tr>
                    </thead>
                    <tbody>
                      {tests.map((t) => {
                        const configured = t.configuredQuestionCount ?? t.questionCount
                        const shortfall = t.assignedQuestions < configured
                        const insufficient = t.assignedQuestions === 0
                        return (
                          <tr key={t.id}>
                            <td>
                              <p className="font-bold">{t.title}</p>
                              {t.description && <p className="mt-0.5 max-w-md text-xs leading-relaxed text-muted">{t.description}</p>}
                              {(t.availableFrom || t.availableUntil) && (
                                <p className="mt-1 text-[0.68rem] text-muted">
                                  {t.availableFrom ? `From ${formatDateTime(t.availableFrom)}` : ''} {t.availableUntil ? `until ${formatDateTime(t.availableUntil)}` : ''}
                                </p>
                              )}
                            </td>
                            <td className="text-xs">{t.seriesTitle || <span className="text-muted">—</span>}</td>
                            <td className="whitespace-nowrap text-xs">
                              <span className={cn('font-bold', insufficient ? 'text-danger' : shortfall ? 'text-warning' : 'text-success')}>{t.assignedQuestions}</span>
                              <span className="text-muted"> / {configured} assigned</span>
                              {insufficient && <p className="font-semibold text-danger">Assign questions first</p>}
                              {!insufficient && shortfall && <p className="font-semibold text-warning">Fewer than configured</p>}
                            </td>
                            <td className="whitespace-nowrap text-xs">{t.durationMinutes} min</td>
                            <td className="whitespace-nowrap text-xs">+{num(t.marksPerCorrect)} / −{num(t.negativeMarks)}</td>
                            <td className="whitespace-nowrap text-xs">{t.maxAttempts === 0 ? 'Unlimited' : t.maxAttempts}</td>
                            <td>
                              <StatusPill published={t.published} />
                              {canTest && (
                                <button className="mt-1 block text-[0.68rem] font-bold text-primary hover:underline" disabled={quickPublish.isPending} onClick={() => quickPublish.mutate(t)}>
                                  {t.published ? 'Unpublish' : 'Publish'}
                                </button>
                              )}
                            </td>
                            <td className="text-right">
                              <div className="flex flex-wrap justify-end gap-1">
                                {canTest && <Button variant="ghost" size="sm" onClick={() => openEditTest(t)}><Pencil size={13} /> Edit</Button>}
                                <Button variant="secondary" size="sm" onClick={() => { setQuestionSearch(''); setAssignTest(t) }}>Questions ({t.assignedQuestions})</Button>
                                <Button variant="secondary" size="sm" onClick={() => navigate(`/admin/questions?import=1&courseId=${encodeURIComponent(t.courseId)}&mockTestId=${encodeURIComponent(t.id)}`)}><FileUp size={13} /> Import questions</Button>
                                {canTest && <Button variant="ghost" size="sm" onClick={() => setArchiveTest(t)}><Archive size={13} /></Button>}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ----- Series modal ----- */}
      <Modal
        open={seriesOpen}
        onOpenChange={(v) => !saveSeries.isPending && setSeriesOpen(v)}
        title={editingSeries ? 'Edit test series' : 'Add a test series'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSeriesOpen(false)} disabled={saveSeries.isPending}>Cancel</Button>
            <Button loading={saveSeries.isPending} disabled={seriesDraft.title.trim().length < 2} onClick={() => saveSeries.mutate()}>{editingSeries ? 'Save series' : 'Create series'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {seriesError && <Alert tone="danger">{seriesError}</Alert>}
          <Field label="Series title" htmlFor="ts-title" required>
            <Input id="ts-title" value={seriesDraft.title} onChange={(e) => setSeriesDraft({ ...seriesDraft, title: e.target.value })} placeholder="e.g. Full-length mock tests" maxLength={160} />
          </Field>
          <Field label="Description" htmlFor="ts-desc">
            <Textarea id="ts-desc" rows={2} value={seriesDraft.description} onChange={(e) => setSeriesDraft({ ...seriesDraft, description: e.target.value })} maxLength={3000} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Sort order" htmlFor="ts-order">
              <Input id="ts-order" type="number" value={seriesDraft.sortOrder} onChange={(e) => setSeriesDraft({ ...seriesDraft, sortOrder: e.target.value })} />
            </Field>
            <div className="flex items-end pb-2">
              <Switch checked={seriesDraft.published} onCheckedChange={(v) => setSeriesDraft({ ...seriesDraft, published: v })} label="Published" />
            </div>
          </div>
        </div>
      </Modal>

      {/* ----- Test modal ----- */}
      <Modal
        open={testOpen}
        onOpenChange={(v) => !saveTest.isPending && setTestOpen(v)}
        title={editingTest ? `Edit ${editingTest.title}` : 'Create a mock test'}
        description="Set the paper structure and rules. After saving, assign questions from the question bank."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTestOpen(false)} disabled={saveTest.isPending}>Cancel</Button>
            <Button loading={saveTest.isPending} onClick={submitTest}>{editingTest ? 'Save test' : 'Create test'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {testError && <Alert tone="danger">{testError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course" htmlFor="mt-course" required>
              <Select id="mt-course" value={testDraft.courseId} onChange={(e) => setTestDraft({ ...testDraft, courseId: e.target.value })} disabled={!!editingTest}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Test series" htmlFor="mt-series" hint="Optional. Tests without a series are grouped as practice sets.">
              <Select id="mt-series" value={testDraft.testSeriesId} onChange={(e) => setTestDraft({ ...testDraft, testSeriesId: e.target.value })}>
                <option value="">No series</option>
                {series.filter((s) => s.courseId === testDraft.courseId).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Test title" htmlFor="mt-title" required>
            <Input id="mt-title" value={testDraft.title} onChange={(e) => setTestDraft({ ...testDraft, title: e.target.value })} placeholder="e.g. APPSC Group 2 Prelims — Full Mock Test 01" maxLength={180} />
          </Field>
          <Field label="Description" htmlFor="mt-desc">
            <Textarea id="mt-desc" rows={2} value={testDraft.description} onChange={(e) => setTestDraft({ ...testDraft, description: e.target.value })} maxLength={4000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Duration (min)" htmlFor="mt-dur" required>
              <Input id="mt-dur" type="number" min={1} max={360} value={testDraft.durationMinutes} onChange={(e) => setTestDraft({ ...testDraft, durationMinutes: e.target.value })} />
            </Field>
            <Field label="Question count" htmlFor="mt-count" required hint="Target size of the paper.">
              <Input id="mt-count" type="number" min={0} max={500} value={testDraft.questionCount} onChange={(e) => setTestDraft({ ...testDraft, questionCount: e.target.value })} />
            </Field>
            <Field label="Marks per correct" htmlFor="mt-marks" required>
              <Input id="mt-marks" type="number" min={0.01} step="0.01" value={testDraft.marksPerCorrect} onChange={(e) => setTestDraft({ ...testDraft, marksPerCorrect: e.target.value })} />
            </Field>
            <Field label="Negative marks" htmlFor="mt-neg" required hint="Per wrong answer; 0 means no negative marking.">
              <Input id="mt-neg" type="number" min={0} step="0.01" value={testDraft.negativeMarks} onChange={(e) => setTestDraft({ ...testDraft, negativeMarks: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Max attempts" htmlFor="mt-attempts" hint="0 means unlimited attempts.">
              <Input id="mt-attempts" type="number" min={0} max={1000} value={testDraft.maxAttempts} onChange={(e) => setTestDraft({ ...testDraft, maxAttempts: e.target.value })} />
            </Field>
            <Field label="Available from" htmlFor="mt-from" hint="Optional. Empty means immediately.">
              <Input id="mt-from" type="datetime-local" value={testDraft.availableFrom} onChange={(e) => setTestDraft({ ...testDraft, availableFrom: e.target.value })} />
            </Field>
            <Field label="Available until" htmlFor="mt-until" hint="Optional closing time.">
              <Input id="mt-until" type="datetime-local" value={testDraft.availableUntil} onChange={(e) => setTestDraft({ ...testDraft, availableUntil: e.target.value })} />
            </Field>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">Section targets (optional)</p>
                <p className="text-xs text-muted">Set how many questions each subject needs. The Add questions panel shows the remaining count for each subject.</p>
              </div>
              <span className="text-xs font-bold text-muted">
                Total {Object.values(testDraft.sectionTargets).reduce((sum, v) => sum + Number(v || 0), 0)} / {Number(testDraft.questionCount || 0)}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {(testSubjectsQuery.data || []).map((s) => (
                <label key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold">
                  <span>{s.name}</span>
                  <Input type="number" min={0} max={500} value={testDraft.sectionTargets[s.id] || ''} onChange={(e) => setTestDraft({ ...testDraft, sectionTargets: { ...testDraft.sectionTargets, [s.id]: e.target.value } })} placeholder="0" className="w-24" aria-label={`${s.name} target`} />
                </label>
              ))}
            </div>
          </div>
          <div className="grid gap-3 rounded-2xl border border-line bg-surface-2/40 p-4 sm:grid-cols-3">
            <Switch checked={testDraft.randomizeQuestions} onCheckedChange={(v) => setTestDraft({ ...testDraft, randomizeQuestions: v })} label="Shuffle questions" />
            <Switch checked={testDraft.randomizeOptions} onCheckedChange={(v) => setTestDraft({ ...testDraft, randomizeOptions: v })} label="Shuffle options" />
            <Switch checked={testDraft.published} onCheckedChange={(v) => setTestDraft({ ...testDraft, published: v })} label="Publish to students" />
          </div>
        </div>
      </Modal>

      {/* ----- Assign questions modal ----- */}
      <Modal
        open={!!assignTest}
        onOpenChange={(v) => !assignMutation.isPending && !v && setAssignTest(null)}
        title={assignTest ? `Questions for ${assignTest.title}` : 'Assign questions'}
        description={assignTest ? `Configured size: ${assignTest.configuredQuestionCount ?? assignTest.questionCount} questions. Selected: ${selectedIds.size}. Only approved questions are used in a paper; draft questions can be assigned but should be approved first.` : undefined}
        size="xl"
        footer={
          <>
            <span className="mr-auto text-xs font-semibold text-muted">{selectedIds.size} selected</span>
            <Button variant="secondary" onClick={() => setAssignTest(null)} disabled={assignMutation.isPending}>Cancel</Button>
            <Button loading={assignMutation.isPending} disabled={assignedQuery.isLoading} onClick={() => assignMutation.mutate()}><CheckSquare size={15} /> Save assignment</Button>
          </>
        }
      >
        {assignedQuery.isLoading || bankQuery.isLoading ? (
          <PageLoader label="Loading question bank…" />
        ) : assignedQuery.isError || bankQuery.isError ? (
          <Alert tone="danger" title="Could not load questions">{getApiError(assignedQuery.error || bankQuery.error).message}</Alert>
        ) : (
          <div className="space-y-3">
            {assignSummary.length > 0 && (
              <div className="rounded-2xl border border-line bg-surface-2/40 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">Questions in this test by category</p>
                    <p className="text-xs text-muted">Counts follow the current selection. Imported questions are grouped by their section or subject metadata.</p>
                  </div>
                  <Badge tone="primary">{selectedIds.size} selected</Badge>
                </div>
                <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                  <table className="table-base">
                    <thead><tr><th>Category</th><th className="text-right">Required</th><th className="text-right">Questions</th><th>Status</th></tr></thead>
                    <tbody>
                      {assignSummary.map((row) => (
                        <tr key={row.id} className={row.status === 'INSUFFICIENT' ? 'bg-warning-soft/40' : row.status === 'EXCESS' ? 'bg-danger-soft/30' : undefined}>
                          <td className="text-xs font-bold">{row.name}</td>
                          <td className="text-right text-xs">{row.required == null ? '—' : row.required}</td>
                          <td className="text-right text-xs font-bold">{row.uploaded}</td>
                          <td>
                            {row.status === 'COUNTED' ? (
                              <Badge tone="neutral">Counted</Badge>
                            ) : (
                              <Badge tone={row.status === 'COMPLETE' ? 'success' : row.status === 'INSUFFICIENT' ? 'warning' : 'danger'}>
                                {row.status === 'COMPLETE' ? 'Complete' : row.status === 'INSUFFICIENT' ? 'Insufficient' : 'Excess'}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[14rem] flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <Input value={questionSearch} onChange={(e) => setQuestionSearch(e.target.value)} placeholder="Search question text, subject or topic…" className="pl-9" aria-label="Search questions" />
              </div>
              <Button variant="secondary" size="sm" onClick={() => setSelectedIds(new Set((bankQuery.data || []).filter((q) => q.status === 'APPROVED').map((q) => q.id)))}>Select all approved</Button>
              <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}><X size={13} /> Clear</Button>
            </div>
            <p className="text-xs text-muted">Showing {pickQuestions.length} of {(bankQuery.data || []).length} question(s) for this course.</p>
            <div className="max-h-[26rem] space-y-2 overflow-y-auto pr-1">
              {pickQuestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
                  {(bankQuery.data || []).length === 0 ? 'No questions exist for this course yet. Add or import questions in the Question Bank.' : 'No questions match your search.'}
                </div>
              ) : (
                pickQuestions.map((q) => {
                  const checked = selectedIds.has(q.id)
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => togglePick(q.id)}
                      className={cn('flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors', checked ? 'border-primary bg-primary-soft/40' : 'border-line bg-surface hover:bg-surface-2/50')}
                      aria-pressed={checked}
                    >
                      <span className={cn('mt-0.5 shrink-0', checked ? 'text-primary' : 'text-muted')}>{checked ? <CheckSquare size={17} /> : <Square size={17} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-relaxed">
                          {q.sourceRef && <span className="mr-1.5 inline-block rounded-md bg-surface-2 px-1.5 py-0.5 align-middle text-[0.68rem] font-bold tracking-wide text-muted" title="Question ID">{q.sourceRef}</span>}
                          {q.questionText}
                        </span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge tone="neutral">{q.subjectName}</Badge>
                          {q.topicName && <Badge tone="neutral">{q.topicName}</Badge>}
                          <Badge tone={q.status === 'APPROVED' ? 'success' : q.status === 'ARCHIVED' ? 'danger' : 'warning'}>{q.status.replace('_', ' ')}</Badge>
                          <Badge tone="neutral">{q.language === 'te' ? 'తెలుగు' : 'English'}</Badge>
                          <Badge tone="neutral">+{num(q.marks)} / −{num(q.negativeMarks)}</Badge>
                        </span>
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!archiveSeries} onOpenChange={(v) => !v && setArchiveSeries(null)} title={`Archive series “${archiveSeries?.title}”?`} description="Tests in this series are not deleted; they become ungrouped. Students keep their attempts and results." confirmLabel="Archive series" loading={deleteSeries.isPending} onConfirm={() => archiveSeries && deleteSeries.mutate(archiveSeries.id)} />
      <ConfirmDialog open={!!archiveTest} onOpenChange={(v) => !v && setArchiveTest(null)} title={`Archive “${archiveTest?.title}”?`} description="The test is removed from the course and cannot be started. Existing attempts and results are preserved as immutable snapshots." confirmLabel="Archive test" loading={deleteTest.isPending} onConfirm={() => archiveTest && deleteTest.mutate(archiveTest.id)} />
    </div>
  )
}
