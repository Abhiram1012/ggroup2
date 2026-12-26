import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Flag,
  Megaphone,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminCourse, AdminQuestion, AiUsageSummary, AnnouncementAdmin, ExplanationAdminView, ExplanationReport } from '../../lib/types'
import { cn, formatDate, formatDateTime, num, prettyKey, timeAgo } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatCard, StatusBadge, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'

export default function AdminEngagementPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canAnnounce = can('ANNOUNCEMENT_MANAGE')
  const canAi = can('AI_REVIEW')

  /* ------------ announcements ------------ */
  const [annOpen, setAnnOpen] = useState(false)
  const [annDraft, setAnnDraft] = useState({ title: '', body: '', audienceType: 'ALL', courseId: '', publishNow: true })
  const [annError, setAnnError] = useState('')
  const [annDeactivate, setAnnDeactivate] = useState<AnnouncementAdmin | null>(null)

  /* ------------ explanations ------------ */
  const [expStatus, setExpStatus] = useState('')
  const [expEditing, setExpEditing] = useState<ExplanationAdminView | null>(null)
  const [expDraft, setExpDraft] = useState({ body: '', status: 'APPROVED' })
  const [expError, setExpError] = useState('')
  const [genQuestionId, setGenQuestionId] = useState('')
  const [genLanguage, setGenLanguage] = useState<'en' | 'te'>('en')

  /* ------------ reports ------------ */
  const [reportTarget, setReportTarget] = useState<ExplanationReport | null>(null)
  const [reportStatus, setReportStatus] = useState('RESOLVED')
  const [reportNote, setReportNote] = useState('')

  const coursesQuery = useQuery({ queryKey: ['admin-courses'], queryFn: async () => (await api.get<AdminCourse[]>('/admin/courses')).data })
  const annQuery = useQuery({ queryKey: ['admin-announcements'], queryFn: async () => (await api.get<AnnouncementAdmin[]>('/admin/announcements')).data, enabled: canAnnounce })
  const explanationsQuery = useQuery({
    queryKey: ['admin-explanations', expStatus],
    queryFn: async () => (await api.get<ExplanationAdminView[]>('/admin/explanations', { params: expStatus ? { status: expStatus } : {} })).data,
    enabled: canAi,
  })
  const bankQuery = useQuery({ queryKey: ['admin-questions-gen'], queryFn: async () => (await api.get<AdminQuestion[]>('/admin/questions')).data, enabled: canAi })
  const reportsQuery = useQuery({ queryKey: ['admin-reports'], queryFn: async () => (await api.get<ExplanationReport[]>('/admin/explanations/reports')).data, enabled: canAi })
  const usageQuery = useQuery({ queryKey: ['admin-ai-usage'], queryFn: async () => (await api.get<AiUsageSummary>('/admin/ai/usage')).data, enabled: canAi })

  const createAnnouncement = useMutation({
    mutationFn: async () => (await api.post('/admin/announcements', {
      title: annDraft.title.trim(), body: annDraft.body.trim(), audienceType: annDraft.audienceType,
      courseId: annDraft.audienceType === 'COURSE' ? annDraft.courseId || undefined : undefined, publishNow: annDraft.publishNow,
    })).data,
    onSuccess: () => {
      toast.success('Announcement published', 'Eligible students can see it on their dashboard and in notifications.')
      setAnnOpen(false)
      setAnnError('')
      qc.invalidateQueries({ queryKey: ['admin-announcements'] })
      qc.invalidateQueries({ queryKey: ['public-overview'] })
    },
    onError: (err) => setAnnError(getApiError(err).message),
  })
  const deactivateAnnouncement = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/announcements/${id}`)).data,
    onSuccess: () => {
      toast.success('Announcement deactivated')
      setAnnDeactivate(null)
      qc.invalidateQueries({ queryKey: ['admin-announcements'] })
    },
    onError: (err) => toast.error('Could not deactivate announcement', getApiError(err).message),
  })

  const saveExplanation = useMutation({
    mutationFn: async () => (await api.put(`/admin/explanations/${expEditing!.id}`, { body: expDraft.body.trim(), status: expDraft.status })).data,
    onSuccess: () => {
      toast.success('Explanation updated', 'The reviewed version is now used for students.')
      setExpEditing(null)
      setExpError('')
      qc.invalidateQueries({ queryKey: ['admin-explanations'] })
    },
    onError: (err) => setExpError(getApiError(err).message),
  })
  const generateExplanation = useMutation({
    mutationFn: async () => (await api.post('/admin/explanations/generate', { questionId: genQuestionId, language: genLanguage })).data,
    onSuccess: (data: { aiGenerated: boolean; provider?: string }) => {
      toast.success('Explanation generated', data.aiGenerated ? `Generated with ${data.provider || 'the AI provider'} for review.` : 'A study-guide explanation was generated (no live AI provider configured).')
      qc.invalidateQueries({ queryKey: ['admin-explanations'] })
      qc.invalidateQueries({ queryKey: ['admin-ai-usage'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => toast.error('Generation failed', getApiError(err).message),
  })

  const resolveReport = useMutation({
    mutationFn: async () => (await api.put(`/admin/explanations/reports/${reportTarget!.id}`, { status: reportStatus, note: reportNote.trim() || undefined })).data,
    onSuccess: () => {
      toast.success('Report updated')
      setReportTarget(null)
      setReportNote('')
      qc.invalidateQueries({ queryKey: ['admin-reports'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => toast.error('Could not update report', getApiError(err).message),
  })

  const courses = coursesQuery.data || []
  const announcements = annQuery.data || []
  const explanations = explanationsQuery.data || []
  const reports = reportsQuery.data || []
  const usage = usageQuery.data
  const openReports = reports.filter((r) => r.status === 'OPEN').length
  const questions = bankQuery.data || []
  const selectedQuestion = questions.find((q) => q.id === genQuestionId)

  return (
    <div>
      <PageHeader
        eyebrow="Engagement"
        title="AI & announcements"
        description="Publish platform announcements, review AI-generated explanations, resolve student reports and monitor AI usage and cost."
        actions={
          canAnnounce ? (
            <Button size="sm" onClick={() => { setAnnDraft({ title: '', body: '', audienceType: 'ALL', courseId: courses[0]?.id || '', publishNow: true }); setAnnError(''); setAnnOpen(true) }}>
              <Plus size={15} /> New announcement
            </Button>
          ) : undefined
        }
      />

      <Tabs defaultValue="announcements">
        <TabsList className="max-w-2xl">
          <TabsTrigger value="announcements"><Megaphone size={14} className="mr-1.5 inline" /> Announcements</TabsTrigger>
          <TabsTrigger value="explanations"><Sparkles size={14} className="mr-1.5 inline" /> Explanations</TabsTrigger>
          <TabsTrigger value="reports"><Flag size={14} className="mr-1.5 inline" /> Reports{openReports > 0 ? ` (${openReports})` : ''}</TabsTrigger>
          <TabsTrigger value="usage"><Activity size={14} className="mr-1.5 inline" /> AI usage</TabsTrigger>
        </TabsList>

        {/* ---------------- Announcements ---------------- */}
        <TabsContent value="announcements">
          {!canAnnounce ? (
            <Alert tone="warning">You do not have permission to manage announcements.</Alert>
          ) : annQuery.isLoading ? (
            <PageLoader label="Loading announcements…" />
          ) : annQuery.isError ? (
            <Alert tone="danger" title="Could not load announcements">{getApiError(annQuery.error).message}</Alert>
          ) : announcements.length === 0 ? (
            <EmptyState icon={<Megaphone size={26} />} title="No announcements yet" description="Publish exam alerts, new test releases or maintenance notices. Announcements appear on the landing page and/or the student dashboard." action={<Button onClick={() => { setAnnDraft({ title: '', body: '', audienceType: 'ALL', courseId: courses[0]?.id || '', publishNow: true }); setAnnError(''); setAnnOpen(true) }}><Plus size={15} /> Create announcement</Button>} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {announcements.map((a) => (
                <article key={a.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={a.audienceType === 'ALL' ? 'accent' : a.audienceType === 'COURSE' ? 'primary' : 'neutral'}>
                        {a.audienceType === 'ALL' ? 'Everyone' : a.audienceType === 'COURSE' ? (a.courseName || 'Course students') : 'Selected students'}
                      </Badge>
                      <Badge tone={a.active ? 'success' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge>
                    </div>
                    <span className="text-[0.7rem] text-muted">{a.publishedAt ? formatDateTime(a.publishedAt) : `Created ${formatDate(a.createdAt)}`}</span>
                  </div>
                  <h3 className="font-display mt-3 text-xl font-semibold leading-tight">{a.title}</h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.body}</p>
                  {a.active && (
                    <div className="mt-4 flex justify-end border-t border-line pt-3">
                      <Button variant="ghost" size="sm" onClick={() => setAnnDeactivate(a)}><Trash2 size={13} /> Deactivate</Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ---------------- Explanations ---------------- */}
        <TabsContent value="explanations">
          {!canAi ? (
            <Alert tone="warning">You need the AI review permission to view explanations.</Alert>
          ) : (
            <div className="space-y-5">
              <div className="card p-5">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles size={17} className="text-primary" /> Generate an explanation for review</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">Pick an existing question and language. Generated explanations are created from the fixed answer key and saved for review; students never wait on this action.</p>
                <div className="mt-4 grid gap-3 lg:grid-cols-[1.6fr_0.5fr_auto] lg:items-end">
                  <Field label="Question" htmlFor="gen-question">
                    <Select id="gen-question" value={genQuestionId} onChange={(e) => setGenQuestionId(e.target.value)}>
                      <option value="">Select a question…</option>
                      {questions.map((q) => (
                        <option key={q.id} value={q.id}>{q.language === 'te' ? '[తెలుగు] ' : ''}{q.questionText.length > 110 ? `${q.questionText.slice(0, 110)}…` : q.questionText}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Language" htmlFor="gen-language">
                    <Select id="gen-language" value={genLanguage} onChange={(e) => setGenLanguage(e.target.value as 'en' | 'te')}>
                      <option value="en">English</option><option value="te">తెలుగు</option>
                    </Select>
                  </Field>
                  <Button loading={generateExplanation.isPending} disabled={!genQuestionId} onClick={() => generateExplanation.mutate()}><Sparkles size={15} /> Generate</Button>
                </div>
                {selectedQuestion && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge tone="neutral">{selectedQuestion.subjectName}</Badge>
                    <Badge tone="neutral">{selectedQuestion.language === 'te' ? 'తెలుగు' : 'English'}</Badge>
                    <Badge tone={selectedQuestion.status === 'APPROVED' ? 'success' : 'warning'}>{selectedQuestion.status.replace('_', ' ')}</Badge>
                    <span>Official key: {selectedQuestion.options.filter((o) => o.correct).map((o) => o.key).join(', ')}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full sm:w-56">
                  <label className="label" htmlFor="exp-status">Review status</label>
                  <Select id="exp-status" value={expStatus} onChange={(e) => setExpStatus(e.target.value)}>
                    <option value="">All explanations</option>
                    <option value="APPROVED">Approved</option>
                    <option value="DRAFT">Draft (pending review)</option>
                    <option value="REJECTED">Rejected</option>
                  </Select>
                </div>
                <p className="text-xs text-muted">{explanations.length} explanation{explanations.length === 1 ? '' : 's'} · AI-generated content is marked and never changes answer keys.</p>
              </div>

              {explanationsQuery.isLoading ? (
                <PageLoader label="Loading explanations…" />
              ) : explanationsQuery.isError ? (
                <Alert tone="danger" title="Could not load explanations">{getApiError(explanationsQuery.error).message}</Alert>
              ) : explanations.length === 0 ? (
                <EmptyState icon={<Sparkles size={26} />} title="No explanations in this view" description="Explanations appear here when students request them or when you generate one above." />
              ) : (
                <div className="space-y-4">
                  {explanations.map((e) => (
                    <article key={e.id} className="card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={e.status === 'APPROVED' ? 'success' : e.status === 'REJECTED' ? 'danger' : 'warning'}>{prettyKey(e.status)}</Badge>
                          {e.aiGenerated ? <Badge tone="primary"><Sparkles size={11} /> AI-generated</Badge> : <Badge tone="accent">Study guide</Badge>}
                          <Badge tone="neutral">{e.language === 'te' ? 'తెలుగు' : 'English'}</Badge>
                          <Badge tone="neutral">{prettyKey(e.kind)}</Badge>
                          <span className="text-[0.68rem] font-semibold text-muted">{e.provider}{e.model ? ` · ${e.model}` : ''} · {timeAgo(e.updatedAt)}</span>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => { setExpEditing(e); setExpDraft({ body: e.body, status: e.status }); setExpError('') }}><Pencil size={13} /> Review / edit</Button>
                      </div>
                      <div className="mt-3 rounded-xl bg-surface-2/50 px-3.5 py-3">
                        <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted">Question</p>
                        <p className={cn('mt-1 text-sm font-semibold leading-relaxed', (e.language === 'te' || /[\u0C00-\u0C7F]/.test(e.questionText)) && 'font-telugu')}>{e.questionText}</p>
                      </div>
                      <p className={cn('mt-3 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft', (e.language === 'te' || /[\u0C00-\u0C7F]/.test(e.body)) && 'font-telugu')}>{e.body}</p>
                      <p className="mt-2 text-[0.68rem] text-muted">Created {formatDateTime(e.createdAt)}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* ---------------- Reports ---------------- */}
        <TabsContent value="reports">
          {!canAi ? (
            <Alert tone="warning">You need the AI review permission to view reports.</Alert>
          ) : reportsQuery.isLoading ? (
            <PageLoader label="Loading reports…" />
          ) : reportsQuery.isError ? (
            <Alert tone="danger" title="Could not load reports">{getApiError(reportsQuery.error).message}</Alert>
          ) : reports.length === 0 ? (
            <EmptyState icon={<Flag size={26} />} title="No reported explanations" description="When a student flags an AI explanation as wrong or confusing, it appears here for review." />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead><tr><th>Question</th><th>Student's reason</th><th>Status</th><th>Reported</th><th></th></tr></thead>
                  <tbody>
                    {reports.map((r) => (
                      <tr key={r.id}>
                        <td className="max-w-sm"><p className="text-xs font-semibold leading-relaxed">{r.questionText || 'Question unavailable'}</p><p className="mt-1 font-mono text-[0.65rem] text-muted">{r.explanationId.slice(0, 8)}</p></td>
                        <td className="max-w-sm text-xs leading-relaxed text-ink-soft">{r.reason}{r.resolutionNote && <p className="mt-1.5 rounded-lg bg-surface-2 px-2.5 py-2 text-[0.7rem] text-muted"><strong>Resolution:</strong> {r.resolutionNote}</p>}</td>
                        <td><StatusBadge status={r.status} /></td>
                        <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(r.createdAt)}</td>
                        <td className="text-right">
                          {r.status === 'OPEN' ? (
                            <Button variant="secondary" size="sm" onClick={() => { setReportTarget(r); setReportStatus('RESOLVED'); setReportNote('') }}>Resolve</Button>
                          ) : (
                            <Button variant="ghost" size="sm" onClick={() => { setReportTarget(r); setReportStatus(r.status); setReportNote(r.resolutionNote || '') }}>Reopen / edit</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </TabsContent>

        {/* ---------------- AI usage ---------------- */}
        <TabsContent value="usage">
          {!canAi ? (
            <Alert tone="warning">You need the AI review permission to view usage.</Alert>
          ) : usageQuery.isLoading ? (
            <PageLoader label="Loading AI usage…" />
          ) : usageQuery.isError || !usage ? (
            <Alert tone="danger" title="Could not load AI usage">{getApiError(usageQuery.error).message}</Alert>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard label="Requests (24h)" value={usage.requestsLast24h} icon={<Activity size={17} />} tone="primary" />
                <StatCard label="Requests this month" value={usage.requestsThisMonth} hint={`${usage.totalRequests} all time`} icon={<Sparkles size={17} />} tone="accent" />
                <StatCard label="Estimated cost this month" value={`$${Number(usage.estimatedCostThisMonth ?? 0).toFixed(4)}`} hint="Based on configured provider pricing" icon={<Flag size={17} />} tone="gold" />
                <StatCard label="Tokens this month" value={`${((usage.promptTokensThisMonth || 0) + (usage.completionTokensThisMonth || 0)).toLocaleString('en-IN')}`} hint={`${(usage.promptTokensThisMonth || 0).toLocaleString('en-IN')} in · ${(usage.completionTokensThisMonth || 0).toLocaleString('en-IN')} out`} icon={<CheckCircle2 size={17} />} tone="success" />
              </div>

              <Alert tone="info">AI usage is logged per request with provider, model, token counts, latency, success flag and estimated USD cost. No prompt or answer text is stored in the usage log.</Alert>

              <section className="card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <h2 className="font-display text-lg font-semibold">Recent AI requests</h2>
                  <span className="text-xs text-muted">{usage.recent.length} shown</span>
                </div>
                {usage.recent.length === 0 ? (
                  <div className="px-5 py-9 text-center text-sm text-muted">No AI requests have been recorded yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="table-base">
                      <thead><tr><th>When</th><th>Feature</th><th>Provider / model</th><th>Language</th><th>Tokens</th><th>Latency</th><th>Est. cost</th><th>Result</th></tr></thead>
                      <tbody>
                        {usage.recent.map((log) => (
                          <tr key={log.id}>
                            <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(log.createdAt)}</td>
                            <td className="text-xs font-bold">{prettyKey(log.feature)}</td>
                            <td className="text-xs">{log.provider}{log.model ? <p className="text-[0.68rem] text-muted">{log.model}</p> : null}</td>
                            <td className="text-xs">{log.language || '—'}</td>
                            <td className="whitespace-nowrap text-xs tabular-nums">{log.promptTokens + log.completionTokens}<span className="text-muted"> ({log.promptTokens}+{log.completionTokens})</span></td>
                            <td className="whitespace-nowrap text-xs tabular-nums">{log.latencyMs} ms</td>
                            <td className="whitespace-nowrap text-xs tabular-nums">${Number(log.estimatedCostUsd ?? 0).toFixed(5)}</td>
                            <td>
                              {log.success ? <Badge tone="success">Success</Badge> : <span title={log.errorMessage}><Badge tone="danger">Failed</Badge></span>}
                              {!log.success && log.errorMessage && <p className="mt-1 max-w-[12rem] truncate text-[0.65rem] text-danger" title={log.errorMessage}>{log.errorMessage}</p>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <p className="text-xs text-muted">Flow: students request an explanation → cached explanation is returned if valid → otherwise the configured AI provider is called with a rate limit → fallback to the curated study guide on failure. AI is disabled during live tests. Tokens and cost totals are tracked for the current month. Request count: {num(usage.requestsThisMonth)}.</p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ----- Announcement modal ----- */}
      <Modal
        open={annOpen}
        onOpenChange={(v) => !createAnnouncement.isPending && setAnnOpen(v)}
        title="New announcement"
        description="Announcements with “everyone” audience also appear on the public landing page."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAnnOpen(false)} disabled={createAnnouncement.isPending}>Cancel</Button>
            <Button loading={createAnnouncement.isPending} onClick={() => {
              setAnnError('')
              if (annDraft.title.trim().length < 3) return setAnnError('Title needs at least 3 characters.')
              if (annDraft.body.trim().length < 5) return setAnnError('Write a short message for students.')
              if (annDraft.audienceType === 'COURSE' && !annDraft.courseId) return setAnnError('Choose the course for this announcement.')
              createAnnouncement.mutate()
            }}>Publish announcement</Button>
          </>
        }
      >
        <div className="space-y-4">
          {annError && <Alert tone="danger">{annError}</Alert>}
          <Field label="Title" htmlFor="ann-title" required>
            <Input id="ann-title" value={annDraft.title} onChange={(e) => setAnnDraft({ ...annDraft, title: e.target.value })} placeholder="e.g. New full-length mock test released" maxLength={180} />
          </Field>
          <Field label="Message" htmlFor="ann-body" required hint={`${annDraft.body.length}/5000 characters`}>
            <Textarea id="ann-body" rows={4} value={annDraft.body} onChange={(e) => setAnnDraft({ ...annDraft, body: e.target.value })} maxLength={5000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Audience" htmlFor="ann-audience" required>
              <Select id="ann-audience" value={annDraft.audienceType} onChange={(e) => setAnnDraft({ ...annDraft, audienceType: e.target.value })}>
                <option value="ALL">Everyone (including landing page)</option>
                <option value="COURSE">Students of one course</option>
              </Select>
            </Field>
            {annDraft.audienceType === 'COURSE' && (
              <Field label="Course" htmlFor="ann-course" required>
                <Select id="ann-course" value={annDraft.courseId} onChange={(e) => setAnnDraft({ ...annDraft, courseId: e.target.value })}>
                  <option value="">Select course…</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            )}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2/50 px-4 py-3">
            <div><p className="text-sm font-bold">Publish immediately</p><p className="text-xs text-muted">Turn off to save as an inactive draft (not shown to students).</p></div>
            <Switch checked={annDraft.publishNow} onCheckedChange={(v) => setAnnDraft({ ...annDraft, publishNow: v })} label={annDraft.publishNow ? 'Publish now' : 'Draft'} />
          </div>
        </div>
      </Modal>

      {/* ----- Explanation edit modal ----- */}
      <Modal
        open={!!expEditing}
        onOpenChange={(v) => !saveExplanation.isPending && !v && setExpEditing(null)}
        title="Review explanation"
        description={expEditing ? `${expEditing.language === 'te' ? 'తెలుగు' : 'English'} · ${expEditing.aiGenerated ? 'AI-generated' : 'Study guide'} · saved for students when approved` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExpEditing(null)} disabled={saveExplanation.isPending}>Cancel</Button>
            <Button loading={saveExplanation.isPending} onClick={() => { setExpError(''); if (expDraft.body.trim().length < 20) return setExpError('Explanation must be at least 20 characters.'); saveExplanation.mutate() }}>Save review</Button>
          </>
        }
      >
        {expEditing && (
          <div className="space-y-4">
            {expError && <Alert tone="danger">{expError}</Alert>}
            <div className="rounded-xl bg-surface-2/60 p-3.5">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted">Question</p>
              <p className={cn('mt-1 text-sm font-semibold leading-relaxed', (expEditing.language === 'te' || /[\u0C00-\u0C7F]/.test(expEditing.questionText)) && 'font-telugu')}>{expEditing.questionText}</p>
            </div>
            <Field label="Explanation body" htmlFor="exp-body" required hint="Plain text with simple markdown (**bold**, _italic_, - lists) is supported.">
              <Textarea id="exp-body" rows={11} value={expDraft.body} onChange={(e) => setExpDraft({ ...expDraft, body: e.target.value })} maxLength={12000} className={cn((expEditing.language === 'te' || /[\u0C00-\u0C7F]/.test(expDraft.body)) && 'font-telugu')} />
            </Field>
            <Field label="Review status" htmlFor="exp-review-status" required hint="Approved explanations are shown to students. Rejected ones are hidden.">
              <Select id="exp-review-status" value={expDraft.status} onChange={(e) => setExpDraft({ ...expDraft, status: e.target.value })}>
                <option value="APPROVED">Approved — show to students</option>
                <option value="DRAFT">Draft — keep pending review</option>
                <option value="REJECTED">Rejected — hide from students</option>
              </Select>
            </Field>
          </div>
        )}
      </Modal>

      {/* ----- Report resolve modal ----- */}
      <Modal
        open={!!reportTarget}
        onOpenChange={(v) => !resolveReport.isPending && !v && setReportTarget(null)}
        title="Resolve explanation report"
        description={reportTarget ? `Reported reason: “${reportTarget.reason}”` : undefined}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReportTarget(null)} disabled={resolveReport.isPending}>Cancel</Button>
            <Button loading={resolveReport.isPending} onClick={() => resolveReport.mutate()}>Save report status</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { key: 'RESOLVED', label: 'Resolved', icon: CheckCircle2, tone: 'success' },
              { key: 'DISMISSED', label: 'Dismissed', icon: XCircle, tone: 'neutral' },
              { key: 'OPEN', label: 'Reopen', icon: AlertTriangle, tone: 'warning' },
            ].map((s) => (
              <button key={s.key} type="button" onClick={() => setReportStatus(s.key)} className={cn('flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-bold transition-colors', reportStatus === s.key ? 'border-primary bg-primary-soft text-primary' : 'border-line text-ink-soft hover:bg-surface-2')} aria-pressed={reportStatus === s.key}>
                <s.icon size={17} /> {s.label}
              </button>
            ))}
          </div>
          <Field label="Internal resolution note" htmlFor="report-note" hint="Optional. Stored with the report and audit log.">
            <Textarea id="report-note" rows={3} value={reportNote} onChange={(e) => setReportNote(e.target.value)} maxLength={1000} placeholder="e.g. Explanation corrected and re-approved." />
          </Field>
          <Alert tone="info">Resolving a report does not automatically edit the explanation. Use the Explanations tab to edit the content and re-approve it.</Alert>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!annDeactivate}
        onOpenChange={(v) => !v && setAnnDeactivate(null)}
        title={`Deactivate “${annDeactivate?.title}”?`}
        description="It will no longer appear on the landing page or student dashboards. Notifications already sent are not removed."
        confirmLabel="Deactivate"
        loading={deactivateAnnouncement.isPending}
        onConfirm={() => annDeactivate && deactivateAnnouncement.mutate(annDeactivate.id)}
      />
    </div>
  )
}
