import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BarChart3,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CreditCard,
  FileText,
  Languages,
  LockKeyhole,
  Quote,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from 'lucide-react'
import { api } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useAuth } from '../../lib/auth'
import { useLanguage } from '../../lib/language'
import { accessLabel, inr } from '../../lib/utils'
import type { Overview } from '../../lib/types'
import { PublicFooter, PublicNav } from '../../components/PublicChrome'
import { LogoMark } from '../../components/Logo'
import { PriceTag } from '../../components/Price'
import { Badge, Button, PageLoader } from '../../components/ui'

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
}

const FEATURES = [
  {
    icon: Timer,
    title: 'A real exam engine',
    body: 'Timed mocks with question palette, mark-for-review, per-question time tracking and autosave. Your progress survives a refresh or a dropped connection.',
  },
  {
    icon: BarChart3,
    title: 'Analytics that tell you what to fix',
    body: 'See accuracy by subject and topic, time spent on correct vs. incorrect answers, and a trend line across every attempt.',
  },
  {
    icon: Sparkles,
    title: 'AI explanations & tutor',
    body: 'A clear explanation for every option in English or Telugu, plus a tutor you can ask follow-up questions. AI content is always labelled.',
  },
  {
    icon: BookmarkCheck,
    title: 'Bookmarks & review',
    body: 'Save tricky questions from any solution review, revisit them later, and read curated explanations at your own pace.',
  },
]

const STEPS = [
  { n: '01', title: 'Choose an APPSC mock', body: 'Pick a full-length screening mock or a shorter subject practice set.' },
  { n: '02', title: 'Attempt it like exam day', body: 'Use the timer, question palette and review flags. Answers save as you go.' },
  { n: '03', title: 'Review your score', body: 'See correct, incorrect and unanswered questions with the answer key and explanations.' },
  { n: '04', title: 'Practise your weak areas', body: 'Use subject results and saved questions to decide what to study next.' },
]

const FAQS = [
  {
    q: 'How long is my access valid?',
    qTe: 'నా యాక్సెస్ ఎంతకాలం చెల్లుతుంది?',
    a: 'Every APPSC Group 2 course gives you one full year (365 days) of access from the day of purchase. That covers your full Prelims and Mains preparation cycle. Renewing an active course extends access from your current expiry date.',
    aTe: 'ప్రతి APPSC గ్రూప్ 2 కోర్సు కొనుగోలు రోజు నుండి ఒక పూర్తి సంవత్సరం (365 రోజులు) యాక్సెస్ ఇస్తుంది. ఇది మీ ప్రిలిమ్స్ మరియు మెయిన్స్ సన్నద్ధత పూర్తి చక్రాన్ని కవర్ చేస్తుంది. యాక్టివ్ కోర్సును రిన్యూ చేస్తే ప్రస్తుత గడువు నుండి యాక్సెస్ పొడిగించబడుతుంది.',
  },
  {
    q: 'Are mock tests available in Telugu?',
    qTe: 'మాక్ టెస్ట్‌లు తెలుగులో లభ్యమవుతాయా?',
    a: 'Yes. Where a question has a Telugu version, you can read it in Telugu and choose the language for its explanation and for AI tutor replies. The interface supports both English and తెలుగు content.',
    aTe: 'అవును. ప్రశ్నకు తెలుగు అనువాదం ఉన్నచోట మీరు దాన్ని తెలుగులో చదవవచ్చు, వివరణ మరియు AI ట్యూటర్ సమాధానాల భాషను ఎంచుకోవచ్చు. ఇంటర్‌ఫేస్ ఇంగ్లీష్ మరియు తెలుగు రెండింటినీ సపోర్ట్ చేస్తుంది.',
  },
  {
    q: 'Does AI change the official answer key?',
    qTe: 'AI అధికారిక సమాధాన సూచికను మారుస్తుందా?',
    a: 'Never. Answer keys and scoring are fixed by the exam team. AI explanations are generated separately, labelled as AI-generated, cached, and never allowed to alter your score or the correct answer.',
    aTe: 'ఎప్పటికీ మార్చదు. సమాధాన సూచికలు మరియు స్కోరింగ్‌ను పరీక్ష బృందం నిర్ణయిస్తుంది. AI వివరణలు వేరుగా తయారవుతాయి, అవి AI-జనరేటెడ్‌గా గుర్తించబడతాయి, క్యాష్ అవుతాయి మరియు మీ స్కోరు లేదా సరైన సమాధానాన్ని ఎప్పుడూ మార్చవు.',
  },
  {
    q: 'What happens if the AI service is unavailable?',
    qTe: 'AI సేవ అందుబాటులో లేకపోతే ఏమవుతుంది?',
    a: 'The platform falls back gracefully to our curated study-guide explanation so you can keep learning. AI features are rate-limited and tracked, and they are disabled while you are inside a live test.',
    aTe: 'మీరు నేర్చుకోవడం కొనసాగించడానికి ప్లాట్‌ఫామ్ మా సిద్ధం చేసిన స్టడీ-గైడ్ వివరణకు మారుతుంది. AI ఫీచర్లకు రేట్ పరిమితులు ఉంటాయి మరియు లైవ్ టెస్ట్ సమయంలో అవి నిలిపివేయబడతాయి.',
  },
  {
    q: 'Can I prepare on my phone?',
    qTe: 'ఫోన్‌లో సన్నద్ధత కొనసాగించవచ్చా?',
    a: 'Yes. The learning workspace, exam engine and review screens are designed to be usable on phones, tablets and desktops. A stable connection is recommended for live tests, and autosave protects your answers.',
    aTe: 'అవును. లెర్నింగ్ వర్క్‌స్పేస్, పరీక్ష ఇంజిన్ మరియు రివ్యూ స్క్రీన్‌లు ఫోన్లు, టాబ్లెట్లు మరియు డెస్క్‌టాప్‌లలో పనిచేస్తాయి. లైవ్ టెస్ట్‌లకు స్థిరమైన ఇంటర్నెట్ సిఫార్సు చేయబడుతుంది; ఆటోసేవ్ మీ సమాధానాలను రక్షిస్తుంది.',
  },
]

export default function LandingPage() {
  const { setting, name } = useBranding()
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
  const exams = overview?.exams || []
  const stats = overview?.stats
  const announcement = (overview?.announcements || [])[0]
  const leaderboardOn = setting('leaderboard.enabled', 'true') === 'true'
  const features = FEATURES.filter((f) => leaderboardOn || f.icon !== Trophy)
  const heroTitle = setting('brand.heroTitle')
  const heroSubtitle = setting('brand.heroSubtitle')

  return (
    <div className="min-h-screen overflow-x-clip">
      <PublicNav />

      {announcement && (
        <div className="border-b border-line bg-primary-soft/60">
          <div className="section-shell flex items-center justify-center gap-2 py-2 text-center text-xs font-semibold text-ink-soft sm:text-sm">
            <Sparkles size={14} className="shrink-0 text-primary" />
            <span>
              <strong className="font-bold">{announcement.title}.</strong> {announcement.body}
            </span>
          </div>
        </div>
      )}

      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden">
        <div className="section-shell grid min-w-0 items-center gap-8 pb-12 pt-5 sm:pt-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-10 lg:pb-20 lg:pt-12">
          <motion.div className="min-w-0" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
            <div className="mb-6 inline-flex flex-wrap items-center gap-2">
              <span className="badge badge-primary px-3 py-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> APPSC Group 2 preparation</span>
              <span className="badge badge-neutral px-3 py-1.5"><Languages size={12} /> English + తెలుగు</span>
            </div>
            <h1 className="display-title text-balance text-[2.25rem] leading-[1.06] sm:text-5xl lg:text-[4.15rem]">
              {t(heroTitle || 'Climb higher. Your Group 2 rank starts with the right practice.', 'సరైన సాధనతో మీ గ్రూప్ 2 ర్యాంక్ ఇక్కడే మొదలవుతుంది.')}
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-sm leading-relaxed text-ink-soft sm:mt-6 sm:text-lg">
              {t(heroSubtitle || 'Full-length APPSC Group 2 practice, clear score breakdowns and explanations in English and Telugu.', 'పూర్తి స్థాయి APPSC గ్రూప్ 2 సాధన, స్పష్టమైన స్కోర్ వివరాలు మరియు ఇంగ్లీష్, తెలుగులో వివరణలు.')}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              {user ? (
                <Link to="/app" className="btn btn-primary btn-lg">
                  {t('Go to your mock tests', 'మీ మాక్ టెస్టులకు వెళ్లండి')} <ArrowRight size={17} />
                </Link>
              ) : (
                <Link to="/register" className="btn btn-primary btn-lg">
                  {t('Start APPSC practice', 'APPSC సాధన ప్రారంభించండి')} <ArrowRight size={17} />
                </Link>
              )}
              <a href="#courses" className="btn btn-secondary btn-lg">{t('View APPSC courses', 'APPSC కోర్సులు చూడండి')}</a>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Free registration</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Pay per course</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-success" /> Secure Razorpay checkout</span>
            </div>
          </motion.div>

          {/* Hero visual: an editorial stack of exam cards */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto w-full max-w-[34rem]"
            aria-hidden="true"
          >
            <div className="grain relative overflow-hidden rounded-[2rem] bg-[#153d94] p-5 shadow-[0_40px_80px_-40px_rgba(15,45,110,0.65)] sm:p-7">
              <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#46d4a3]/25 blur-2xl" />
              <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#6f98ff]/25 blur-2xl" />
              <div className="relative flex items-center justify-between text-white">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#dff7ed]">
                  <LogoMark size={24} className="text-white" /> APPSC screening mock
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#ffd9a0]">
                  <Clock3 size={13} /> 24:18
                </span>
              </div>

              <div className="relative mt-5 rounded-2xl bg-white p-5 text-[#152443] shadow-lg sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="badge badge-neutral">Question 7 of 150</span>
                  <span className="badge badge-primary">150 marks · −⅓</span>
                </div>
                <p className="font-display mt-4 text-lg font-semibold leading-snug sm:text-xl">
                  Which Article of the Constitution empowers the President to proclaim President&apos;s Rule in a State?
                </p>
                <div className="mt-4 space-y-2 text-sm">
                  {[
                    ['A', 'Article 352', false],
                    ['B', 'Article 356', true],
                    ['C', 'Article 360', false],
                    ['D', 'Article 368', false],
                  ].map(([key, text, correct]) => (
                    <div
                      key={key as string}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 font-semibold ${
                        correct ? 'border-[#0d9b70] bg-[#ddf5eb] text-[#116647]' : 'border-[#dce4f0] bg-white text-[#344563]'
                      }`}
                    >
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[0.7rem] font-extrabold ${correct ? 'bg-[#0d9b70] text-white' : 'bg-[#eaf0fc] text-[#344563]'}`}>
                        {key}
                      </span>
                      {text}
                      {correct && <Check size={16} className="ml-auto" />}
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#e4ecff] p-3 text-xs leading-relaxed text-[#183b87]">
                  <Sparkles size={14} className="mt-0.5 shrink-0" />
                  <span><strong className="font-bold">AI explanation ready.</strong> Article 356 lets the President assume a State&apos;s functions when its constitutional machinery fails.</span>
                </div>
              </div>

              <div className="relative mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-sm">
                  <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[#bcd6d0]">This attempt</p>
                  <p className="font-display mt-1 text-2xl font-semibold text-white">14.5 <span className="text-sm font-normal text-[#bcd6d0]">/ 20</span></p>
                  <div className="mt-2 flex gap-1">
                    {[1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0].map((v, i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-full ${v ? 'bg-[#f2b76b]' : 'bg-white/20'}`} />
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-sm">
                  <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[#bcd6d0]">Accuracy</p>
                  <p className="font-display mt-1 text-2xl font-semibold text-white">82%</p>
                  <p className="mt-1.5 text-[0.7rem] font-semibold text-[#9fd5c2]">↑ 11% from last mock</p>
                </div>
              </div>
            </div>

            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -bottom-5 -left-2 hidden items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-xl sm:flex"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-soft text-gold"><Trophy size={17} /></span>
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted">Leaderboard</p>
                <p className="text-sm font-extrabold">You moved up to #3</p>
              </div>
            </motion.div>
            <motion.div
              animate={{ y: [0, 6, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
              className="absolute -right-2 -top-4 hidden items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold shadow-lg sm:flex"
            >
              <span className="h-2 w-2 rounded-full bg-success" /> Autosaved just now
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---------- Stats strip ---------- */}
      {stats && (
        <section className="border-y border-line bg-surface/55">
          <div className="section-shell grid grid-cols-2 divide-line py-7 sm:grid-cols-4 sm:divide-x">
            {[
              { label: 'Courses for Group 2', value: stats.courses },
              { label: 'Mock tests & practice sets', value: stats.mockTests },
              { label: 'Curated questions', value: stats.questions },
              { label: 'Aspirants registered', value: stats.students },
            ].map((s) => (
              <div key={s.label} className="px-2 py-2 text-center sm:px-4">
                <p className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{s.value.toLocaleString('en-IN')}+</p>
                <p className="mt-1 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Courses ---------- */}
      <section id="courses" className="scroll-mt-24 py-14 sm:py-20">
        <div className="section-shell">
          <motion.div {...fadeUp} className="mx-auto mb-8 max-w-2xl text-center sm:mb-11">
            <p className="eyebrow justify-center">{t('Course catalogue', 'కోర్సు కేటలాగ్')}</p>
            <h2 className="display-title mt-3 text-3xl sm:text-[2.65rem]">{t('APPSC Group 2, organised for practice.', 'సాధన కోసం సిద్ధమైన APPSC గ్రూప్ 2.')}</h2>
            <p className="mt-4 text-pretty text-ink-soft">
              {t('Choose the preparation stage you need, then take timed mocks and review your performance in one place.', 'మీకు కావాల్సిన తయారీ దశను ఎంచుకోండి, సమయబద్ధమైన మాక్‌లు రాయండి, మీ పనితీరును ఒకే చోట సమీక్షించండి.')}
            </p>
            <div className="mx-auto mt-5 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-gold/40 bg-gold-soft px-4 py-2 text-xs font-bold text-gold sm:text-sm">
              <span>{t('Limited-time offer', 'పరిమిత కాలపు ఆఫర్')}</span>
              <span>·</span>
              <span>{t('Single course ₹499 (was ₹999)', 'ఒక కోర్సు ₹499 (మునుపు ₹999)')}</span>
              <span>·</span>
              <span>{t('Prelims + Mains ₹799 (was ₹1,799)', 'ప్రిలిమ్స్ + మెయిన్స్ ₹799 (మునుపు ₹1,799)')}</span>
            </div>
          </motion.div>

          {courses.length === 0 ? (
            <div className="card mx-auto max-w-md p-10 text-center text-sm text-muted">Courses are being prepared. Please check back soon.</div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {courses.map((course, idx) => (
                <motion.article
                  key={course.id}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: idx * 0.06 }}
                  className={`card card-hover relative flex flex-col p-6 ${course.featured ? 'ring-2 ring-primary/50' : ''}`}
                >
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="primary">APPSC Group 2</Badge>
                      {course.badge && <Badge tone="gold">{course.badge}</Badge>}
                    </div>
                    {course.featured && <span className="text-[0.65rem] font-extrabold uppercase tracking-[0.12em] text-primary">Popular</span>}
                  </div>
                  <h3 className="font-display text-[1.55rem] font-semibold leading-tight tracking-tight">{course.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{course.summary}</p>

                  {course.highlights?.length > 0 && (
                    <ul className="mt-5 space-y-2">
                      {course.highlights.slice(0, 3).map((h) => (
                        <li key={h} className="flex items-start gap-2 text-sm text-ink-soft">
                          <Check size={15} className="mt-0.5 shrink-0 text-success" />
                          {h}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-muted">
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{course.subjectCount} subjects</span>
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{course.testCount} tests</span>
                    <span className="rounded-lg bg-surface-2 px-2.5 py-1.5">{accessLabel(course.accessDays, course.lifetimeAccess)}</span>
                  </div>

                  <div className="mt-6 flex items-end justify-between gap-4 border-t border-line pt-5">
                    <div>
                      <PriceTag price={course.price} originalPrice={course.originalPrice} size="lg" />
                      {course.originalPrice != null && course.originalPrice > course.price && (
                        <p className="mt-1.5 inline-flex rounded-md bg-success-soft px-2 py-0.5 text-[0.68rem] font-bold text-success">
                          {t('Save', 'ఆదా')} {inr(Number(course.originalPrice) - Number(course.price))}
                        </p>
                      )}
                      <p className="mt-1.5 text-[0.72rem] font-semibold text-muted">One-time · {accessLabel(course.accessDays, course.lifetimeAccess).toLowerCase()}</p>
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

          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-line-strong bg-surface/50 px-5 py-4 text-sm text-muted sm:flex-row sm:items-center">
            <p className="flex items-start gap-2.5">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
              <span><strong className="font-bold text-ink">Simple, course-scoped access.</strong> A purchase unlocks only the course you chose. Renewing an active course adds time from its current expiry date.</span>
            </p>
            <Link to="/register" className="btn btn-ghost btn-sm shrink-0 text-primary">Create free account <ArrowRight size={14} /></Link>
          </div>
        </div>
      </section>

      {/* ---------- Exams ---------- */}
      {exams.length > 0 && (
        <section id="exams" className="scroll-mt-24 border-y border-line bg-surface/45 py-20">
          <div className="section-shell">
            <motion.div {...fadeUp} className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="eyebrow">Exams covered</p>
                <h2 className="display-title mt-3 text-3xl sm:text-[2.5rem]">Built for the Group 2 syllabus.</h2>
                <p className="mt-3 text-ink-soft">Prepare for the APPSC Group 2 screening test and mains with realistic timed practice.</p>
              </div>
              <Link to="/register" className="btn btn-primary shrink-0">Start preparing <ArrowRight size={15} /></Link>
            </motion.div>
            <div className="grid gap-5 md:grid-cols-2">
              {exams.map((exam, i) => {
                const examCourses = courses.filter((c) => c.examinationId === exam.id)
                return (
                  <motion.div key={exam.id} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.07 }} className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
                    <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${i % 2 === 0 ? 'bg-primary-soft text-primary' : 'bg-accent-soft text-accent'}`}>
                      <FileText size={25} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl font-semibold">{exam.name}</h3>
                        <Badge tone="neutral">{exam.code}</Badge>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">{exam.description}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {examCourses.length > 0 ? (
                          examCourses.map((c) => (
                            <Link key={c.id} to={`/courses/${c.slug}`} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink-soft transition-colors hover:border-primary hover:text-primary">
                              {c.level} · <PriceTag price={c.price} originalPrice={c.originalPrice} size="sm" className="inline-flex align-baseline" />
                            </Link>
                          ))
                        ) : (
                          <span className="text-xs text-muted">Courses coming soon</span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {/* ---------- Features ---------- */}
      <section id="why" className="scroll-mt-24 py-20">
        <div className="section-shell">
          <motion.div {...fadeUp} className="mx-auto mb-11 max-w-2xl text-center">
            <p className="eyebrow justify-center">Why {name}</p>
            <h2 className="display-title mt-3 text-3xl sm:text-[2.65rem]">Everything you need to practise with intent.</h2>
            <p className="mt-4 text-pretty text-ink-soft">No noisy dashboards. No gamified distractions. Just the tools that move a serious aspirant from &ldquo;I read it&rdquo; to &ldquo;I can answer it under time.&rdquo;</p>
          </motion.div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <motion.div key={f.title} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.05 }} className="card p-6">
                <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2 text-primary"><f.icon size={21} /></span>
                <h3 className="font-display text-xl font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- AI split ---------- */}
      <section className="py-10">
        <div className="section-shell">
          <motion.div {...fadeUp} className="grain relative overflow-hidden rounded-[2rem] bg-[#15211f] px-6 py-10 text-[#f3eee4] sm:px-10 lg:grid lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-14 lg:py-14">
            <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#1d6a72]/50 blur-3xl" />
            <div className="relative">
              <p className="eyebrow text-[#f2b76b]">AI study companion</p>
              <h2 className="display-title mt-3 text-3xl text-white sm:text-[2.6rem]">Stuck on an option? Ask why — in English or తెలుగు.</h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#c7d2cc] sm:text-base">
                Each solution can come with a clear step-by-step rationale, and the tutor can explain concepts in your language. AI output is always marked, never edits the official key, and falls back to curated notes if the provider is unavailable.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  'AI-generated label on every generated explanation',
                  'Official answer keys and scoring are never changed by AI',
                  'Explanations are cached; usage and cost are tracked with rate limits',
                  'AI is locked while you are inside a live timed test',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2.5 text-[#e6ece8]">
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#7fc6a6]" /> {t}
                  </li>
                ))}
              </ul>
              <Link to={user ? '/app/ai-tutor' : '/register'} className="btn btn-primary btn-lg mt-8">
                Try the AI tutor <ArrowRight size={16} />
              </Link>
            </div>

            <div className="relative mt-10 lg:mt-0" aria-hidden="true">
              <div className="rounded-2xl bg-white/[0.07] p-4 backdrop-blur-sm ring-1 ring-white/10 sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#48d2a2] text-xs font-extrabold text-[#073526]">AR</span>
                    <span className="text-xs font-bold text-[#e6ece8]">You</span>
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.1em] text-[#c7d2cc]">Telugu</span>
                </div>
                <div className="mt-3 ml-10 rounded-2xl rounded-tl-md bg-[#233430] px-4 py-3 text-sm text-[#e6ece8]">
                  <span className="font-telugu">ఆర్టికల్ 356 మరియు రాష్ట్రపతి పాలన మధ్య సంబంధం ఏమిటి?</span>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2b76b] text-[#15211f]"><Sparkles size={15} /></span>
                  <span className="text-xs font-bold text-[#e6ece8]">{name} AI tutor</span>
                  <span className="badge badge-gold bg-[#f2b76b]/15 text-[#f2b76b]">AI-generated</span>
                </div>
                <div className="font-telugu ml-10 mt-3 rounded-2xl rounded-tl-md bg-white/[0.08] px-4 py-3.5 text-sm leading-relaxed text-[#e6ece8]">
                  ఆర్టికల్ 356 ప్రకారం, రాష్ట్ర ప్రభుత్వ యంత్రాంగం విఫలమైనప్పుడు రాష్ట్రపతి ఆ రాష్ట్ర పరిపాలనను తన చేతికి తీసుకోవచ్చు. దీనినే <strong className="font-bold text-white">రాష్ట్రపతి పాలన</strong> అంటారు. ఇది ఆర్టికల్ 352 (జాతీయ అత్యవసర పరిస్థితి) మరియు ఆర్టికల్ 360 (ఆర్థిక అత్యవసర పరిస్థితి) కంటే భిన్నమైనది.
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {['Why is it called President’s Rule?', 'Difference with Article 355', 'Give a 2016 example'].map((s) => (
                    <span key={s} className="rounded-full border border-white/15 px-3 py-1.5 text-[0.7rem] font-semibold text-[#c7d2cc]">{s}</span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="scroll-mt-24 py-20">
        <div className="section-shell">
          <motion.div {...fadeUp} className="mb-11 max-w-2xl">
            <p className="eyebrow">How it works</p>
            <h2 className="display-title mt-3 text-3xl sm:text-[2.6rem]">Four steps. One steady climb.</h2>
          </motion.div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((s, i) => (
              <motion.div key={s.n} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.07 }} className="card relative overflow-hidden p-6">
                <span className="font-display block text-5xl font-semibold text-primary/20">{s.n}</span>
                <h3 className="font-display mt-3 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { icon: CreditCard, title: t('From ₹499 per course', 'ఒక కోర్సు ₹499 నుండి'), body: t('Offer price shown clearly before checkout. No hidden platform fee.', 'చెల్లింపు ముందు ఆఫర్ ధర స్పష్టంగా కనిపిస్తుంది. దాచిన రుసుము లేదు.') },
              { icon: LockKeyhole, title: 'Server-verified access', body: 'Course access is enforced by the backend on every test and explanation.' },
              { icon: Languages, title: 'Bilingual learning', body: 'English and Telugu questions, explanations and tutor replies.' },
            ].map((b) => (
              <div key={b.title} className="flex items-start gap-3 rounded-2xl border border-line bg-surface/60 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><b.icon size={18} /></span>
                <div>
                  <p className="text-sm font-extrabold">{b.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{b.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="scroll-mt-24 border-t border-line bg-surface/45 py-20">
        <div className="section-shell grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <motion.div {...fadeUp}>
            <p className="eyebrow">Questions, answered</p>
            <h2 className="display-title mt-3 text-3xl sm:text-[2.6rem]">Before you take the next step.</h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              Still unsure about something? Write to us at{' '}
              <a className="link" href={`mailto:${setting('brand.supportEmail', 'support@group2.in')}`}>{setting('brand.supportEmail', 'support@group2.in')}</a>{' '}
              or raise a ticket from your dashboard after signing up.
            </p>
            <Quote className="mt-8 h-8 w-8 text-primary/40" />
            <p className="font-display mt-2 text-xl font-medium leading-snug">“One focused mock at a time.”</p>
            <p className="mt-1 text-xs font-bold uppercase tracking-[0.14em] text-muted">{name} · {setting('brand.tagline', '')}</p>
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
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="py-20">
        <div className="section-shell">
          <motion.div {...fadeUp} className="grain relative overflow-hidden rounded-[2rem] bg-primary px-6 py-12 text-center text-on-primary sm:px-12 sm:py-16">
            <div className="absolute -left-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-24 -right-10 h-64 w-64 rounded-full bg-black/10 blur-2xl" />
            <div className="relative mx-auto max-w-2xl">
              <Target className="mx-auto mb-4 opacity-80" size={30} />
              <h2 className="display-title text-balance text-3xl sm:text-5xl">Your next step is one mock away.</h2>
              <p className="mx-auto mt-4 max-w-lg text-pretty text-sm leading-relaxed text-on-primary/85 sm:text-base">
                Create a free account, see every course and test, and pay only when you are ready to unlock a course. Your rank will thank you for starting today.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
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
