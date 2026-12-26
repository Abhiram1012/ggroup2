import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BadgeCheck, CalendarDays, KeyRound, LogOut, Mail, Moon, Phone, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useTheme } from '../../lib/theme'
import { useToast } from '../../components/toast'
import { formatDate, initials } from '../../lib/utils'
import { Alert, Badge, Button, Field, Input, PageHeader } from '../../components/ui'

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120, 'Name is too long'),
  displayName: z.string().trim().min(2, 'Display name needs at least 2 characters').max(60, 'Display name is too long'),
  phone: z.string().trim().regex(/^(?:\+91[- ]?)?[6-9][0-9]{9}$/, 'Enter a valid 10-digit Indian mobile number'),
})
type ProfileForm = z.infer<typeof profileSchema>

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Use at least 8 characters').max(72, 'Password is too long'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' })
type PasswordForm = z.infer<typeof passwordSchema>

export default function ProfilePage() {
  const { user, refreshMe, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const [profileError, setProfileError] = useState('')
  const [passwordError, setPasswordError] = useState('')

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: user?.fullName || '', displayName: user?.displayName || '', phone: user?.phone || '' },
  })

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const saveProfile = async (values: ProfileForm) => {
    setProfileError('')
    try {
      await api.put('/auth/me', values)
      await refreshMe()
      toast.success('Profile updated', 'Your details are saved.')
    } catch (err) {
      const info = getApiError(err)
      setProfileError(info.message)
    }
  }

  const changePassword = async (values: PasswordForm) => {
    setPasswordError('')
    try {
      await api.post('/auth/change-password', values)
      toast.success('Password changed', 'All sessions were signed out. Please sign in again with your new password.')
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      const info = getApiError(err)
      setPasswordError(info.message)
    }
  }

  if (!user) return null

  return (
    <div>
      <PageHeader eyebrow="Account" title="Profile & settings" description="Manage your personal details, password and appearance. Your display name appears on leaderboards." />

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        {/* Identity card */}
        <div className="space-y-5">
          <section className="card p-6">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary font-display text-2xl font-semibold text-on-primary">{initials(user.fullName || user.displayName)}</span>
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-semibold leading-tight">{user.fullName}</h2>
                <p className="mt-0.5 truncate text-sm text-muted">{user.email}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {user.roles.map((r) => <Badge key={r} tone={r.includes('ADMIN') ? 'accent' : 'primary'}>{r.replace(/_/g, ' ')}</Badge>)}
                </div>
              </div>
            </div>
            <dl className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
              <div className="flex items-center gap-3"><Mail size={15} className="text-muted" /><span className="flex-1 truncate">{user.email}</span>{user.emailVerified ? <Badge tone="success"><BadgeCheck size={12} /> Verified</Badge> : <Badge tone="warning">Not verified</Badge>}</div>
              <div className="flex items-center gap-3"><Phone size={15} className="text-muted" /><span className="flex-1">{user.phone}</span>{user.phoneVerified ? <Badge tone="success"><BadgeCheck size={12} /> Verified</Badge> : <Badge tone="neutral">Unverified</Badge>}</div>
              <div className="flex items-center gap-3"><CalendarDays size={15} className="text-muted" /><span className="flex-1 text-muted">Member since {formatDate(user.createdAt)}</span></div>
              <div className="flex items-center gap-3"><ShieldCheck size={15} className="text-muted" /><span className="flex-1 text-muted">Leaderboard name: <strong className="text-ink">{user.displayName}</strong></span></div>
            </dl>
            <Button variant="secondary" size="sm" className="mt-5 w-full" onClick={async () => { if (!window.confirm('Log out of your Group 2 account?')) return; await logout(); navigate('/login', { replace: true }) }}>
              <LogOut size={15} /> Sign out of this device
            </Button>
          </section>

          <section className="card p-5">
            <h3 className="font-display text-lg font-semibold">Appearance</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">Your choice is remembered on this device. On your first visit we follow your system preference.</p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => theme === 'dark' && toggleTheme()}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold ${theme === 'light' ? 'border-primary bg-primary-soft text-primary' : 'border-line text-muted hover:text-ink'}`}
                aria-pressed={theme === 'light'}
              >
                <Sun size={16} /> Light
              </button>
              <button
                onClick={() => theme === 'light' && toggleTheme()}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold ${theme === 'dark' ? 'border-primary bg-primary-soft text-primary' : 'border-line text-muted hover:text-ink'}`}
                aria-pressed={theme === 'dark'}
              >
                <Moon size={16} /> Dark
              </button>
            </div>
          </section>
        </div>

        {/* Forms */}
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><UserRound size={19} className="text-primary" /> Personal details</h2>
            <p className="mt-1 text-xs text-muted">Your display name is shown on the leaderboard instead of your full name.</p>
            <form onSubmit={profileForm.handleSubmit(saveProfile)} className="mt-5 space-y-4" noValidate>
              {profileError && <Alert tone="danger">{profileError}</Alert>}
              <Field label="Full name" htmlFor="profile-fullName" error={profileForm.formState.errors.fullName?.message} required>
                <Input id="profile-fullName" autoComplete="name" {...profileForm.register('fullName')} aria-invalid={!!profileForm.formState.errors.fullName} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Display name" htmlFor="profile-displayName" error={profileForm.formState.errors.displayName?.message} hint="e.g. Ananya R." required>
                  <Input id="profile-displayName" {...profileForm.register('displayName')} aria-invalid={!!profileForm.formState.errors.displayName} maxLength={60} />
                </Field>
                <Field label="Mobile number" htmlFor="profile-phone" error={profileForm.formState.errors.phone?.message} hint="Email cannot be changed here." required>
                  <Input id="profile-phone" type="tel" autoComplete="tel" {...profileForm.register('phone')} aria-invalid={!!profileForm.formState.errors.phone} />
                </Field>
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={profileForm.formState.isSubmitting}>Save changes</Button>
              </div>
            </form>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><KeyRound size={19} className="text-primary" /> Change password</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">For your security, changing your password signs out all devices and asks you to sign in again.</p>
            <form onSubmit={passwordForm.handleSubmit(changePassword)} className="mt-5 space-y-4" noValidate>
              {passwordError && <Alert tone="danger">{passwordError}</Alert>}
              <Field label="Current password" htmlFor="currentPassword" error={passwordForm.formState.errors.currentPassword?.message} required>
                <Input id="currentPassword" type="password" autoComplete="current-password" {...passwordForm.register('currentPassword')} aria-invalid={!!passwordForm.formState.errors.currentPassword} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password" htmlFor="newPassword" error={passwordForm.formState.errors.newPassword?.message} hint="At least 8 characters." required>
                  <Input id="newPassword" type="password" autoComplete="new-password" {...passwordForm.register('newPassword')} aria-invalid={!!passwordForm.formState.errors.newPassword} />
                </Field>
                <Field label="Confirm new password" htmlFor="confirmNewPassword" error={passwordForm.formState.errors.confirmPassword?.message} required>
                  <Input id="confirmNewPassword" type="password" autoComplete="new-password" {...passwordForm.register('confirmPassword')} aria-invalid={!!passwordForm.formState.errors.confirmPassword} />
                </Field>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" loading={passwordForm.formState.isSubmitting}><KeyRound size={15} /> Update password</Button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
