import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Send } from 'lucide-react'
import { api, getApiError } from '../lib/api'
import type { QuestionIssue } from '../lib/types'
import { Alert, Button, Field, Input, Modal, Select, Textarea } from './ui'

export const ISSUE_CATEGORIES = [
  { value: 'INCORRECT_QUESTION', label: 'Incorrect question' },
  { value: 'INCORRECT_ANSWER', label: 'Incorrect answer' },
  { value: 'INCORRECT_EXPLANATION', label: 'Incorrect explanation' },
  { value: 'MISSING_OPTION', label: 'Missing option' },
  { value: 'DUPLICATE_QUESTION', label: 'Duplicate question' },
  { value: 'SUBJECT_TOPIC_MISMATCH', label: 'Subject / topic mismatch' },
  { value: 'OTHER', label: 'Other' },
] as const

export function issueCategoryLabel(value: string) {
  return ISSUE_CATEGORIES.find((c) => c.value === value)?.label || value.replace(/_/g, ' ').toLowerCase()
}

export function mockTestNumberFromTitle(title?: string | null, fallback = '') {
  if (!title) return fallback
  const match = title.match(/mock\s*(?:test)?\s*[-–]?\s*(\d{1,3})/i)
  return match ? match[1] : title
}

export function IssueReportModal({
  open,
  onOpenChange,
  attemptId,
  questionId,
  questionRef,
  mockTestNumber,
  mockTestTitle,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  attemptId: string
  questionId: string
  questionRef?: string
  mockTestNumber?: string
  mockTestTitle?: string
}) {
  const qc = useQueryClient()
  const [mockNumber, setMockNumber] = useState('')
  const [category, setCategory] = useState<string>('INCORRECT_ANSWER')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState<QuestionIssue | null>(null)

  useEffect(() => {
    if (open) {
      setMockNumber(mockTestNumber || '')
      setCategory('INCORRECT_ANSWER')
      setDescription('')
      setError('')
      setSubmitted(null)
    }
  }, [open, mockTestNumber, questionId])

  const mutation = useMutation({
    mutationFn: async () =>
      (await api.post<QuestionIssue>('/issues', {
        attemptId,
        questionId,
        mockTestNumber: mockNumber.trim(),
        issueCategory: category,
        description: description.trim(),
      })).data,
    onSuccess: (data) => {
      setSubmitted(data)
      setError('')
      qc.invalidateQueries({ queryKey: ['my-issues'] })
      qc.invalidateQueries({ queryKey: ['admin-issues'] })
    },
    onError: (err) => setError(getApiError(err).message),
  })

  const submit = () => {
    setError('')
    if (!attemptId) return setError('Open the mock test or its result before reporting a question.')
    if (!questionId) return setError('Question ID is missing. Close this window and try again.')
    if (!mockNumber.trim()) return setError('Mock Test Number is required. Enter it before submitting.')
    if (!category) return setError('Choose an issue category.')
    if (description.trim().length < 5) return setError('Describe the problem in at least 5 characters.')
    mutation.mutate()
  }

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
      title={submitted ? 'Issue reported' : 'Report question / Raise an issue'}
      description={submitted ? undefined : 'Tell us what is wrong with this question. The exam team will review it.'}
      size="md"
      footer={
        submitted ? (
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button loading={mutation.isPending} onClick={submit} disabled={!mockNumber.trim() || description.trim().length < 5}>
              <Send size={14} /> Submit issue
            </Button>
          </>
        )
      }
    >
      {submitted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-success/35 bg-success-soft/60 p-4">
            <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-success" />
            <div>
              <p className="text-sm font-bold text-ink">Your report was saved successfully.</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">Share this reference ID with support if you need an update.</p>
            </div>
          </div>
          <dl className="space-y-2 rounded-2xl border border-line p-4 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Reference ID</dt><dd className="font-mono font-extrabold text-primary">{submitted.referenceId}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Mock Test Number</dt><dd className="font-semibold">{submitted.mockTestNumber}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Question ID</dt><dd className="max-w-[16rem] truncate font-mono text-xs font-semibold" title={submitted.questionRef}>{submitted.questionRef}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Category</dt><dd className="text-right font-semibold">{issueCategoryLabel(submitted.issueCategory)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd className="font-semibold text-warning">Open</dd></div>
          </dl>
          <p className="text-xs leading-relaxed text-muted">You can follow the status and any admin resolution note under <strong className="text-ink">My reports</strong> in the student dashboard.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {error && <Alert tone="danger" title="Could not submit issue">{error}</Alert>}
          <div className="rounded-2xl border border-line bg-surface-2/50 p-4 text-xs leading-relaxed text-ink-soft">
            <p className="flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-warning" /> Check the Mock Test Number and Question ID below. They are filled automatically from this attempt. You can correct the mock test number if needed.</p>
          </div>
          {mockTestTitle && <p className="text-xs font-semibold text-muted">Exam: <span className="text-ink">{mockTestTitle}</span></p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mock Test Number" htmlFor="issue-mock" required hint="Example: 9 or 10">
              <Input id="issue-mock" value={mockNumber} onChange={(e) => setMockNumber(e.target.value)} maxLength={120} placeholder="Enter mock test number" />
            </Field>
            <Field label="Question ID" htmlFor="issue-question" required hint="Filled from the question in this attempt.">
              <Input id="issue-question" value={questionRef || questionId} readOnly className="font-mono text-xs" />
            </Field>
          </div>
          <Field label="Issue category" htmlFor="issue-category" required>
            <Select id="issue-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {ISSUE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label="Describe the problem" htmlFor="issue-description" required hint={`${description.length}/4000 characters`}>
            <Textarea id="issue-description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} placeholder="Explain what is wrong with the question, options, answer key or explanation." />
          </Field>
        </div>
      )}
    </Modal>
  )
}
