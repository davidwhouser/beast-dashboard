import { useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import TaskCard from './TaskCard.jsx'
import { useRoadmap } from '../../hooks/useRoadmap.js'

const ASSIGNEES = ['all', 'me', 'editor', 'va']
const ASSIGNEE_META = {
  me:     { label: 'Me',     color: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500' },
  editor: { label: 'Editor', color: 'bg-blue-100 text-blue-700',     dot: 'bg-blue-500'   },
  va:     { label: 'VA',     color: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
}

const STATUS_COLS = [
  { id: 'todo',        label: 'To Do',       border: 'border-gray-200',    light: 'bg-gray-50'  },
  { id: 'in-progress', label: 'In Progress', border: 'border-blue-200',    light: 'bg-blue-50'  },
  { id: 'done',        label: 'Done',        border: 'border-emerald-200', light: 'bg-emerald-50' },
]

const BLANK = { title:'', description:'', assignee:'me', priority:'medium', week:1, status:'todo' }

export default function TeamRoadmap() {
  const { tasks, loading, updateTask, addTask, deleteTask, refresh } = useRoadmap()
  const [assignee, setAssignee] = useState('all')
  const [showAdd,  setShowAdd]  = useState(false)
  const [newTask,  setNewTask]  = useState(BLANK)

  const visible = assignee === 'all' ? tasks : tasks.filter(t => t.assignee === assignee)

  const byStatus = (status) => visible.filter(t => t.status === status)

  const totalDone = tasks.filter(t => t.status === 'done').length
  const totalAll  = tasks.length

  async function handleAdd(e) {
    e.preventDefault()
    if (!newTask.title.trim()) return
    await addTask(newTask)
    setNewTask(BLANK)
    setShowAdd(false)
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team Roadmap</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {totalDone}/{totalAll} tasks complete
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refresh} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100">
            <RefreshCw size={16} />
          </button>
          <button
            onClick={() => setShowAdd(v => !v)}
            className="flex items-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-lg"
          >
            <Plus size={15} /> Add Task
          </button>
        </div>
      </div>

      {/* Add task form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="mb-5 p-4 bg-white border border-violet-200 rounded-xl shadow-sm space-y-3">
          <div className="flex flex-wrap gap-3">
            <div className="flex-1 min-w-48">
              <label className="text-xs font-medium text-gray-500 block mb-1">Task title *</label>
              <input
                autoFocus required
                value={newTask.title}
                onChange={e => setNewTask(p => ({ ...p, title: e.target.value }))}
                placeholder="What needs to get done?"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Assignee</label>
              <select value={newTask.assignee} onChange={e => setNewTask(p => ({ ...p, assignee: e.target.value }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                <option value="me">Me</option>
                <option value="editor">Editor</option>
                <option value="va">VA</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Priority</label>
              <select value={newTask.priority} onChange={e => setNewTask(p => ({ ...p, priority: e.target.value }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Week</label>
              <select value={newTask.week} onChange={e => setNewTask(p => ({ ...p, week: Number(e.target.value) }))}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400">
                {[1,2,3,4].map(w => <option key={w} value={w}>Week {w}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Description</label>
            <input
              value={newTask.description}
              onChange={e => setNewTask(p => ({ ...p, description: e.target.value }))}
              placeholder="Optional details for the assignee…"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-400"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-violet-600 text-white text-sm font-medium rounded-lg hover:bg-violet-700">Save</button>
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 bg-gray-100 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-200">Cancel</button>
          </div>
        </form>
      )}

      {/* Assignee filter + legend */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        <div className="flex gap-1">
          {ASSIGNEES.map(a => (
            <button key={a} onClick={() => setAssignee(a)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                assignee === a ? 'bg-violet-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-violet-300'
              }`}
            >
              {a === 'all' ? 'All' : ASSIGNEE_META[a].label}
              <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${assignee === a ? 'bg-violet-700 text-white' : 'bg-gray-100 text-gray-500'}`}>
                {a === 'all' ? tasks.length : tasks.filter(t => t.assignee === a).length}
              </span>
            </button>
          ))}
        </div>

        {/* Assignee dots legend */}
        <div className="ml-auto flex gap-3">
          {Object.entries(ASSIGNEE_META).map(([key, val]) => (
            <span key={key} className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className={`w-2 h-2 rounded-full ${val.dot}`} />
              {val.label}
            </span>
          ))}
        </div>
      </div>

      {/* Kanban columns */}
      {loading ? (
        <div className="flex items-center justify-center h-64 text-gray-400">Loading tasks…</div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {STATUS_COLS.map(col => (
            <div key={col.id} className={`flex flex-col rounded-2xl border ${col.border} ${col.light}`}>
              <div className="flex items-center gap-2 px-4 py-3 border-b border-inherit">
                <span className="font-semibold text-sm text-gray-800">{col.label}</span>
                <span className="ml-auto text-xs font-medium text-gray-500 bg-white px-2 py-0.5 rounded-full border border-gray-200">
                  {byStatus(col.id).length}
                </span>
              </div>
              <div className="flex-1 p-3 space-y-2 overflow-y-auto scrollbar-thin max-h-[calc(100vh-260px)]">
                {byStatus(col.id).length === 0 && (
                  <p className="text-xs text-gray-400 text-center py-6">No tasks here</p>
                )}
                {byStatus(col.id).map(task => (
                  <div key={task.id} className="relative">
                    {/* Assignee dot */}
                    <span className={`absolute -top-1 -left-1 w-3 h-3 rounded-full border-2 border-white ${ASSIGNEE_META[task.assignee]?.dot ?? 'bg-gray-400'}`} />
                    <TaskCard task={task} onUpdate={updateTask} onDelete={deleteTask} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
