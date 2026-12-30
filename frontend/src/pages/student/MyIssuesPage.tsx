import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Clock3 } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import type { QuestionIssue } from '../../lib/types'
import { formatDateTime } from '../../lib/utils'
import { Alert, Badge, EmptyState, PageHeader, PageLoader, StatusBadge } from '../../components/ui'
import { issueCategoryLabel } from '../../components/IssueReportModal'

export default function MyIssuesPage() {
  const query = useQuery({
    queryKey: ['my-issues'],
    queryFn: async () => (await api.get<QuestionIssue[]>('/issues/mine')).data,
  })

  const issues = query.data || []

  return (
    <div>
      <PageHeader
        eyebrow="Support"
        title="My reported questions"
        description="Track the questions you reported during mock tests or answer review. Admin status and resolution notes appear here."
      />

      {query.isLoading ? (
        <PageLoader label="Loading your reports…" />
      ) : query.isError ? (
        <Alert tone="danger" title="Could not load your reports">{getApiError(query.error).message}</Alert>
      ) : issues.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle size={26} />}
          title="No question reports yet"
          description="Use 'Report question' during a live test or in answer review to raise an issue. You will get a reference ID to track it here."
        />
      ) : (
        <div className="space-y-4">
          {issues.map((issue) => (
            <article key={issue.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-primary-soft px-2.5 py-1 font-mono text-xs font-extrabold text-primary">{issue.referenceId}</span>
                    <StatusBadge status={issue.status} />
                    <Badge tone="neutral">{issueCategoryLabel(issue.issueCategory)}</Badge>
                  </div>
                  <p className="mt-3 text-sm font-semibold leading-relaxed text-ink">{issue.questionText || 'Question snapshot unavailable'}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>Mock Test: <strong className="text-ink">{issue.mockTestNumber}</strong></span>
                    <span>Question ID: <strong className="font-mono text-ink">{issue.questionRef}</strong></span>
                    {issue.mockTestTitle && <span>{issue.mockTestTitle}</span>}
                    <span className="inline-flex items-center gap-1"><Clock3 size={12} /> {formatDateTime(issue.createdAt)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-line bg-surface-2/50 p-3.5 text-sm leading-relaxed text-ink-soft">
                <p className="mb-1 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">Your description</p>
                {issue.description}
              </div>
              {(issue.status === 'RESOLVED' || issue.status === 'REJECTED') && (
                <div className={`mt-3 rounded-xl border p-3.5 text-sm leading-relaxed ${issue.status === 'RESOLVED' ? 'border-success/35 bg-success-soft/50' : 'border-line bg-surface-2/40'}`}>
                  <p className="mb-1 flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">
                    {issue.status === 'RESOLVED' ? <CheckCircle2 size={13} className="text-success" /> : <AlertTriangle size={13} />}
                    Resolution note
                  </p>
                  <p className="text-ink-soft">{issue.resolutionNote || (issue.status === 'RESOLVED' ? 'The exam team reviewed and corrected this question.' : 'The exam team reviewed this report and did not find an error.')}</p>
                  {issue.resolvedAt && <p className="mt-1 text-xs text-muted">Updated {formatDateTime(issue.resolvedAt)}{issue.resolvedBy ? ` by ${issue.resolvedBy}` : ''}</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
