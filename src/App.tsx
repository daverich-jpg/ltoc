import { useEffect } from 'react'
import { LayoutGroup, MotionConfig } from 'framer-motion'
import * as E from './sim/engine'
import { Announcer, Palette, TopBar, useGlobalKeys } from './ui/Frame'
import { Workspace } from './ui/Workspace'
import { AnalyticsModule, IncidentsModule, LiveMapModule, ResponseModule } from './ui/Modules'
import { Desk } from './ui/Desk'
import { FlowsModule } from './ui/Flows'
import { LAB, useUI } from './ui/store'
import { HandoverLayer } from './ui/Handover'

export default function App() {
  const U = useUI()
  useGlobalKeys()
  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => { const n = performance.now(); E.tick(n - last); last = n }, 250)
    return () => clearInterval(id)
  }, [])
  const ws = !!U.active
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="app">
          <TopBar />
          <main className="main" id="main">
            {/* The map is the room: the desk and an open incident share one column beside it, so the map never moves. */}
            {(ws || U.module === 'overview') && <div className="room"><LiveMapModule focusId={U.active} wsOpen={ws} /></div>}
            {!ws && U.module === 'overview' && <Desk />}
            {!ws && U.module === 'incidents' && <IncidentsModule />}
            {!ws && U.module === 'response' && <ResponseModule />}
            {!ws && U.module === 'analytics' && <AnalyticsModule />}
            {!ws && LAB && U.module === 'flows' && <FlowsModule />}
            <Workspace />
          </main>
        </div>
        {U.palette && <Palette />}
        <HandoverLayer />
        <Announcer />
      </LayoutGroup>
    </MotionConfig>
  )
}
