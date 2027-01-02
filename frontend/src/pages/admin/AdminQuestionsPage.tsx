import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { api, downloadFile, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, AdminQuestion, ImportBatch, ImportRow, QuestionVersionView, TestCard } from '../../lib/types'
import { cn, formatDateTime, num, prettyKey } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, DifficultyBadge, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Switch, Textarea } from '../../components/ui'
import AdminIssuesPage from './AdminIssuesPage'

interface OptionDraft {
  key: string
  text: string
  imageUrl: string
  correct: boolean
}

interface EditorDraft {
  courseId: string
  subjectId: string
  topicId: string
  language: 'en' | 'te'
  questionText: string
  questionImageUrl: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  marks: string
  negativeMarks: string
  sourceRef: string
  explanation: string
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'ARCHIVED'
  options: OptionDraft[]
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function emptyEditor(courseId = ''): EditorDraft {
  return {
    courseId, subjectId: '', topicId: '', language: 'en', questionText: '', questionImageUrl: '', difficulty: 'MEDIUM',
    marks: '1', negativeMarks: '0.33', sourceRef: '', explanation: '', status: 'DRAFT',
    options: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '', imageUrl: '', correct: false })),
  }
}

function questionToDraft(q: AdminQuestion): EditorDraft {
  return {
    courseId: q.courseId || '', subjectId: q.subjectId, topicId: q.topicId || '', language: q.language === 'te' ? 'te' : 'en',
    questionText: q.questionText, questionImageUrl: q.questionImageUrl || '', difficulty: q.difficulty, marks: String(q.marks),
    negativeMarks: String(q.negativeMarks), sourceRef: q.sourceRef || '', explanation: q.explanation || '', status: q.status,
    options: q.options.map((o) => ({ key: o.key, text: o.text, imageUrl: o.imageUrl || '', correct: !!o.correct })),
  }
}

interface SubjectLite { id: string; courseId: string; name: string; sortOrder: number }
interface TopicLite { id: string; subjectId: string; name: string }

/* ======================= Import wizard ======================= */

function cleanImportRow(row: ImportRow): Record<string, string> {
  return {
    rowNumber: String(row.rowNumber),
    language: row.language || 'en',
    questionText: row.questionText || '',
    translatedQuestionText: row.translatedQuestionText || '',
    questionImageUrl: row.questionImageUrl || '',
    optionA: row.optionA || '',
    optionB: row.optionB || '',
    optionC: row.optionC || '',
    optionD: row.optionD || '',
    optionE: row.optionE || '',
    optionF: row.optionF || '',
    translatedOptionA: row.translatedOptionA || '',
    translatedOptionB: row.translatedOptionB || '',
    translatedOptionC: row.translatedOptionC || '',
    translatedOptionD: row.translatedOptionD || '',
    translatedOptionE: row.translatedOptionE || '',
    translatedOptionF: row.translatedOptionF || '',
    correctOption: (row.correctOption || '').toUpperCase(),
    difficulty: (row.difficulty || 'MEDIUM').toUpperCase(),
    marks: String(row.marks ?? '1'),
    negativeMarks: String(row.negativeMarks ?? '0.33'),
    explanation: row.explanation || '',
    translatedExplanation: row.translatedExplanation || '',
    sourceRef: row.sourceRef || '',
    topic: row.topic || '',
    section: row.section || '',
    subjectId: row.subjectId || '',
  }
}

function ImportModal({ open, onOpenChange, courses, onDone, initialCourseId = '', initialMockTestId = '' }: { open: boolean; onOpenChange: (v: boolean) => void; courses: AdminCourse[]; onDone: () => void; initialCourseId?: string; initialMockTestId?: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [step, setStep] = useState<'form' | 'preview'>('form')
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [courseId, setCourseId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [topicId, setTopicId] = useState('')
  const [mockTestId, setMockTestId] = useState('')
  const [batch, setBatch] = useState<ImportBatch | null>(null)
  const [error, setError] = useState('')
  const [publish, setPublish] = useState(true)
  const [addToTest, setAddToTest] = useState(true)
  const [editRow, setEditRow] = useState<ImportRow | null>(null)
  const [rowDraft, setRowDraft] = useState<Record<string, string>>({})
  const [rowError, setRowError] = useState('')

  useEffect(() => {
    if (open) {
      setStep('form'); setFile(null); setError(''); setBatch(null); setEditRow(null)
      setCourseId(initialCourseId || courses[0]?.id || ''); setSubjectId(''); setTopicId(''); setMockTestId(initialMockTestId || '')
      setPublish(true); setAddToTest(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const subjectsQuery = useQuery({ queryKey: ['admin-subjects', courseId], queryFn: async () => (await api.get<SubjectLite[]>('/admin/subjects', { params: { courseId } })).data, enabled: open && !!courseId })
  const topicsQuery = useQuery({ queryKey: ['admin-topics', subjectId], queryFn: async () => (await api.get<TopicLite[]>('/admin/topics', { params: { subjectId } })).data, enabled: open && !!subjectId })
  const testsQuery = useQuery({ queryKey: ['admin-mock-tests', courseId], queryFn: async () => (await api.get<TestCard[]>('/admin/mock-tests', { params: { courseId } })).data, enabled: open && !!courseId })
  const historyQuery = useQuery({ queryKey: ['import-history'], queryFn: async () => (await api.get<ImportBatch[]>('/admin/questions/import/batches')).data, enabled: open && step === 'form' })

  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Choose a file first.')
      const form = new FormData()
      form.append('file', file)
      const { data } = await api.post<ImportBatch>('/admin/questions/import/preview', form, {
        params: { courseId, subjectId: subjectId || undefined, topicId: topicId || undefined, mockTestId: mockTestId || undefined },
      })
      return data
    },
    onSuccess: (data) => {
      setBatch(data)
      setStep('preview')
      setError('')
      setPublish(true)
      qc.invalidateQueries({ queryKey: ['import-history'] })
    },
    onError: (err) => setError(getApiError(err).message),
  })

  const updateRowsMutation = useMutation({
    mutationFn: async (rows: Record<string, string>[]) => (await api.put<ImportBatch>(`/admin/questions/import/batches/${batch!.id}/rows`, { rows })).data,
    onSuccess: (data) => {
      setBatch(data)
      setEditRow(null)
      setRowError('')
      toast.success('Row updated', 'The preview was re-validated on the server.')
    },
    onError: (err) => setRowError(getApiError(err).message),
  })

  const commitMutation = useMutation({
    mutationFn: async () => (await api.post<{ questionsCreated: number; questionsReused?: number; assignedToMockTest?: boolean }>(`/admin/questions/import/batches/${batch!.id}/commit`, { publish, addToMockTest: addToTest && !!batch?.mockTestId }, { timeout: 300000 })).data,
    onSuccess: (data) => {
      const reused = data.questionsReused ? `, ${data.questionsReused} existing reused` : ''
      toast.success('Import complete', `${data.questionsCreated} question(s) created${reused}${data.assignedToMockTest ? ', assigned to the mock test' : ''}.`)
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
      qc.invalidateQueries({ queryKey: ['import-history'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      onDone()
      onOpenChange(false)
    },
    onError: (err) => setError(getApiError(err).message),
  })

  const openRowEdit = (row: ImportRow) => {
    setEditRow(row)
    setRowError('')
    setRowDraft({
      rowNumber: row.rowNumber, language: row.language || 'en', questionText: row.questionText || '', translatedQuestionText: row.translatedQuestionText || '', questionImageUrl: row.questionImageUrl || '',
      optionA: row.optionA || '', optionB: row.optionB || '', optionC: row.optionC || '', optionD: row.optionD || '', optionE: row.optionE || '', optionF: row.optionF || '',
      translatedOptionA: row.translatedOptionA || '', translatedOptionB: row.translatedOptionB || '', translatedOptionC: row.translatedOptionC || '', translatedOptionD: row.translatedOptionD || '',
      correctOption: row.correctOption || 'A', difficulty: row.difficulty || 'MEDIUM', marks: String(row.marks || '1'), negativeMarks: String(row.negativeMarks || '0.33'),
      explanation: row.explanation || '', translatedExplanation: row.translatedExplanation || '', sourceRef: row.sourceRef || '', topic: row.topic || '', section: row.section || '', subjectId: row.subjectId || '',
    })
  }

  const saveRowEdit = () => {
    if (!batch || !editRow) return
    if (rowDraft.questionText.trim().length < 5) return setRowError('Question text is required.')
    const rows = batch.rows.map((r) => (r.rowNumber === editRow.rowNumber ? ({ ...r, ...rowDraft } as ImportRow) : r))
    updateRowsMutation.mutate(rows.map(cleanImportRow))
  }

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !previewMutation.isPending && !commitMutation.isPending && onOpenChange(v)}
      title={step === 'form' ? 'Import questions' : `Preview import — ${batch?.fileName || ''}`}
      description={step === 'form' ? 'Upload an XLSX, CSV or JSON file built from the template. Nothing is saved until you review the preview and commit.' : 'Review valid rows, fix errors and commit the batch. Questions that already exist in the bank are reused.'}
      size="xl"
      footer={
        step === 'form' ? (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button loading={previewMutation.isPending} disabled={!file || !courseId} onClick={() => { setError(''); previewMutation.mutate() }}><Upload size={15} /> Validate &amp; preview</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => { setStep('form'); setBatch(null); setError('') }} disabled={commitMutation.isPending}>Back to file</Button>
            {batch?.status === 'PREVIEW' ? (
              <Button loading={commitMutation.isPending} disabled={!batch || batch.errorRows > 0 || batch.validRows === 0 || batch.sectionValid === false} onClick={() => { setError(''); commitMutation.mutate() }}>
                <CheckCircle2 size={15} /> Commit {batch?.validRows ?? 0} question{batch?.validRows === 1 ? '' : 's'}
              </Button>
            ) : (
              <Badge tone={batch?.status === 'COMMITTED' ? 'success' : 'neutral'}>Batch {batch?.status?.toLowerCase()}</Badge>
            )}
          </>
        )
      }
    >
      {step === 'form' ? (
        <div className="space-y-5">
          {error && <Alert tone="danger" title="Import problem">{error}</Alert>}
          <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">1. Use the bilingual paper template</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">Use one row per question, with English and Telugu question and option columns. The importer accepts the group2.in CSV/Excel layout and single-language JSON questions too.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={async () => { try { await downloadFile('/admin/questions/import/template', 'group2-question-paper-template.xlsx') } catch (err) { toast.error('Download failed', getApiError(err).message) } }}>
                  <Download size={14} /> Excel template
                </Button>
                <Button variant="secondary" size="sm" onClick={async () => { try { await downloadFile('/admin/questions/import/template/json', 'group2-question-paper-template.json') } catch (err) { toast.error('Download failed', getApiError(err).message) } }}>
                  <Download size={14} /> JSON template
                </Button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course" htmlFor="imp-course" required>
              <Select id="imp-course" value={courseId} onChange={(e) => { setCourseId(e.target.value); setSubjectId(''); setTopicId(''); setMockTestId('') }}>
                <option value="">Select course…</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Subject" htmlFor="imp-subject" hint="Optional for APPSC papers with section codes; sections are categorized automatically.">
              <Select id="imp-subject" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId('') }} disabled={!courseId}>
                <option value="">Select subject…</option>
                {(subjectsQuery.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Default topic" htmlFor="imp-topic" hint="Optional. Rows can name their own topic column; otherwise this topic is used.">
              <Select id="imp-topic" value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!subjectId}>
                <option value="">No default topic</option>
                {(topicsQuery.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Add to mock test" htmlFor="imp-test" hint="English questions are assigned; each Telugu version is linked automatically.">
              <Select id="imp-test" value={mockTestId} onChange={(e) => setMockTestId(e.target.value)} disabled={!courseId}>
                <option value="">Do not add to a test</option>
                {(testsQuery.data || []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </Select>
            </Field>
          </div>

          <div>
            <p className="label">2. Choose the filled file (.xlsx, .csv or .json, up to 20 MB)</p>
            <input ref={fileRef} type="file" accept=".xlsx,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] || null); setError('') }} aria-label="Question import file" />
            <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-surface px-4 py-7 text-center transition-colors hover:border-primary hover:bg-primary-soft/20">
              <FileUp size={26} className="text-primary" />
              {file ? (
                <>
                  <span className="text-sm font-bold">{file.name}</span>
                  <span className="text-xs text-muted">{(file.size / 1024).toFixed(1)} KB · click to change</span>
                </>
              ) : (
                <>
                  <span className="text-sm font-bold">Click to choose a file</span>
                  <span className="text-xs text-muted">Nothing is imported until you preview and confirm</span>
                </>
              )}
            </button>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-muted">Recent import batches</p>
            {historyQuery.isLoading ? (
              <div className="skeleton h-14 w-full" />
            ) : (historyQuery.data || []).length === 0 ? (
              <p className="text-xs text-muted">No imports yet.</p>
            ) : (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {(historyQuery.data || []).slice(0, 8).map((b) => (
                  <button key={b.id} type="button" onClick={() => { setBatch(b); setStep('preview'); setError(''); setEditRow(null) }} className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-xs transition-colors hover:border-primary">
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{b.fileName}</span>
                      <span className="text-muted">{formatDateTime(b.createdAt)} · {b.totalRows} rows</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge tone="success">{b.validRows} valid</Badge>
                      {b.errorRows > 0 && <Badge tone="danger">{b.errorRows} errors</Badge>}
                      <StatusBadge status={b.status} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : batch ? (
        <div className="space-y-4">
          {error && <Alert tone="danger" title="Batch problem">{error}</Alert>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-3"><p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Total rows</p><p className="font-display mt-1 text-2xl font-semibold">{batch.totalRows}</p></div>
            <div className="rounded-xl border border-success/30 bg-success-soft/50 px-3.5 py-3"><p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-success">Valid</p><p className="font-display mt-1 text-2xl font-semibold text-success">{batch.validRows}</p></div>
            <div className="rounded-xl border border-danger/30 bg-danger-soft/50 px-3.5 py-3"><p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-danger">Errors</p><p className="font-display mt-1 text-2xl font-semibold text-danger">{batch.errorRows}</p></div>
            <div className="rounded-xl border border-warning/30 bg-warning-soft/50 px-3.5 py-3"><p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-warning">Duplicates</p><p className="font-display mt-1 text-2xl font-semibold text-warning">{batch.duplicateRows}</p></div>
          </div>

          {batch.status === 'PREVIEW' && (batch.sectionSummary || []).length > 0 && (
            <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
              <p className="text-sm font-bold">Loaded questions by category</p>
              <p className="mb-2 text-xs text-muted">
                {(batch.sectionSummary || []).some((row) => row.status !== 'COUNTED')
                  ? 'Uploaded questions against the mock test category targets. The commit is allowed only when every category is complete.'
                  : 'Each question is grouped by its section or subject metadata. No section targets are required to import.'}
              </p>
              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="table-base">
                  <thead><tr><th>Category</th><th className="text-right">Required</th><th className="text-right">Uploaded</th><th>Status</th></tr></thead>
                  <tbody>
                    {(batch.sectionSummary || []).map((row) => (
                      <tr key={row.subjectId} className={row.status === 'INSUFFICIENT' ? 'bg-warning-soft/40' : row.status === 'EXCESS' ? 'bg-danger-soft/30' : undefined}>
                        <td className="text-xs font-bold">{row.name}</td>
                        <td className="text-right text-xs">{row.status === 'COUNTED' || row.required == null ? '—' : row.required}</td>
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
              {batch.sectionValid === false && (
                <p className="mt-2 text-xs font-semibold text-danger">Fix the categories marked Insufficient or Excess, then upload the corrected file again. Nothing is committed until every category matches.</p>
              )}
            </div>
          )}

          {batch.status === 'PREVIEW' && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
              <Switch checked={publish} onCheckedChange={(v) => { setPublish(v); if (!v) setAddToTest(false) }} label="Approve & publish on commit" />
              <Switch checked={addToTest && !!batch.mockTestId} onCheckedChange={setAddToTest} label={batch.mockTestId ? 'Add questions to selected mock test' : 'No mock test selected'} disabled={!publish || !batch.mockTestId} />
              {batch.errorRows > 0 && <span className="text-xs font-bold text-danger">Fix or remove all error rows before committing.</span>}
            </div>
          )}

          {batch.mockTestId && batch.status === 'PREVIEW' && (
            <p className="text-xs text-muted">Mock test: <strong className="text-ink">{(testsQuery.data || []).find((t) => t.id === batch.mockTestId)?.title || batch.mockTestId}</strong>. Imported questions are appended to the test's existing assignments.</p>
          )}

          <div className="max-h-[24rem] overflow-y-auto rounded-xl border border-line">
            <table className="table-base">
              <thead className="sticky top-0 z-10 bg-surface-2"><tr><th>Row</th><th>Question</th><th>Language</th><th>Key</th><th>Difficulty</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {batch.rows.map((r) => (
                  <tr key={r.rowNumber} className={cn(!r.valid && 'bg-danger-soft/25')}>
                    <td className="align-top text-xs font-bold">{r.rowNumber}</td>
                    <td className="max-w-md align-top">
                      <p className="text-xs font-semibold leading-relaxed">{r.questionText || <em className="text-muted">Empty</em>}</p>
                      {r.translatedQuestionText && <p className="mt-1 line-clamp-2 font-telugu text-xs text-muted">{r.translatedQuestionText}</p>}
                      <p className={cn('mt-1 text-[0.65rem] font-bold uppercase tracking-wide', r.subjectId ? 'text-primary' : 'text-danger')}>
                        {r.subjectId ? (subjectsQuery.data?.find((s) => s.id === r.subjectId)?.name || 'Selected subject') : (r.section ? `Unresolved section: ${r.section}` : 'No subject selected')}
                        {' · '}{r.topic || 'General'}
                        {r.section && <span className="text-muted"> · section {r.section}</span>}
                      </p>
                      {r.errors?.length > 0 && <p className="mt-1 text-[0.7rem] font-semibold text-danger">{r.errors.join(' · ')}</p>}
                      {r.duplicate && <p className="mt-1 text-[0.7rem] font-semibold text-warning">This question appears more than once in the file.</p>}
                    </td>
                    <td className="align-top text-xs">{r.translatedQuestionText ? 'English + తెలుగు' : r.language || '—'}</td>
                    <td className="align-top text-xs font-bold">{r.correctOption || '—'}</td>
                    <td className="align-top text-xs">{prettyKey(r.difficulty || '—')}</td>
                    <td className="align-top">
                      {r.valid ? <Badge tone="success">Valid</Badge> : r.duplicate ? <Badge tone="warning">Duplicate</Badge> : <Badge tone="danger">Error</Badge>}
                    </td>
                    <td className="align-top text-right">
                      {batch.status === 'PREVIEW' && <Button variant="ghost" size="sm" onClick={() => openRowEdit(r)}><Pencil size={13} /> Fix</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Modal
            open={!!editRow}
            onOpenChange={(v) => !updateRowsMutation.isPending && !v && setEditRow(null)}
            title={`Fix row ${editRow?.rowNumber}`}
            description="Edit the fields below. The server re-validates the whole batch when you save."
            size="lg"
            footer={
              <>
                <Button variant="secondary" onClick={() => setEditRow(null)} disabled={updateRowsMutation.isPending}>Cancel</Button>
                <Button loading={updateRowsMutation.isPending} onClick={saveRowEdit}>Re-validate batch</Button>
              </>
            }
          >
            <div className="space-y-4">
              {rowError && <Alert tone="danger">{rowError}</Alert>}
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Subject" htmlFor="ir-subject" required hint="Pick a subject, or leave auto-detect to resolve from the section code.">
                  <Select id="ir-subject" value={rowDraft.subjectId || ''} onChange={(e) => setRowDraft({ ...rowDraft, subjectId: e.target.value })}>
                    <option value="">Auto-detect from section code</option>
                    {(subjectsQuery.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </Field>
                <Field label="Section / subject code" htmlFor="ir-section" hint="Supported: IH, GEO, SOC, IS, CA, MA, GS, Polity, Economy and subject names.">
                  <Input id="ir-section" value={rowDraft.section || ''} onChange={(e) => setRowDraft({ ...rowDraft, section: e.target.value })} maxLength={80} placeholder="e.g. IS or Indian Society" />
                </Field>
                <Field label="Topic" htmlFor="ir-topic" hint="Saved as the question topic; a new topic is created if needed.">
                  <Input id="ir-topic" value={rowDraft.topic || ''} onChange={(e) => setRowDraft({ ...rowDraft, topic: e.target.value })} maxLength={160} placeholder="e.g. Social Policy" />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Language" htmlFor="ir-lang">
                  <Select id="ir-lang" value={rowDraft.language || 'en'} onChange={(e) => setRowDraft({ ...rowDraft, language: e.target.value })}>
                    <option value="en">English</option><option value="te">Telugu</option>
                  </Select>
                </Field>
                <Field label="Difficulty" htmlFor="ir-diff">
                  <Select id="ir-diff" value={(rowDraft.difficulty || 'MEDIUM').toUpperCase()} onChange={(e) => setRowDraft({ ...rowDraft, difficulty: e.target.value })}>
                    <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                  </Select>
                </Field>
              </div>
              <Field label="Question text" htmlFor="ir-text" required>
                <Textarea id="ir-text" rows={3} value={rowDraft.questionText || ''} onChange={(e) => setRowDraft({ ...rowDraft, questionText: e.target.value })} maxLength={6000} />
              </Field>
              <Field label="Question image URL" htmlFor="ir-img" hint="Optional. Paste an image URL from Question Images, or leave empty for a text-only question.">
                <Input id="ir-img" value={rowDraft.questionImageUrl || ''} onChange={(e) => setRowDraft({ ...rowDraft, questionImageUrl: e.target.value })} maxLength={1000} placeholder="https://…" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['A', 'B', 'C', 'D', 'E', 'F'] as const).map((k) => (
                  <Field key={k} label={`Option ${k}${k === 'E' || k === 'F' ? ' (optional)' : ''}`} htmlFor={`ir-opt-${k}`}>
                    <div className="flex items-center gap-2">
                      <Input id={`ir-opt-${k}`} value={rowDraft[`option${k}`] || ''} onChange={(e) => setRowDraft({ ...rowDraft, [`option${k}`]: e.target.value })} maxLength={2000} />
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[0.68rem] font-bold text-muted">
                        <input type="radio" name="ir-correct" className="accent-[var(--c-primary)]" checked={(rowDraft.correctOption || '').toUpperCase() === k} onChange={() => setRowDraft({ ...rowDraft, correctOption: k })} disabled={!(rowDraft[`option${k}`] || '').trim()} /> Correct
                      </label>
                    </div>
                  </Field>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Marks" htmlFor="ir-marks"><Input id="ir-marks" type="number" step="0.01" min={0} value={rowDraft.marks || ''} onChange={(e) => setRowDraft({ ...rowDraft, marks: e.target.value })} /></Field>
                <Field label="Negative marks" htmlFor="ir-neg"><Input id="ir-neg" type="number" step="0.01" min={0} value={rowDraft.negativeMarks || ''} onChange={(e) => setRowDraft({ ...rowDraft, negativeMarks: e.target.value })} /></Field>
              </div>
              <Field label="Explanation" htmlFor="ir-exp">
                <Textarea id="ir-exp" rows={3} value={rowDraft.explanation || ''} onChange={(e) => setRowDraft({ ...rowDraft, explanation: e.target.value })} maxLength={12000} />
              </Field>
            </div>
          </Modal>
        </div>
      ) : null}
    </Modal>
  )
}

/* ======================= Main page ======================= */

export default function AdminQuestionsPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canManage = can('QUESTION_MANAGE')
  const canView = canManage || can('TEST_MANAGE')

  const [searchParams, setSearchParams] = useSearchParams()
  const focusId = searchParams.get('focus') || ''
  const viewTab = searchParams.get('tab') || 'bank'
  const focusHandled = useRef('')

  const [filterExam, setFilterExam] = useState('')
  const [filterCourse, setFilterCourse] = useState('')
  const [filterMockTest, setFilterMockTest] = useState('')
  const [filterSubject, setFilterSubject] = useState('')
  const [filterTopic, setFilterTopic] = useState('')
  const [filterLanguage, setFilterLanguage] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterDifficulty, setFilterDifficulty] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminQuestion | null>(null)
  const [draft, setDraft] = useState<EditorDraft>(emptyEditor())
  const [editorError, setEditorError] = useState('')
  const [archiveTarget, setArchiveTarget] = useState<AdminQuestion | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importPreset, setImportPreset] = useState({ courseId: '', mockTestId: '' })
  const importHandledRef = useRef('')

  const coursesQuery = useQuery({ queryKey: ['admin-courses'], queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data, enabled: canView })
  const filterTestsQuery = useQuery({
    queryKey: ['admin-mock-tests', filterCourse],
    queryFn: async () => (await api.get<TestCard[]>('/admin/mock-tests', { params: filterCourse ? { courseId: filterCourse } : {} })).data,
    enabled: canView,
  })
  const filterSubjectsQuery = useQuery({
    queryKey: ['admin-subjects', filterCourse],
    queryFn: async () => (await api.get<SubjectLite[]>('/admin/subjects', { params: { courseId: filterCourse } })).data,
    enabled: !!filterCourse,
  })
  const filterTopicsQuery = useQuery({
    queryKey: ['admin-topics', filterSubject],
    queryFn: async () => (await api.get<TopicLite[]>('/admin/topics', { params: { subjectId: filterSubject } })).data,
    enabled: !!filterSubject,
  })
  const editorSubjectsQuery = useQuery({
    queryKey: ['admin-subjects', draft.courseId],
    queryFn: async () => (await api.get<SubjectLite[]>('/admin/subjects', { params: { courseId: draft.courseId } })).data,
    enabled: editorOpen && !!draft.courseId,
  })
  const editorTopicsQuery = useQuery({
    queryKey: ['admin-topics', draft.subjectId],
    queryFn: async () => (await api.get<TopicLite[]>('/admin/topics', { params: { subjectId: draft.subjectId } })).data,
    enabled: editorOpen && !!draft.subjectId,
  })

  const questionsQuery = useQuery({
    queryKey: ['admin-questions', filterExam, filterCourse, filterMockTest, filterSubject, filterTopic, filterLanguage, filterStatus, filterDifficulty, searchQuery],
    queryFn: async () => (await api.get<AdminQuestion[]>('/admin/questions', {
      params: {
        examinationId: filterExam || undefined, courseId: filterCourse || undefined, mockTestId: filterMockTest || undefined,
        subjectId: filterSubject || undefined, topicId: filterTopic || undefined, language: filterLanguage || undefined,
        status: filterStatus || undefined, difficulty: filterDifficulty || undefined, q: searchQuery || undefined,
      },
    })).data,
    enabled: canView,
  })

  const historyQuery = useQuery({
    queryKey: ['question-history', editing?.id],
    queryFn: async () => (await api.get<QuestionVersionView[]>(`/admin/questions/${editing!.id}/history`)).data,
    enabled: editorOpen && !!editing,
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const options = draft.options.filter((o) => o.text.trim().length > 0).map((o) => ({ key: o.key, text: o.text.trim(), imageUrl: o.imageUrl.trim() || undefined, correct: o.correct }))
      const payload = {
        subjectId: draft.subjectId, topicId: draft.topicId || undefined, questionGroupId: editing?.questionGroupId,
        language: draft.language, questionText: draft.questionText.trim(), questionImageUrl: draft.questionImageUrl.trim() || undefined,
        difficulty: draft.difficulty, marks: Number(draft.marks), negativeMarks: Number(draft.negativeMarks || 0),
        sourceRef: draft.sourceRef.trim() || undefined, explanation: draft.explanation.trim() || undefined,
        status: draft.status, options, allowDuplicate: false,
      }
      if (editing) return (await api.put(`/admin/questions/${editing.id}`, payload)).data
      return (await api.post('/admin/questions', payload)).data
    },
    onSuccess: () => {
      toast.success(editing ? 'Question updated' : 'Question created', 'Existing attempts keep their original snapshot; new attempts use the updated question.')
      setEditorOpen(false)
      setEditorError('')
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => setEditorError(getApiError(err).message),
  })

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/questions/${id}`),
    onSuccess: () => {
      toast.success('Question archived')
      setArchiveTarget(null)
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => toast.error('Could not archive question', getApiError(err).message),
  })

  const openNew = () => {
    const courseId = filterCourse || coursesQuery.data?.[0]?.id || ''
    setEditing(null)
    const base = emptyEditor(courseId)
    base.subjectId = filterSubject
    setDraft(base)
    setEditorError('')
    setEditorOpen(true)
  }
  const openEdit = (q: AdminQuestion) => {
    setEditing(q)
    setDraft(questionToDraft(q))
    setEditorError('')
    setEditorOpen(true)
  }
  const closeEditor = (open: boolean) => {
    if (!open && saveMutation.isPending) return
    setEditorOpen(open)
    if (!open && focusId) {
      const next = new URLSearchParams(searchParams)
      next.delete('focus')
      setSearchParams(next, { replace: true })
    }
  }

  // Open the import wizard with a preselected course and mock test when coming from the Mock Tests page.
  useEffect(() => {
    if (searchParams.get('import') !== '1') return
    const courseParam = searchParams.get('courseId') || ''
    const testParam = searchParams.get('mockTestId') || ''
    const key = `${courseParam}|${testParam}`
    if (importHandledRef.current === key) return
    importHandledRef.current = key
    setImportPreset({ courseId: courseParam, mockTestId: testParam })
    setImportOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('import'); next.delete('courseId'); next.delete('mockTestId')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  // Open the reported question directly when coming from the issues dashboard.
  useEffect(() => {
    if (!focusId || focusHandled.current === focusId || !canView) return
    focusHandled.current = focusId
    api.get<AdminQuestion>(`/admin/questions/${focusId}`)
      .then(({ data }) => openEdit(data))
      .catch((err) => {
        focusHandled.current = ''
        toast.error('Could not open reported question', getApiError(err).message)
      })
  }, [focusId, canView])

  const setOption = (idx: number, patch: Partial<OptionDraft>) => {
    setDraft((d) => ({ ...d, options: d.options.map((o, i) => (i === idx ? { ...o, ...patch } : o)) }))
  }
  const chooseCorrect = (idx: number) => {
    setDraft((d) => ({ ...d, options: d.options.map((o, i) => ({ ...o, correct: i === idx })) }))
  }
  const addOption = () => {
    setDraft((d) => (d.options.length >= 6 ? d : { ...d, options: [...d.options, { key: LETTERS[d.options.length], text: '', imageUrl: '', correct: false }] }))
  }
  const removeOption = (idx: number) => {
    setDraft((d) => {
      if (d.options.length <= 4) return d
      const remaining = d.options.filter((_, i) => i !== idx).map((o, i) => ({ ...o, key: LETTERS[i] }))
      return { ...d, options: remaining }
    })
  }

  const submit = () => {
    setEditorError('')
    if (!draft.subjectId) return setEditorError('Choose a subject.')
    if (draft.questionText.trim().length < 10) return setEditorError('Question text must be at least 10 characters.')
    if (!Number.isFinite(Number(draft.marks)) || Number(draft.marks) <= 0) return setEditorError('Marks must be greater than zero.')
    const filled = draft.options.filter((o) => o.text.trim().length > 0)
    if (filled.length < 4) return setEditorError('Enter text for at least four options (A–D).')
    const correctCount = filled.filter((o) => o.correct).length
    if (correctCount !== 1) return setEditorError('Mark exactly one option as the correct answer.')
    saveMutation.mutate()
  }

  const courses = coursesQuery.data || []
  const questions = questionsQuery.data || []
  const filterTests = filterTestsQuery.data || []
  const filterSubjects = filterSubjectsQuery.data || []
  const filterTopics = filterTopicsQuery.data || []
  const editorSubjects = editorSubjectsQuery.data || []
  const editorTopics = editorTopicsQuery.data || []
  const examOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of courses) if (c.examinationId) map.set(c.examinationId, c.examName || 'Examination')
    return [...map.entries()]
  }, [courses])
  const examCourses = filterExam ? courses.filter((c) => c.examinationId === filterExam) : courses
  const duplicateWarnings = useMemo(() => questions.filter((q) => q.duplicateHashExists).length, [questions])
  const hasActiveFilters = !!(filterExam || filterCourse || filterMockTest || filterSubject || filterTopic || filterLanguage || filterStatus || filterDifficulty || searchQuery || searchInput)
  const clearAllFilters = () => {
    setFilterExam(''); setFilterCourse(''); setFilterMockTest(''); setFilterSubject(''); setFilterTopic('')
    setFilterLanguage(''); setFilterStatus(''); setFilterDifficulty(''); setSearchInput(''); setSearchQuery('')
  }

  if (viewTab === 'issues') return <AdminIssuesPage />

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Question bank"
        description="Create, edit and publish objective questions with fixed answer keys and curated explanations. Questions are versioned; attempts keep their original snapshot."
        actions={
          <>
            <Button variant={viewTab === 'bank' ? 'primary' : 'secondary'} size="sm" onClick={() => { const n = new URLSearchParams(searchParams); n.delete('tab'); setSearchParams(n, { replace: true }) }}>Question bank</Button>
            <Button variant={viewTab === 'issues' ? 'primary' : 'secondary'} size="sm" onClick={() => { const n = new URLSearchParams(searchParams); n.set('tab', 'issues'); setSearchParams(n, { replace: true }) }}>Question issues</Button>
            {canManage && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}><FileUp size={15} /> Import</Button>
                <Button size="sm" onClick={openNew}><Plus size={15} /> New question</Button>
              </>
            )}
          </>
        }
      />

      {!canView ? (
        <Alert tone="warning">You do not have permission to view the question bank.</Alert>
      ) : (
        <>
          {/* Filters */}
          <div className="card mb-5 space-y-4 p-4">
            <form className="flex flex-col gap-3 lg:flex-row lg:items-end" onSubmit={(e) => { e.preventDefault(); setSearchQuery(searchInput.trim()) }}>
              <div className="min-w-0 flex-1">
                <label className="label" htmlFor="q-search">Search question text or question ID</label>
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <Input id="q-search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search text, source question ID or UUID…" className="pl-9" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="secondary">Search</Button>
                {hasActiveFilters && (
                  <Button type="button" variant="ghost" onClick={clearAllFilters}><X size={14} /> Clear all</Button>
                )}
              </div>
            </form>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Examination type" htmlFor="f-exam">
                <Select id="f-exam" value={filterExam} onChange={(e) => {
                  setFilterExam(e.target.value); setFilterCourse(''); setFilterMockTest(''); setFilterSubject(''); setFilterTopic('')
                }}>
                  <option value="">All examinations</option>
                  {examOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </Select>
              </Field>
              <Field label="Course" htmlFor="f-course">
                <Select id="f-course" value={filterCourse} onChange={(e) => {
                  setFilterCourse(e.target.value); setFilterMockTest(''); setFilterSubject(''); setFilterTopic('')
                }}>
                  <option value="">All courses</option>
                  {examCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Mock test number" htmlFor="f-mock">
                <Select id="f-mock" value={filterMockTest} onChange={(e) => {
                  const id = e.target.value
                  setFilterMockTest(id); setFilterSubject(''); setFilterTopic('')
                  const test = filterTests.find((t) => t.id === id)
                  if (test?.courseId && !filterCourse) setFilterCourse(test.courseId)
                }}>
                  <option value="">{filterCourse ? 'All mock tests' : 'All mock tests (all courses)'}</option>
                  {filterTests.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </Select>
              </Field>
              <Field label="Subject" htmlFor="f-subject">
                <Select id="f-subject" value={filterSubject} onChange={(e) => { setFilterSubject(e.target.value); setFilterTopic('') }} disabled={!filterCourse}>
                  <option value="">{filterCourse ? 'All subjects' : 'Choose a course first'}</option>
                  {filterSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Topic" htmlFor="f-topic">
                <Select id="f-topic" value={filterTopic} onChange={(e) => setFilterTopic(e.target.value)} disabled={!filterSubject}>
                  <option value="">{filterSubject ? 'All topics' : 'Choose a subject first'}</option>
                  {filterTopics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
              <Field label="Language" htmlFor="f-lang">
                <Select id="f-lang" value={filterLanguage} onChange={(e) => setFilterLanguage(e.target.value)}>
                  <option value="">All languages</option><option value="en">English</option><option value="te">తెలుగు</option>
                </Select>
              </Field>
              <Field label="Status" htmlFor="f-status">
                <Select id="f-status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                  <option value="">All statuses</option>
                  <option value="APPROVED">Approved</option><option value="DRAFT">Draft</option><option value="PENDING_REVIEW">Pending review</option><option value="ARCHIVED">Archived</option>
                </Select>
              </Field>
              <Field label="Difficulty" htmlFor="f-diff">
                <Select id="f-diff" value={filterDifficulty} onChange={(e) => setFilterDifficulty(e.target.value)}>
                  <option value="">All levels</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span><strong className="text-ink">{questions.length}</strong> question{questions.length === 1 ? '' : 's'} match the current filters.</span>
            {duplicateWarnings > 0 && <span className="font-semibold text-warning">{duplicateWarnings} question(s) have the same content hash as another question.</span>}
          </div>

          {questionsQuery.isLoading ? (
            <PageLoader label="Loading questions…" />
          ) : questionsQuery.isError ? (
            <Alert tone="danger" title="Could not load questions">{getApiError(questionsQuery.error).message}</Alert>
          ) : questions.length === 0 ? (
            <EmptyState icon={<FileSpreadsheet size={26} />} title="No questions match" description="Change the filters, or create / import questions for this subject." action={canManage ? <Button onClick={openNew}><Plus size={15} /> New question</Button> : undefined} />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead><tr><th>Question</th><th>Question ID</th><th>Subject / topic</th><th>Type</th><th>Marking</th><th>Status</th><th>Updated</th><th></th></tr></thead>
                  <tbody>
                    {questions.map((q) => (
                      <tr key={q.id}>
                        <td className="max-w-lg">
                          <p className={cn('text-sm font-semibold leading-relaxed', (q.language === 'te' || /[\u0C00-\u0C7F]/.test(q.questionText)) && 'font-telugu')}>{q.questionText.length > 170 ? `${q.questionText.slice(0, 170)}…` : q.questionText}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge tone="neutral">v{q.currentVersion}</Badge>
                            {q.language === 'te' && <Badge tone="accent">తెలుగు</Badge>}
                            {q.duplicateHashExists && <Badge tone="warning">Possible duplicate</Badge>}
                            {q.options.map((o) => o.correct && <Badge key={o.key} tone="success">Key: {o.key}</Badge>)}
                            {q.courseName && <span className="text-[0.68rem] font-semibold text-muted">{q.courseName}</span>}
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs font-semibold" title="Use this ID in Question Images">{q.sourceRef || '—'}</td>
                        <td className="text-xs">
                          <p className="font-bold">{q.subjectName}</p>
                          <p className="text-muted">{q.topicName || '—'}</p>
                        </td>
                        <td><DifficultyBadge difficulty={q.difficulty} /></td>
                        <td className="whitespace-nowrap text-xs">+{num(q.marks)} / −{num(q.negativeMarks)}</td>
                        <td><StatusBadge status={q.status} /></td>
                        <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(q.updatedAt)}</td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            {canManage && <Button variant="ghost" size="sm" onClick={() => openEdit(q)}><Pencil size={13} /> Edit</Button>}
                            {canManage && <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(q)}><Archive size={13} /></Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* -------- Editor modal -------- */}
      <Modal
        open={editorOpen}
        onOpenChange={closeEditor}
        title={editing ? 'Edit question' : 'New question'}
        description="The correct option and marks are fixed for scoring. Editing creates a new version; students' submitted results do not change."
        size="xl"
        footer={
          <>
            {editing && <span className="mr-auto text-xs font-semibold text-muted">Version {editing.currentVersion} → {editing.currentVersion + 1} on save</span>}
            <Button variant="secondary" onClick={() => closeEditor(false)} disabled={saveMutation.isPending}>Cancel</Button>
            <Button loading={saveMutation.isPending} onClick={submit}>{editing ? 'Save new version' : 'Create question'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {editorError && <Alert tone="danger">{editorError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Course" htmlFor="eq-course" required>
              <Select id="eq-course" value={draft.courseId} onChange={(e) => setDraft({ ...draft, courseId: e.target.value, subjectId: '', topicId: '' })}>
                <option value="">Select course…</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Subject" htmlFor="eq-subject" required>
              <Select id="eq-subject" value={draft.subjectId} onChange={(e) => setDraft({ ...draft, subjectId: e.target.value, topicId: '' })} disabled={!draft.courseId}>
                <option value="">{draft.courseId ? 'Select subject…' : 'Select a course first'}</option>
                {editorSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Topic" htmlFor="eq-topic">
              <Select id="eq-topic" value={draft.topicId} onChange={(e) => setDraft({ ...draft, topicId: e.target.value })} disabled={!draft.subjectId}>
                <option value="">No topic</option>
                {editorTopics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Language" htmlFor="eq-lang" required>
              <Select id="eq-lang" value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value as 'en' | 'te' })}>
                <option value="en">English</option><option value="te">తెలుగు</option>
              </Select>
            </Field>
            <Field label="Difficulty" htmlFor="eq-diff" required>
              <Select id="eq-diff" value={draft.difficulty} onChange={(e) => setDraft({ ...draft, difficulty: e.target.value as EditorDraft['difficulty'] })}>
                <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
              </Select>
            </Field>
            <Field label="Marks (correct)" htmlFor="eq-marks" required>
              <Input id="eq-marks" type="number" min={0} step="0.01" value={draft.marks} onChange={(e) => setDraft({ ...draft, marks: e.target.value })} />
            </Field>
            <Field label="Negative marks" htmlFor="eq-neg" required>
              <Input id="eq-neg" type="number" min={0} step="0.01" value={draft.negativeMarks} onChange={(e) => setDraft({ ...draft, negativeMarks: e.target.value })} />
            </Field>
          </div>
          <Field label="Question text" htmlFor="eq-text" required hint={`${draft.questionText.length}/6000 characters`}>
            <Textarea id="eq-text" rows={4} value={draft.questionText} onChange={(e) => setDraft({ ...draft, questionText: e.target.value })} maxLength={6000} className={cn((draft.language === 'te' || /[\u0C00-\u0C7F]/.test(draft.questionText)) && 'font-telugu')} />
          </Field>
          <Field label="Question image" htmlFor="eq-img" hint="Optional. Paste an image URL or upload a picture from your computer.">
            <div className="flex flex-wrap gap-2">
              <Input id="eq-img" value={draft.questionImageUrl} onChange={(e) => setDraft({ ...draft, questionImageUrl: e.target.value })} maxLength={1000} placeholder="https://… or uploaded image URL" className="flex-1" />
              <label className="btn btn-secondary btn-sm cursor-pointer">
                Upload image
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    const form = new FormData(); form.append('file', file)
                    const res = await api.post<{ url: string }>('/admin/questions/image', form, { headers: { 'Content-Type': 'multipart/form-data' } })
                    setDraft((d) => ({ ...d, questionImageUrl: res.data.url }))
                    toast.success('Image uploaded', 'The question image URL was filled in for you.')
                  } catch (err) {
                    toast.error('Could not upload image', getApiError(err).message)
                  } finally {
                    e.target.value = ''
                  }
                }} />
              </label>
            </div>
            {draft.questionImageUrl && <img src={draft.questionImageUrl} alt="Question preview" className="mt-2 max-h-40 rounded-xl border border-line object-contain" />}
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="label mb-0">Answer options <span className="text-primary">*</span></p>
              <span className="text-xs text-muted">Select the radio button next to the single correct option.</span>
            </div>
            <div className="space-y-2.5">
              {draft.options.map((o, idx) => (
                <div key={idx} className={cn('flex items-start gap-2.5 rounded-xl border p-2.5', o.correct ? 'border-success/50 bg-success-soft/35' : 'border-line bg-surface')}>
                  <button type="button" onClick={() => chooseCorrect(idx)} className={cn('mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-colors', o.correct ? 'border-success bg-success text-white' : 'border-line-strong text-muted hover:border-primary')} aria-label={`Mark option ${o.key} as correct`} aria-pressed={o.correct} title="Mark as correct">
                    {o.key}
                  </button>
                  <div className="min-w-0 flex-1 space-y-2">
                    <Input value={o.text} onChange={(e) => setOption(idx, { text: e.target.value })} placeholder={`Option ${o.key} text`} aria-label={`Option ${o.key} text`} maxLength={2000} className={cn((draft.language === 'te' || /[\u0C00-\u0C7F]/.test(o.text)) && 'font-telugu')} />
                    <Input value={o.imageUrl} onChange={(e) => setOption(idx, { imageUrl: e.target.value })} placeholder="Option image URL (optional)" aria-label={`Option ${o.key} image URL`} maxLength={1000} />
                  </div>
                  {draft.options.length > 4 && (
                    <button type="button" className="mt-1.5 rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => removeOption(idx)} aria-label={`Remove option ${o.key}`} title="Remove option"><Trash2 size={15} /></button>
                  )}
                </div>
              ))}
            </div>
            {draft.options.length < 6 && <Button variant="ghost" size="sm" className="mt-2" onClick={addOption}><Plus size={14} /> Add option (up to 6)</Button>}
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_0.6fr]">
            <Field label="Question ID (for image linking)" htmlFor="eq-source" hint="Leave empty to generate a new ID automatically. Use this ID in Question Images.">
              <Input id="eq-source" value={draft.sourceRef} onChange={(e) => setDraft({ ...draft, sourceRef: e.target.value })} maxLength={300} />
            </Field>
            <Field label="Status" htmlFor="eq-status" required hint="Only approved questions should be used in live tests.">
              <Select id="eq-status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as EditorDraft['status'] })}>
                <option value="DRAFT">Draft</option><option value="PENDING_REVIEW">Pending review</option><option value="APPROVED">Approved</option><option value="ARCHIVED">Archived</option>
              </Select>
            </Field>
          </div>
          <Field label="Curated explanation" htmlFor="eq-exp" hint="Shown to students in answer review. Optional — AI explanations can supplement it.">
            <Textarea id="eq-exp" rows={4} value={draft.explanation} onChange={(e) => setDraft({ ...draft, explanation: e.target.value })} maxLength={12000} className={cn((draft.language === 'te' || /[\u0C00-\u0C7F]/.test(draft.explanation)) && 'font-telugu')} />
          </Field>

          {editing && (
            <details className="rounded-2xl border border-line bg-surface-2/40 p-4" open>
              <summary className="cursor-pointer text-sm font-bold text-ink">Edit history ({historyQuery.data?.length ?? 0} saved version{(historyQuery.data?.length ?? 0) === 1 ? '' : 's'})</summary>
              <div className="mt-3 space-y-3">
                {historyQuery.isLoading ? (
                  <p className="text-xs text-muted">Loading edit history…</p>
                ) : historyQuery.isError ? (
                  <p className="text-xs font-semibold text-danger">{getApiError(historyQuery.error).message}</p>
                ) : (historyQuery.data || []).length === 0 ? (
                  <p className="text-xs text-muted">No previous versions are recorded yet. This save will create version {editing.currentVersion + 1}.</p>
                ) : (
                  [...(historyQuery.data || [])].sort((a, b) => a.versionNo - b.versionNo).map((v) => {
                    const s = v.snapshot || {}
                    const options = s.options || []
                    const correct = options.filter((o) => o.correct).map((o) => o.key).join(', ') || '—'
                    return (
                      <div key={v.id} className="rounded-xl border border-line bg-surface p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-ink">Version {v.versionNo}</span>
                          <span className="text-muted">{formatDateTime(v.createdAt)}{v.changedByName || v.changedBy ? ` · ${v.changedByName || v.changedBy}` : ''}</span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 font-semibold leading-relaxed text-ink-soft">{s.questionText || '—'}</p>
                        <p className="mt-1 text-muted">Answer key: <strong className="text-success">{correct}</strong>{s.difficulty ? ` · ${s.difficulty}` : ''}{s.language ? ` · ${s.language}` : ''}</p>
                        {options.length > 0 && (
                          <p className="mt-1 text-muted">{options.map((o) => `${o.key}: ${o.text}`).join(' | ')}</p>
                        )}
                        {s.explanation && <p className="mt-1 line-clamp-2 text-muted">Explanation: {s.explanation}</p>}
                      </div>
                    )
                  })
                )}
              </div>
            </details>
          )}
        </div>
      </Modal>

      <ImportModal open={importOpen} onOpenChange={setImportOpen} courses={courses} initialCourseId={importPreset.courseId} initialMockTestId={importPreset.mockTestId} onDone={() => qc.invalidateQueries({ queryKey: ['admin-questions'] })} />

      <ConfirmDialog
        open={!!archiveTarget}
        onOpenChange={(v) => !v && setArchiveTarget(null)}
        title="Archive this question?"
        description="Archived questions are removed from new tests and the active bank. Existing attempts keep their original snapshot and remain reviewable."
        confirmLabel="Archive question"
        loading={archiveMutation.isPending}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
      />
    </div>
  )
}
