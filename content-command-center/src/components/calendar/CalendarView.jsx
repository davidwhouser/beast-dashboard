import { useState, useMemo, useEffect } from 'react'
import { ChevronLeft, ChevronRight, X, Trash2, Save, CalendarDays } from 'lucide-react'
import { usePosts } from '../../hooks/usePosts.js'
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval,
  getDay, addDays, parseISO, isSameDay, addMonths, subMonths, isToday,
} from 'date-fns'

const CHIP_COLORS = {
  instagram: 'bg-pink-100 border-pink-200 text-pink-800',
  tiktok:    'bg-cyan-100 border-cyan-200 text-cyan-800',
  youtube:   'bg-red-100 border-red-200 text-red-800',
  facebook:  'bg-blue-100 border-blue-200 text-blue-800',
  multi:     'bg-violet-100 border-violet-200 text-violet-800',
}

const EFFORT_COLORS = {
  Low:    'bg-emerald-100 text-emerald-700',
  Medium: 'bg-amber-100 text-amber-700',
  High:   'bg-red-100 text-red-700',
}

// Spread posts evenly across a 60-day window starting from startDate.
// Month 1 posts fill days 0-29, Month 2 fills days 30-59.
function buildSchedule(posts, startDateStr) {
  const start = parseISO(startDateStr)
  const m1 = posts.filter(p => p.month === 1).sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
  const m2 = posts.filter(p => p.month === 2).sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
  const map = {}
  m1.forEach((p, i) => {
    const day = m1.length > 1 ? Math.round(i * 29 / (m1.length - 1)) : 0
    map[p.id] = format(addDays(start, day), 'yyyy-MM-dd')
  })
  m2.forEach((p, i) => {
    const day = 30 + (m2.length > 1 ? Math.round(i * 29 / (m2.length - 1)) : 0)
    map[p.id] = format(addDays(start, day), 'yyyy-MM-dd')
  })
  return map
}

export default function CalendarView() {
  const { posts, updatePost, deletePost } = usePosts()

  const [startDate, setStartDate] = useState(() =>
    localStorage.getItem('plan_start') || format(new Date(), 'yyyy-MM-dd')
  )
  const [overrides, setOverrides] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sched_overrides') || '{}') } catch { return {} }
  })
  const [displayMonth, setDisplayMonth] = useState(new Date())
  const [editPost, setEditPost]   = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [draggingId, setDraggingId] = useState(null)
  const [dragOver, setDragOver]   = useState(null) // date string

  useEffect(() => { localStorage.setItem('plan_start', startDate) }, [startDate])
  useEffect(() => { localStorage.setItem('sched_overrides', JSON.stringify(overrides)) }, [overrides])

  const schedule = useMemo(() => {
    const base = buildSchedule(posts, startDate)
    return { ...base, ...overrides }
  }, [posts, startDate, overrides])

  const postsByDate = useMemo(() => {
    const map = {}
    posts.forEach(p => {
      const d = schedule[p.id]
      if (!d) return
      if (!map[d]) map[d] = []
      map[d].push(p)
    })
    return map
  }, [posts, schedule])

  // Calendar grid: Mon-first, padded to full weeks
  const cells = useMemo(() => {
    const start = startOfMonth(displayMonth)
    const end   = endOfMonth(displayMonth)
    const grid  = []
    const pad   = (getDay(start) + 6) % 7 // Mon=0
    for (let i = 0; i < pad; i++) grid.push(null)
    eachDayOfInterval({ start, end }).forEach(d => grid.push(d))
    while (grid.length % 7 !== 0) grid.push(null)
    return grid
  }, [displayMonth])

  function handleDrop(day) {
    if (!draggingId || !day) return
    setOverrides(prev => ({ ...prev, [draggingId]: format(day, 'yyyy-MM-dd') }))
    setDraggingId(null)
    setDragOver(null)
  }

  function openEdit(post) {
    setEditPost(post)
    setEditTitle(post.title)
  }

  function saveEdit() {
    if (editTitle.trim() && editTitle !== editPost.title) {
      updatePost(editPost.id, { title: editTitle.trim() })
    }
    setEditPost(null)
  }

  function handleDelete(id) {
    deletePost(id)
    setEditPost(null)
  }

  function resetSchedule(newStart) {
    setStartDate(newStart)
    setOverrides({})
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Content Schedule</h1>
          <p className="text-sm text-gray-500 mt-0.5">Your 60-day posting plan · drag chips to reschedule · click to edit or delete</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Plan start date */}
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
            <CalendarDays size={14} className="text-violet-500 shrink-0" />
            <span className="text-xs text-gray-500 whitespace-nowrap">Plan starts</span>
            <input
              type="date"
              value={startDate}
              onChange={e => resetSchedule(e.target.value)}
              className="text-xs font-semibold text-gray-800 outline-none bg-transparent"
            />
          </div>
          {/* Month nav */}
          <div className="flex items-center bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <button onClick={() => setDisplayMonth(m => subMonths(m, 1))} className="p-2 hover:bg-gray-50 text-gray-500">
              <ChevronLeft size={16} />
            </button>
            <span className="px-4 text-sm font-semibold text-gray-800 min-w-36 text-center">
              {format(displayMonth, 'MMMM yyyy')}
            </span>
            <button onClick={() => setDisplayMonth(m => addMonths(m, 1))} className="p-2 hover:bg-gray-50 text-gray-500">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-5 items-start">
        {/* Calendar grid */}
        <div className="flex-1 bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
          {/* Day headers */}
          <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
            {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => (
              <div key={d} className="py-2.5 text-center text-xs font-semibold text-gray-400 uppercase tracking-wide">
                {d}
              </div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7">
            {cells.map((day, idx) => {
              const dateKey  = day ? format(day, 'yyyy-MM-dd') : null
              const dayPosts = dateKey ? (postsByDate[dateKey] ?? []) : []
              const today    = day && isToday(day)
              const isDragTarget = dateKey && dragOver === dateKey

              return (
                <div
                  key={idx}
                  className={`min-h-[5.5rem] border-b border-r border-gray-50 p-1.5 transition-colors ${
                    !day        ? 'bg-gray-50/40' :
                    isDragTarget? 'bg-violet-50 border-violet-200' :
                    today       ? 'bg-amber-50/40' : ''
                  }`}
                  onDragOver={day ? e => { e.preventDefault(); setDragOver(dateKey) } : undefined}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={day ? () => handleDrop(day) : undefined}
                >
                  {day && (
                    <>
                      <p className={`text-xs font-semibold mb-1 w-6 h-6 flex items-center justify-center rounded-full leading-none ${
                        today ? 'bg-violet-600 text-white' : 'text-gray-400'
                      }`}>
                        {format(day, 'd')}
                      </p>
                      <div className="space-y-0.5">
                        {dayPosts.map(post => (
                          <div
                            key={post.id}
                            draggable
                            onDragStart={e => { e.stopPropagation(); setDraggingId(post.id) }}
                            onDragEnd={() => { setDraggingId(null); setDragOver(null) }}
                            onClick={() => openEdit(post)}
                            title={post.title}
                            className={`text-xs px-1.5 py-0.5 rounded border cursor-grab active:cursor-grabbing truncate select-none hover:opacity-75 transition-opacity ${
                              CHIP_COLORS[post.platform] ?? CHIP_COLORS.multi
                            } ${post.status === 'posted' ? 'opacity-40 line-through' : ''}`}
                          >
                            {post.title}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Edit panel */}
        {editPost ? (
          <div className="w-72 bg-white border border-gray-100 rounded-2xl shadow-sm p-5 shrink-0 sticky top-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900 text-sm">Edit Post</h3>
              <button onClick={() => setEditPost(null)} className="text-gray-400 hover:text-gray-600 p-0.5">
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 font-medium block mb-1">Title</label>
                <textarea
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && saveEdit()}
                  rows={3}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200 resize-none"
                />
              </div>

              {/* Post meta */}
              <div className="space-y-1.5">
                {[
                  ['Pillar',    editPost.pillar   ?? '—'],
                  ['Platform',  editPost.platform],
                  ['Status',    editPost.status],
                  ['Position',  editPost.position ? `#${editPost.position} in Month ${editPost.month}` : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">{k}</span>
                    <span className={`font-medium text-gray-700 capitalize ${k === 'Status' && editPost.effort ? '' : ''}`}>
                      {v}
                    </span>
                  </div>
                ))}
                {editPost.effort && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">Effort</span>
                    <span className={`px-2 py-0.5 rounded-full font-medium text-xs ${EFFORT_COLORS[editPost.effort] ?? ''}`}>
                      {editPost.effort}
                    </span>
                  </div>
                )}
              </div>

              {/* Hook preview */}
              {editPost.hook && (
                <div className="bg-amber-50 border border-amber-100 rounded-xl p-2.5 text-xs text-amber-900 italic leading-relaxed">
                  "{editPost.hook.length > 120 ? editPost.hook.slice(0, 120) + '…' : editPost.hook}"
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={saveEdit}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-xl transition-colors"
                >
                  <Save size={12} /> Save
                </button>
                <button
                  onClick={() => { if (confirm('Delete this post?')) handleDelete(editPost.id) }}
                  className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Legend when no post is being edited */
          <div className="w-52 shrink-0 space-y-3">
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Platforms</p>
              <div className="space-y-1.5">
                {Object.entries({ instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', multi: 'Multi' }).map(([k, v]) => (
                  <span key={k} className={`block text-xs px-2 py-1 rounded-lg border ${CHIP_COLORS[k]}`}>{v}</span>
                ))}
              </div>
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Tips</p>
              <ul className="space-y-1.5 text-xs text-gray-500">
                <li>· Drag a chip to reschedule</li>
                <li>· Click a chip to edit or delete</li>
                <li>· Change "Plan starts" to shift the entire 60-day schedule</li>
                <li>· Strikethrough = already posted</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
