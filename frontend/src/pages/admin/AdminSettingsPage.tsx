import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, RefreshCw, Save, Search, Settings2, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { AdminAuditLog, Paged, PlatformSetting } from '../../lib/types'
import { cn, formatDateTime, prettyKey } from '../../lib/utils'
import { Alert, Badge, Button, EmptyState, Field, Input, PageHeader, PageLoader, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../../components/ui'

function categoryLabel(category: string) {
  const map: Record<string, string> = {
    GENERAL: 'General & branding',
    BRANDING: 'General & branding',
    PRICING: 'Pricing & access',
    PAYMENTS: 'Pricing & access',
    AI: 'AI features',
    FEATURES: 'Feature switches',
    CONTENT: 'Content',
    SUPPORT: 'Support',
  }
  return map[category?.toUpperCase()] || prettyKey(category || 'other')
}

export default function AdminSettingsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'audit' ? 'audit' : 'settings'
  const toast = useToast()
  const qc = useQueryClient()
  const branding = useBranding()
  const { can } = useAuth()
  const canSettings = can('SETTINGS_MANAGE')
  const canAudit = can('AUDIT_VIEW')

  const [edits, setEdits] = useState<Record<string, string>>({})
  const [auditPage, setAuditPage] = useState(0)
  const [entityFilter, setEntityFilter] = useState('')
  const [logoBusy, setLogoBusy] = useState<'light' | 'dark' | null>(null)

  const settingsQuery = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await api.get<PlatformSetting[]>('/admin/settings')).data,
    enabled: canSettings,
  })
  const auditQuery = useQuery({
    queryKey: ['admin-audit', auditPage, entityFilter],
    queryFn: async () => (await api.get<Paged<AdminAuditLog>>('/admin/audit-logs', { params: { page: auditPage, size: 30, entityType: entityFilter || undefined } })).data,
    enabled: canAudit && tab === 'audit',
  })

  const saveMutation = useMutation({
    mutationFn: async () => (await api.put<PlatformSetting[]>('/admin/settings', { values: edits })).data,
    onSuccess: () => {
      toast.success('Settings saved', 'Public pages and the student workspace use the new values.')
      setEdits({})
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['public-settings'] })
      qc.invalidateQueries({ queryKey: ['public-overview'] })
      branding.refresh()
    },
    onError: (err) => toast.error('Could not save settings', getApiError(err).message),
  })

  useEffect(() => {
    setAuditPage(0)
  }, [entityFilter])

  const settings = settingsQuery.data || []
  const grouped = useMemo(() => {
    const map = new Map<string, PlatformSetting[]>()
    settings.forEach((s) => {
      const key = categoryLabel(s.category || 'general')
      map.set(key, [...(map.get(key) || []), s])
    })
    return [...map.entries()]
  }, [settings])

  const valueOf = (s: PlatformSetting) => (s.key in edits ? edits[s.key] : s.value)
  const dirtyCount = Object.keys(edits).filter((k) => edits[k] !== settings.find((s) => s.key === k)?.value).length

  const setValue = (key: string, value: string) => setEdits((prev) => ({ ...prev, [key]: value }))

  const auditLogs = auditQuery.data?.content || []

  const refreshBranding = () => {
    qc.invalidateQueries({ queryKey: ['admin-settings'] })
    qc.invalidateQueries({ queryKey: ['public-settings'] })
    branding.refresh()
  }

  const uploadLogo = async (mode: 'light' | 'dark', file: File | undefined) => {
    if (!file || logoBusy) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Invalid logo file', 'Use a PNG, JPG or WEBP image.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo is too large', 'Use an image of 2 MB or smaller.')
      return
    }
    setLogoBusy(mode)
    try {
      const form = new FormData()
      form.append('file', file)
      await api.post(`/admin/settings/logo?mode=${mode}`, form)
      toast.success(`${mode === 'dark' ? 'Dark' : 'Light'} logo updated`, 'The new logo is live on public pages.')
      refreshBranding()
    } catch (err) {
      toast.error('Could not upload logo', getApiError(err).message)
    } finally {
      setLogoBusy(null)
    }
  }

  const removeLogo = async (mode: 'light' | 'dark') => {
    if (logoBusy) return
    const key = mode === 'dark' ? 'brand.logoDarkUrl' : 'brand.logoUrl'
    setLogoBusy(mode)
    try {
      await api.put('/admin/settings', { values: { [key]: '' } })
      toast.success(`${mode === 'dark' ? 'Dark' : 'Light'} logo removed`, mode === 'dark' ? 'Dark mode uses the light logo or built-in mark.' : 'The built-in mark is shown again.')
      refreshBranding()
    } catch (err) {
      toast.error('Could not remove logo', getApiError(err).message)
    } finally {
      setLogoBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Settings & audit log"
        description="Change branding, feature switches, pricing defaults and AI controls without a deployment. Every change is audit-logged."
        actions={
          tab === 'settings' && canSettings ? (
            <>
              <Button variant="secondary" size="sm" disabled={dirtyCount === 0 || saveMutation.isPending} onClick={() => setEdits({})}>Discard</Button>
              <Button size="sm" loading={saveMutation.isPending} disabled={dirtyCount === 0} onClick={() => saveMutation.mutate()}>
                <Save size={15} /> Save {dirtyCount > 0 ? `${dirtyCount} change${dirtyCount === 1 ? '' : 's'}` : 'changes'}
              </Button>
            </>
          ) : undefined
        }
      />

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'audit' ? { tab: 'audit' } : {}, { replace: true })}>
        <TabsList className="max-w-md">
          <TabsTrigger value="settings"><Settings2 size={14} className="mr-1.5 inline" /> Platform settings</TabsTrigger>
          <TabsTrigger value="audit"><History size={14} className="mr-1.5 inline" /> Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="settings">
          {!canSettings ? (
            <Alert tone="warning">You do not have permission to view or change platform settings.</Alert>
          ) : settingsQuery.isLoading ? (
            <PageLoader label="Loading settings…" />
          ) : settingsQuery.isError ? (
            <Alert tone="danger" title="Could not load settings">{getApiError(settingsQuery.error).message}</Alert>
          ) : (
            <div className="space-y-6">
              <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface/60 px-4 py-3.5 text-sm text-muted">
                <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
                <p><strong className="font-bold text-ink">Public vs internal.</strong> Settings marked <em>Public</em> are readable by the landing page and sign-in screens. Changes take effect for new requests immediately; the landing page may keep cached values for up to a minute.</p>
              </div>

              <section className="card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2/40 px-5 py-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold">Brand logo</h2>
                    <p className="mt-1 text-xs text-muted">Upload a logo for light mode and dark mode. PNG, JPG or WEBP up to 2 MB.</p>
                  </div>
                </div>
                <div className="grid gap-5 p-5 sm:grid-cols-2">
                  {(['light', 'dark'] as const).map((mode) => {
                    const key = mode === 'dark' ? 'brand.logoDarkUrl' : 'brand.logoUrl'
                    const current = settings.find((s) => s.key === key)?.value || ''
                    return (
                      <div key={mode} className="rounded-2xl border border-line p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-sm font-bold">{mode === 'dark' ? 'Dark mode logo' : 'Light mode logo'}</p>
                          <Badge tone="neutral">{mode === 'dark' ? 'Dark background' : 'Light background'}</Badge>
                        </div>
                        <div className={cn('flex h-28 items-center justify-center overflow-hidden rounded-xl border border-line px-4', mode === 'dark' ? 'bg-[#0d1514]' : 'bg-[#f5f8ff]')}>
                          {current ? (
                            <img src={current} alt={`${mode} mode logo`} className="max-h-20 max-w-full object-contain" />
                          ) : (
                            <span className={cn('text-xs font-semibold', mode === 'dark' ? 'text-[#98a49f]' : 'text-[#64748b]')}>
                              {mode === 'dark' ? 'Uses the light logo or built-in mark' : 'Built-in mark'}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 truncate font-mono text-[0.68rem] text-muted" title={current || key}>{current || key}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <label className={cn('btn btn-secondary btn-sm cursor-pointer', logoBusy && 'pointer-events-none opacity-60')}>
                            <Upload size={14} /> {logoBusy === mode ? 'Uploading…' : 'Upload logo'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                e.target.value = ''
                                void uploadLogo(mode, file)
                              }}
                            />
                          </label>
                          {current && (
                            <Button variant="ghost" size="sm" disabled={logoBusy !== null} onClick={() => void removeLogo(mode)}>
                              <Trash2 size={14} /> Remove
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>

              {dirtyCount > 0 && (
                <div className="sticky top-[4.8rem] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-sm shadow-sm">
                  <span className="font-bold text-primary">You have {dirtyCount} unsaved change{dirtyCount === 1 ? '' : 's'}.</span>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setEdits({})} disabled={saveMutation.isPending}>Discard</Button>
                    <Button size="sm" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}><Save size={14} /> Save changes</Button>
                  </div>
                </div>
              )}

              {grouped.map(([category, items]) => (
                <section key={category} className="card overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2/40 px-5 py-4">
                    <h2 className="font-display text-xl font-semibold">{category}</h2>
                    <Badge tone="neutral">{items.length} setting{items.length === 1 ? '' : 's'}</Badge>
                  </div>
                  <div className="divide-y divide-line">
                    {items.map((s) => {
                      const value = valueOf(s)
                      const isBool = s.value === 'true' || s.value === 'false'
                      const isLong = value.length > 70 || /message|heroSubtitle|description/i.test(s.key)
                      const edited = value !== s.value
                      return (
                        <div key={s.key} className={cn('grid gap-3 px-5 py-4 sm:grid-cols-[1fr_1.2fr] sm:items-start', edited && 'bg-warning-soft/20')}>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold leading-snug">{prettyKey(s.key.replace(/^[a-z]+\./, ''))}</p>
                              {s.publicSetting ? <Badge tone="accent">Public</Badge> : <Badge tone="neutral">Internal</Badge>}
                              {edited && <Badge tone="warning">Unsaved</Badge>}
                            </div>
                            <p className="mt-1 font-mono text-[0.68rem] text-muted">{s.key}</p>
                            {s.description && <p className="mt-1.5 text-xs leading-relaxed text-muted">{s.description}</p>}
                          </div>
                          <div>
                            {isBool ? (
                              <div className="flex items-center gap-3">
                                <Switch
                                  checked={value === 'true'}
                                  onCheckedChange={(checked) => setValue(s.key, checked ? 'true' : 'false')}
                                  label={value === 'true' ? 'Enabled' : 'Disabled'}
                                />
                              </div>
                            ) : isLong ? (
                              <Textarea rows={3} value={value} onChange={(e) => setValue(s.key, e.target.value)} aria-label={s.key} />
                            ) : (
                              <Input value={value} onChange={(e) => setValue(s.key, e.target.value)} aria-label={s.key} />
                            )}
                            {edited && (
                              <button className="mt-1.5 inline-flex items-center gap-1 text-[0.7rem] font-bold text-primary hover:underline" onClick={() => setEdits((prev) => { const next = { ...prev }; delete next[s.key]; return next })}>
                                <RefreshCw size={11} /> Reset to saved value
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="audit">
          {!canAudit ? (
            <Alert tone="warning">You do not have permission to view the audit log.</Alert>
          ) : (
            <div className="space-y-4">
              <div className="card flex flex-wrap items-end justify-between gap-3 p-4">
                <div className="w-full sm:w-64">
                  <label className="label" htmlFor="audit-entity">Filter by entity type</label>
                  <Select id="audit-entity" value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
                    <option value="">All entities</option>
                    {['COURSE', 'EXAMINATION', 'QUESTION', 'MOCK_TEST', 'TEST_SERIES', 'COUPON', 'PAYMENT', 'USER', 'ENTITLEMENT', 'SUPPORT_TICKET', 'ANNOUNCEMENT', 'EXPLANATION', 'SETTINGS', 'QUESTION_IMPORT_BATCH', 'CONTACT_MESSAGE'].map((t) => (
                      <option key={t} value={t}>{prettyKey(t)}</option>
                    ))}
                  </Select>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted"><Search size={13} /> {auditQuery.data ? `${auditQuery.data.totalElements} log entries` : ''}</p>
              </div>

              {auditQuery.isLoading ? (
                <PageLoader label="Loading audit log…" />
              ) : auditQuery.isError ? (
                <Alert tone="danger" title="Could not load audit log">{getApiError(auditQuery.error).message}</Alert>
              ) : auditLogs.length === 0 ? (
                <EmptyState icon={<History size={26} />} title="No audit entries" description="Administrative actions such as price changes, access grants, refunds and content edits will be recorded here." />
              ) : (
                <>
                  <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="table-base">
                        <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
                        <tbody>
                          {auditLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(log.createdAt)}</td>
                              <td className="text-xs">
                                <p className="font-semibold">{log.actorEmail || 'system'}</p>
                                {log.ipAddress && <p className="font-mono text-[0.65rem] text-muted">{log.ipAddress}</p>}
                              </td>
                              <td><Badge tone="primary">{prettyKey(log.action)}</Badge></td>
                              <td className="text-xs">
                                <p className="font-bold">{prettyKey(log.entityType)}</p>
                                {log.entityId && <p className="max-w-[9rem] truncate font-mono text-[0.65rem] text-muted" title={log.entityId}>{log.entityId}</p>}
                              </td>
                              <td className="max-w-[22rem]">
                                {log.details && Object.keys(log.details).length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(log.details).map(([k, v]) => (
                                      <span key={k} className="inline-block max-w-full truncate rounded-md bg-surface-2 px-2 py-1 text-[0.68rem] text-ink-soft" title={typeof v === 'object' ? JSON.stringify(v) : String(v)}>
                                        <strong>{k}:</strong> {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                      </span>
                                    ))}
                                  </div>
                                ) : <span className="text-xs text-muted">—</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <Button variant="secondary" size="sm" disabled={auditPage <= 0 || auditQuery.isFetching} onClick={() => setAuditPage((p) => Math.max(0, p - 1))}>Previous</Button>
                    <span className="text-xs font-semibold text-muted">Page {auditPage + 1} of {Math.max(1, auditQuery.data?.totalPages || 1)}</span>
                    <Button variant="secondary" size="sm" disabled={auditPage + 1 >= (auditQuery.data?.totalPages || 1) || auditQuery.isFetching} onClick={() => setAuditPage((p) => p + 1)}>Next</Button>
                  </div>
                </>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
