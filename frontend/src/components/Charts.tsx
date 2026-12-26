import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReactNode } from 'react'

const axisStyle = { fontSize: 11, fill: 'var(--c-muted)', fontWeight: 600 }

function ChartTip({ active, payload, label, suffix = '' }: { active?: boolean; payload?: any[]; label?: string; suffix?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      {label && <p className="mb-1 font-bold text-ink">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="text-muted">
          <span className="font-semibold" style={{ color: p.color || 'var(--c-ink)' }}>
            {p.name}:
          </span>{' '}
          {typeof p.value === 'number' ? Number(p.value.toFixed?.(2) ?? p.value) : p.value}
          {suffix}
        </p>
      ))}
    </div>
  )
}

export function ChartFrame({ title, subtitle, action, children, className }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`card p-5 ${className || ''}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold tracking-tight">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

export function AccuracyDonut({ correct, incorrect, unanswered, centerLabel }: { correct: number; incorrect: number; unanswered: number; centerLabel?: string }) {
  const data = [
    { name: 'Correct', value: correct, color: 'var(--c-success)' },
    { name: 'Incorrect', value: incorrect, color: 'var(--c-primary)' },
    { name: 'Unanswered', value: unanswered, color: 'var(--c-line-strong)' },
  ].filter((d) => d.value > 0)
  return (
    <div className="relative h-[220px] w-full">
      {data.length === 0 ? (
        <div className="flex h-full items-center justify-center text-sm text-muted">No questions yet</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} strokeWidth={0}>
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<ChartTip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-3xl font-semibold leading-none">{centerLabel ?? correct + incorrect + unanswered}</span>
            <span className="mt-1 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">Questions</span>
          </div>
        </>
      )}
    </div>
  )
}

export function SubjectBars({ data, height = 250 }: { data: { name: string; accuracy: number; total?: number }[]; height?: number }) {
  if (!data.length) return <div className="flex h-[220px] items-center justify-center text-sm text-muted">No subject data yet. Take a mock test to see this chart.</div>
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 4, right: 18, top: 4, bottom: 0 }}>
          <CartesianGrid stroke="var(--c-line)" strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={axisStyle} axisLine={false} tickLine={false} unit="%" />
          <YAxis type="category" dataKey="name" width={118} tick={axisStyle} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTip suffix="%" />} cursor={{ fill: 'var(--c-surface-2)' }} />
          <Bar dataKey="accuracy" name="Accuracy" radius={[0, 6, 6, 0]} barSize={16} fill="var(--c-primary)" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TimeByOutcome({ correctMs, incorrectMs, unansweredMs }: { correctMs: number; incorrectMs: number; unansweredMs: number }) {
  const data = [
    { name: 'Correct', minutes: +(correctMs / 60000).toFixed(1), color: 'var(--c-success)' },
    { name: 'Incorrect', minutes: +(incorrectMs / 60000).toFixed(1), color: 'var(--c-primary)' },
    { name: 'Unanswered', minutes: +(unansweredMs / 60000).toFixed(1), color: 'var(--c-line-strong)' },
  ]
  const max = Math.max(1, ...data.map((d) => d.minutes))
  return (
    <div className="space-y-4">
      {data.map((d) => (
        <div key={d.name}>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-ink-soft">{d.name}</span>
            <span className="font-bold tabular-nums">{d.minutes.toFixed(1)} min</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${(d.minutes / max) * 100}%`, background: d.color }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function TrendLine({ points }: { points: { label: string; score: number; accuracy: number }[] }) {
  if (points.length < 1) return <div className="flex h-[220px] items-center justify-center text-sm text-muted">Your score trend will appear after your first test.</div>
  return (
    <div className="h-[230px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ left: -18, right: 12, top: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--c-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} />
          <YAxis tick={axisStyle} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
          <Tooltip content={<ChartTip suffix="%" />} />
          <Line type="monotone" dataKey="score" name="Score %" stroke="var(--c-primary)" strokeWidth={2.5} dot={{ r: 4, fill: 'var(--c-primary)' }} activeDot={{ r: 5 }} />
          <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="var(--c-accent)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: 'var(--c-accent)' }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function RevenueBars({ data }: { data: { month: string; revenue: number; purchases: number }[] }) {
  if (!data.length) return <div className="flex h-[240px] items-center justify-center text-sm text-muted">No paid transactions yet.</div>
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -8, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--c-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" tick={axisStyle} axisLine={false} tickLine={false} />
          <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
          <Tooltip content={<ChartTip />} cursor={{ fill: 'var(--c-surface-2)' }} />
          <Bar dataKey="revenue" name="Revenue (₹)" fill="var(--c-primary)" radius={[7, 7, 0, 0]} barSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
