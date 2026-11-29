import PostCard from './PostCard.jsx'

const STATUS_META = {
  filming: { label: 'Filming',  color: 'bg-amber-500',  light: 'bg-amber-50',  border: 'border-amber-200' },
  editing: { label: 'Editing',  color: 'bg-blue-500',   light: 'bg-blue-50',   border: 'border-blue-200' },
  ready:   { label: 'Ready',    color: 'bg-emerald-500', light: 'bg-emerald-50', border: 'border-emerald-200' },
  posted:  { label: 'Posted',   color: 'bg-slate-400',  light: 'bg-slate-50',  border: 'border-slate-200' },
}

export default function KanbanColumn({ status, posts, onStatusChange, onUpdate, onDelete }) {
  const meta = STATUS_META[status]
  return (
    <div className={`flex flex-col rounded-2xl border ${meta.border} ${meta.light} min-w-0`}>
      {/* Column header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-inherit">
        <span className={`w-2.5 h-2.5 rounded-full ${meta.color}`} />
        <span className="font-semibold text-sm text-gray-800">{meta.label}</span>
        <span className="ml-auto text-xs font-medium text-gray-500 bg-white px-2 py-0.5 rounded-full border border-gray-200">
          {posts.length}
        </span>
      </div>

      {/* Cards */}
      <div className="flex-1 p-3 space-y-2 overflow-y-auto scrollbar-thin max-h-[calc(100vh-220px)]">
        {posts.length === 0 && (
          <p className="text-xs text-gray-400 text-center py-6">No posts here yet</p>
        )}
        {posts.map(post => (
          <PostCard
            key={post.id}
            post={post}
            onStatusChange={onStatusChange}
            onUpdate={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  )
}
