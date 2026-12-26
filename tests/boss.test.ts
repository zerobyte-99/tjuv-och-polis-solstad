/** Slowdown tools, hard thieves and catch celebrations. */
import { describe, it, expect, beforeAll } from 'vitest'
import { Sim, DT, dist } from '../src/sim/sim'
import { initPhysics, Physics } from '../src/sim/physics'
import { freshState, type Actor } from '../src/sim/state'
import { load, persist } from '../src/save/save'
import { findPath } from '../src/world/nav'
import calls from '../src/content/dispatch.json'

let physics: Physics
beforeAll(async () => { await initPhysics(); physics = new Physics() })
function city(seed = 5) { const sim = new Sim(freshState(seed), physics); sim.patrol(); sim.s.dispatch.next = 1e9; return sim }
function chase(id: string, boss = false) {
  const sim = city()
  if (boss) sim.s.dispatch.eliteIn = 1
  expect(sim.trigger(id)).toBe(true); sim.accept(); sim.drain()
  return sim
}
const run = (sim: Sim, seconds: number) => { for (let i = 0; i < seconds / DT; i++) sim.step() }
function moved(sim: Sim, a: () => Actor, seconds: number) {
  let total = 0
  for (let i = 0; i < seconds / DT; i++) { const b = { x: a().x, z: a().z }; sim.step(); total += dist(b, a()) }
  return total
}
const near = (sim: Sim, away: number) => { const t = sim.actor('thief')!; sim.s.pos.x = t.x + away; sim.s.pos.z = t.z }

describe('spray och durianprutt', () => {
  it.each([['A1', false], ['A1', true], ['A6', true], ['A7', true]] as const)('saktar in tjuven (%s, sitter: %s)', (id, seated) => {
    for (const tool of ['spray', 'prank'] as const) {
      const sim = chase(id)
      sim.s.seated = seated
      const thief = () => sim.actor('thief')!
      const fast = moved(sim, thief, 1)
      near(sim, 7)
      sim.useTool(tool)
      const slow = moved(sim, thief, 1)
      expect(slow, tool).toBeLessThan(fast * 0.75)
    }
  })
  it('pruttar räcker längre och har egen paus', () => {
    const sim = chase('A6')
    near(sim, 15)
    expect(sim.useTool('spray')).toBe(true)
    expect(sim.actor('thief')!.slowUntil).toBeUndefined()
    expect(sim.useTool('prank')).toBe(true)
    expect(sim.actor('thief')!.slowUntil).toBeGreaterThan(sim.s.time)
    expect(sim.useTool('prank')).toBe(false)
    expect(sim.actions().map(a => a.id)).toContain('prank')
  })
})
describe('stortjuvar', () => {
  it('kommer var tionde till femtonde larm', () => {
    const sim = city(9), at: number[] = []
    for (let n = 1; n <= 200; n++) {
      sim.trigger()
      if (sim.actor('thief')!.elite) at.push(n)
      sim.resolve('escaped', 'declined'); sim.drain()
    }
    expect(at[0]).toBe(12)
    const gaps = at.slice(1).map((n, i) => n - at[i])
    expect(gaps.length).toBeGreaterThan(10)
    for (const g of gaps) { expect(g).toBeGreaterThanOrEqual(10); expect(g).toBeLessThanOrEqual(15) }
  })
  it('är snabbare än vanliga tjuvar', () => {
    const [a, b] = [false, true].map(boss => { const sim = chase('A6', boss); return moved(sim, () => sim.actor('thief')!, 2) })
    expect(b).toBeGreaterThan(a * 1.08)
  })
  it.each(calls.map(c => [c.id, c.escape]))('%s (%s): slingrar sig loss en gång, även efter omladdning, och ger dubbla poäng', (id) => {
    let sim = chase(id, true)
    const car = sim.actor('thief')!
    if (car.kind === 'car') sim.stopCar(car)
    const grab = () => {
      const t = sim.suspectActor()!
      sim.s.seated = false; sim.s.pos.x = t.x + 1; sim.s.pos.z = t.z
      return sim.arrest()
    }
    expect(grab()).toBe(true)
    expect(sim.s.dispatch.live).toBeTruthy()
    expect(sim.suspectActor()!.mode).toBe('dash')
    expect(grab()).toBe(false)
    const data: Record<string, string> = {}
    const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v }, removeItem: () => undefined }
    persist(store, sim.serialize())
    sim = new Sim(load(store).state, physics); sim.patrol()
    run(sim, 6)
    expect(sim.suspectActor()!.mode).toBe('surrender')
    expect(grab()).toBe(true)
    expect([sim.s.dispatch.live, sim.s.city.points, sim.s.stats.captures]).toEqual([null, 360, 1])
    expect(sim.actor('party')).toBeTruthy()
    run(sim, 4)
    expect(sim.actor('party')).toBeUndefined()
  })
  it.each(calls.filter(c => c.escape === 'car'))('$id $ride: den tyngsta polisbilen fångar även stortjuven inom 125 s', call => {
    const sim = chase(call.id, true)
    sim.setBuild('car', 'armor', 2)
    let repath = 0, path: { x: number; z: number }[] = [], pressed = 0
    for (let i = 0; i < 125 / DT && sim.s.dispatch.live; i++) {
      const s = sim.s, thief = sim.actor('thiefout') ?? sim.actor('thief')!
      let mx = 0, mz = 0, brake = false
      if (s.seated && !s.siren) sim.act('siren')
      if (s.seated && s.time - pressed > 2 && sim.getaway()) { pressed = s.time; sim.act('prank'); sim.act(sim.actor('block') ? 'mat' : 'block') }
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
    expect([sim.s.city.points, sim.s.stats.captures]).toEqual([360, 1])
  })
  it('finns i utvalda uppdrag', () => {
    for (const [id, boss] of [['M19', true], ['M03', false]] as const) {
      const sim = city()
      for (let n = 1; n < 21; n++) { const k = 'M' + String(n).padStart(2, '0'); if (k !== id) sim.caseState(k as 'M01').done = true }
      expect(sim.startCase(id)).toBe(true)
      sim.add({ id: 'thief', kind: 'person', look: 'thief:nisse', x: 0, z: 0 })
      expect(!!sim.actor('thief')!.elite).toBe(boss)
    }
  })
})
