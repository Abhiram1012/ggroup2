import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ExternalLink, RefreshCw, X } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, QuestionIssue } from '../../lib/types'
import { formatDateTime } from '../../lib/utils'
import { Alert, Badge, Button, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Textarea } from '../../components/ui'
import { ISSUE_CATEGORIES, issueCategoryLabel, mockTestNumberFromTitle } from '../../components/IssueReportModal'

const STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']

export default function AdminIssuesPage() {
  const { can } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const canView = can('QUESTION_MANAGE') || can('SUPPORT_MANAGE') || can('TEST_MANAGE')
  const canUpdate = can('QUESTION_MANAGE') || can('SUPPORT_MANAGE')

  const [courseId, setCourseId] = useState('')
  const [mockTestNumber, setMockTestNumber] = useState('')
  const [questionId, setQuestionId] = useState('')
  const [status, setStatus] = useState('')
  const [applied, setApplied] = useState({ courseId: '', mockTestNumber: '', questionId: '', status: '' })
  const [editing, setEditing] = useState<QuestionIssue | null>(null)
  const [draftStatus, setDraftStatus] = useState('OPEN')
  const [resolutionNote, setResolutionNote] = useState('')
  const [formError, setFormError] = useState('')

  const coursesQuery = useQuery({
    queryKey: ['admin-courses'],
    queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data,
    enabled: canView,
  })
  const testsQuery = useQuery({
    queryKey: ['admin-mock-tests', courseId],
    queryFn: async () => (await api.get<{ id: string; title: string }[]>('/admin/mock-tests', { params: courseId ? { courseId } : {} })).data,
    enabled: canView,
  })

  const issuesQuery = useQuery({
    queryKey: ['admin-issues', applied],
    queryFn: async () => (await api.get<QuestionIssue[]>('/admin/issues', {
      params: {
        courseId: applied.courseId || undefined,
        mockTestNumber: applied.mockTestNumber || undefined,
        questionId: applied.questionId || undefined,
        status: applied.status || undefined,
      },
    })).data,
    enabled: canView,
  })

  const updateMutation = useMutation({
    mutationFn: async () => (await api.put<QuestionIssue>(`/admin/issues/${editing!.id}`, { status: draftStatus, resolutionNote: resolutionNote.trim() || undefined })).data,
    onSuccess: (data) => {
      toast.success('Issue updated', `${data.referenceId} is now ${data.status.replace('_', ' ').toLowerCase()}.`)
      setEditing(null)
      setFormError('')
      qc.invalidateQueries({ queryKey: ['admin-issues'] })
      qc.invalidateQueries({ queryKey: ['my-issues'] })
    },
    onError: (err) => setFormError(getApiError(err).message),
  })

  const issues = issuesQuery.data || []
  const courses = coursesQuery.data || []
  const countByStatus = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const issue of issues) counts[issue.status] = (counts[issue.status] || 0) + 1
    return counts
  }, [issues])

  const applyFilters = () => setApplied({ courseId, mockTestNumber: mockTestNumber.trim(), questionId: questionId.trim(), status })
  const clearFilters = () => {
    setCourseId(''); setMockTestNumber(''); setQuestionId(''); setStatus('')
    setApplied({ courseId: '', mockTestNumber: '', questionId: '', status: '' })
  }
  const openIssue = (issue: QuestionIssue) => {
    setEditing(issue)
    setDraftStatus(issue.status)
    setResolutionNote(issue.resolutionNote || '')
    setFormError('')
  }

  if (!canView) {
    return (
      <div>
        <PageHeader eyebrow="Content" title="Question issues" description="Review question reports submitted by students." />
        <Alert tone="warning">You do not have permission to view question issues.</Alert>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Question issues"
        description="Review questions reported by students, open the question to correct it, and update the resolution status and notes."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED'].map((s) => (
          <div key={s} className="rounded-xl border border-line bg-surface px-4 py-3">
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">{s.replace('_', ' ')}</p>
            <p className="font-display mt-1 text-2xl font-semibold">{countByStatus[s] || 0}</p>
          </div>
        ))}
        <div className="rounded-xl border border-primary/30 bg-primary-soft/50 px-4 py-3">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.08em] text-primary">Showing</p>
          <p className="font-display mt-1 text-2xl font-semibold text-primary">{issues.length}</p>
        </div>
      </div>

      <form className="card mb-5 space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); applyFilters() }}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Course" htmlFor="iss-course">
            <Select id="iss-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">All courses</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Mock test" htmlFor="iss-mock">
            <Select id="iss-mock" value={mockTestNumber} onChange={(e) => setMockTestNumber(e.target.value)}>
              <option value="">All mock tests</option>
              {(testsQuery.data || []).map((t) => {
                const number = mockTestNumberFromTitle(t.title)
                return <option key={t.id} value={number}>{t.title}</option>
              })}
            </Select>
          </Field>
          <Field label="Question ID" htmlFor="iss-question">
            <Input id="iss-question" value={questionId} onChange={(e) => setQuestionId(e.target.value)} placeholder="e.g. PRE-IH-M09-001" maxLength={300} />
          </Field>
          <Field label="Issue status" htmlFor="iss-status">
            <Select id="iss-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary" size="sm"><RefreshCw size={14} /> Apply filters</Button>
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><X size={14} /> Clear</Button>
        </div>
      </form>

      {issuesQuery.isLoading ? (
        <PageLoader label="Loading issues…" />
      ) : issuesQuery.isError ? (
        <Alert tone="danger" title="Could not load issues">{getApiError(issuesQuery.error).message}</Alert>
      ) : issues.length === 0 ? (
        <EmptyState icon={<AlertTriangle size={26} />} title="No question issues match" description="Try a different filter. New student reports appear here immediately." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Reference</th><th>Student</th><th>Mock / Question</th><th>Category &amp; description</th><th>Status</th><th>Submitted</th><th></th></tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr key={issue.id}>
                    <td className="align-top">
                      <p className="font-mono text-xs font-extrabold text-primary">{issue.referenceId}</p>
                      {issue.courseName && <p className="mt-1 text-[0.68rem] text-muted">{issue.courseName}</p>}
                    </td>
                    <td className="align-top text-xs">
                      <p className="font-bold">{issue.studentName}</p>
                      <p className="text-muted">{issue.studentEmail}</p>
                    </td>
                    <td className="align-top text-xs">
                      <p className="font-bold">Mock {issue.mockTestNumber}</p>
                      <p className="max-w-[12rem] truncate font-mono text-[0.68rem] text-muted" title={issue.questionRef}>{issue.questionRef}</p>
                    </td>
                    <td className="max-w-sm align-top text-xs">
                      <Badge tone="neutral">{issueCategoryLabel(issue.issueCategory)}</Badge>
                      <p className="mt-1.5 leading-relaxed text-ink-soft">{issue.description}</p>
                      {issue.questionText && <p className="mt-1.5 line-clamp-2 text-[0.68rem] text-muted">{issue.questionText}</p>}
                    </td>
                    <td className="align-top">
                      <StatusBadge status={issue.status} />
                      {issue.resolutionNote && <p className="mt-1 max-w-[12rem] text-[0.68rem] leading-relaxed text-muted">{issue.resolutionNote}</p>}
                    </td>
                    <td className="whitespace-nowrap align-top text-xs text-muted">{formatDateTime(issue.createdAt)}</td>
                    <td className="align-top">
                      <div className="flex flex-col items-end gap-1.5">
                        <Link to={`/admin/questions?focus=${issue.questionId}`} className="btn btn-ghost btn-sm whitespace-nowrap"><ExternalLink size={13} /> Open question</Link>
                        {canUpdate && <Button variant="secondary" size="sm" onClick={() => openIssue(issue)}>Update status</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={!!editing}
        onOpenChange={(v) => !updateMutation.isPending && !v && setEditing(null)}
        title={editing ? `Update issue ${editing.referenceId}` : 'Update issue'}
        description={editing ? `Mock ${editing.mockTestNumber} · ${editing.questionRef}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={updateMutation.isPending}>Cancel</Button>
            <Button loading={updateMutation.isPending} onClick={() => { setFormError(''); updateMutation.mutate() }}>Save update</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && <Alert tone="danger">{formError}</Alert>}
          {editing && (
            <div className="rounded-xl border border-line bg-surface-2/50 p-3.5 text-xs leading-relaxed text-ink-soft">
              <p className="font-bold text-ink">{issueCategoryLabel(editing.issueCategory)}</p>
              <p className="mt-1">{editing.description}</p>
            </div>
          )}
          <Field label="Status" htmlFor="edit-issue-status" required>
            <Select id="edit-issue-status" value={draftStatus} onChange={(e) => setDraftStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </Select>
          </Field>
          <Field label="Resolution note" htmlFor="edit-issue-note" hint="Visible to the reporting student with the status.">
            <Textarea id="edit-issue-note" rows={4} value={resolutionNote} onChange={(e) => setResolutionNote(e.target.value)} maxLength={4000} placeholder="e.g. Corrected the answer key from B to C and updated the explanation." />
          </Field>
          {editing && (
            <Link to={`/admin/questions?focus=${editing.questionId}`} className="btn btn-secondary btn-sm"><ExternalLink size={14} /> Open reported question</Link>
          )}
        </div>
      </Modal>
    </div>
  )
}
