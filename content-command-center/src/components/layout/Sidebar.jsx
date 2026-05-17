import { LayoutGrid, TrendingUp, Lightbulb, Map, BarChart2, CalendarDays, Flame, Home } from 'lucide-react'

const NAV = [
  { id: 'dashboard',  label: 'Dashboard',  icon: Home,         desc: 'This week' },
  { id: 'pipeline',   label: 'Pipeline',   icon: LayoutGrid,   desc: 'Filming → Ready' },
  { id: 'schedule',   label: 'Schedule',   icon: CalendarDays, desc: '60-day calendar' },
  { id: 'analytics',  label: 'Analytics',  icon: BarChart2,    desc: 'Post performance' },
  { id: 'growth',     label: 'Growth',     icon: TrendingUp,   desc: 'Monthly log' },
  { id: 'ideas',      label: 'Ideas',      icon: Lightbulb,    desc: 'Voice + text' },
  { id: 'viral',      label: 'Viral Watch',icon: Flame,        desc: 'Stay ahead' },
  { id: 'roadmap',    label: 'Roadmap',    icon: Map,          desc: 'Team tasks' },
]

export default function Sidebar({ activeView, onSelect }) {
  return (
    <aside className="w-56 shrink-0 bg-slate-900 flex flex-col h-full">
      {/* Brand */}
      <div className="px-4 pt-5 pb-4 border-b border-slate-800">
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
      <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
        {NAV.map(({ id, label, icon: Icon, desc }) => {
          const active = activeView === id
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all ${
                active
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon size={16} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium leading-tight truncate">{label}</p>
                <p className={`text-xs leading-tight truncate ${active ? 'text-violet-200' : 'text-slate-500'}`}>{desc}</p>
              </div>
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-slate-800">
        <p className="text-slate-500 text-xs text-center">Month 1 & 2 · 53 Posts</p>
      </div>
    </aside>
  )
}
