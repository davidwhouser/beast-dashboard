import { useState, useCallback } from 'react'
import { Plus, Search, Trash2, Tag, RefreshCw, ArrowRight } from 'lucide-react'
import VoiceDictation from './VoiceDictation.jsx'
import { useIdeas } from '../../hooks/useIdeas.js'
import { formatDistanceToNow } from 'date-fns'

const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'facebook', 'multi']
const STATUSES  = ['raw', 'refined', 'used']

const STATUS_STYLES = {
  raw:     'bg-amber-100 text-amber-700',
  refined: 'bg-blue-100 text-blue-700',
  used:    'bg-emerald-100 text-emerald-700',
}

const PLATFORM_STYLES = {
  instagram: 'bg-pink-100 text-pink-700',
  tiktok:    'bg-cyan-100 text-cyan-700',
  youtube:   'bg-red-100 text-red-700',
  facebook:  'bg-blue-100 text-blue-700',
  multi:     'bg-violet-100 text-violet-700',
}

export default function IdeaLog() {
  const { ideas, loading, addIdea, updateIdea, deleteIdea, refresh } = useIdeas()

  const [text,        setText]        = useState('')
  const [platform,    setPlatform]    = useState('')
  const [tagInput,    setTagInput]    = useState('')
  const [tags,        setTags]        = useState([])
  const [search,      setSearch]      = useState('')
  const [filterStatus, setFilter]     = useState('all')

  const handleTranscript = useCallback((t) => {
    setText(prev => prev ? prev + ' ' + t : t)
  }, [])

  function addTag() {
    const t = tagInput.trim().toLowerCase().replace(/^#/, '')
    if (t && !tags.includes(t)) setTags(prev => [...prev, t])
    setTagInput('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim()) return
    await addIdea({ title: text.slice(0, 80), content: text, platform: platform || null, tags, status: 'raw' })
    setText('')
    setPlatform('')
    setTags([])
  }

  const filtered = ideas
    .filter(i => filterStatus === 'all' || i.status === filterStatus)
    .filter(i => !search || [i.title, i.content, ...(i.tags ?? [])].join(' ').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Idea Log</h1>
          <p className="text-sm text-gray-500 mt-0.5">{ideas.length} ideas captured</p>
        </div>
        <button onClick={refresh} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100">
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Input card */}
      <form onSubmit={handleSubmit} className="bg-white border border-violet-200 rounded-2xl p-5 shadow-sm mb-6 space-y-4">
        <div>
          <label className="text-xs font-medium text-gray-500 mb-1.5 block">Idea</label>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Type or dictate your content idea…"
            rows={3}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <VoiceDictation onTranscript={handleTranscript} />

          <select
            value={platform}
            onChange={e => setPlatform(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 outline-none focus:border-violet-400"
          >
            <option value="">Platform (any)</option>
            {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>

          {/* Tags */}
          <div className="flex items-center gap-1">
            <input
              value={tagInput}
              onChange={e => setTagInput(e.target.value)}
              onKeyDown={e => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), addTag())}
              placeholder="#tag"
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-24 outline-none focus:border-violet-400"
            />
            <button type="button" onClick={addTag}
              className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600">
              <Tag size={14} />
            </button>
          </div>

          {tags.map(t => (
            <span key={t} className="flex items-center gap-1 bg-violet-100 text-violet-700 text-xs px-2 py-1 rounded-full">
              #{t}
              <button type="button" onClick={() => setTags(prev => prev.filter(x => x !== t))} className="hover:text-red-500">×</button>
            </span>
          ))}
        </div>

        <button
          type="submit"
          disabled={!text.trim()}
          className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-sm font-medium rounded-xl transition-colors"
        >
          <Plus size={15} /> Save Idea
        </button>
      </form>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search ideas…"
            className="w-full border border-gray-200 rounded-lg pl-8 pr-3 py-2 text-sm outline-none focus:border-violet-400"
          />
        </div>
        <div className="flex gap-1">
          {['all', ...STATUSES].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                filterStatus === s ? 'bg-violet-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-violet-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Ideas list */}
      {loading ? (
        <div className="flex items-center justify-center h-40 text-gray-400">Loading ideas…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-1">No ideas yet</p>
          <p className="text-sm">Type or dictate one above to start your log</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(idea => (
            <div key={idea.id} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 mb-1">{idea.content}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {/* Status */}
                    <select
                      value={idea.status}
                      onChange={e => updateIdea(idea.id, { status: e.target.value })}
                      className={`text-xs px-2 py-0.5 rounded-full border-0 font-medium cursor-pointer ${STATUS_STYLES[idea.status]}`}
                    >
                      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>

                    {/* Platform badge */}
                    {idea.platform && (
                      <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PLATFORM_STYLES[idea.platform] ?? 'bg-gray-100 text-gray-600'}`}>
                        {idea.platform}
                      </span>
                    )}

                    {/* Tags */}
                    {(idea.tags ?? []).map(t => (
                      <span key={t} className="text-xs text-gray-400">#{t}</span>
                    ))}

                    {/* Timestamp */}
                    <span className="text-xs text-gray-400 ml-auto">
                      {formatDistanceToNow(new Date(idea.created_at), { addSuffix: true })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => updateIdea(idea.id, { status: idea.status === 'raw' ? 'refined' : idea.status === 'refined' ? 'used' : 'raw' })}
                    title="Advance status"
                    className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-violet-600"
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    onClick={() => deleteIdea(idea.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
