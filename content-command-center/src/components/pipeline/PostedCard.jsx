import { useState } from 'react'
import { ExternalLink, Crown, Flame, Gem, Zap, ChevronDown, ChevronUp, Save } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

const PLATFORM_COLORS = {
  instagram: '#ec4899',
  tiktok:    '#06b6d4',
  youtube:   '#ef4444',
  facebook:  '#3b82f6',
  multi:     '#8b5cf6',
}

const DEST_STYLES = {
  'IG Reel':     'bg-pink-100 text-pink-700',
  'IG Feed':     'bg-pink-100 text-pink-700',
  'IG Carousel': 'bg-pink-100 text-pink-700',
  'IG Stories':  'bg-pink-100 text-pink-700',
  'TikTok':      'bg-cyan-100 text-cyan-700',
  'YT Shorts':   'bg-red-100  text-red-700',
  'YT':          'bg-red-100  text-red-700',
  'FB':          'bg-blue-100 text-blue-700',
  'FB Video':    'bg-blue-100 text-blue-700',
}

const EFFORT_STYLES = {
  Low:    'bg-emerald-100 text-emerald-700',
  Medium: 'bg-amber-100 text-amber-700',
  High:   'bg-red-100 text-red-700',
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

function ERPill({ er }) {
  if (er === null) return <span className="text-xs text-gray-300 italic">No stats yet</span>
  const rounded = er.toFixed(1)
  if (er >= 5)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-violet-100 text-violet-700">{rounded}% ER</span>
  if (er >= 3)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">{rounded}% ER</span>
  if (er >= 1)  return <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">{rounded}% ER</span>
  return              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">{rounded}% ER</span>
}

function MilestoneBadges({ stats }) {
  const badges = []
  if (stats?.views >= 10000) badges.push({ icon: Gem,   label: fmt(stats.views) + ' views', cls: 'bg-violet-100 text-violet-700' })
  const er = calcER(stats)
  if (er !== null && er >= 5) badges.push({ icon: Flame, label: 'Hot',           cls: 'bg-orange-100 text-orange-600' })
  if (stats?.saves >= 1000)   badges.push({ icon: Zap,   label: fmt(stats.saves) + ' saves', cls: 'bg-amber-100 text-amber-700' })
  if (!badges.length) return null
  return (
    <div className="flex gap-1 flex-wrap">
      {badges.map(({ icon: Icon, label, cls }, i) => (
        <span key={i} className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${cls}`}>
          <Icon size={10} /> {label}
        </span>
      ))}
    </div>
  )
}

const STAT_FIELDS = [
  { key: 'views',    label: 'Views'    },
  { key: 'likes',    label: 'Likes'    },
  { key: 'saves',    label: 'Saves'    },
  { key: 'shares',   label: 'Shares'   },
  { key: 'comments', label: 'Comments' },
  { key: 'reach',    label: 'Reach'    },
]

export default function PostedCard({ post, isTop, onUpdateStats, onUpdatePost }) {
  const [logging, setLogging] = useState(false)
  const [draft,   setDraft]   = useState(post.stats ?? {})
  const [urlEdit, setUrlEdit] = useState(false)
  const [url,     setUrl]     = useState(post.post_url ?? '')

  const color = PLATFORM_COLORS[post.platform] ?? PLATFORM_COLORS.multi
  const er    = calcER(post.stats)

  function saveStats() {
    const parsed = {}
    STAT_FIELDS.forEach(({ key }) => {
      const v = parseInt(draft[key], 10)
      if (!isNaN(v)) parsed[key] = v
    })
    onUpdateStats(post.id, parsed)
    setLogging(false)
  }

  function saveUrl() {
    onUpdatePost(post.id, { post_url: url })
    setUrlEdit(false)
  }

  return (
    <div className={`bg-white rounded-2xl overflow-hidden shadow-sm transition-shadow hover:shadow-md flex flex-col ${
      isTop ? 'ring-2 ring-amber-400 ring-offset-1' : 'border border-gray-100'
    }`}>
      {/* Platform color bar */}
      <div className="h-1.5 w-full" style={{ background: color }} />

      <div className="p-4 flex flex-col flex-1 gap-3">

        {/* Top row: crown + effort + posted date */}
        <div className="flex items-center gap-2">
          {isTop && (
            <span className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
              <Crown size={10} /> Top Post
            </span>
          )}
          {post.effort && (
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${EFFORT_STYLES[post.effort] ?? 'bg-gray-100 text-gray-500'}`}>
              {post.effort}
            </span>
          )}
          {post.posted_at && (
            <span className="ml-auto text-xs text-gray-400">
              {formatDistanceToNow(new Date(post.posted_at), { addSuffix: true })}
            </span>
          )}
        </div>

        {/* Title */}
        <div>
          <p className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2">{post.title}</p>
          {post.pillar && <p className="text-xs text-gray-400 mt-0.5">{post.pillar}</p>}
        </div>

        {/* Platform destination pills */}
        {post.platforms?.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {post.platforms.map(pl => (
              <span key={pl} className={`text-xs px-2 py-0.5 rounded-full font-medium ${DEST_STYLES[pl] ?? 'bg-gray-100 text-gray-500'}`}>
                {pl}
              </span>
            ))}
          </div>
        )}

        {/* Milestone badges */}
        <MilestoneBadges stats={post.stats} />

        {/* Stats grid */}
        {post.stats && Object.keys(post.stats).some(k => post.stats[k] > 0) ? (
          <div className="grid grid-cols-3 gap-2">
            {STAT_FIELDS.map(({ key, label }) => (
              <div key={key} className="bg-gray-50 rounded-xl p-2.5 text-center">
                <p className="text-xs text-gray-400 mb-0.5">{label}</p>
                <p className="text-sm font-bold text-gray-800">{fmt(post.stats[key])}</p>
              </div>
            ))}
          </div>
        ) : (
          <button
            onClick={() => setLogging(true)}
            className="w-full text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl py-3 hover:border-violet-300 hover:text-violet-500 transition-colors"
          >
            + Log first stats
          </button>
        )}

        {/* ER + post link row */}
        <div className="flex items-center justify-between gap-2">
          <ERPill er={er} />
          {post.post_url ? (
            <a
              href={post.post_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-violet-600 transition-colors"
            >
              <ExternalLink size={12} /> Open post
            </a>
          ) : (
            <button onClick={() => setUrlEdit(v => !v)} className="text-xs text-gray-300 hover:text-gray-500 transition-colors">
              + Add link
            </button>
          )}
        </div>

        {/* Post URL input */}
        {urlEdit && (
          <div className="flex gap-2">
            <input
              autoFocus
              value={url}
              onChange={e => setUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveUrl()}
              placeholder="https://instagram.com/p/..."
              className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-violet-400"
            />
            <button onClick={saveUrl} className="p-1.5 bg-violet-600 text-white rounded-lg hover:bg-violet-700">
              <Save size={12} />
            </button>
          </div>
        )}

        {/* Stats toggle */}
        {post.stats && Object.keys(post.stats).some(k => post.stats[k] > 0) && (
          <button
            onClick={() => setLogging(v => !v)}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-violet-600 transition-colors"
          >
            {logging ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {logging ? 'Cancel' : 'Update stats'}
          </button>
        )}

        {/* Stats logger form */}
        {logging && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-3 gap-2">
              {STAT_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <label className="text-xs text-gray-400 block mb-1">{label}</label>
                  <input
                    type="number"
                    value={draft[key] ?? ''}
                    onChange={e => setDraft(p => ({ ...p, [key]: e.target.value }))}
                    placeholder="0"
                    className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={saveStats}
              className="w-full py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-xl transition-colors"
            >
              Save stats
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
