import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, BookOpenCheck, CheckCircle2, Clock3, Lock, RefreshCw, ShieldCheck } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import type { AvailableCourse, MyCourse } from '../../lib/types'
import { accessLabel, formatDate, inr } from '../../lib/utils'
import { PriceTag } from '../../components/Price'
import { Alert, Badge, Button, EmptyState, PageHeader, PageLoader, ProgressBar, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui'

export default function CoursesPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const initialTab = params.get('tab') === 'explore' ? 'explore' : 'mine'
  const [tab, setTab] = useState(initialTab)

  useEffect(() => {
    if (params.get('tab') === 'explore') setTab('explore')
  }, [params])

  const mineQuery = useQuery({
    queryKey: ['my-courses'],
    queryFn: async () => (await api.get<MyCourse[]>('/courses/mine')).data,
  })
  const availableQuery = useQuery({
    queryKey: ['available-courses'],
    queryFn: async () => (await api.get<AvailableCourse[]>('/courses/available')).data,
  })

  const myCourses = mineQuery.data || []
  const available = availableQuery.data || []
  const locked = available.filter((a) => !a.owned)

  return (
    <div>
      <PageHeader
        eyebrow="Course library"
        title="My courses"
        description="Each course is unlocked and renewed separately. Explore the full catalogue whenever you are ready for the next step."
        actions={
          <Button variant="secondary" onClick={() => { setTab('explore'); setParams({ tab: 'explore' }, { replace: true }) }}>
            <BookOpen size={15} /> Explore courses
          </Button>
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-line bg-surface/60 px-4 py-3.5 text-sm text-muted">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
        <p>
          <strong className="font-bold text-ink">Pay per course, not per platform.</strong> A purchase unlocks only the course you chose for its stated duration. Renewing an active course extends it from the current expiry date.
        </p>
      </div>

      <Tabs value={tab} onValueChange={(v) => { setTab(v); setParams(v === 'explore' ? { tab: 'explore' } : {}, { replace: true }) }}>
        <TabsList className="max-w-md">
          <TabsTrigger value="mine">My courses {mineQuery.data ? `(${myCourses.length})` : ''}</TabsTrigger>
          <TabsTrigger value="explore">Explore catalogue {availableQuery.data ? `(${available.length})` : ''}</TabsTrigger>
        </TabsList>

        <TabsContent value="mine">
          {mineQuery.isLoading ? (
            <PageLoader label="Loading your courses…" />
          ) : mineQuery.isError ? (
            <Alert tone="danger" title="Could not load your courses">{getApiError(mineQuery.error).message}</Alert>
          ) : myCourses.length === 0 ? (
            <EmptyState
              icon={<BookOpenCheck size={26} />}
              title="You have not unlocked a course yet"
              description="Browse the catalogue and choose the Group 2 course that matches your exam and stage. Coupons can be applied at checkout."
              action={<Button onClick={() => { setTab('explore'); setParams({ tab: 'explore' }, { replace: true }) }}>Explore courses <ArrowRight size={15} /></Button>}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {myCourses.map((c) => {
                const pct = c.lifetime ? 100 : Math.max(0, Math.min(100, (c.daysRemaining / Math.max(1, c.accessDays)) * 100))
                return (
                  <article key={c.id} className="card flex flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="primary">{c.examName}</Badge>
                        <Badge tone="neutral">{c.level}</Badge>
                        {c.badge && <Badge tone="gold">{c.badge}</Badge>}
                      </div>
                      <Badge tone={c.usable ? 'success' : c.revoked ? 'danger' : 'warning'}>
                        {c.usable ? (c.lifetime ? 'Lifetime access' : `${c.daysRemaining} days left`) : c.revoked ? 'Access revoked' : 'Expired'}
                      </Badge>
                    </div>
                    <h2 className="font-display mt-4 text-2xl font-semibold leading-tight">{c.name}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{c.summary}</p>

                    <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-surface-2/70 px-2 py-3">
                        <p className="font-display text-xl font-semibold">{c.completedTests}<span className="text-sm text-muted">/{c.totalTests}</span></p>
                        <p className="mt-0.5 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Completed</p>
                      </div>
                      <div className="rounded-xl bg-surface-2/70 px-2 py-3">
                        <p className="font-display text-xl font-semibold">{c.totalTests - c.completedTests - c.inProgressTests}</p>
                        <p className="mt-0.5 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">Pending</p>
                      </div>
                      <div className="rounded-xl bg-surface-2/70 px-2 py-3">
                        <p className="font-display text-xl font-semibold">{c.inProgressTests}</p>
                        <p className="mt-0.5 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">In progress</p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="font-semibold text-muted">{c.lifetime ? 'Lifetime access' : `Valid until ${formatDate(c.expiresAt)}`}</span>
                        <span className="font-bold">{c.usable ? (c.lifetime ? '∞' : `${c.daysRemaining} / ${c.accessDays} days`) : 'Inactive'}</span>
                      </div>
                      <ProgressBar value={pct} tone={c.usable ? 'accent' : 'danger'} />
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                      <Link to={`/app/courses/${c.slug}`} className="btn btn-primary btn-sm flex-1 sm:flex-none">
                        {c.usable ? 'Open course' : 'View course'} <ArrowRight size={14} />
                      </Link>
                      <Button variant="secondary" size="sm" onClick={() => navigate(`/app/courses/${c.slug}?buy=1`)}>
                        <RefreshCw size={14} /> {c.usable ? 'Extend access' : 'Renew access'}
                      </Button>
                      <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-muted"><Clock3 size={13} /> {accessLabel(c.accessDays, c.lifetimeAccess)}</span>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="explore">
          {availableQuery.isLoading ? (
            <PageLoader label="Loading the catalogue…" />
          ) : availableQuery.isError ? (
            <Alert tone="danger" title="Could not load the catalogue">{getApiError(availableQuery.error).message}</Alert>
          ) : available.length === 0 ? (
            <EmptyState icon={<BookOpen size={26} />} title="No courses published yet" description="New courses will appear here as soon as they are published." />
          ) : (
            <>
              {locked.length > 0 && (
                <p className="mb-4 text-sm text-muted">
                  <strong className="text-ink">{locked.length} course{locked.length === 1 ? '' : 's'}</strong> available to add to your preparation. Prices and access duration are shown on each card.
                </p>
              )}
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {available.map(({ course: c, owned, usable, expired, expiresAt }) => (
                  <article key={c.id} className={`card card-hover flex flex-col p-6 ${c.featured ? 'ring-2 ring-primary/45' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="primary">{c.examName}</Badge>
                        {c.badge && <Badge tone="gold">{c.badge}</Badge>}
                      </div>
                      {usable ? (
                        <Badge tone="success"><CheckCircle2 size={12} /> Owned</Badge>
                      ) : owned && expired ? (
                        <Badge tone="warning">Expired</Badge>
                      ) : c.purchaseEnabled ? (
                        <Badge tone="neutral"><Lock size={11} /> Locked</Badge>
                      ) : (
                        <Badge tone="neutral">Enrolment closed</Badge>
                      )}
                    </div>
                    <p className="mt-4 text-xs font-bold uppercase tracking-[0.1em] text-muted">{c.level}</p>
                    <h3 className="font-display mt-1 text-[1.45rem] font-semibold leading-tight">{c.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{c.summary}</p>
                    <div className="mt-4 space-y-1.5">
                      {(c.highlights || []).slice(0, 3).map((h) => (
                        <p key={h} className="flex items-start gap-2 text-xs text-ink-soft"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" /> {h}</p>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 text-[0.7rem] font-semibold text-muted">
                      <span className="rounded-md bg-surface-2 px-2 py-1">{c.subjectCount} subjects</span>
                      <span className="rounded-md bg-surface-2 px-2 py-1">{c.testCount} tests</span>
                      <span className="rounded-md bg-surface-2 px-2 py-1">{accessLabel(c.accessDays, c.lifetimeAccess)}</span>
                    </div>
                    <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-4">
                      <div>
                        <PriceTag price={c.price} originalPrice={c.originalPrice} size="md" />
                        <p className="mt-1 text-[0.7rem] font-semibold text-muted">{owned && usable ? `Active until ${formatDate(expiresAt)}` : owned ? `Expired ${formatDate(expiresAt)}` : accessLabel(c.accessDays, c.lifetimeAccess)}</p>
                      </div>
                      <Link to={`/app/courses/${c.slug}${c.purchaseEnabled || owned ? '?buy=1' : ''}`} className="btn btn-secondary btn-sm">
                        {usable ? 'Open course' : c.purchaseEnabled ? (owned ? 'Renew' : 'View & unlock') : 'View details'} <ArrowRight size={14} />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
