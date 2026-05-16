import { LayoutGrid, TrendingUp, Lightbulb, Map, BarChart2 } from 'lucide-react'

const NAV = [
  { id: 'pipeline',  label: 'Pipeline',   icon: LayoutGrid,  desc: 'Filming → Ready' },
  { id: 'analytics', label: 'Analytics',  icon: BarChart2,   desc: 'Post performance' },
  { id: 'growth',    label: 'Growth',     icon: TrendingUp,  desc: 'Monthly log' },
  { id: 'ideas',     label: 'Ideas',      icon: Lightbulb,   desc: 'Voice + text' },
  { id: 'roadmap',   label: 'Roadmap',    icon: Map,         desc: 'Team tasks' },
]

export default function Sidebar({ activeView, onSelect }) {
  return (
    <aside className="w-60 shrink-0 bg-slate-900 flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 pt-6 pb-5 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center text-white font-bold text-sm select-none">
            DH
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-tight">@davidhouser</p>
            <p className="text-slate-400 text-xs">Command Center</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1">
        {NAV.map(({ id, label, icon: Icon, desc }) => {
          const active = activeView === id
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all ${
                active
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <div>
                <p className="text-sm font-medium leading-tight">{label}</p>
                <p className={`text-xs leading-tight ${active ? 'text-violet-200' : 'text-slate-500'}`}>{desc}</p>
              </div>
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-slate-800">
        <p className="text-slate-500 text-xs text-center">Content Command Center</p>
        <p className="text-slate-600 text-xs text-center mt-0.5">Month 1 & 2 · 53 Posts</p>
      </div>
    </aside>
  )
}
