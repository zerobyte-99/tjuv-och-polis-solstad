import { describe, it, expect, beforeAll } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import { Sim, DT } from '../src/sim/sim'
import { initPhysics, Physics } from '../src/sim/physics'
import { freshState } from '../src/sim/state'
import { missionList, unlocks } from '../src/cases/unlocks'
import { load, persist } from '../src/save/save'
import { makeBot } from './bot'

let sim: Sim, physics: Physics
const rows: string[] = []
beforeAll(async () => { await initPhysics(); physics = new Physics(); sim = new Sim(freshState(99), physics) })

describe('campaign: all 20 cases through real handlers', () => {
  for (const m of missionList) it(`${m.id} ${m.title}`, () => {
    const jumps: string[] = []
    const before = sim.s.city.points
    expect(sim.startCase(m.id)).toBe(true)
    const bot = makeBot(), log: string[] = []
    let reloads = 0, wrong = 0
    for (let stage = 0; stage < m.objectives.length; stage++) {
      expect(sim.s.cases[m.id]!.stage).toBe(stage)
      const t0 = sim.s.time
      let ticks = 0, reloaded = false
      let before_: { x: number; z: number } | null = null
      while (sim.s.active === m.id && sim.s.cases[m.id]!.stage === stage) {
        const t = sim.actor('thief') ?? sim.actor('thiefout')
        if (t) before_ = { x: t.x, z: t.z }
        sim.step(bot(sim))
        if (sim.s.puzzle && sim.s.puzzle.fails) wrong = Math.max(wrong, 1)
        sim.drain()
        if (++ticks === 45 && !reloaded) {
          // Interrupted save: rebuild the whole simulation from JSON and carry on.
          reloaded = true; reloads++
          // The real path: write to a store, then load and validate like a new page would.
          const data: Record<string, string> = {}
          const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v }, removeItem: () => undefined }
          expect(persist(store, sim.serialize())).toBe(true)
          const loaded = load(store)
          expect(loaded.notice).toBe('')
          sim = new Sim(loaded.state, physics)
          sim.patrol()
        }
        if (ticks > 60 * 300) {
          const a = sim.goal()
          throw new Error(`${m.id} stage ${stage} ${m.objectives[stage].kind} stuck at ${JSON.stringify(sim.s.pos)} seated=${sim.s.seated} ${sim.s.vehicle} goal=${JSON.stringify(a)} actions=${sim.actions().map(x => x.label)} thief=${JSON.stringify(sim.actor('thief'), ['x', 'z', 'mode'])}`)
        }
      }
      // A suspect who stays in the story may not jump between stages.
      const after = sim.s.active === m.id ? sim.actor('thief') : null
      if (after && before_) {
        const jump = Math.hypot(after.x - before_.x, after.z - before_.z)
        if (jump > 6) jumps.push(`${m.id} efter steg ${stage} ${m.objectives[stage].kind}: ${jump.toFixed(1)} m`)
      }
      log.push(`${m.objectives[stage].kind} ${((sim.s.time - t0)).toFixed(0)}s`)
    }
    const cs = sim.s.cases[m.id]!
    expect(cs.done).toBe(true)
    expect(sim.s.city.points).toBe(before + m.points)
    expect(sim.has(unlocks[m.id].effect)).toBe(true)
    expect(sim.s.active).toBeNull()
    expect(jumps).toEqual([])
    rows.push(`| ${m.id} | ${m.title} | ${m.objectives.length} | ${log.join(', ')} | ${reloads} | ${wrong ? 'ja' : '–'} | ${m.points} | ${m.unlock} | PASS |`)
  }, 120000)

  it('replay keeps unique grants and improves records only', () => {
    const points = sim.s.city.points, clears = sim.s.cases.M01!.clears
    sim.startCase('M01')
    const bot = makeBot()
    for (let i = 0; i < 60 * 600 && sim.s.active; i++) { sim.step(bot(sim)); sim.drain() }
    expect(sim.s.active).toBeNull()
    expect(sim.s.city.points).toBe(points)
    expect(sim.s.cases.M01!.clears).toBe(clears + 1)
    expect(sim.rank()).toBe('Solstads hjälte')
    mkdirSync('test-results-unit', { recursive: true })
    writeFileSync('test-results-unit/campaign.md', ['| Fall | Titel | Steg | Spelade mål (speltid) | Omladdningar | Fel svar prövat | Poäng | Belöning | Resultat |', '|---|---|---|---|---|---|---|---|---|', ...rows].join('\n') + `\n\nSimulerad speltid totalt: ${Math.round(sim.s.time)} s, tidssteg ${DT.toFixed(4)} s.\n`)
  }, 120000)
})
