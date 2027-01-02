import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, BookmarkX, Check, Lightbulb } from 'lucide-react'
import { api, getApiError, resolveAssetUrl } from '../../lib/api'
import { useToast } from '../../components/toast'
import type { BookmarkView } from '../../lib/types'
import { formatDate } from '../../lib/utils'
import { Alert, Badge, Button, EmptyState, MarkdownLite, PageHeader, PageLoader } from '../../components/ui'

export default function BookmarksPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const query = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => (await api.get<BookmarkView[]>('/bookmarks')).data,
  })
  const removeMutation = useMutation({
    mutationFn: async (questionId: string) => api.delete(`/bookmarks/${questionId}`),
    onSuccess: () => {
      toast.success('Bookmark removed')
      qc.invalidateQueries({ queryKey: ['bookmarks'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => toast.error('Could not remove bookmark', getApiError(err).message),
  })

  if (query.isLoading) return <PageLoader label="Loading your bookmarks…" />
  if (query.isError) return <Alert tone="danger" title="Could not load bookmarks">{getApiError(query.error).message}</Alert>

  const bookmarks = query.data || []

  return (
    <div>
      <PageHeader
        eyebrow="Saved for later"
        title="Bookmarks"
        description="Questions you saved during solution reviews. Revisit them before the exam to make sure the concept has truly stuck."
        actions={<Link to="/app/courses" className="btn btn-secondary btn-sm">Go to my courses</Link>}
      />

      {bookmarks.length === 0 ? (
        <EmptyState
          icon={<Bookmark size={26} />}
          title="Nothing bookmarked yet"
          description="When reviewing a test result, tap the bookmark icon on any question to save it here along with its correct answer and explanation."
          action={<Link to="/app/results" className="btn btn-primary">Open my results</Link>}
        />
      ) : (
        <div className="space-y-5">
          {bookmarks.map((b) => (
            <article key={b.questionId} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">{b.subjectName}{b.topicName ? ` · ${b.topicName}` : ''}</Badge>
                  <Badge tone="neutral">{b.language === 'te' ? 'తెలుగు' : 'English'}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted">Saved {formatDate(b.bookmarkedAt)}</span>
                  <Button variant="ghost" size="sm" loading={removeMutation.isPending && removeMutation.variables === b.questionId} onClick={() => removeMutation.mutate(b.questionId)}>
                    <BookmarkX size={14} /> Remove
                  </Button>
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <p className={`text-pretty text-[0.98rem] font-semibold leading-relaxed ${b.language === 'te' || /[\u0C00-\u0C7F]/.test(b.questionText) ? 'font-telugu' : ''}`}>{b.questionText}</p>
                {b.questionImageUrl && <img src={resolveAssetUrl(b.questionImageUrl)} alt="Question figure" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} className="mt-3 max-h-72 w-auto max-w-full rounded-xl border border-line object-contain" />}
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {b.options.map((opt) => {
                    const correct = b.correctKeys.includes(opt.key)
                    return (
                      <div key={opt.key} className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm ${correct ? 'border-success/60 bg-success-soft/60' : 'border-line bg-surface'}`}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-extrabold ${correct ? 'bg-success text-white' : 'bg-surface-2 text-ink-soft'}`}>{opt.key}</span>
                        <span className={`min-w-0 flex-1 leading-relaxed ${/[\u0C00-\u0C7F]/.test(opt.text) ? 'font-telugu' : ''}`}>{opt.text}</span>
                        {correct && <Check size={16} className="mt-0.5 shrink-0 text-success" />}
                      </div>
                    )
                  })}
                </div>
                <div className="mt-4 rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-muted"><Lightbulb size={14} className="text-gold" /> Explanation</p>
                  {b.explanation ? (
                    <MarkdownLite text={b.explanation} />
                  ) : (
                    <p className="text-sm text-muted">No curated explanation is attached. Open the test result to request an AI explanation for this question.</p>
                  )}
                </div>
                {b.sourceRef && <p className="mt-3 text-xs text-muted">Reference: {b.sourceRef}</p>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
