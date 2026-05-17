import { useMemo } from 'react'
import { Camera, Scissors, CheckCircle2, Trophy, TrendingUp, Layers, Zap, ArrowRight } from 'lucide-react'
import { usePosts } from '../../hooks/usePosts.js'
import { format } from 'date-fns'

const PLATFORM_COLORS = {
  instagram: 'bg-pink-100 text-pink-700',
  tiktok:    'bg-cyan-100 text-cyan-700',
  youtube:   'bg-red-100 text-red-700',
  facebook:  'bg-blue-100 text-blue-700',
  multi:     'bg-violet-100 text-violet-700',
}

const DEST_STYLES = {
  'IG Reel':     'bg-pink-100 text-pink-700',
  'IG Feed':     'bg-pink-100 text-pink-700',
  'IG Carousel': 'bg-pink-100 text-pink-700',
  'IG Stories':  'bg-pink-100 text-pink-700',
  'TikTok':      'bg-cyan-100 text-cyan-700',
  'YT Shorts':   'bg-red-100 text-red-700',
  'YT':          'bg-red-100 text-red-700',
  'FB':          'bg-blue-100 text-blue-700',
  'FB Video':    'bg-blue-100 text-blue-700',
}

function fmt(n) {
  if (!n && n !== 0) return '—'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 10000)   return (n / 1000).toFixed(0) + 'k'
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'k'
  return n.toLocaleString()
}

function calcER(stats) {
  if (!stats?.views || stats.views === 0) return null
  return (((stats.likes ?? 0) + (stats.comments ?? 0) + (stats.saves ?? 0)) / stats.views) * 100
}

function SectionHeader({ icon: Icon, label, color, count }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${color}`}>
        <Icon size={14} className="text-white" />
      </div>
      <span className="font-semibold text-gray-800 text-sm">{label}</span>
      {count !== undefined && (
        <span className="ml-auto text-xs font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
          {count}
        </span>
      )}
    </div>
  )
}

function PostRow({ post, accent }) {
  return (
    <div className={`flex items-start gap-3 p-3 rounded-xl border transition-shadow hover:shadow-sm ${accent ?? 'bg-white border-gray-100'}`}>
      {post.position && (
        <span className="text-xs font-bold text-gray-300 w-5 text-right shrink-0 mt-0.5">
          #{post.position}
        </span>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 leading-snug truncate">{post.title}</p>
        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
          {post.effort && (
            <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
              post.effort === 'Low' ? 'bg-emerald-100 text-emerald-700' :
              post.effort === 'Medium' ? 'bg-amber-100 text-amber-700' :
              'bg-red-100 text-red-700'
            }`}>{post.effort}</span>
          )}
          {post.pillar && <span className="text-xs text-gray-400">{post.pillar}</span>}
        </div>
        {post.platforms?.length > 0 && (
          <div className="flex gap-1 mt-1.5 flex-wrap">
            {post.platforms.map(pl => (
              <span key={pl} className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${DEST_STYLES[pl] ?? 'bg-gray-100 text-gray-500'}`}>
                {pl}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function WeeklyDashboard() {
  const { posts, loading } = usePosts()

  const filming = useMemo(() =>
    posts.filter(p => p.status === 'filming').sort((a, b) => (a.position ?? 999) - (b.position ?? 999)),
    [posts]
  )
  const editing  = useMemo(() => posts.filter(p => p.status === 'editing'), [posts])
  const ready    = useMemo(() => posts.filter(p => p.status === 'ready'), [posts])
  const posted   = useMemo(() => posts.filter(p => p.status === 'posted'), [posts])

  const topPost = useMemo(() =>
    posted.reduce((best, p) => {
      if (!best) return p
      return (p.stats?.views ?? 0) > (best.stats?.views ?? 0) ? p : best
    }, null),
    [posted]
  )

  const topER = topPost ? calcER(topPost.stats) : null

  const totalViews = posted.reduce((s, p) => s + (p.stats?.views ?? 0), 0)
  const erVals     = posted.map(p => calcER(p.stats)).filter(Boolean)
  const avgER      = erVals.length ? (erVals.reduce((s, e) => s + e, 0) / erVals.length).toFixed(1) : null

  const today = format(new Date(), 'EEEE, MMMM d')

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">Loading…</div>
  )

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="mb-6">
        <p className="text-sm text-gray-400 mb-0.5">{today}</p>
        <h1 className="text-2xl font-bold text-gray-900">Good morning, David.</h1>
        <p className="text-sm text-gray-500 mt-1">Here's where everything stands.</p>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-4 gap-3 mb-7">
        {[
          { label: 'Published',    value: posted.length,            sub: 'posts live' },
          { label: 'In Progress',  value: filming.length + editing.length, sub: 'filming + editing' },
          { label: 'Ready to Post',value: ready.length,             sub: 'waiting on you' },
          { label: 'Total Views',  value: fmt(totalViews),          sub: avgER ? `${avgER}% avg ER` : 'log stats to see ER' },
        ].map(({ label, value, sub }) => (
          <div key={label} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1">{label}</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-5">

        {/* Left column */}
        <div className="space-y-5">

          {/* Film next — top 5 by position */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <SectionHeader icon={Camera} label="Film Next" color="bg-amber-500" count={filming.length} />
            {filming.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Nothing left to film 🎉</p>
            ) : (
              <div className="space-y-2">
                {filming.slice(0, 5).map(p => <PostRow key={p.id} post={p} />)}
                {filming.length > 5 && (
                  <p className="text-xs text-gray-400 text-center pt-1">+{filming.length - 5} more in the queue</p>
                )}
              </div>
            )}
          </div>

          {/* Ready to post */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <SectionHeader icon={CheckCircle2} label="Ready to Post" color="bg-emerald-500" count={ready.length} />
            {ready.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Nothing ready yet — keep pushing through editing</p>
            ) : (
              <div className="space-y-2">
                {ready.slice(0, 4).map(p => (
                  <PostRow key={p.id} post={p} accent="bg-emerald-50 border-emerald-100" />
                ))}
                {ready.length > 4 && (
                  <p className="text-xs text-gray-400 text-center pt-1">+{ready.length - 4} more ready</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Editor's queue */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <SectionHeader icon={Scissors} label="Editor's Queue" color="bg-blue-500" count={editing.length} />
            {editing.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Editor's clear — move something from Filming</p>
            ) : (
              <div className="space-y-2">
                {editing.slice(0, 4).map(p => <PostRow key={p.id} post={p} />)}
                {editing.length > 4 && (
                  <p className="text-xs text-gray-400 text-center pt-1">+{editing.length - 4} more in editing</p>
                )}
              </div>
            )}
          </div>

          {/* Last win */}
          {topPost && (
            <div className="bg-gradient-to-br from-violet-600 to-violet-800 rounded-2xl p-5 shadow-sm text-white">
              <div className="flex items-center gap-2 mb-3">
                <Trophy size={15} className="text-amber-300" />
                <span className="text-sm font-semibold text-white">Top Performer</span>
              </div>
              <p className="font-bold text-white leading-snug mb-2">{topPost.title}</p>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {[
                  { label: 'Views', val: fmt(topPost.stats?.views) },
                  { label: 'ER',    val: topER ? topER.toFixed(1) + '%' : '—' },
                  { label: 'Saves', val: fmt(topPost.stats?.saves) },
                ].map(({ label, val }) => (
                  <div key={label} className="bg-white/10 rounded-xl p-2.5 text-center">
                    <p className="text-xs text-violet-200 mb-0.5">{label}</p>
                    <p className="text-sm font-bold text-white">{val}</p>
                  </div>
                ))}
              </div>
              {topPost.pillar && (
                <p className="text-xs text-violet-300">
                  Pillar: {topPost.pillar} · Use this format again
                </p>
              )}
            </div>
          )}

          {/* Quick reminders */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Zap size={14} className="text-amber-500" />
              <span className="font-semibold text-gray-800 text-sm">Habits</span>
            </div>
            <div className="space-y-2">
              {[
                { text: 'Film in batches — shoot 3-5 at once',        done: filming.length < 40 },
                { text: 'Log stats weekly for every posted piece',     done: posted.filter(p => p.stats?.views).length === posted.length },
                { text: 'Update follower counts once a month',         done: false },
                { text: 'Check Viral Watch for new format ideas',      done: false },
                { text: `${ready.length} post${ready.length !== 1 ? 's' : ''} waiting — schedule them`, done: ready.length === 0 },
              ].map(({ text, done }) => (
                <div key={text} className="flex items-start gap-2">
                  <div className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                    done ? 'bg-emerald-500 border-emerald-500' : 'border-gray-300'
                  }`}>
                    {done && <span className="text-white text-xs">✓</span>}
                  </div>
                  <p className={`text-xs leading-relaxed ${done ? 'text-gray-400 line-through' : 'text-gray-600'}`}>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
