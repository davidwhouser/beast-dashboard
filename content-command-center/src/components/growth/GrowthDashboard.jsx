import { useState } from 'react'
import { TrendingUp, TrendingDown, RefreshCw, Check } from 'lucide-react'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { useGrowth } from '../../hooks/useGrowth.js'
import { differenceInDays, parseISO } from 'date-fns'

const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'facebook']

const META = {
  instagram: { label: 'Instagram', color: '#ec4899', light: 'bg-pink-50',   border: 'border-pink-200',   text: 'text-pink-600'   },
  tiktok:    { label: 'TikTok',    color: '#06b6d4', light: 'bg-cyan-50',   border: 'border-cyan-200',   text: 'text-cyan-600'   },
  youtube:   { label: 'YouTube',   color: '#ef4444', light: 'bg-red-50',    border: 'border-red-200',    text: 'text-red-600'    },
  facebook:  { label: 'Facebook',  color: '#3b82f6', light: 'bg-blue-50',   border: 'border-blue-200',   text: 'text-blue-600'   },
}

function fmt(n) {
  if (!n && n !== 0) return '—'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'k'
  return n.toLocaleString()
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-gray-700 mb-2">{label}</p>
      {payload.map(p => (
        <div key={p.dataKey} className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
          <span className="text-gray-600">{META[p.dataKey]?.label}</span>
          <span className="ml-auto font-semibold text-gray-900">{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

export default function GrowthDashboard() {
  const { goals, current, history, loading, logCount, updateGoal, refresh } = useGrowth()

  const [inputs,  setInputs]  = useState({})   // { platform: string }
  const [saved,   setSaved]   = useState(false)
  const [editGoal, setEditGoal] = useState(null) // { platform, value }

  const goalMap = Object.fromEntries(goals.map(g => [g.platform, g]))

  const totalFollowers = PLATFORMS.reduce((s, p) => s + (current[p] ?? 0), 0)
  const totalGained    = PLATFORMS.reduce((s, p) => {
    const g = goalMap[p]
    return s + (g ? Math.max(0, (current[p] ?? 0) - g.start_count) : 0)
  }, 0)

  async function handleSave() {
    const counts = {}
    PLATFORMS.forEach(p => {
      const v = parseInt(inputs[p], 10)
      if (!isNaN(v) && v > 0) counts[p] = v
    })
    if (Object.keys(counts).length === 0) return
    await logCount(counts)
    setInputs({})
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Growth</h1>
          <p className="text-sm text-gray-500 mt-0.5">90-day follower tracker · update once a month to see trends</p>
        </div>
        <button onClick={refresh} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100">
          <RefreshCw size={16} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64 text-gray-400">Loading growth data…</div>
      ) : (<>

        {/* ── Summary row ──────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">Total followers</p>
            <p className="text-4xl font-bold text-gray-900">{fmt(totalFollowers)}</p>
            <p className="text-sm text-gray-400 mt-1">across all platforms</p>
          </div>
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">Total gained (90-day)</p>
            <p className="text-4xl font-bold text-emerald-500">+{fmt(totalGained)}</p>
            <p className="text-sm text-gray-400 mt-1">since campaign start</p>
          </div>
        </div>

        {/* ── Platform stat cards ───────────────────────────── */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {PLATFORMS.map(p => {
            const g     = goalMap[p]
            const count = current[p] ?? 0
            const start = g?.start_count ?? 0
            const goal  = g?.goal_count  ?? 0
            const gained = Math.max(0, count - start)
            const pct   = goal === start ? 0 : Math.min(100, Math.round((gained / (goal - start)) * 100))
            const meta  = META[p]

            // Week-over-week trend
            const len = history.length
            const prev = len >= 2 ? (history[len - 2]?.[p] ?? 0) : 0
            const diff = count - prev
            const up   = diff >= 0

            let daysLeft = 90
            if (g?.start_date) {
              daysLeft = Math.max(0, 90 - differenceInDays(new Date(), parseISO(g.start_date)))
            }

            return (
              <div key={p} className={`bg-white rounded-2xl border ${meta.border} shadow-sm overflow-hidden`}>
                {/* Color bar */}
                <div className="h-1.5 w-full" style={{ background: meta.color }} />
                <div className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-xs font-semibold ${meta.text}`}>{meta.label}</span>
                    <span className={`flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-500'}`}>
                      {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {up ? '+' : ''}{fmt(diff)}
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-gray-900 mb-1">{fmt(count)}</p>
                  <p className="text-xs text-gray-400 mb-3">
                    +{fmt(gained)} gained · {daysLeft}d left
                  </p>

                  {/* Goal progress bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-gray-400">
                      <span>{pct}% to goal</span>
                      <span>{fmt(goal)}</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, background: meta.color }}
                      />
                    </div>
                  </div>

                  {/* Edit goal */}
                  {editGoal?.platform === p ? (
                    <div className="flex gap-1 mt-2">
                      <input
                        autoFocus
                        type="number"
                        value={editGoal.value}
                        onChange={e => setEditGoal(v => ({ ...v, value: e.target.value }))}
                        className="w-full border border-gray-200 rounded px-2 py-1 text-xs outline-none"
                        placeholder="New goal"
                      />
                      <button
                        onClick={() => { updateGoal(p, { goal_count: parseInt(editGoal.value,10) }); setEditGoal(null) }}
                        className="px-2 py-1 bg-gray-800 text-white rounded text-xs"
                      >✓</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setEditGoal({ platform: p, value: String(goal) })}
                      className="mt-2 text-xs text-gray-400 hover:text-gray-600"
                    >
                      Edit goal
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Trend chart ───────────────────────────────────── */}
        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-6 mb-6">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Follower growth over time</h2>
          {history.length < 2 ? (
            <div className="flex items-center justify-center h-48 text-gray-400 text-sm">
              Log counts at least twice to see trend lines
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={history} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#9ca3af' }}
                  axisLine={false} tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#9ca3af' }}
                  axisLine={false} tickLine={false}
                  tickFormatter={v => fmt(v)}
                  width={45}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  formatter={v => <span style={{ fontSize: 12, color: '#6b7280' }}>{META[v]?.label}</span>}
                />
                {PLATFORMS.map(p => (
                  <Line
                    key={p}
                    type="monotone"
                    dataKey={p}
                    stroke={META[p].color}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: META[p].color, strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ── Monthly count log ─────────────────────────────── */}
        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-5">
          <div className="flex items-start justify-between mb-1">
            <h2 className="text-sm font-semibold text-gray-700">Update follower counts</h2>
            <span className="text-xs bg-violet-50 text-violet-600 font-medium px-2 py-0.5 rounded-full border border-violet-100">
              Monthly check-in
            </span>
          </div>
          <p className="text-xs text-gray-400 mb-4">Once a month, enter your current counts — leave any platform blank to skip it</p>
          <div className="grid grid-cols-4 gap-3 mb-4">
            {PLATFORMS.map(p => {
              const meta = META[p]
              return (
                <div key={p}>
                  <label className={`text-xs font-semibold ${meta.text} block mb-1`}>{meta.label}</label>
                  <input
                    type="number"
                    value={inputs[p] ?? ''}
                    onChange={e => setInputs(prev => ({ ...prev, [p]: e.target.value }))}
                    placeholder={fmt(current[p]) ?? '0'}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200"
                  />
                </div>
              )
            })}
          </div>
          <button
            onClick={handleSave}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              saved
                ? 'bg-emerald-500 text-white'
                : 'bg-violet-600 hover:bg-violet-700 text-white'
            }`}
          >
            {saved ? <><Check size={15} /> Saved!</> : 'Save counts'}
          </button>
        </div>

      </>)}
    </div>
  )
}
