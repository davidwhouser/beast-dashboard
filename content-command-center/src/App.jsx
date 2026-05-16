import { useState } from 'react'
import Sidebar from './components/layout/Sidebar.jsx'
import ContentPipeline from './components/pipeline/ContentPipeline.jsx'
import GrowthDashboard from './components/growth/GrowthDashboard.jsx'
import IdeaLog from './components/ideas/IdeaLog.jsx'
import TeamRoadmap from './components/roadmap/TeamRoadmap.jsx'
import AnalyticsView from './components/pipeline/AnalyticsView.jsx'

export default function App() {
  const [activeView, setActiveView] = useState('pipeline')

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar activeView={activeView} onSelect={setActiveView} />
      <main className="flex-1 overflow-y-auto scrollbar-thin">
        {activeView === 'pipeline'  && <ContentPipeline />}
        {activeView === 'analytics' && <AnalyticsView />}
        {activeView === 'growth'    && <GrowthDashboard />}
        {activeView === 'ideas'     && <IdeaLog />}
        {activeView === 'roadmap'   && <TeamRoadmap />}
      </main>
    </div>
  )
}
