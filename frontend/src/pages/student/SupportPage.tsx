import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LifeBuoy, Mail, MessageCircle, Phone, Send, TicketCheck } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useBranding } from '../../lib/branding'
import { useToast } from '../../components/toast'
import type { SupportTicket } from '../../lib/types'
import { timeAgo } from '../../lib/utils'
import { Alert, Button, EmptyState, Field, Input, PageHeader, PageLoader, Select, StatusBadge, Textarea } from '../../components/ui'

export default function SupportPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { setting } = useBranding()
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('GENERAL')
  const [priority, setPriority] = useState('NORMAL')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState('')

  const ticketsQuery = useQuery({
    queryKey: ['support-tickets'],
    queryFn: async () => (await api.get<SupportTicket[]>('/support/tickets')).data,
  })

  const createMutation = useMutation({
    mutationFn: async () => (await api.post<SupportTicket>('/support/tickets', { subject: subject.trim(), category, priority, message: message.trim() })).data,
    onSuccess: (t) => {
      toast.success('Ticket created', `Reference #${t.ticketNumber ?? ''}. Our team will reply by email.`)
      setSubject('')
      setMessage('')
      setCategory('GENERAL')
      setPriority('NORMAL')
      setFormError('')
      qc.invalidateQueries({ queryKey: ['support-tickets'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
    },
    onError: (err) => setFormError(getApiError(err).message),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (subject.trim().length < 3) return setFormError('Add a short subject (at least 3 characters).')
    if (message.trim().length < 10) return setFormError('Describe the issue in a little more detail (at least 10 characters).')
    createMutation.mutate()
  }

  return (
    <div>
      <PageHeader
        eyebrow="Help centre"
        title="Support"
        description="Questions about access, payments, content or a technical issue? Raise a ticket and our team will get back to you by email."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <a href={`mailto:${setting('brand.supportEmail', 'support@group2.in')}`} className="card card-hover flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"><Mail size={18} /></span>
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Email</p><p className="truncate text-sm font-bold">{setting('brand.supportEmail', 'support@group2.in')}</p></div>
        </a>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><Phone size={18} /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Phone</p><p className="text-sm font-bold">{setting('brand.supportPhone', '+91 90000 00000')}</p></div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold"><MessageCircle size={18} /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Response time</p><p className="text-sm font-bold">Usually within 1 working day</p></div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><LifeBuoy size={19} className="text-primary" /> Raise a new ticket</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">For payment issues, include the order reference from your receipt. Never share your password or OTP with anyone.</p>
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Field label="Subject" htmlFor="ticket-subject" required>
              <Input id="ticket-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Access not unlocked after payment" maxLength={160} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="ticket-category">
                <Select id="ticket-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="GENERAL">General enquiry</option>
                  <option value="PAYMENT">Payment or refund</option>
                  <option value="ACCESS">Course access</option>
                  <option value="CONTENT">Question or explanation issue</option>
                  <option value="TECHNICAL">Technical problem</option>
                </Select>
              </Field>
              <Field label="Priority" htmlFor="ticket-priority">
                <Select id="ticket-priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                </Select>
              </Field>
            </div>
            <Field label="How can we help?" htmlFor="ticket-message" required hint={`${message.length}/4000 characters`}>
              <Textarea id="ticket-message" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe what happened, what you expected, and any order or test reference." maxLength={4000} />
            </Field>
            <Button type="submit" loading={createMutation.isPending} className="w-full sm:w-auto"><Send size={15} /> Submit ticket</Button>
          </form>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold">Your tickets</h2>
          {ticketsQuery.isLoading ? (
            <PageLoader label="Loading tickets…" />
          ) : ticketsQuery.isError ? (
            <Alert tone="danger" title="Could not load your tickets">{getApiError(ticketsQuery.error).message}</Alert>
          ) : (ticketsQuery.data || []).length === 0 ? (
            <EmptyState icon={<TicketCheck size={26} />} title="No tickets yet" description="When you raise a ticket, its status and our reply will appear here." className="py-10" />
          ) : (
            (ticketsQuery.data || []).map((t) => (
              <article key={t.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted">Ticket #{t.ticketNumber ?? t.id.slice(0, 6)} · {t.category}</p>
                    <h3 className="mt-1 font-bold leading-snug">{t.subject}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.status} />
                    <span className="text-[0.7rem] text-muted">{timeAgo(t.createdAt)}</span>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{t.message}</p>
                {t.adminResponse ? (
                  <div className="mt-4 rounded-xl border border-accent/25 bg-accent-soft/50 p-3.5">
                    <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-accent">Response from support</p>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{t.adminResponse}</p>
                    <p className="mt-2 text-[0.68rem] text-muted">Updated {timeAgo(t.updatedAt)}</p>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-muted">Our team has not replied yet. You will receive a notification and email when there is an update.</p>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
