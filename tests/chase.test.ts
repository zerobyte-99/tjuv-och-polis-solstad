/** Vehicle getaways: every ride is stopped by each tool, using only steps, buttons and tools. */
import { describe, it, expect, beforeAll } from 'vitest'
import { Sim, DT, dist, rides } from '../src/sim/sim'
import { initPhysics, Physics } from '../src/sim/physics'
import { freshState } from '../src/sim/state'
import { load, persist } from '../src/save/save'
import { findPath } from '../src/world/nav'
import calls from '../src/content/dispatch.json'

let physics: Physics
beforeAll(async () => { await initPhysics(); physics = new Physics() })
const driving = calls.filter(c => c.escape === 'car')
function chase(id: string, seed = 5): Sim {
  const sim = new Sim(freshState(seed), physics)
  sim.patrol(); sim.s.dispatch.next = 1e9
  expect(sim.trigger(id)).toBe(true); sim.accept(); sim.drain()
  return sim
}
/** Run until the driver is out of the vehicle; report where the tool was when it happened. */
function untilStopped(sim: Sim, tool: string, seconds = 60) {
  let at: { x: number; z: number } | null = null
  for (let i = 0; i < seconds / DT && sim.s.dispatch.live && !sim.s.dispatch.live.stopped; i++) {
    const found = sim.actor(tool)
    if (found) at = { x: found.x, z: found.z }
    sim.step(); sim.drain()
  }
  return at
}

describe('fordonen', () => {
  it('finns i alla fyra sorter och alla är långsammare än den tyngsta polisbilen', () => {
    expect(new Set(driving.map(c => c.ride))).toEqual(new Set(Object.keys(rides)))
    for (const r of Object.values(rides)) expect(r.speed).toBeLessThan(9.1)
  })
})
describe.each(driving)('$id $ride', call => {
  it('stoppas av spikmattan som en kollega lägger medan man kör', () => {
    const sim = chase(call.id)
    for (let i = 0; i < 60; i++) sim.step()
    expect(sim.actions().map(a => a.id)).toEqual(expect.arrayContaining(['mat', 'block']))
    sim.act('mat')
    const strip = untilStopped(sim, 'strip')
    expect(sim.s.dispatch.live?.stopped).toBe(true)
    expect(dist(strip!, sim.actor('thief')!)).toBeLessThan(5)
    expect(sim.suspectActor()?.kind).toBe('person')
  })
  it('stoppas av vägspärren först när föraren når den', () => {
    const sim = chase(call.id)
    for (let i = 0; i < 60; i++) sim.step()
    sim.act('block')
    sim.step()
    expect(sim.s.dispatch.live!.stopped).toBe(false)
    expect(dist(sim.actor('block')!, sim.actor('thief')!)).toBeGreaterThan(20)
    const block = untilStopped(sim, 'block')
    expect(sim.s.dispatch.live?.stopped).toBe(true)
    expect(dist(block!, sim.actor('thief')!)).toBeLessThan(7)
  })
})
describe('jakten', () => {
  it('bara närhet utan siren stoppar inte; siren och närhet gör det till slut', () => {
    for (const siren of [false, true]) {
      const sim = chase('A6')
      sim.s.siren = siren
      for (let i = 0; i < 25 / DT && !sim.s.dispatch.live!.stopped; i++) {
        const t = sim.actor('thief')!
        sim.s.pos.x = t.x - Math.sin(t.yaw) * 6; sim.s.pos.z = t.z - Math.cos(t.yaw) * 6
        sim.step(); sim.drain()
      }
      expect(sim.s.dispatch.live!.stopped).toBe(siren)
    }
  })
  it.each(driving)('$id: den långsammaste polisbilen hinner ikapp och fångar inom 125 s', call => {
    const sim = chase(call.id)
    sim.setBuild('car', 'armor', 2)
    let repath = 0, path: { x: number; z: number }[] = [], pressed = 0
    for (let i = 0; i < 125 / DT && sim.s.dispatch.live; i++) {
      const s = sim.s, thief = sim.actor('thiefout') ?? sim.actor('thief')!
      let mx = 0, mz = 0, brake = false
      if (s.seated && !s.siren) sim.act('siren')
      if (s.seated && s.time - pressed > 2 && sim.getaway()) { pressed = s.time; sim.act(sim.actor('block') ? 'mat' : 'block') }
      if (!sim.getaway() && s.seated && dist(s.pos, thief) < 8) { brake = Math.abs(s.speed) > 2; if (!brake) sim.act('use') }
      else if (!sim.getaway() && !s.seated) sim.act('use')
      if (s.seated && !brake) {
        if (--repath <= 0) { repath = 30; path = findPath(s.pos, thief, 'drive') }
        while (path.length > 1 && dist(s.pos, path[0]) < 3) path.shift()
        const p = path[0] ?? thief, d = dist(s.pos, p) || 1
        mx = (p.x - s.pos.x) / d; mz = (p.z - s.pos.z) / d
      } else if (!s.seated) { const d = dist(s.pos, thief) || 1; mx = (thief.x - s.pos.x) / d; mz = (thief.z - s.pos.z) / d }
      sim.step({ mx, mz, brake }); sim.drain()
    }
    expect([sim.s.city.points, sim.s.stats.captures]).toEqual([240, 1])
  })
  it('motorcykel och moped kan sprayas på nära håll, bilar inte', () => {
    for (const [id, works] of [['A7', true], ['A3', true], ['A6', false]] as const) {
      const sim = chase(id)
      sim.step()
      const t = sim.actor('thief')!
      sim.s.pos.x = t.x + 3; sim.s.pos.z = t.z
      expect(!!sim.riderInReach()).toBe(works)
      if (works) { sim.act('use'); expect(sim.s.dispatch.live!.stopped).toBe(true) }
    }
  })
  it('zon, spikmatta och vägspärr överlever en omladdning', () => {
    let sim = chase('A7')
    for (let i = 0; i < 60; i++) sim.step()
    sim.act('block'); sim.act('mat')
    for (let i = 0; i < 120; i++) sim.step()
    const data: Record<string, string> = {}
    const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v }, removeItem: () => undefined }
    persist(store, sim.serialize())
    sim = new Sim(load(store).state, physics); sim.patrol()
    expect(sim.actor('thief')!.ride).toBe('mc')
    for (const id of ['zone', 'block', 'strip']) expect(sim.actor(id), id).toBeTruthy()
    untilStopped(sim, 'block')
    expect(sim.s.dispatch.live?.stopped).toBe(true)
  })
})
