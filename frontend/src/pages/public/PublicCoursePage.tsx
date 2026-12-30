import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Clock3, FileText, ListChecks, ShieldCheck } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { accessLabel, formatDate, inr } from '../../lib/utils'
import type { CourseDetail } from '../../lib/types'
import { PublicFooter, PublicNav } from '../../components/PublicChrome'
import { PriceTag } from '../../components/Price'
import { Alert, Badge, Button, PageLoader } from '../../components/ui'

export default function PublicCoursePage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['public-course', slug],
    queryFn: async () => (await api.get<CourseDetail>(`/public/courses/${slug}`)).data,
    enabled: !!slug,
  })

  const goToBuy = () => {
    if (!user) {
      navigate('/login', { state: { from: `/app/courses/${slug}?buy=1` } })
    } else {
      navigate(`/app/courses/${slug}?buy=1`)
    }
  }

  if (query.isLoading) {
    return (
      <div className="min-h-screen">
        <PublicNav />
        <PageLoader label="Opening course…" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="min-h-screen">
        <PublicNav />
        <div className="section-shell py-24">
          <Alert tone="danger" title="Course not available">{getApiError(query.error).message}</Alert>
          <Link to="/" className="btn btn-secondary mt-5"><ArrowLeft size={15} /> Back to home</Link>
        </div>
        <PublicFooter />
      </div>
    )
  }

  const { course, subjects, tests } = query.data
  const publishedTests = tests.filter((t) => t.published)

  return (
    <div className="min-h-screen">
      <PublicNav />
      <div className="section-shell pb-8 pt-7">
        <Link to="/#courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft size={15} /> All courses
        </Link>
      </div>

      <section className="section-shell grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{course.examName}</Badge>
            <Badge tone="neutral">{course.level}</Badge>
            {course.badge && <Badge tone="gold">{course.badge}</Badge>}
          </div>
          <h1 className="display-title mt-4 text-4xl sm:text-5xl">{course.name}</h1>
          <p className="mt-4 max-w-2xl text-pretty text-base leading-relaxed text-ink-soft sm:text-lg">{course.summary}</p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
            <span className="inline-flex items-center gap-1.5"><BookOpen size={15} className="text-primary" /> {course.subjectCount} subjects</span>
            <span className="inline-flex items-center gap-1.5"><ListChecks size={15} className="text-primary" /> {publishedTests.length} tests included</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={15} className="text-primary" /> {accessLabel(course.accessDays, course.lifetimeAccess)}</span>
          </div>

          {course.description && (
            <div className="card mt-8 p-6">
              <h2 className="font-display text-xl font-semibold">About this course</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{course.description}</p>
            </div>
          )}

          {course.highlights?.length > 0 && (
            <div className="card mt-5 p-6">
              <h2 className="font-display text-xl font-semibold">What you get</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {course.highlights.map((h) => (
                  <div key={h} className="flex items-start gap-2.5 text-sm text-ink-soft">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"><Check size={13} /></span>
                    {h}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 card overflow-hidden">
            <div className="border-b border-line p-6 pb-4">
              <h2 className="font-display text-xl font-semibold">Syllabus covered</h2>
              <p className="mt-1 text-sm text-muted">Subjects and topics you will practise across the mock tests.</p>
            </div>
            <div className="divide-y divide-line">
              {subjects.map((subject, idx) => (
                <details key={subject.id} className="group" open={idx === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-3 text-sm font-bold sm:text-base">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2 text-xs font-extrabold text-muted">{String(idx + 1).padStart(2, '0')}</span>
                      {subject.name}
                      {subject.description && <span className="hidden text-xs font-medium text-muted md:inline">— {subject.description}</span>}
                    </span>
                    <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                      {subject.questionCount} questions <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
                    </span>
                  </summary>
                  <div className="flex flex-wrap gap-2 px-6 pb-5 pl-16">
                    {subject.topics.length > 0 ? subject.topics.map((t) => (
                      <span key={t.id} className="rounded-full border border-line bg-surface-2/60 px-3 py-1.5 text-xs font-semibold text-ink-soft">{t.name}</span>
                    )) : <span className="text-xs text-muted">Topic tags will be added soon.</span>}
                  </div>
                </details>
              ))}
            </div>
          </div>

          <div className="mt-5 card overflow-hidden">
            <div className="border-b border-line p-6 pb-4">
              <h2 className="font-display text-xl font-semibold">Mock tests &amp; practice sets</h2>
              <p className="mt-1 text-sm text-muted">Every test is scored on the server with a fixed answer key and detailed review.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr><th>Test</th><th>Questions</th><th>Duration</th><th>Marking</th><th>Attempts</th></tr>
                </thead>
                <tbody>
                  {publishedTests.length === 0 ? (
                    <tr><td colSpan={5} className="py-8 text-center text-muted">Tests are being prepared for this course.</td></tr>
                  ) : publishedTests.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <p className="font-bold text-ink">{t.title}</p>
                        {t.description && <p className="mt-0.5 max-w-md text-xs leading-relaxed text-muted">{t.description}</p>}
                        {t.seriesTitle && <span className="badge badge-neutral mt-1.5">{t.seriesTitle}</span>}
                      </td>
                      <td className="font-semibold">{t.questionCount}</td>
                      <td className="whitespace-nowrap">{t.durationMinutes} min</td>
                      <td className="whitespace-nowrap">+{t.marksPerCorrect} / −{t.negativeMarks}</td>
                      <td>{t.maxAttempts > 0 ? t.maxAttempts : 'Unlimited'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Purchase card */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <div className="bg-surface-2/60 px-6 pb-5 pt-6">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-muted">One-time payment</p>
                {course.originalPrice != null && course.originalPrice > course.price && (
                  <span className="rounded-full bg-success-soft px-2.5 py-1 text-[0.68rem] font-extrabold text-success">
                    {Math.round((1 - Number(course.price) / Number(course.originalPrice)) * 100)}% OFF
                  </span>
                )}
              </div>
              <div className="mt-3">
                <PriceTag price={course.price} originalPrice={course.originalPrice} size="xl" />
                <span className="mt-1 block text-sm text-muted">/ course</span>
              </div>
              {course.originalPrice != null && course.originalPrice > course.price && (
                <p className="mt-2 text-xs font-bold text-success">
                  Offer price — save {inr(Number(course.originalPrice) - Number(course.price))} on this course.
                </p>
              )}
              <p className="mt-2 text-sm font-semibold text-ink-soft">{accessLabel(course.accessDays, course.lifetimeAccess)}</p>
            </div>
            <div className="space-y-4 p-6">
              <ul className="space-y-2.5 text-sm text-ink-soft">
                <li className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-success" /> Full access to every test in this course</li>
                <li className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-success" /> Detailed solutions and AI explanations</li>
                <li className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-success" /> Subject and topic analytics</li>
                <li className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-success" /> Works on phone, tablet and desktop</li>
              </ul>
              {!course.purchaseEnabled ? (
                <Alert tone="warning" title="Enrolment is closed">This course is not open for new purchases right now. Existing access is unaffected.</Alert>
              ) : (
                <Button className="w-full" size="lg" onClick={goToBuy}>
                  {user ? 'Buy this course' : 'Log in to buy'} <ArrowRight size={16} />
                </Button>
              )}
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-accent" />
                Coupons can be applied at checkout. Access starts only after payment is verified by our server.
              </p>
              <div className="rounded-xl bg-surface-2/70 p-3.5 text-xs leading-relaxed text-muted">
                <strong className="text-ink">Access is per course.</strong> This purchase unlocks only {course.name}. Other courses are bought separately.
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-dashed border-line-strong p-4 text-xs leading-relaxed text-muted">
            <span className="font-bold text-ink">Already enrolled?</span>{' '}
            <Link to={user ? `/app/courses/${course.slug}` : '/login'} className="link">{user ? 'Open the course in your dashboard' : 'Log in to continue'}</Link>.
            {user?.admin && <span className="mt-1 block">Updated {formatDate(course.createdAt)}</span>}
          </div>
        </aside>
      </section>

      <PublicFooter />
    </div>
  )
}
