// The desk: one column beside the map that answers "does anything need me?" before anything else.
// It replaces the old Overview, incident rail and Live map, which each told the operator the same things.
//   1. a sentence: how many incidents need you, in words
//   2. the list: what needs you is a solid yellow block; everything else is a quiet row with its next action
//   3. the slowest roads, then who has the shift
import { useMemo } from 'react'
import { motion } from 'framer-motion'
import * as E from '../sim/engine'
import { CORRIDOR_SEGS, isOpen, nextAction, readingFor, segmentStatus, tierOf, TIER_LABEL, type Cond } from '../sim/derive'
import { CORRIDORS } from '../sim/geo'
import type { State } from '../sim/engine'
import type { Incident, Tier } from '../sim/types'
import { Age, Icon, Spinner, TierGlyph, fmtAge } from './bits'
import { CondBadge } from './Modules'
import { ShiftLine } from './Handover'
import { getUI, openIncident, setUI, useSim } from './store'

const RANK: Record<Tier, number> = { act: 0, watch: 1, ambient: 2, none: 3 }
const COND_RANK: Record<Cond, number> = { Free: 0, Slow: 1, Heavy: 2, Standstill: 3 }
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
export const word = (n: number) => WORDS[n] ?? String(n)

export interface QueueItem { inc: Incident; tier: Tier; reason: string }
/** Open incidents, most urgent first. Within Act now the longest wait leads; elsewhere the newest does. */
export function queueOf(S: State): QueueItem[] {
  return Object.values(S.incidents).filter(isOpen).map(inc => { const t = tierOf(inc, S); return { inc, tier: t.tier, reason: t.reasons[0] } })
    .sort((a, b) => RANK[a.tier] - RANK[b.tier] || (a.tier === 'act' ? a.inc.createdAt - b.inc.createdAt : b.inc.createdAt - a.inc.createdAt))
}

function statement(q: QueueItem[], S: State): [string, string] {
  const act = q.filter(x => x.tier === 'act').length
  const fresh = q.filter(x => x.tier !== 'act' && x.inc.state === 'Reported')
  const rest = q.length - act
  const others = rest ? `${word(rest)} ${act ? 'other' : 'incident'}${rest > 1 ? 's' : ''} open.` : 'No open incidents.'
  if (act > 3) return [`${word(act)} incidents need you.`, 'That is more than one desk should hold. Start at the top.']
  if (act) return [`${word(act)} incident${act > 1 ? 's need' : ' needs'} you.`, rest ? others : act > 1 ? 'Start at the top.' : 'Nothing else is open.']
  if (fresh.length) {
    const left = Math.min(...fresh.map(x => S.thresholds.unclaimedSec - (S.now - x.inc.createdAt) / 1000))
    return [`${word(fresh.length)} new report${fresh.length > 1 ? 's' : ''} to check.`, fresh.some(x => x.reason.includes('Act now in')) ? `Urgent in ${Math.max(0, Math.ceil(left))} s if nobody opens it.` : 'Not on a critical road.']
  }
  return ['Nothing needs you.', others]
}

export function Desk() {
  const S = useSim()
  const q = queueOf(S)
  const [lead, rest] = statement(q, S)
  const groups = (['act', 'watch', 'ambient'] as Tier[]).map(t => ({ t, items: q.filter(x => x.tier === t) })).filter(g => g.items.length)
  return (
    <div className="desk">
      <h1 className="statement">{lead} <span>{rest}</span></h1>
      {groups.map(({ t, items }) => (
        <section key={t} className={`q q-${t}`} aria-label={TIER_LABEL[t]}>
          {t !== 'act' && <h2 className="q-h"><TierGlyph tier={t} />{TIER_LABEL[t]}</h2>}
          {items.map(x => <QueueRow key={x.inc.id} item={x} />)}
        </section>
      ))}
      <SlowRoads />
      <ShiftLine />
    </div>
  )
}

function QueueRow({ item: { inc, tier, reason } }: { item: QueueItem }) {
  const S = useSim()
  const pend = S.pending.find(p => p.incidentId === inc.id)
  // Fetch the camera frame while the pointer is on its way. The frame still shows its true age when it opens.
  const prefetch = () => { if (inc.cameraId && !getUI().cameraCache[inc.cameraId]) setTimeout(() => setUI(u => ({ cameraCache: { ...u.cameraCache, [inc.cameraId!]: E.getState().now } })), 420) }
  const counting = reason?.includes('Act now in')
  return (
    <button className={`row t-${tier}`} onClick={() => openIncident(inc.id)} onMouseEnter={prefetch} onFocus={prefetch}>
      <motion.span layoutId={`title-${inc.id}`} className="row-title" transition={{ type: 'spring', damping: 25, stiffness: 300 }}>{inc.title}</motion.span>
      <Age ms={S.now - inc.createdAt} />
      <span className="row-next">
        {pend?.status === 'failed' ? <><Icon.alert />{pend.label} did not go through</>
          : pend ? <><Spinner />{pend.label}, waiting for confirmation</>
          : tier === 'act' || counting ? reason : nextAction(inc, S)}
      </span>
      <span className="row-id num">{inc.id}</span>
    </button>
  )
}

/** The three slowest corridors. The full picture is the map; this only names what the map shows darkest. */
function SlowRoads() {
  const S = useSim()
  const stale = S.now - S.feedAt > 180000
  const roads = useMemo(() => CORRIDORS.map(c => {
    const segs = CORRIDOR_SEGS(c)
    const worst = segs.map(s => ({ s, r: readingFor(s.id, S) })).sort((a, b) => COND_RANK[b.r.cond] - COND_RANK[a.r.cond] || a.r.speed - b.r.speed)[0]
    return { c, worst, closed: segs.some(s => segmentStatus(s.id, S).closed) }
  }).sort((a, b) => Number(b.closed) - Number(a.closed) || a.worst.r.speed - b.worst.r.speed).slice(0, 3), [S.feedAt, S.incidents])
  return (
    <section className="q roads" aria-label="Slowest roads">
      <h2 className="q-h">Slowest roads{stale && <span className="stale">readings {fmtAge(S.now - S.feedAt)} old</span>}</h2>
      {roads.map(r => (
        <button key={r.c} className="road" onClick={() => setUI({ inspectSeg: r.worst.s.id })}>
          <span>{r.c}</span>
          {r.closed ? <span className="chip act">Closed</span> : <CondBadge cond={r.worst.r.cond} stale={stale} />}
        </button>
      ))}
    </section>
  )
}
