import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, BookOpen, Clock3, History, Layers, Pencil, Plus, Tags } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse } from '../../lib/types'
import { accessLabel, formatDate, formatDateTime, inr } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'

interface Examination {
  id: string
  code: string
  name: string
  description?: string
  active: boolean
  createdAt?: string
}

interface Subject {
  id: string
  courseId: string
  name: string
  description?: string
  color?: string
  sortOrder: number
}

interface Topic {
  id: string
  subjectId: string
  name: string
  sortOrder: number
}

interface PricingHistoryRow {
  id: number
  courseId: string
  price: number
  accessDays: number
  lifetimeAccess: boolean
  changedBy?: string
  note?: string
  effectiveFrom: string
  effectiveTo?: string
}

interface CourseDraft {
  examinationId: string
  code: string
  slug: string
  name: string
  level: string
  summary: string
  description: string
  price: string
  accessDays: string
  lifetimeAccess: boolean
  purchaseEnabled: boolean
  published: boolean
  featured: boolean
  badge: string
  highlights: string
  sortOrder: string
}

const emptyCourseDraft: CourseDraft = {
  examinationId: '', code: '', slug: '', name: '', level: 'Prelims', summary: '', description: '', price: '500',
  accessDays: '180', lifetimeAccess: false, purchaseEnabled: true, published: false, featured: false, badge: '', highlights: '', sortOrder: '0',
}

function courseToDraft(c: AdminCourse): CourseDraft {
  return {
    examinationId: c.examinationId, code: c.code, slug: c.slug, name: c.name, level: c.level, summary: c.summary || '',
    description: c.description || '', price: String(c.price), accessDays: String(c.accessDays), lifetimeAccess: c.lifetimeAccess,
    purchaseEnabled: c.purchaseEnabled, published: c.published, featured: c.featured, badge: c.badge || '',
    highlights: (c.highlights || []).join('\n'), sortOrder: String(c.sortOrder),
  }
}

function coursePayload(draft: CourseDraft, overrides: Partial<Record<string, unknown>> = {}) {
  return {
    examinationId: draft.examinationId,
    code: draft.code.trim(),
    slug: draft.slug.trim().toLowerCase(),
    name: draft.name.trim(),
    level: draft.level.trim(),
    summary: draft.summary.trim() || undefined,
    description: draft.description.trim() || undefined,
    price: Number(draft.price),
    accessDays: Number(draft.accessDays),
    lifetimeAccess: draft.lifetimeAccess,
    purchaseEnabled: draft.purchaseEnabled,
    published: draft.published,
    featured: draft.featured,
    badge: draft.badge.trim() || undefined,
    highlights: draft.highlights.split('\n').map((h) => h.trim()).filter(Boolean),
    sortOrder: Number(draft.sortOrder || 0),
    ...overrides,
  }
}

function SubjectCard({ subject, canExam }: { subject: Subject; canExam: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [newTopic, setNewTopic] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState({ name: subject.name, description: subject.description || '', color: subject.color || '#D95D39', sortOrder: String(subject.sortOrder) })

  const topicsQuery = useQuery({
    queryKey: ['admin-topics', subject.id],
    queryFn: async () => (await api.get<Topic[]>('/admin/topics', { params: { subjectId: subject.id } })).data,
  })

  const addTopic = useMutation({
    mutationFn: async () => api.post('/admin/topics', { subjectId: subject.id, name: newTopic.trim(), sortOrder: (topicsQuery.data?.length || 0) + 1 }),
    onSuccess: () => {
      setNewTopic('')
      toast.success('Topic added')
      qc.invalidateQueries({ queryKey: ['admin-topics', subject.id] })
    },
    onError: (err) => toast.error('Could not add topic', getApiError(err).message),
  })
  const deleteTopic = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/topics/${id}`),
    onSuccess: () => {
      toast.success('Topic archived')
      qc.invalidateQueries({ queryKey: ['admin-topics', subject.id] })
    },
    onError: (err) => toast.error('Could not archive topic', getApiError(err).message),
  })
  const updateSubject = useMutation({
    mutationFn: async () => api.put(`/admin/subjects/${subject.id}`, {
      courseId: subject.courseId, name: draft.name.trim(), description: draft.description.trim() || undefined,
      color: draft.color || undefined, sortOrder: Number(draft.sortOrder || 0),
    }),
    onSuccess: () => {
      toast.success('Subject updated')
      setEditOpen(false)
      qc.invalidateQueries({ queryKey: ['admin-subjects', subject.courseId] })
    },
    onError: (err) => toast.error('Could not update subject', getApiError(err).message),
  })

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full" style={{ background: subject.color || 'var(--c-primary)' }} />
          <div>
            <h3 className="font-display text-lg font-semibold leading-tight">{subject.name}</h3>
            {subject.description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{subject.description}</p>}
            <p className="mt-1 text-[0.68rem] font-semibold text-muted">Order {subject.sortOrder} · {topicsQuery.data?.length ?? '…'} topics</p>
          </div>
        </div>
        {canExam && <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}><Pencil size={13} /> Edit</Button>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {topicsQuery.isLoading ? (
          <div className="skeleton h-7 w-32" />
        ) : (topicsQuery.data || []).length === 0 ? (
          <span className="text-xs text-muted">No topics yet.</span>
        ) : (
          (topicsQuery.data || []).map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2/60 py-1.5 pl-3 pr-1.5 text-xs font-semibold text-ink-soft">
              {t.name}
              {canExam && (
                <button className="rounded-full p-0.5 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => deleteTopic.mutate(t.id)} disabled={deleteTopic.isPending} aria-label={`Archive topic ${t.name}`} title="Archive topic">
                  ×
                </button>
              )}
            </span>
          ))
        )}
      </div>

      {canExam && (
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (newTopic.trim().length >= 2) addTopic.mutate()
          }}
        >
          <Input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="Add a topic name…" maxLength={160} aria-label={`New topic for ${subject.name}`} />
          <Button type="submit" variant="secondary" size="sm" loading={addTopic.isPending} disabled={newTopic.trim().length < 2}><Plus size={14} /> Add</Button>
        </form>
      )}

      <Modal
        open={editOpen}
        onOpenChange={setEditOpen}
        title={`Edit subject`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button loading={updateSubject.isPending} disabled={draft.name.trim().length < 2} onClick={() => updateSubject.mutate()}>Save subject</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Subject name" htmlFor={`s-name-${subject.id}`} required>
            <Input id={`s-name-${subject.id}`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={140} />
          </Field>
          <Field label="Description" htmlFor={`s-desc-${subject.id}`}>
            <Textarea id={`s-desc-${subject.id}`} rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={400} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Colour" htmlFor={`s-color-${subject.id}`} hint="Hex value, e.g. #D95D39">
              <Input id={`s-color-${subject.id}`} value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} maxLength={20} />
            </Field>
            <Field label="Sort order" htmlFor={`s-order-${subject.id}`}>
              <Input id={`s-order-${subject.id}`} type="number" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default function AdminContentPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canExam = can('EXAM_MANAGE')
  const canCourse = can('COURSE_MANAGE') || can('PRICING_MANAGE')
  const canPricing = can('PRICING_MANAGE')

  /* ---------------- examinations ---------------- */
  const [examOpen, setExamOpen] = useState(false)
  const [editingExam, setEditingExam] = useState<Examination | null>(null)
  const [examDraft, setExamDraft] = useState({ code: '', name: '', description: '', active: true })
  const [examError, setExamError] = useState('')
  const [archiveExam, setArchiveExam] = useState<Examination | null>(null)

  const examsQuery = useQuery({ queryKey: ['admin-examinations'], queryFn: async () => (await api.get<Examination[]>('/admin/examinations')).data })

  const saveExam = useMutation({
    mutationFn: async () => {
      const payload = { code: examDraft.code.trim().toUpperCase(), name: examDraft.name.trim(), description: examDraft.description.trim() || undefined, active: examDraft.active }
      if (editingExam) return (await api.put(`/admin/examinations/${editingExam.id}`, payload)).data
      return (await api.post('/admin/examinations', payload)).data
    },
    onSuccess: () => {
      toast.success(editingExam ? 'Examination updated' : 'Examination created')
      setExamOpen(false)
      setExamError('')
      qc.invalidateQueries({ queryKey: ['admin-examinations'] })
    },
    onError: (err) => setExamError(getApiError(err).message),
  })
  const deleteExam = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/examinations/${id}`),
    onSuccess: () => {
      toast.success('Examination archived')
      setArchiveExam(null)
      qc.invalidateQueries({ queryKey: ['admin-examinations'] })
      qc.invalidateQueries({ queryKey: ['admin-courses'] })
    },
    onError: (err) => toast.error('Could not archive examination', getApiError(err).message),
  })

  /* ---------------- courses ---------------- */
  const [courseOpen, setCourseOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState<AdminCourse | null>(null)
  const [courseDraft, setCourseDraft] = useState<CourseDraft>(emptyCourseDraft)
  const [courseError, setCourseError] = useState('')
  const [archiveCourse, setArchiveCourse] = useState<AdminCourse | null>(null)
  const [historyCourse, setHistoryCourse] = useState<AdminCourse | null>(null)

  const coursesQuery = useQuery({ queryKey: ['admin-courses'], queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data, enabled: canCourse })
  const historyQuery = useQuery({
    queryKey: ['pricing-history', historyCourse?.id],
    queryFn: async () => (await api.get<PricingHistoryRow[]>(`/admin/courses/${historyCourse!.id}/pricing-history`)).data,
    enabled: !!historyCourse,
  })

  const saveCourse = useMutation({
    mutationFn: async () => {
      const payload = coursePayload(courseDraft)
      if (editingCourse) return (await api.put(`/admin/courses/${editingCourse.id}`, payload)).data
      return (await api.post('/admin/courses', payload)).data
    },
    onSuccess: () => {
      toast.success(editingCourse ? 'Course updated' : 'Course created', 'Pricing changes are recorded in the pricing history and audit log.')
      setCourseOpen(false)
      setCourseError('')
      qc.invalidateQueries({ queryKey: ['admin-courses'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      qc.invalidateQueries({ queryKey: ['public-overview'] })
      qc.invalidateQueries({ queryKey: ['public-settings'] })
    },
    onError: (err) => setCourseError(getApiError(err).message),
  })
  const quickUpdate = useMutation({
    mutationFn: async ({ course, overrides }: { course: AdminCourse; overrides: Record<string, unknown> }) => (await api.put(`/admin/courses/${course.id}`, coursePayload(courseToDraft(course), overrides))).data,
    onSuccess: () => {
      toast.success('Course updated')
      qc.invalidateQueries({ queryKey: ['admin-courses'] })
      qc.invalidateQueries({ queryKey: ['public-overview'] })
    },
    onError: (err) => toast.error('Could not update course', getApiError(err).message),
  })
  const deleteCourse = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/courses/${id}`),
    onSuccess: () => {
      toast.success('Course archived', 'Existing purchases and results are preserved.')
      setArchiveCourse(null)
      qc.invalidateQueries({ queryKey: ['admin-courses'] })
    },
    onError: (err) => toast.error('Could not archive course', getApiError(err).message),
  })

  const openNewCourse = () => {
    setEditingCourse(null)
    setCourseDraft({ ...emptyCourseDraft, examinationId: examsQuery.data?.[0]?.id || '' })
    setCourseError('')
    setCourseOpen(true)
  }
  const openEditCourse = (c: AdminCourse) => {
    setEditingCourse(c)
    setCourseDraft(courseToDraft(c))
    setCourseError('')
    setCourseOpen(true)
  }
  const submitCourse = () => {
    setCourseError('')
    if (!courseDraft.examinationId) return setCourseError('Choose an examination.')
    if (courseDraft.code.trim().length < 2) return setCourseError('Course code is required.')
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(courseDraft.slug.trim().toLowerCase())) return setCourseError('Slug must use lowercase letters, numbers and hyphens (e.g. appsc-group-2-prelims).')
    if (courseDraft.name.trim().length < 3) return setCourseError('Course name is required.')
    const price = Number(courseDraft.price)
    if (!Number.isFinite(price) || price < 0) return setCourseError('Enter a valid price of 0 or more.')
    const days = Number(courseDraft.accessDays)
    if (!courseDraft.lifetimeAccess && (!Number.isInteger(days) || days < 1 || days > 3650)) return setCourseError('Access days must be between 1 and 3650.')
    saveCourse.mutate()
  }

  /* ---------------- syllabus ---------------- */
  const [subjectCourseId, setSubjectCourseId] = useState('')
  const [subjectOpen, setSubjectOpen] = useState(false)
  const [subjectDraft, setSubjectDraft] = useState({ name: '', description: '', color: '#D95D39', sortOrder: '0' })
  const [subjectError, setSubjectError] = useState('')

  useEffect(() => {
    if (!subjectCourseId && coursesQuery.data && coursesQuery.data.length > 0) setSubjectCourseId(coursesQuery.data[0].id)
  }, [coursesQuery.data, subjectCourseId])

  const subjectsQuery = useQuery({
    queryKey: ['admin-subjects', subjectCourseId],
    queryFn: async () => (await api.get<Subject[]>('/admin/subjects', { params: { courseId: subjectCourseId } })).data,
    enabled: !!subjectCourseId && canExam,
  })
  const addSubject = useMutation({
    mutationFn: async () => api.post('/admin/subjects', {
      courseId: subjectCourseId, name: subjectDraft.name.trim(), description: subjectDraft.description.trim() || undefined,
      color: subjectDraft.color.trim() || undefined, sortOrder: Number(subjectDraft.sortOrder || 0),
    }),
    onSuccess: () => {
      toast.success('Subject added')
      setSubjectOpen(false)
      setSubjectDraft({ name: '', description: '', color: '#D95D39', sortOrder: '0' })
      setSubjectError('')
      qc.invalidateQueries({ queryKey: ['admin-subjects', subjectCourseId] })
    },
    onError: (err) => setSubjectError(getApiError(err).message),
  })

  const exams = examsQuery.data || []
  const courses = coursesQuery.data || []

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Exams & courses"
        description="Manage examinations, courses, per-course pricing and access duration, and the subject–topic syllabus."
        actions={
          canExam && (
            <Button variant="secondary" size="sm" onClick={() => { setEditingExam(null); setExamDraft({ code: '', name: '', description: '', active: true }); setExamError(''); setExamOpen(true) }}>
              <Plus size={15} /> New examination
            </Button>
          )
        }
      />

      <Tabs defaultValue="courses">
        <TabsList className="max-w-xl">
          <TabsTrigger value="courses"><BookOpen size={14} className="mr-1.5 inline" /> Courses &amp; pricing</TabsTrigger>
          <TabsTrigger value="exams"><Layers size={14} className="mr-1.5 inline" /> Examinations</TabsTrigger>
          <TabsTrigger value="syllabus"><Tags size={14} className="mr-1.5 inline" /> Subjects &amp; topics</TabsTrigger>
        </TabsList>

        {/* ---------------- Courses ---------------- */}
        <TabsContent value="courses">
          {!canCourse ? (
            <Alert tone="warning">You do not have permission to manage courses.</Alert>
          ) : coursesQuery.isLoading ? (
            <PageLoader label="Loading courses…" />
          ) : coursesQuery.isError ? (
            <Alert tone="danger" title="Could not load courses">{getApiError(coursesQuery.error).message}</Alert>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted"><strong className="text-ink">{courses.length}</strong> course{courses.length === 1 ? '' : 's'} across {exams.length} examination{exams.length === 1 ? '' : 's'}. The default price is ₹500 per course; each course has its own price and access duration.</p>
                <Button size="sm" onClick={openNewCourse}><Plus size={15} /> New course</Button>
              </div>
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr><th>Course</th><th>Exam</th><th>Price</th><th>Access</th><th>Visibility</th><th>Sales</th><th></th></tr>
                    </thead>
                    <tbody>
                      {courses.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold">{c.name}</p>
                              {c.featured && <Badge tone="gold">Featured</Badge>}
                              {c.badge && <Badge tone="primary">{c.badge}</Badge>}
                            </div>
                            <p className="mt-0.5 font-mono text-[0.68rem] text-muted">{c.slug} · {c.subjectCount} subjects · {c.testCount} tests</p>
                          </td>
                          <td className="text-xs font-semibold">{c.examName}</td>
                          <td className="whitespace-nowrap font-bold tabular-nums">{inr(c.price)}</td>
                          <td className="whitespace-nowrap text-xs">
                            {c.lifetimeAccess ? <Badge tone="accent">Lifetime</Badge> : <>
                              <span className="font-semibold">{c.accessDays} days</span>
                              <p className="text-[0.68rem] text-muted">{accessLabel(c.accessDays, false)}</p>
                            </>}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1.5">
                              <Badge tone={c.published ? 'success' : 'neutral'}>{c.published ? 'Published' : 'Draft'}</Badge>
                              <Badge tone={c.purchaseEnabled ? 'accent' : 'warning'}>{c.purchaseEnabled ? 'Sales open' : 'Sales closed'}</Badge>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.68rem] font-bold">
                              <button className="text-primary hover:underline" disabled={quickUpdate.isPending} onClick={() => quickUpdate.mutate({ course: c, overrides: { published: !c.published } })}>{c.published ? 'Unpublish' : 'Publish'}</button>
                              <button className="text-primary hover:underline" disabled={quickUpdate.isPending} onClick={() => quickUpdate.mutate({ course: c, overrides: { purchaseEnabled: !c.purchaseEnabled } })}>{c.purchaseEnabled ? 'Close sales' : 'Open sales'}</button>
                              <button className="text-primary hover:underline" disabled={quickUpdate.isPending} onClick={() => quickUpdate.mutate({ course: c, overrides: { featured: !c.featured } })}>{c.featured ? 'Unfeature' : 'Feature'}</button>
                            </div>
                          </td>
                          <td className="whitespace-nowrap"><Badge tone={c.purchaseEnabled ? 'success' : 'neutral'}>{c.purchaseEnabled ? 'Open' : 'Closed'}</Badge></td>
                          <td className="text-right">
                            <div className="flex flex-wrap justify-end gap-1">
                              <Button variant="ghost" size="sm" onClick={() => openEditCourse(c)}><Pencil size={13} /> Edit</Button>
                              <Button variant="ghost" size="sm" onClick={() => setHistoryCourse(c)}><History size={13} /> Pricing</Button>
                              <Button variant="ghost" size="sm" onClick={() => setArchiveCourse(c)}><Archive size={13} /> Archive</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* ---------------- Examinations ---------------- */}
        <TabsContent value="exams">
          {!canExam ? (
            <Alert tone="warning">You do not have permission to manage examinations.</Alert>
          ) : examsQuery.isLoading ? (
            <PageLoader label="Loading examinations…" />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {exams.map((e) => (
                <div key={e.id} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-xl font-semibold">{e.name}</h3>
                        <Badge tone="neutral">{e.code}</Badge>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">{e.description || 'No description yet.'}</p>
                    </div>
                    <Badge tone={e.active ? 'success' : 'neutral'}>{e.active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-xs text-muted">{courses.filter((c) => c.examinationId === e.id).length} course(s)</span>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => { setEditingExam(e); setExamDraft({ code: e.code, name: e.name, description: e.description || '', active: e.active }); setExamError(''); setExamOpen(true) }}><Pencil size={13} /> Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => setArchiveExam(e)}><Archive size={13} /> Archive</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ---------------- Syllabus ---------------- */}
        <TabsContent value="syllabus">
          {!canExam ? (
            <Alert tone="warning">You need the exam management permission to edit subjects and topics.</Alert>
          ) : (
            <>
              <div className="card mb-5 flex flex-wrap items-end justify-between gap-3 p-4">
                <div className="w-full sm:w-80">
                  <label className="label" htmlFor="syllabus-course">Course</label>
                  <Select id="syllabus-course" value={subjectCourseId} onChange={(e) => setSubjectCourseId(e.target.value)}>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </div>
                <Button size="sm" disabled={!subjectCourseId} onClick={() => { setSubjectDraft({ name: '', description: '', color: '#D95D39', sortOrder: String((subjectsQuery.data?.length || 0) + 1) }); setSubjectError(''); setSubjectOpen(true) }}>
                  <Plus size={15} /> Add subject
                </Button>
              </div>
              {subjectsQuery.isLoading ? (
                <PageLoader label="Loading syllabus…" />
              ) : subjectsQuery.isError ? (
                <Alert tone="danger" title="Could not load subjects">{getApiError(subjectsQuery.error).message}</Alert>
              ) : (subjectsQuery.data || []).length === 0 ? (
                <EmptyState icon={<Tags size={26} />} title="No subjects in this course" description="Add the first subject, then add topics and questions under it." action={<Button onClick={() => { setSubjectDraft({ name: '', description: '', color: '#D95D39', sortOrder: '1' }); setSubjectError(''); setSubjectOpen(true) }}><Plus size={15} /> Add subject</Button>} />
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  {(subjectsQuery.data || []).map((s) => <SubjectCard key={s.id} subject={s} canExam={canExam} />)}
                </div>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* ----- Exam modal ----- */}
      <Modal
        open={examOpen}
        onOpenChange={(v) => !saveExam.isPending && setExamOpen(v)}
        title={editingExam ? `Edit examination` : 'New examination'}
        description="The APPSC Group 2 examination groups its prelims and mains preparation courses."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExamOpen(false)} disabled={saveExam.isPending}>Cancel</Button>
            <Button loading={saveExam.isPending} disabled={!examDraft.code.trim() || examDraft.name.trim().length < 3} onClick={() => saveExam.mutate()}>{editingExam ? 'Save examination' : 'Create examination'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {examError && <Alert tone="danger">{examError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-[0.5fr_1.5fr]">
            <Field label="Code" htmlFor="e-code" required hint="e.g. APPSC-G2">
              <Input id="e-code" value={examDraft.code} onChange={(e) => setExamDraft({ ...examDraft, code: e.target.value.toUpperCase() })} maxLength={30} />
            </Field>
            <Field label="Examination name" htmlFor="e-name" required>
              <Input id="e-name" value={examDraft.name} onChange={(e) => setExamDraft({ ...examDraft, name: e.target.value })} maxLength={160} />
            </Field>
          </div>
          <Field label="Description" htmlFor="e-desc">
            <Textarea id="e-desc" rows={3} value={examDraft.description} onChange={(e) => setExamDraft({ ...examDraft, description: e.target.value })} maxLength={2000} />
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2/50 px-4 py-3">
            <div><p className="text-sm font-bold">Active</p><p className="text-xs text-muted">Inactive examinations are hidden from the public catalogue.</p></div>
            <Switch checked={examDraft.active} onCheckedChange={(v) => setExamDraft({ ...examDraft, active: v })} label={examDraft.active ? 'Active' : 'Inactive'} />
          </div>
        </div>
      </Modal>

      {/* ----- Course modal ----- */}
      <Modal
        open={courseOpen}
        onOpenChange={(v) => !saveCourse.isPending && setCourseOpen(v)}
        title={editingCourse ? `Edit ${editingCourse.name}` : 'Create a new course'}
        description="Every course has its own price, access duration and sales status. Price or access changes are recorded in pricing history."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCourseOpen(false)} disabled={saveCourse.isPending}>Cancel</Button>
            <Button loading={saveCourse.isPending} onClick={submitCourse}>{editingCourse ? 'Save course' : 'Create course'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {courseError && <Alert tone="danger">{courseError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Examination" htmlFor="co-exam" required>
              <Select id="co-exam" value={courseDraft.examinationId} onChange={(e) => setCourseDraft({ ...courseDraft, examinationId: e.target.value })}>
                <option value="">Select examination…</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </Select>
            </Field>
            <Field label="Level / track" htmlFor="co-level" required hint="e.g. Prelims, Mains, Complete">
              <Input id="co-level" value={courseDraft.level} onChange={(e) => setCourseDraft({ ...courseDraft, level: e.target.value })} maxLength={40} />
            </Field>
          </div>
          <Field label="Course name" htmlFor="co-name" required>
            <Input id="co-name" value={courseDraft.name} onChange={(e) => setCourseDraft({ ...courseDraft, name: e.target.value })} placeholder="e.g. APPSC Group 2 — Prelims" maxLength={160} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Course code" htmlFor="co-code" required>
              <Input id="co-code" value={courseDraft.code} onChange={(e) => setCourseDraft({ ...courseDraft, code: e.target.value.toUpperCase() })} placeholder="APPSC-G2-PRELIMS" maxLength={40} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="URL slug" htmlFor="co-slug" required hint="Used in /courses/your-slug. Lowercase letters, numbers and hyphens.">
                <Input id="co-slug" value={courseDraft.slug} onChange={(e) => setCourseDraft({ ...courseDraft, slug: e.target.value.toLowerCase() })} placeholder="appsc-group-2-prelims" maxLength={80} />
              </Field>
            </div>
          </div>
          <Field label="Short summary" htmlFor="co-summary" hint="Shown on course cards and the landing page.">
            <Textarea id="co-summary" rows={2} value={courseDraft.summary} onChange={(e) => setCourseDraft({ ...courseDraft, summary: e.target.value })} maxLength={300} />
          </Field>
          <Field label="Full description" htmlFor="co-desc">
            <Textarea id="co-desc" rows={3} value={courseDraft.description} onChange={(e) => setCourseDraft({ ...courseDraft, description: e.target.value })} maxLength={5000} />
          </Field>

          <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-muted">Pricing &amp; access</h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Price (₹)" htmlFor="co-price" required hint="Default is ₹500 per course.">
                <Input id="co-price" type="number" min={0} step="1" value={courseDraft.price} onChange={(e) => setCourseDraft({ ...courseDraft, price: e.target.value })} disabled={!canPricing} />
              </Field>
              <Field label="Access days" htmlFor="co-days" required hint="Default 180 days (6 months). Ignored for lifetime access.">
                <Input id="co-days" type="number" min={1} max={3650} step="1" value={courseDraft.accessDays} onChange={(e) => setCourseDraft({ ...courseDraft, accessDays: e.target.value })} disabled={!canPricing || courseDraft.lifetimeAccess} />
              </Field>
              <div className="flex flex-col justify-center gap-3 pt-2">
                <Switch checked={courseDraft.lifetimeAccess} onCheckedChange={(v) => setCourseDraft({ ...courseDraft, lifetimeAccess: v })} label="Lifetime access" disabled={!canPricing} />
              </div>
            </div>
            {!canPricing && <p className="field-hint mt-2">You need pricing permission to change price or access duration.</p>}
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-muted">Visibility &amp; sales</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Switch checked={courseDraft.published} onCheckedChange={(v) => setCourseDraft({ ...courseDraft, published: v })} label="Published in catalogue" />
              <Switch checked={courseDraft.purchaseEnabled} onCheckedChange={(v) => setCourseDraft({ ...courseDraft, purchaseEnabled: v })} label="Purchases enabled" />
              <Switch checked={courseDraft.featured} onCheckedChange={(v) => setCourseDraft({ ...courseDraft, featured: v })} label="Featured on landing page" />
            </div>
            <p className="field-hint mt-3">Closing sales or unpublishing a course never removes access from students who already purchased it.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_0.6fr]">
            <Field label="Badge" htmlFor="co-badge" hint="Optional, e.g. Most popular">
              <Input id="co-badge" value={courseDraft.badge} onChange={(e) => setCourseDraft({ ...courseDraft, badge: e.target.value })} maxLength={40} />
            </Field>
            <Field label="Sort order" htmlFor="co-order">
              <Input id="co-order" type="number" value={courseDraft.sortOrder} onChange={(e) => setCourseDraft({ ...courseDraft, sortOrder: e.target.value })} />
            </Field>
          </div>
          <Field label="Highlights" htmlFor="co-highlights" hint="One highlight per line. Shown on the course card and course page.">
            <Textarea id="co-highlights" rows={4} value={courseDraft.highlights} onChange={(e) => setCourseDraft({ ...courseDraft, highlights: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* ----- Pricing history ----- */}
      <Modal
        open={!!historyCourse}
        onOpenChange={(v) => !v && setHistoryCourse(null)}
        title={historyCourse ? `Pricing history — ${historyCourse.name}` : 'Pricing history'}
        description="Every price or access-duration change is recorded with its effective period."
        size="lg"
      >
        {historyQuery.isLoading ? (
          <PageLoader label="Loading history…" />
        ) : (historyQuery.data || []).length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">No pricing changes recorded yet. The initial price applies from launch.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Effective from</th><th>Price</th><th>Access</th><th>Note</th></tr></thead>
              <tbody>
                {(historyQuery.data || []).map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(h.effectiveFrom)}{h.effectiveTo ? <p className="text-[0.68rem] text-muted">until {formatDate(h.effectiveTo)}</p> : <p className="text-[0.68rem] font-semibold text-success">current</p>}</td>
                    <td className="font-bold tabular-nums">{inr(h.price)}</td>
                    <td className="text-xs">{h.lifetimeAccess ? 'Lifetime' : `${h.accessDays} days`}</td>
                    <td className="text-xs text-muted">{h.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* ----- Subject modal ----- */}
      <Modal
        open={subjectOpen}
        onOpenChange={(v) => !addSubject.isPending && setSubjectOpen(v)}
        title="Add a subject"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSubjectOpen(false)}>Cancel</Button>
            <Button loading={addSubject.isPending} disabled={subjectDraft.name.trim().length < 2} onClick={() => addSubject.mutate()}>Add subject</Button>
          </>
        }
      >
        <div className="space-y-4">
          {subjectError && <Alert tone="danger">{subjectError}</Alert>}
          <Field label="Subject name" htmlFor="new-sub-name" required>
            <Input id="new-sub-name" value={subjectDraft.name} onChange={(e) => setSubjectDraft({ ...subjectDraft, name: e.target.value })} placeholder="e.g. Indian Polity" maxLength={140} />
          </Field>
          <Field label="Description" htmlFor="new-sub-desc">
            <Textarea id="new-sub-desc" rows={2} value={subjectDraft.description} onChange={(e) => setSubjectDraft({ ...subjectDraft, description: e.target.value })} maxLength={400} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Colour" htmlFor="new-sub-color">
              <Input id="new-sub-color" value={subjectDraft.color} onChange={(e) => setSubjectDraft({ ...subjectDraft, color: e.target.value })} maxLength={20} />
            </Field>
            <Field label="Sort order" htmlFor="new-sub-order">
              <Input id="new-sub-order" type="number" value={subjectDraft.sortOrder} onChange={(e) => setSubjectDraft({ ...subjectDraft, sortOrder: e.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog open={!!archiveExam} onOpenChange={(v) => !v && setArchiveExam(null)} title={`Archive ${archiveExam?.name}?`} description="The examination is hidden from the catalogue. Courses under it are not deleted, but review them before archiving the exam." confirmLabel="Archive examination" loading={deleteExam.isPending} onConfirm={() => archiveExam && deleteExam.mutate(archiveExam.id)} />
      <ConfirmDialog open={!!archiveCourse} onOpenChange={(v) => !v && setArchiveCourse(null)} title={`Archive ${archiveCourse?.name}?`} description="The course is removed from the catalogue and cannot be purchased. Existing purchases, entitlements and results are preserved." confirmLabel="Archive course" loading={deleteCourse.isPending} onConfirm={() => archiveCourse && deleteCourse.mutate(archiveCourse.id)} />
    </div>
  )
}
