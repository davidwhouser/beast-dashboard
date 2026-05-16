import { useState } from 'react'
import { Trash2, ChevronDown, ChevronUp } from 'lucide-react'

const PRIORITY_STYLES = {
  high:   'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low:    'bg-gray-100 text-gray-500',
}

const STATUS_OPTIONS = ['todo', 'in-progress', 'done']

export default function TaskCard({ task, onUpdate, onDelete }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className={`bg-white rounded-xl border shadow-sm transition-shadow hover:shadow-md ${
      task.status === 'done' ? 'border-gray-100 opacity-75' : 'border-gray-200'
    }`}>
      <div className="p-3">
        <div className="flex items-start gap-2 mb-2">
          {/* Status checkbox */}
          <button
            onClick={() => onUpdate(task.id, { status: task.status === 'done' ? 'todo' : task.status === 'todo' ? 'in-progress' : 'done' })}
            className={`mt-0.5 w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-colors ${
              task.status === 'done'
                ? 'bg-emerald-500 border-emerald-500'
                : task.status === 'in-progress'
                ? 'border-blue-400 bg-blue-50'
                : 'border-gray-300'
            }`}
          >
            {task.status === 'done' && <span className="text-white text-xs font-bold">✓</span>}
            {task.status === 'in-progress' && <span className="w-2 h-2 bg-blue-400 rounded-sm" />}
          </button>

          <p className={`text-sm font-medium leading-snug flex-1 ${task.status === 'done' ? 'line-through text-gray-400' : 'text-gray-900'}`}>
            {task.title}
          </p>

          <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize shrink-0 ${PRIORITY_STYLES[task.priority]}`}>
            {task.priority}
          </span>
        </div>

        <div className="flex items-center gap-2 ml-6">
          {task.week && (
            <span className="text-xs text-gray-400">Week {task.week}</span>
          )}
          {task.due_date && (
            <span className="text-xs text-gray-400">· Due {task.due_date}</span>
          )}
        </div>
      </div>

      {/* Expand */}
      {task.description && (
        <>
          <button
            onClick={() => setExpanded(v => !v)}
            className="w-full flex items-center justify-between px-3 py-1 text-xs text-gray-400 hover:text-gray-600 border-t border-gray-50"
          >
            <span>Details</span>
            {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          </button>
          {expanded && (
            <div className="px-3 pb-3 space-y-3">
              <p className="text-xs text-gray-500 leading-relaxed">{task.description}</p>

              {/* Status control */}
              <div className="flex gap-1">
                {STATUS_OPTIONS.map(s => (
                  <button
                    key={s}
                    onClick={() => onUpdate(task.id, { status: s })}
                    className={`text-xs px-2 py-1 rounded-md capitalize transition-colors ${
                      task.status === s
                        ? 'bg-violet-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <button
                onClick={() => onDelete(task.id)}
                className="flex items-center gap-1 text-xs text-red-400 hover:text-red-600"
              >
                <Trash2 size={11} /> Delete
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
