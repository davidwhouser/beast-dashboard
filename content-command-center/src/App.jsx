import { useState } from 'react'
import Sidebar from './components/layout/Sidebar.jsx'
import ContentPipeline from './components/pipeline/ContentPipeline.jsx'
import GrowthDashboard from './components/growth/GrowthDashboard.jsx'
import IdeaLog from './components/ideas/IdeaLog.jsx'
import TeamRoadmap from './components/roadmap/TeamRoadmap.jsx'

const VIEWS = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'growth',   label: 'Growth' },
  { id: 'ideas',    label: 'Ideas' },
  { id: 'roadmap',  label: 'Roadmap' },
]

export default function App() {
  const [activeView, setActiveView] = useState('pipeline')

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar views={VIEWS} activeView={activeView} onSelect={setActiveView} />
      <main className="flex-1 overflow-y-auto scrollbar-thin">
        {activeView === 'pipeline' && <ContentPipeline />}
        {activeView === 'growth'   && <GrowthDashboard />}
        {activeView === 'ideas'    && <IdeaLog />}
        {activeView === 'roadmap'  && <TeamRoadmap />}
      </main>
    </div>
  )
}
