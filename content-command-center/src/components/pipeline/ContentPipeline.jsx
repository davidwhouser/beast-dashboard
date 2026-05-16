import { useState, useMemo } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import KanbanColumn from './KanbanColumn.jsx'
import PostedTab from './PostedTab.jsx'
import { usePosts } from '../../hooks/usePosts.js'

const ACTIVE_STATUSES = ['filming', 'editing', 'ready']
const PLATFORMS       = ['all', 'instagram', 'tiktok', 'youtube', 'facebook', 'multi']
const PLATFORM_LABELS = { all: 'All Platforms', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', multi: 'Multi' }

const PILLARS = [
  'all',
  'Personal Brand', 'Education', 'Fitness & Grind', 'Family',
  'Behind the Business', 'Engagement', 'Social Proof',
  'Conservation / Values', 'Seasonal', 'Product Demo', 'Bowmar', 'Hunting', 'Collab',
]

const BLANK_POST = { title: '', platform: 'instagram', type: 'reel', month: 1, status: 'filming', hook: '', notes: '' }

export default function ContentPipeline() {
  const { posts, loading, updateStatus, updatePost, updateStats, addPost, deletePost, refresh } = usePosts()

  const [tab,      setTab]      = useState('active')  // 'active' | 'posted'
  const [month,    setMonth]    = useState(1)
  const [platform, setPlatform] = useState('all')
  const [pillar,   setPillar]   = useState('all')
  const [showAdd,  setShowAdd]  = useState(false)
  const [newPost,  setNewPost]  = useState(BLANK_POST)

  // Active tab: only in-progress posts for current month + filters
  const visible = useMemo(() => posts.filter(p =>
    ACTIVE_STATUSES.includes(p.status) &&
    p.month === month &&
    (platform === 'all' || p.platform === platform) &&
    (pillar   === 'all' || p.pillar   === pillar)
  ), [posts, month, platform, pillar])

  const byStatus = status => visible.filter(p => p.status === status)

  const monthPosts  = posts.filter(p => p.month === month)
  const postedCount = monthPosts.filter(p => p.status === 'posted').length
  const remaining   = monthPosts.filter(p => ACTIVE_STATUSES.includes(p.status)).length

  async function handleAdd(e) {
    e.preventDefault()
    if (!newPost.title.trim()) return
    await addPost({ ...newPost, month })
    setNewPost(BLANK_POST)
    setShowAdd(false)
  }

  return (
    <div className="p-6">
      {/* Page header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Content Pipeline</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {monthPosts.length} posts · {postedCount} published · {remaining} in progress
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refresh} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <RefreshCw size={16} />
          </button>
          {tab === 'active' && (
            <button
              onClick={() => setShowAdd(v => !v)}
              className="flex items-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <Plus size={15} /> Add Post
            </button>
          )}
        </div>
      </div>

      {/* Active / Posted tab toggle */}
      <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1 w-fit mb-5">
        <button
          onClick={() => setTab('active')}
          className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
            tab === 'active' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          Active
          <span className={`ml-2 text-xs px-1.5 py-0.5 rounded-full ${tab === 'active' ? 'bg-violet-100 text-violet-700' : 'bg-gray-200 text-gray-500'}`}>
            {remaining}
          </span>
        </button>
        <button
          onClick={() => setTab('posted')}
          className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
            tab === 'posted' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          Posted
          <span className={`ml-2 text-xs px-1.5 py-0.5 rounded-full ${tab === 'posted' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-500'}`}>
            {postedCount}
          </span>
        </button>
      </div>

      {/* ── Active board ── */}
      {tab === 'active' && (<>

        {/* Add post form */}
        {showAdd && (
          <form onSubmit={handleAdd} className="mb-5 p-4 bg-white border border-violet-200 rounded-xl shadow-sm flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-48">
              <label className="text-xs font-medium text-gray-500 block mb-1">Title *</label>
              <input
                autoFocus required
                value={newPost.title}
                onChange={e => setNewPost(p => ({ ...p, title: e.target.value }))}
                placeholder="Post title…"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Platform</label>
              <select value={newPost.platform} onChange={e => setNewPost(p => ({ ...p, platform: e.target.value }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                {PLATFORMS.filter(p => p !== 'all').map(pl => <option key={pl} value={pl}>{PLATFORM_LABELS[pl]}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Type</label>
              <select value={newPost.type} onChange={e => setNewPost(p => ({ ...p, type: e.target.value }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                {['reel', 'short', 'video', 'post', 'story'].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Month</label>
              <select value={newPost.month} onChange={e => setNewPost(p => ({ ...p, month: Number(e.target.value) }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                <option value={1}>Month 1</option>
                <option value={2}>Month 2</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 bg-violet-600 text-white text-sm font-medium rounded-lg hover:bg-violet-700">Save</button>
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 bg-gray-100 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-200">Cancel</button>
            </div>
          </form>
        )}

        {/* Filters */}
        <div className="space-y-3 mb-5">
          <div className="flex items-center gap-3 flex-wrap">
            {/* Month tabs */}
            <div className="flex bg-gray-100 rounded-lg p-1 gap-1">
              {[1, 2].map(m => (
                <button key={m} onClick={() => setMonth(m)}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                    month === m ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Month {m}
                  <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${month === m ? 'bg-violet-100 text-violet-700' : 'bg-gray-200 text-gray-500'}`}>
                    {posts.filter(p => p.month === m && ACTIVE_STATUSES.includes(p.status)).length}
                  </span>
                </button>
              ))}
            </div>

            {/* Platform filter */}
            <div className="flex flex-wrap gap-1">
              {PLATFORMS.map(pl => (
                <button key={pl} onClick={() => setPlatform(pl)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    platform === pl ? 'bg-violet-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-violet-300'
                  }`}
                >
                  {PLATFORM_LABELS[pl]}
                </button>
              ))}
            </div>
          </div>

          {/* Pillar filter */}
          <div className="flex flex-wrap gap-1">
            {PILLARS.map(pl => (
              <button key={pl} onClick={() => setPillar(pl)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  pillar === pl ? 'bg-slate-700 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:border-gray-400'
                }`}
              >
                {pl === 'all' ? 'All Pillars' : pl}
              </button>
            ))}
          </div>
        </div>

        {/* Kanban — 3 columns only */}
        {loading ? (
          <div className="flex items-center justify-center h-64 text-gray-400">Loading posts…</div>
        ) : (
          <div className="grid grid-cols-3 gap-4">
            {ACTIVE_STATUSES.map(status => (
              <KanbanColumn
                key={status}
                status={status}
                posts={byStatus(status)}
                onStatusChange={updateStatus}
                onUpdate={updatePost}
                onDelete={deletePost}
              />
            ))}
          </div>
        )}

      </>)}

      {/* ── Posted analytics tab ── */}
      {tab === 'posted' && (
        <PostedTab
          posts={posts}
          onUpdateStats={updateStats}
          onUpdatePost={updatePost}
        />
      )}
    </div>
  )
}
