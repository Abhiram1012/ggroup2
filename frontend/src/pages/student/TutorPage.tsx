import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowUp, Bot, BookOpen, Info, Languages, Lightbulb, MessageSquareText, RefreshCw, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { api, getApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { ResultSummary, TutorResponse } from '../../lib/types'
import { cn } from '../../lib/utils'
import { Alert, Badge, Button, MarkdownLite, PageHeader, Select, Textarea } from '../../components/ui'

interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  meta?: TutorResponse
  error?: boolean
}

const STARTERS: Record<'en' | 'te', string[]> = {
  en: [
    'Explain the difference between Article 352, 356 and 360.',
    'How do I quickly solve data interpretation sets?',
    'Give me a 5-minute revision checklist for Indian Polity.',
    'Why was the Basic Structure doctrine important?',
  ],
  te: [
    'ఆర్టికల్ 352, 356 మరియు 360 మధ్య తేడా వివరించండి.',
    'తెలంగాణ చరిత్రలో ముఖ్యమైన పోరాటాలను సంక్షిప్తంగా చెప్పండి.',
    'భారత రాజ్యాంగంలో ప్రాథమిక హక్కుల గురించి వివరించండి.',
  ],
}

export default function TutorPage() {
  const { user } = useAuth()
  const [language, setLanguage] = useState<'en' | 'te'>('en')
  const [attemptId, setAttemptId] = useState('')
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [error, setError] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const listRef = useRef<HTMLDivElement>(null)
  const idRef = useRef(1)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const resultsQuery = useQuery({
    queryKey: ['results'],
    queryFn: async () => (await api.get<ResultSummary[]>('/results/mine')).data,
  })

  const tutorMutation = useMutation({
    mutationFn: async (payload: { message: string; history: { role: 'user' | 'assistant'; content: string }[] }) => {
      const { data } = await api.post<TutorResponse>('/ai/tutor', {
        message: payload.message,
        language,
        attemptId: attemptId || undefined,
        history: payload.history.slice(-8),
      })
      return data
    },
    onSuccess: (data) => {
      setMessages((list) => [...list, { id: idRef.current++, role: 'assistant', content: data.reply, meta: data }])
      setSuggestions(data.suggestions || [])
      setError('')
    },
    onError: (err) => {
      const info = getApiError(err)
      setError(info.message)
      setMessages((list) => [...list, { id: idRef.current++, role: 'assistant', content: info.message, error: true }])
    },
  })

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, tutorMutation.isPending])

  const send = (text?: string) => {
    const message = (text ?? input).trim()
    if (!message || tutorMutation.isPending) return
    const history = messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content }))
    setMessages((list) => [...list, { id: idRef.current++, role: 'user', content: message }])
    setInput('')
    setError('')
    setSuggestions([])
    tutorMutation.mutate({ message, history })
    inputRef.current?.focus()
  }

  const resetChat = () => {
    setMessages([])
    setError('')
    setSuggestions([])
  }

  const showStarter = messages.length === 0
  const starters = STARTERS[language]

  return (
    <div>
      <PageHeader
        eyebrow="AI study companion"
        title="AI Tutor"
        description="Ask a doubt, request a simpler explanation or get a revision plan. Replies are generated for your selected exam context and language, and never change official answer keys."
        actions={
          <Button variant="secondary" size="sm" onClick={resetChat} disabled={messages.length === 0}><RefreshCw size={14} /> New conversation</Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.6fr_0.8fr]">
        <section className="card flex min-h-[34rem] flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary"><Sparkles size={18} /></span>
              <div>
                <p className="text-sm font-extrabold">APPSC study companion</p>
                <p className="text-[0.7rem] text-muted">For {user?.displayName || 'you'} · AI-generated replies are labelled</p>
              </div>
            </div>
            <div className="flex rounded-lg border border-line bg-surface p-0.5">
              {(['en', 'te'] as const).map((lang) => (
                <button
                  key={lang}
                  onClick={() => setLanguage(lang)}
                  className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors', language === lang ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink')}
                  aria-pressed={language === lang}
                >
                  {lang === 'te' && <Languages size={12} />} {lang === 'en' ? 'English' : 'తెలుగు'}
                </button>
              ))}
            </div>
          </div>

          {/* Chat area */}
          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5" style={{ maxHeight: '58vh', minHeight: '20rem' }}>
            {showStarter && (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary"><Bot size={27} /></span>
                <h2 className="font-display text-2xl font-semibold">{language === 'te' ? 'నమస్కారం! ఏ సందేహం ఉంది?' : 'Namaskaram! What are you working on?'}</h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                  {language === 'te'
                    ? 'ఏదైనా కాన్సెప్ట్, ప్రశ్న లేదా రివిజన్ ప్లాన్ గురించి అడగండి. మీ ఫలితాల ఆధారంగా కూడా సలహాలు ఇవ్వగలను.'
                    : 'Ask about any concept, a tricky question from your review, or request a revision plan. Pick a recent attempt on the right for personalised context.'}
                </p>
                <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {starters.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl border border-line bg-surface px-3.5 py-3 text-left text-xs font-semibold leading-relaxed text-ink-soft transition-colors hover:border-primary hover:bg-primary-soft/40">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end gap-2.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-primary px-4 py-3 text-sm leading-relaxed text-on-primary sm:max-w-[75%]">
                    <span className={cn(/[\u0C00-\u0C7F]/.test(m.content) && 'font-telugu')}>{m.content}</span>
                  </div>
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-soft"><UserRound size={15} /></span>
                </div>
              ) : (
                <div key={m.id} className="flex gap-2.5">
                  <span className={cn('mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', m.error ? 'bg-danger-soft text-danger' : 'bg-gold-soft text-gold')}>
                    {m.error ? <Info size={15} /> : <Sparkles size={15} />}
                  </span>
                  <div className={cn('max-w-[88%] rounded-2xl rounded-tl-md border px-4 py-3 sm:max-w-[82%]', m.error ? 'border-danger/30 bg-danger-soft/50 text-danger' : 'border-line bg-surface-2/50')}>
                    {m.error ? (
                      <p className="text-sm font-semibold leading-relaxed">{m.content}</p>
                    ) : (
                      <>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          {m.meta?.aiGenerated ? <Badge tone="primary"><Sparkles size={11} /> AI-generated</Badge> : <Badge tone="accent">Study guide fallback</Badge>}
                          {m.meta?.model && <span className="text-[0.68rem] font-semibold text-muted">{m.meta.provider} · {m.meta.model}</span>}
                        </div>
                        {m.meta && !m.meta.aiGenerated && (
                          <p className="mb-2 text-xs leading-relaxed text-muted">The live AI provider is not available right now, so this reply comes from the built-in study guide. It is still useful, but not generated by AI.</p>
                        )}
                        <MarkdownLite text={m.content} />
                      </>
                    )}
                  </div>
                </div>
              ),
            )}

            {tutorMutation.isPending && (
              <div className="flex gap-2.5">
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold"><Sparkles size={15} /></span>
                <div className="rounded-2xl rounded-tl-md border border-line bg-surface-2/50 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
                    </span>
                    Thinking through your question…
                  </div>
                </div>
              </div>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-line px-4 py-2.5 sm:px-5">
              {suggestions.slice(0, 3).map((s) => (
                <button key={s} onClick={() => send(s)} disabled={tutorMutation.isPending} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-primary hover:text-primary disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          )}

          {error && !tutorMutation.isPending && (
            <div className="border-t border-line px-4 pt-3 sm:px-5">
              <Alert tone="danger">{error}</Alert>
            </div>
          )}

          {/* Composer */}
          <div className="border-t border-line p-3 sm:p-4">
            <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15">
              <Textarea
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
                placeholder={language === 'te' ? 'మీ సందేహాన్ని ఇక్కడ టైప్ చేయండి…' : 'Type your doubt… (Enter to send, Shift+Enter for a new line)'}
                maxLength={2000}
                className={cn('min-h-[3.2rem] flex-1 resize-none border-0 bg-transparent p-2 text-sm shadow-none focus:ring-0', language === 'te' && 'font-telugu')}
                aria-label="Message to AI tutor"
                disabled={tutorMutation.isPending}
              />
              <Button size="icon" onClick={() => send()} disabled={!input.trim() || tutorMutation.isPending} loading={tutorMutation.isPending} aria-label="Send message">
                <ArrowUp size={18} />
              </Button>
            </div>
            <p className="mt-2 text-center text-[0.68rem] leading-relaxed text-muted">AI replies can be wrong. Verify facts with your textbooks and official notifications. AI is disabled during live tests.</p>
          </div>
        </section>

        {/* Context sidebar */}
        <aside className="space-y-5">
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><BookOpen size={17} className="text-primary" /> Attempt context</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">Pick a submitted test so the tutor can refer to your score and weak topics. Optional.</p>
            <label className="label mt-4" htmlFor="tutor-attempt">Recent attempt</label>
            <Select id="tutor-attempt" value={attemptId} onChange={(e) => setAttemptId(e.target.value)}>
              <option value="">No attempt selected</option>
              {(resultsQuery.data || []).map((r) => (
                <option key={r.attemptId} value={r.attemptId}>{r.testTitle} · {Number(r.score).toFixed(1)}/{r.maxMarks}</option>
              ))}
            </Select>
            {resultsQuery.data && resultsQuery.data.length === 0 && <p className="field-hint">Submit a test first to attach its context.</p>}
            <div className="mt-4 rounded-xl bg-surface-2/60 p-3 text-xs leading-relaxed text-muted">
              You can ask about a specific question by typing its text, or open any result and use the AI explanation button on that question for a focused answer.
            </div>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Lightbulb size={17} className="text-gold" /> Ask better questions</h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li className="flex gap-2"><MessageSquareText size={14} className="mt-0.5 shrink-0 text-primary" /> Paste the question text or name the concept you want broken down.</li>
              <li className="flex gap-2"><Lightbulb size={14} className="mt-0.5 shrink-0 text-primary" /> Ask for a mnemonic, a comparison table or a quick revision list.</li>
              <li className="flex gap-2"><Languages size={14} className="mt-0.5 shrink-0 text-primary" /> Switch to తెలుగు for a Telugu explanation of the same doubt.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-dashed border-line-strong p-4 text-xs leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-bold text-ink"><ShieldCheck size={15} className="text-accent" /> Safe and honest AI</p>
            <p className="mt-2">AI is rate-limited, logs usage and cost, caches explanations, and never edits official answer keys. It is blocked while you are inside a live timed test.</p>
          </section>
        </aside>
      </div>
    </div>
  )
}
