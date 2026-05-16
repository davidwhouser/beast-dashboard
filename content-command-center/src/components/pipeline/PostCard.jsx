import { useState } from 'react'
import { ChevronDown, ChevronUp, Trash2, Zap, Target, Megaphone, Film, CheckCircle2 } from 'lucide-react'

const EFFORT_STYLES = {
  Low:    'bg-emerald-100 text-emerald-700',
  Medium: 'bg-amber-100 text-amber-700',
  High:   'bg-red-100 text-red-700',
}

// Individual posting-destination button colors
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

const STATUS_OPTIONS = ['filming', 'editing', 'ready', 'posted']

export default function PostCard({ post, onStatusChange, onUpdate, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const [editing,  setEditing]  = useState(false)
  const [title,    setTitle]    = useState(post.title)

  function saveTitle() {
    if (title.trim()) onUpdate(post.id, { title: title.trim() })
    setEditing(false)
  }

  return (
    <div className={`bg-white rounded-xl border shadow-sm hover:shadow-md transition-shadow ${
      expanded ? 'border-violet-200' : 'border-gray-100'
    }`}>
      {/* Card header */}
      <div className="p-3">
        {/* Top row: type + effort */}
        <div className="flex items-center gap-1.5 mb-2">
          <span className="text-xs text-gray-400 uppercase tracking-wide">{post.type}</span>
          {post.effort && (
            <span className={`ml-auto text-xs px-2 py-0.5 rounded-full font-medium ${EFFORT_STYLES[post.effort] ?? 'bg-gray-100 text-gray-500'}`}>
              {post.effort}
            </span>
          )}
        </div>

        {/* Title */}
        {editing ? (
          <input
            autoFocus
            value={title}
            onChange={e => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={e => e.key === 'Enter' && saveTitle()}
            className="w-full text-sm font-medium text-gray-900 border-b border-violet-400 outline-none pb-0.5 bg-transparent"
          />
        ) : (
          <p
            className="text-sm font-medium text-gray-900 leading-snug cursor-pointer hover:text-violet-700 line-clamp-2"
            onDoubleClick={() => setEditing(true)}
            title="Double-click to edit"
          >
            {post.title}
          </p>
        )}

        {/* Pillar tag */}
        {post.pillar && (
          <p className="text-xs text-gray-400 mt-1 truncate">{post.pillar}</p>
        )}
      </div>

      {/* Posting destination buttons */}
      {post.platforms && post.platforms.length > 0 && (
        <div className="flex gap-1 flex-wrap px-3 pb-3">
          {post.platforms.map(pl => (
            <span
              key={pl}
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${DEST_STYLES[pl] ?? 'bg-gray-100 text-gray-600'}`}
            >
              {pl}
            </span>
          ))}
        </div>
      )}

      {/* Expand toggle */}
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-gray-400 hover:text-violet-600 border-t border-gray-50 transition-colors"
      >
        <span>{expanded ? 'Hide details' : 'Show details'}</span>
        {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-gray-50">

          {/* Hook */}
          {post.hook && (
            <div className="mt-3 bg-amber-50 border-l-2 border-amber-400 rounded-r-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Zap size={11} className="text-amber-500" />
                <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Hook — first 3 sec</p>
              </div>
              <p className="text-xs text-amber-900 italic leading-relaxed">"{post.hook}"</p>
            </div>
          )}

          {/* What to film */}
          {post.what && (
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Film size={11} className="text-gray-500" />
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">What to film</p>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">{post.what}</p>
            </div>
          )}

          {/* Caption starter */}
          {post.caption_starter && post.caption_starter !== 'N/A — Stories format' && (
            <div className="bg-emerald-50 border border-emerald-100 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Megaphone size={11} className="text-emerald-600" />
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Caption starter</p>
              </div>
              <p className="text-xs text-emerald-800 italic leading-relaxed">"{post.caption_starter}"</p>
            </div>
          )}

          {/* Viral note */}
          {post.viral_note && (
            <div className="bg-red-50 border-l-2 border-red-400 rounded-r-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Target size={11} className="text-red-500" />
                <p className="text-xs font-semibold text-red-700 uppercase tracking-wide">Viral note</p>
              </div>
              <p className="text-xs text-red-800 leading-relaxed">{post.viral_note}</p>
            </div>
          )}

          {/* Platform strategy */}
          {post.platform_note && (
            <div className="bg-blue-50 border-l-2 border-blue-400 rounded-r-lg p-3">
              <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-1">Platform strategy</p>
              <p className="text-xs text-blue-800 leading-relaxed">{post.platform_note}</p>
            </div>
          )}

          {/* Mark as Posted — prominent CTA on Ready cards */}
          {post.status === 'ready' && (
            <button
              onClick={() => onStatusChange(post.id, 'posted')}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold rounded-xl transition-colors shadow-sm"
            >
              <CheckCircle2 size={15} /> Mark as Posted
            </button>
          )}

          {/* Status stepper — other moves */}
          <div>
            <p className="text-xs text-gray-400 font-medium mb-1.5">Move to</p>
            <div className="flex gap-1 flex-wrap">
              {STATUS_OPTIONS.filter(s => s !== post.status && s !== 'posted').map(s => (
                <button
                  key={s}
                  onClick={() => onStatusChange(post.id, s)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-violet-100 hover:text-violet-700 text-gray-600 capitalize transition-colors"
                >
                  → {s}
                </button>
              ))}
              {post.status !== 'ready' && post.status !== 'posted' && (
                <button
                  onClick={() => onStatusChange(post.id, 'posted')}
                  className="text-xs px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors"
                >
                  → posted
                </button>
              )}
            </div>
          </div>

          <button
            onClick={() => onDelete(post.id)}
            className="flex items-center gap-1 text-xs text-red-400 hover:text-red-600 mt-1"
          >
            <Trash2 size={11} /> Delete post
          </button>
        </div>
      )}
    </div>
  )
}
