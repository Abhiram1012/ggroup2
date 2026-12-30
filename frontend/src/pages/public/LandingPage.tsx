import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowRight, Check, CheckCircle2, ChevronDown, Languages, ShieldCheck, Sparkles } from 'lucide-react'
import { api } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useAuth } from '../../lib/auth'
import { useLanguage } from '../../lib/language'
import { accessLabel, inr } from '../../lib/utils'
import type { Overview } from '../../lib/types'
import { PublicFooter, PublicNav } from '../../components/PublicChrome'
import { PriceTag } from '../../components/Price'
import { Badge, PageLoader } from '../../components/ui'

const fadeUp = {
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-40px' },
  transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const },
}

const FAQS = [
  {
    q: 'How long is my access valid?',
    qTe: 'నా యాక్సెస్ ఎంతకాలం చెల్లుతుంది?',
    a: 'Every APPSC Group 2 course gives you one full year (365 days) of access from the day of purchase. Renewing an active course extends access from your current expiry date.',
    aTe: 'ప్రతి APPSC గ్రూప్ 2 కోర్సు కొనుగోలు రోజు నుండి ఒక పూర్తి సంవత్సరం (365 రోజులు) యాక్సెస్ ఇస్తుంది. యాక్టివ్ కోర్సును రిన్యూ చేస్తే ప్రస్తుత గడువు నుండి యాక్సెస్ పొడిగించబడుతుంది.',
  },
  {
    q: 'Are mock tests available in Telugu?',
    qTe: 'మాక్ టెస్ట్‌లు తెలుగులో లభ్యమవుతాయా?',
    a: 'Yes. Questions, explanations and the interface support English and Telugu wherever a Telugu version is available.',
    aTe: 'అవును. తెలుగు అనువాదం ఉన్నచోట ప్రశ్నలు, వివరణలు మరియు ఇంటర్‌ఫేస్ ఇంగ్లీష్ మరియు తెలుగు రెండింటినీ సపోర్ట్ చేస్తాయి.',
  },
  {
    q: 'Does AI change the official answer key?',
    qTe: 'AI అధికారిక సమాధాన సూచికను మారుస్తుందా?',
    a: 'Never. Answer keys and scoring are fixed by the exam team. AI explanations are labelled as AI-generated and never change your score or the correct answer.',
    aTe: 'ఎప్పటికీ మార్చదు. సమాధాన సూచికలు మరియు స్కోరింగ్‌ను పరీక్ష బృందం నిర్ణయిస్తుంది. AI వివరణలు AI-జనరేటెడ్‌గా గుర్తించబడతాయి మరియు మీ స్కోరు లేదా సరైన సమాధానాన్ని ఎప్పుడూ మార్చవు.',
  },
]

export default function LandingPage() {
  const { setting } = useBranding()
  const { user } = useAuth()
  const { t } = useLanguage()
  const overviewQuery = useQuery({
    queryKey: ['public-overview'],
    queryFn: async () => (await api.get<Overview>('/public/overview')).data,
    staleTime: 60000,
  })

  if (overviewQuery.isLoading) {
    return (
      <div className="min-h-screen">
        <PublicNav />
        <PageLoader label="Preparing your study space…" />
      </div>
    )
  }

  const overview = overviewQuery.data
  const courses = (overview?.courses || []).filter((c) => c.published).sort((a, b) => a.sortOrder - b.sortOrder)
  const stats = overview?.stats
  const announcement = (overview?.announcements || [])[0]
  const heroTitle = setting('brand.heroTitle')
  const heroSubtitle = setting('brand.heroSubtitle')

  return (
    <div className="min-h-screen overflow-x-clip">
      <PublicNav />

      {announcement && (
        <div className="border-b border-line bg-primary-soft/60">
          <div className="section-shell flex items-center justify-center gap-2 py-2 text-center text-xs font-semibold text-ink-soft sm:text-sm">
            <Sparkles size={14} className="shrink-0 text-primary" />
            <span><strong className="font-bold">{announcement.title}.</strong> {announcement.body}</span>
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="section-shell pb-10 pt-8 text-center sm:pb-12 sm:pt-12">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <div className="mb-4 inline-flex flex-wrap items-center justify-center gap-2">
              <span className="badge badge-primary px-3 py-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> APPSC Group 2 preparation</span>
              <span className="badge badge-neutral px-3 py-1.5"><Languages size={12} /> English + తెలుగు</span>
            </div>
            <h1 className="display-title mx-auto max-w-3xl text-balance text-[2.1rem] leading-[1.08] sm:text-5xl">
              {t(heroTitle || 'Climb higher. Your Group 2 rank starts with the right practice.', 'సరైన సాధనతో మీ గ్రూప్ 2 ర్యాంక్ ఇక్కడే మొదలవుతుంది.')}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-sm leading-relaxed text-ink-soft sm:text-base">
              {t(heroSubtitle || 'Full-length APPSC Group 2 practice, clear score breakdowns and explanations in English and Telugu.', 'పూర్తి స్థాయి APPSC గ్రూప్ 2 సాధన, స్పష్టమైన స్కోర్ వివరాలు మరియు ఇంగ్లీష్, తెలుగులో వివరణలు.')}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:items-center">
              {user ? (
                <Link to="/app" className="btn btn-primary btn-lg">
                  {t('Go to your mock tests', 'మీ మాక్ టెస్టులకు వెళ్లండి')} <ArrowRight size={17} />
                </Link>
              ) : (
                <Link to="/register" className="btn btn-primary btn-lg">
                  {t('Start APPSC practice', 'APPSC సాధన ప్రారంభించండి')} <ArrowRight size={17} />
                </Link>
              )}
              <a href="#courses" className="btn btn-secondary btn-lg">{t('View courses', 'కోర్సులు చూడండి')}</a>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Free registration</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Pay per course</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Secure checkout</span>
            </div>
          </motion.div>

          {stats && (
            <motion.div {...fadeUp} className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Courses', value: stats.courses },
                { label: 'Mock tests', value: stats.mockTests },
                { label: 'Questions', value: stats.questions },
                { label: 'Students', value: stats.students },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-surface/70 px-3 py-3">
                  <p className="font-display text-2xl font-semibold tracking-tight">{s.value.toLocaleString('en-IN')}+</p>
                  <p className="mt-0.5 text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">{s.label}</p>
                </div>
              ))}
            </motion.div>
          )}
        </div>
      </section>

      {/* Courses */}
      <section id="courses" className="scroll-mt-24 border-t border-line bg-surface/40 py-12 sm:py-14">
        <div className="section-shell">
          <motion.div {...fadeUp} className="mx-auto mb-7 max-w-2xl text-center">
            <p className="eyebrow justify-center">{t('Course catalogue', 'కోర్సు కేటలాగ్')}</p>
            <h2 className="display-title mt-2 text-2xl sm:text-[2.2rem]">{t('Choose your APPSC Group 2 course.', 'మీ APPSC గ్రూప్ 2 కోర్సును ఎంచుకోండి.')}</h2>
            <div className="mx-auto mt-4 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-gold/40 bg-gold-soft px-4 py-2 text-xs font-bold text-gold sm:text-sm">
              <span>{t('Limited-time offer', 'పరిమిత కాలపు ఆఫర్')}</span>
              <span>·</span>
              <span>{t('Single course ₹499 (was ₹999)', 'ఒక కోర్సు ₹499 (మునుపు ₹999)')}</span>
              <span>·</span>
              <span>{t('Prelims + Mains ₹799 (was ₹1,799)', 'ప్రిలిమ్స్ + మెయిన్స్ ₹799 (మునుపు ₹1,799)')}</span>
            </div>
          </motion.div>

          {courses.length === 0 ? (
            <div className="card mx-auto max-w-md p-8 text-center text-sm text-muted">Courses are being prepared. Please check back soon.</div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {courses.map((course, idx) => (
                <motion.article
                  key={course.id}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: idx * 0.05 }}
                  className={`card card-hover relative flex flex-col p-5 ${course.featured ? 'ring-2 ring-primary/50' : ''}`}
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="primary">APPSC Group 2</Badge>
                      {course.badge && <Badge tone="gold">{course.badge}</Badge>}
                    </div>
                    {course.featured && <span className="text-[0.65rem] font-extrabold uppercase tracking-[0.12em] text-primary">Popular</span>}
                  </div>
                  <h3 className="font-display text-xl font-semibold leading-tight tracking-tight">{course.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{course.summary}</p>

                  {course.highlights?.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {course.highlights.slice(0, 2).map((h) => (
                        <li key={h} className="flex items-start gap-2 text-sm text-ink-soft">
                          <Check size={15} className="mt-0.5 shrink-0 text-success" /> {h}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-muted">
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{course.subjectCount} subjects</span>
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{course.testCount} tests</span>
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{accessLabel(course.accessDays, course.lifetimeAccess)}</span>
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-4" style={{ marginTop: '1.25rem' }}>
                    <div>
                      <PriceTag price={course.price} originalPrice={course.originalPrice} size="lg" />
                      {course.originalPrice != null && course.originalPrice > course.price && (
                        <p className="mt-1 inline-flex rounded-md bg-success-soft px-2 py-0.5 text-[0.68rem] font-bold text-success">
                          {t('Save', 'ఆదా')} {inr(Number(course.originalPrice) - Number(course.price))}
                        </p>
                      )}
                    </div>
                    <Link to={`/courses/${course.slug}`} className="btn btn-secondary btn-sm">
                      {t('View course', 'కోర్సు చూడండి')} <ArrowRight size={14} />
                    </Link>
                  </div>
                  {!course.purchaseEnabled && (
                    <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs font-semibold text-warning">Enrolment for this course is currently closed.</p>
                  )}
                </motion.article>
              ))}
            </div>
          )}

          <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs font-semibold text-muted">
            <ShieldCheck size={15} className="shrink-0 text-accent" />
            One-time payment. One full year of access. Renew anytime from your expiry date.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 py-12 sm:py-14">
        <div className="section-shell mx-auto max-w-3xl">
          <motion.div {...fadeUp} className="mb-6 text-center">
            <p className="eyebrow justify-center">FAQ</p>
            <h2 className="display-title mt-2 text-2xl sm:text-[2.2rem]">{t('Quick answers before you start.', 'ప్రారంభించే ముందు త్వరిత సమాధానాలు.')}</h2>
          </motion.div>
          <div className="space-y-3">
            {FAQS.map((f) => (
              <details key={f.q} className="card group px-5 py-4 open:shadow-none">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-sm font-bold sm:text-base [&::-webkit-details-marker]:hidden">
                  {t(f.q, f.qTe)}
                  <ChevronDown size={17} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">{t(f.a, f.aTe)}</p>
              </details>
            ))}
          </div>
          <p className="mt-5 text-center text-xs text-muted">
            Questions? Write to <a className="link" href={`mailto:${setting('brand.supportEmail', 'support@group2.in')}`}>{setting('brand.supportEmail', 'support@group2.in')}</a>.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-12 sm:pb-14">
        <div className="section-shell">
          <motion.div {...fadeUp} className="grain relative overflow-hidden rounded-[1.75rem] bg-primary px-6 py-9 text-center text-on-primary sm:px-10 sm:py-11">
            <div className="absolute -left-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="relative mx-auto max-w-2xl">
              <h2 className="display-title text-balance text-2xl sm:text-4xl">Your next step is one mock away.</h2>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                {user ? (
                  <Link to="/app" className="btn btn-lg bg-white text-[#152443] hover:bg-[#e4ecff]">Go to your mock tests <ArrowRight size={16} /></Link>
                ) : (
                  <>
                    <Link to="/register" className="btn btn-lg bg-white text-[#152443] hover:bg-[#e4ecff]">Create free account <ArrowRight size={16} /></Link>
                    <Link to="/login" className="btn btn-lg border-white/40 bg-transparent text-white hover:bg-white/10">I already have an account</Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <PublicFooter />
    </div>
  )
}
