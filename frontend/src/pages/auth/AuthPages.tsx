import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react'
import { useAuth } from '../../lib/auth'
import { getApiError } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useToast } from '../../components/toast'
import { Logo } from '../../components/Logo'
import { ThemeToggle } from '../../components/PublicChrome'
import { Alert, Button, Field, Input, Select } from '../../components/ui'

function AuthLayout({ title, subtitle, children, footer, wide, compact = false }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; wide?: boolean; compact?: boolean }) {
  return (
    <div className={`grid min-h-screen lg:grid-cols-[1.02fr_1fr] ${compact ? 'lg:h-screen lg:overflow-hidden' : ''}`}>
      {/* Brand panel */}
      <aside className={`auth-brand-panel grain relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:justify-between ${compact ? 'p-8 xl:p-10' : 'p-10 xl:p-14'}`}>
        <div className="absolute -right-24 -top-28 h-96 w-96 rounded-full bg-[#48d2a2]/30 blur-3xl" />
        <div className="absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-[#6f98ff]/30 blur-3xl" />
        <div className="relative flex items-center justify-between">
          <Link to="/" aria-label="group2.in home">
            <Logo markSize={38} textClassName="text-white" />
          </Link>
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c7d2cc] hover:text-white">
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>

        <div className={`relative max-w-lg ${compact ? 'my-6' : 'my-12'}`}>
          <p className="eyebrow text-[#9af0d0]">Your APPSC study desk</p>
          <h2 className={`display-title mt-4 leading-[1.08] text-white ${compact ? 'text-3xl xl:text-4xl' : 'text-4xl xl:text-[3.1rem]'}`}>
            Practise the exam. Understand your score. Improve your next attempt.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-blue-100 xl:text-base">
            Practice with timed mocks, understand every answer, and see exactly which topics need another revision.
          </p>

          <div className={`space-y-3 ${compact ? 'mt-5 hidden xl:block' : 'mt-9'}`}>
            {[
              { icon: Timer, title: 'Timed mock tests', body: 'Autosave, question palette and negative marking — exam-day habits from day one.' },
              { icon: BarChart3, title: 'Subject & topic analytics', body: 'Accuracy, pace and time spent on correct vs. incorrect answers.' },
              { icon: Sparkles, title: 'AI explanations & tutor', body: 'English and తెలుగు support, always labelled and never changing the answer key.' },
            ].map((f) => (
              <div key={f.title} className="flex items-start gap-3.5 rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-white/10">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#48d2a2]/15 text-[#9af0d0]"><f.icon size={17} /></span>
                <div>
                  <p className="text-sm font-extrabold text-white">{f.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#a9bcb5]">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-3 text-xs text-blue-100">
          <ShieldCheck size={15} className="text-[#9af0d0]" />
          Your APPSC mock answers save as you go.
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex min-h-screen flex-col lg:min-h-0">
        <div className={`flex items-center justify-between px-5 lg:px-10 ${compact ? 'py-3' : 'py-4'}`}>
          <Link to="/" className="lg:hidden" aria-label="group2.in home"><Logo markSize={32} /></Link>
          <div className="hidden lg:block" />
          <ThemeToggle />
        </div>
        <div className={`flex flex-1 items-center justify-center px-5 lg:px-10 ${compact ? 'py-3' : `pb-12 ${wide ? 'pt-2' : 'pt-4'}`}`}>
          <div className={`w-full ${wide ? 'max-w-xl' : 'max-w-[25rem]'}`}>
            <p className={`eyebrow ${compact ? 'mb-1' : 'mb-2'}`}>group2.in account</p>
            <h1 className={`display-title ${compact ? 'text-[1.85rem] sm:text-[2.1rem]' : 'text-3xl sm:text-[2.35rem]'}`}>{title}</h1>
            {subtitle && <p className={`text-sm leading-relaxed text-muted ${compact ? 'mt-1.5' : 'mt-2.5'}`}>{subtitle}</p>}
            <div className={compact ? 'mt-4' : 'mt-7'}>{children}</div>
            {footer && <div className={`text-center text-sm text-muted ${compact ? 'mt-4' : 'mt-6'}`}>{footer}</div>}
          </div>
        </div>
        <div className={`text-center text-xs text-muted lg:px-10 ${compact ? 'px-5 pb-3' : 'px-5 pb-6'}`}>
          <Link to="/" className="hover:text-ink">← Back to home</Link>
          <span className="mx-2">·</span>
          <Link to="/privacy" className="hover:text-ink">Privacy</Link>
          <span className="mx-2">·</span>
          <Link to="/terms" className="hover:text-ink">Terms</Link>
        </div>
      </main>
    </div>
  )
}

/* ----------------------------- Login ----------------------------- */

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or mobile number'),
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean(),
})
type LoginForm = z.infer<typeof loginSchema>

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [errorCode, setErrorCode] = useState<string | undefined>()
  const [showPassword, setShowPassword] = useState(false)
  const from = (location.state as { from?: string } | null)?.from

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { identifier: '', password: '', rememberMe: false } })

  useEffect(() => {
    if (user) navigate(from || (user.admin ? '/admin' : '/app'), { replace: true })
  }, [user, navigate, from])

  const onSubmit = async (values: LoginForm) => {
    setError('')
    setErrorCode(undefined)
    try {
      const res = await login(values)
      navigate(from || (res.user.admin ? '/admin' : '/app'), { replace: true })
    } catch (err) {
      const info = getApiError(err)
      setError(info.message)
      setErrorCode(info.code)
    }
  }

  const fillDemo = (kind: 'student' | 'admin') => {
    setValue('identifier', kind === 'student' ? 'student@group2.in' : 'admin@group2.in')
    setValue('password', kind === 'student' ? 'Student@123' : 'Admin@12345')
    setError('')
  }

  return (
    <AuthLayout
      compact
      title="Welcome back"
      subtitle="Sign in to continue your preparation."
      footer={<>New to group2.in? <Link to="/register" state={location.state} className="link">Create a free account</Link></>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && (
          <Alert tone="danger" title="Could not sign you in">
            {error}
            {errorCode === 'EMAIL_NOT_VERIFIED' || /verif/i.test(error) ? (
              <div className="mt-1.5">
                <Link to={`/verify?identifier=${encodeURIComponent(getValues('identifier'))}`} className="font-bold underline">Verify your account now</Link>
              </div>
            ) : null}
          </Alert>
        )}
        <Field label="Email or mobile number" htmlFor="identifier" error={errors.identifier?.message} required>
          <Input id="identifier" autoComplete="username" placeholder="you@example.com or 98765 43210" autoFocus {...register('identifier')} aria-invalid={!!errors.identifier} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} required>
          <div className="relative">
            <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" className="pr-11" {...register('password')} aria-invalid={!!errors.password} />
            <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted hover:text-ink" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>
        <div className="flex items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" className="h-4 w-4 accent-[var(--c-primary)]" {...register('rememberMe')} />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="link text-sm">Forgot password?</Link>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Sign in <ArrowRight size={16} />
        </Button>
      </form>

      <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-surface/50 px-3 py-2.5">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted">Demo login credentials</p>
        <div className="mt-2 space-y-1.5">
          {([
            { kind: 'student' as const, label: 'Student', creds: 'student@group2.in / Student@123' },
            { kind: 'admin' as const, label: 'Admin', creds: 'admin@group2.in / Admin@12345' },
          ]).map((d) => (
            <div key={d.kind} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2/70 px-2.5 py-1.5">
              <div className="min-w-0">
                <span className="text-xs font-bold">{d.label}: </span>
                <span className="truncate font-mono text-[0.68rem] text-muted">{d.creds}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => fillDemo(d.kind)}>Use</Button>
            </div>
          ))}
        </div>
      </div>
    </AuthLayout>
  )
}

/* ----------------------------- Register ----------------------------- */

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120, 'Name is too long'),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    phone: z.string().trim().regex(/^(?:\+91[- ]?)?[6-9][0-9]{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters')
      .max(72, 'Password is too long')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/\d/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
    acceptTerms: z.boolean().refine((v) => v === true, { message: 'Please accept the terms and privacy policy.' }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' })
type RegisterForm = z.infer<typeof registerSchema>

export function RegisterPage() {
  const { register: registerUser, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '', confirmPassword: '', acceptTerms: false },
  })
  const passwordValue = watch('password')

  useEffect(() => {
    if (user) navigate('/app', { replace: true })
  }, [user, navigate])

  const onSubmit = async (values: RegisterForm) => {
    setError('')
    try {
      const res = await registerUser(values)
      navigate('/verify', {
        state: {
          identifier: res.email,
          email: res.email,
          phone: res.phone,
          devOtpEmail: res.devOtpEmail,
          devOtpSms: res.devOtpSms,
          from: (location.state as { from?: string } | null)?.from,
        },
      })
    } catch (err) {
      const info = getApiError(err)
      setError(info.message)
    }
  }

  const strength = (() => {
    let score = 0
    if (passwordValue.length >= 8) score++
    if (/[A-Z]/.test(passwordValue) && /[a-z]/.test(passwordValue)) score++
    if (/\d/.test(passwordValue)) score++
    if (/[^A-Za-z0-9]/.test(passwordValue)) score++
    return score
  })()

  return (
    <AuthLayout
      title="Create your free account"
      subtitle="Register in under a minute. You pay only when you choose to unlock a course."
      footer={<>Already have an account? <Link to="/login" state={location.state} className="link">Sign in</Link></>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && <Alert tone="danger" title="Could not create your account">{error}</Alert>}
        <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message} required>
          <Input id="fullName" autoComplete="name" placeholder="e.g. Ananya Rao" autoFocus {...register('fullName')} aria-invalid={!!errors.fullName} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email address" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} aria-invalid={!!errors.email} />
          </Field>
          <Field label="Mobile number" htmlFor="phone" error={errors.phone?.message} required>
            <Input id="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="10-digit number" {...register('phone')} aria-invalid={!!errors.phone} />
          </Field>
        </div>
        <Field label="Password" htmlFor="password" error={errors.password?.message} required hint={!errors.password ? 'At least 8 characters with a letter and a number.' : undefined}>
          <div className="relative">
            <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a strong password" className="pr-11" {...register('password')} aria-invalid={!!errors.password} />
            <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted hover:text-ink" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {passwordValue && (
            <div className="mt-2 flex gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${i < strength ? (strength <= 1 ? 'bg-danger' : strength === 2 ? 'bg-warning' : 'bg-success') : 'bg-surface-2'}`} />
              ))}
            </div>
          )}
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
          <Input id="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your password" {...register('confirmPassword')} aria-invalid={!!errors.confirmPassword} />
        </Field>
        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--c-primary)]" {...register('acceptTerms')} />
            <span>I agree to the <Link to="/terms" target="_blank" className="link">Terms of use</Link> and <Link to="/privacy" target="_blank" className="link">Privacy policy</Link>.</span>
          </label>
          {errors.acceptTerms && <p className="field-error">{errors.acceptTerms.message}</p>}
        </div>
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Create account <ArrowRight size={16} />
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted">Next, we will send a 6-digit code to verify your email or mobile.</p>
      </form>
    </AuthLayout>
  )
}

/* ----------------------------- Verify OTP ----------------------------- */

export function VerifyPage() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const { verifyOtp, user } = useAuth()
  const state = (location.state || {}) as { identifier?: string; email?: string; phone?: string; devOtpEmail?: string; devOtpSms?: string; from?: string }
  const initialIdentifier = params.get('identifier') || state.email || state.identifier || ''

  const [identifier, setIdentifier] = useState(initialIdentifier)
  const [channel, setChannel] = useState<'EMAIL' | 'SMS'>(initialIdentifier.includes('@') || !initialIdentifier ? 'EMAIL' : 'SMS')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState(channel === 'EMAIL' ? state.devOtpEmail || '' : state.devOtpSms || '')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (user) navigate(state.from || '/app', { replace: true })
  }, [user, navigate, state.from])

  const devEmail = state.devOtpEmail || ''
  const devSms = state.devOtpSms || ''

  const switchChannel = (next: 'EMAIL' | 'SMS') => {
    setChannel(next)
    setDevCode(next === 'EMAIL' ? devEmail : devSms)
    setInfo('')
    setError('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (!identifier.trim()) return setError('Enter the email or mobile number you registered with.')
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit verification code.')
    setSubmitting(true)
    try {
      await verifyOtp(identifier.trim(), channel, code)
      toast.success('Account verified', 'Welcome to group2.in. Your APPSC study desk is ready.')
      navigate(state.from || '/app', { replace: true })
    } catch (err) {
      setError(getApiError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  const resend = async () => {
    setError('')
    setInfo('')
    if (!identifier.trim()) return setError('Enter your email or mobile number first.')
    setResending(true)
    try {
      const { data } = await import('../../lib/api').then((m) =>
        m.api.post<{ message: string; devCode?: string; devMode: boolean }>('/auth/resend-otp', { identifier: identifier.trim(), channel }),
      )
      setInfo(data.message)
      if (data.devCode) setDevCode(data.devCode)
      toast.success('Code sent', data.message)
    } catch (err) {
      setError(getApiError(err).message)
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Verify your account"
      subtitle="Enter the 6-digit code we sent to your email or mobile number to activate your account."
      footer={<>Wrong details? <Link to="/register" className="link">Register again</Link> or <Link to="/login" className="link">sign in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger" title="Verification failed">{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        {devCode && (
          <Alert tone="info" title="Development mode OTP">
            <span>No real email or SMS was sent. Your code is </span>
            <button type="button" className="font-mono text-base font-extrabold tracking-[0.2em] underline" onClick={() => setCode(devCode)}>{devCode}</button>
            <span>. Click the code to fill it in.</span>
          </Alert>
        )}
        <Field label="Email or mobile number" htmlFor="verify-identifier" required>
          <Input id="verify-identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com or 9876543210" autoComplete="username" />
        </Field>
        <div>
          <span className="label">Send the code to</span>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface-2/60 p-1">
            {(['EMAIL', 'SMS'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => switchChannel(c)}
                className={`rounded-lg px-3 py-2 text-sm font-bold transition-colors ${channel === c ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                aria-pressed={channel === c}
              >
                {c === 'EMAIL' ? 'Email' : 'Mobile SMS'}
              </button>
            ))}
          </div>
        </div>
        <Field label="6-digit code" htmlFor="otp" error={code && !/^\d{0,6}$/.test(code) ? 'Digits only' : undefined} required>
          <Input
            id="otp"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            className="text-center font-mono text-xl font-bold tracking-[0.45em]"
            maxLength={6}
            autoFocus
          />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={submitting}>
          <MailCheck size={17} /> Verify &amp; continue
        </Button>
        <Button type="button" variant="ghost" className="w-full" loading={resending} onClick={resend}>
          Resend code
        </Button>
      </form>
    </AuthLayout>
  )
}

/* ----------------------------- Forgot / Reset password ----------------------------- */

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState<1 | 2>(1)
  const [identifier, setIdentifier] = useState('')
  const [channel, setChannel] = useState<'EMAIL' | 'SMS'>('EMAIL')
  const [devCode, setDevCode] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (!identifier.trim()) return setError('Enter your registered email or mobile number.')
    setLoading(true)
    try {
      const { data } = await import('../../lib/api').then((m) =>
        m.api.post<{ message: string; devCode?: string; devMode: boolean }>('/auth/forgot-password', { identifier: identifier.trim() }),
      )
      setInfo(data.message)
      if (data.devCode) {
        setDevCode(data.devCode)
        setChannel(identifier.includes('@') ? 'EMAIL' : 'SMS')
        setCode(data.devCode)
      }
      setStep(2)
    } catch (err) {
      setError(getApiError(err).message)
    } finally {
      setLoading(false)
    }
  }

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit reset code.')
    if (newPassword.length < 8) return setError('New password must be at least 8 characters.')
    if (newPassword !== confirmPassword) return setError('Passwords do not match.')
    setLoading(true)
    try {
      await import('../../lib/api').then((m) =>
        m.api.post('/auth/reset-password', { identifier: identifier.trim(), code, newPassword, confirmPassword }),
      )
      toast.success('Password updated', 'Sign in with your new password.')
      navigate('/login', { replace: true })
    } catch (err) {
      setError(getApiError(err).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title={step === 1 ? 'Forgot your password?' : 'Set a new password'}
      subtitle={step === 1 ? 'Enter your registered email or mobile number and we will send a 6-digit reset code.' : `Enter the code sent to ${identifier} and choose a new password.`}
      footer={<>Remembered it? <Link to="/login" className="link">Back to sign in</Link></>}
    >
      {step === 1 ? (
        <form onSubmit={requestCode} className="space-y-4" noValidate>
          {error && <Alert tone="danger" title="Could not send a reset code">{error}</Alert>}
          <Field label="Email or mobile number" htmlFor="forgot-identifier" required>
            <Input id="forgot-identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com or 9876543210" autoComplete="username" autoFocus />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            <KeyRound size={16} /> Send reset code
          </Button>
        </form>
      ) : (
        <form onSubmit={resetPassword} className="space-y-4" noValidate>
          {error && <Alert tone="danger" title="Could not reset your password">{error}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}
          {devCode && (
            <Alert tone="info" title="Development mode reset code">
              <span>No real message was sent. Code: </span>
              <button type="button" className="font-mono text-base font-extrabold tracking-[0.2em] underline" onClick={() => setCode(devCode)}>{devCode}</button>
            </Alert>
          )}
          <Field label="Reset code" htmlFor="reset-code" required>
            <Input id="reset-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" className="text-center font-mono text-lg font-bold tracking-[0.4em]" />
          </Field>
          <Field label="New password" htmlFor="new-password" required hint="At least 8 characters, with a letter and a number.">
            <div className="relative">
              <Input id="new-password" type={showPassword ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="New password" className="pr-11" />
              <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted hover:text-ink" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>
          <Field label="Confirm new password" htmlFor="confirm-new-password" required>
            <Input id="confirm-new-password" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" placeholder="Re-enter new password" />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            <CheckCircle2 size={17} /> Update password
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setStep(1); setError(''); setInfo('') }}>
            Use a different email or mobile
          </Button>
        </form>
      )}
      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-muted">
        <Loader2 size={12} className="hidden" />
        Protected by rate limits and one-time codes that expire in 10 minutes.
      </div>
    </AuthLayout>
  )
}

export { Select }
