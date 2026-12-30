import clsx, { type ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

export function inr(value: number | string | undefined | null, options: { decimals?: boolean } = {}) {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: options.decimals || n % 1 !== 0 ? 2 : 0,
    minimumFractionDigits: options.decimals ? 2 : 0,
  }).format(n)
}

export function num(value: number | string | undefined | null, digits = 2) {
  const n = Number(value ?? 0)
  return Number.isInteger(n) ? String(n) : n.toFixed(digits).replace(/\.?0+$/, '')
}

export function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function timeAgo(value?: string | null) {
  if (!value) return ''
  const diff = Date.now() - new Date(value).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(value)
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

export function formatMs(ms: number | undefined | null) {
  const s = Math.round((ms ?? 0) / 1000)
  if (s < 60) return `${s}s`
  return formatDuration(s)
}

export function accessLabel(accessDays: number, lifetime?: boolean) {
  if (lifetime) return 'Lifetime access'
  if (accessDays % 365 === 0) return `${accessDays / 365} year${accessDays / 365 > 1 ? 's' : ''} access`
  if (accessDays % 30 === 0) return `${accessDays / 30} months access`
  return `${accessDays} days access`
}

export function initials(name?: string) {
  if (!name) return 'S'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export function difficultyTone(d: string) {
  return d === 'EASY' ? 'success' : d === 'HARD' ? 'danger' : 'warning'
}

export function statusTone(status: string) {
  const s = status.toUpperCase()
  if (['PAID', 'APPROVED', 'CORRECT', 'RESOLVED', 'ACTIVE', 'PUBLISHED'].includes(s)) return 'success'
  if (['PENDING', 'PENDING_REVIEW', 'IN_PROGRESS', 'OPEN', 'UNDER_REVIEW', 'DRAFT', 'PREVIEW'].includes(s)) return 'warning'
  if (['FAILED', 'REFUNDED', 'REJECTED', 'ARCHIVED', 'INCORRECT', 'CLOSED', 'CANCELLED', 'REVOKED'].includes(s)) return 'danger'
  return 'neutral'
}

export function languageLabel(code: string) {
  return code === 'te' ? 'తెలుగు' : 'English'
}

export function toIso(value?: string | null): string | undefined {
  if (!value) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

export function toLocalInput(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function prettyKey(key: string) {
  return key.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}
