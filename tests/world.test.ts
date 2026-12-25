/** G02, G04-G06: the world is walked, flown over and recovered in with real physics. */
import { describe, it, expect, beforeAll } from 'vitest'
import { Sim, DT, dist } from '../src/sim/sim'
import { initPhysics, Physics } from '../src/sim/physics'
import { freshState } from '../src/sim/state'
import { findPath } from '../src/world/nav'
import { anchors, BOUND, isWater, city } from '../src/world/layout'

let physics: Physics
beforeAll(async () => { await initPhysics(); physics = new Physics() })
function patrol(): Sim {
  const sim = new Sim(freshState(3), physics)
  sim.patrol(); sim.drain()
  sim.s.dispatch.next = 1e9
  return sim
}
const run = (sim: Sim, seconds: number, mx = 0, mz = 0) => { for (let i = 0; i < Math.round(seconds / DT); i++) sim.step({ mx, mz }) }

/** Walk the routed path with stick input only, through the same collision the player has. */
function walk(sim: Sim, to: { x: number; z: number }) {
  const path = findPath(sim.s.pos, to, 'foot')
  let budget = 60 * 200
  for (const p of path) while (dist(sim.s.pos, p) > 0.7 && budget-- > 0) {
    const d = dist(sim.s.pos, p)
    sim.s.hearts = 3
    sim.step({ mx: (p.x - sim.s.pos.x) / d, mz: (p.z - sim.s.pos.z) / d })
    sim.drain()
  }
  return dist(sim.s.pos, to)
}

describe('G02 alla 26 platser', () => {
  it('går att nå till fots från stationen med riktig kollision, i en följd', () => {
    const sim = patrol()
    sim.act('exit'); sim.s.safeUntil = 1e9
    const missed: string[] = []
    for (const [id, p] of Object.entries(anchors)) { const left = walk(sim, p); if (left > 3.5) missed.push(`${id} ${left.toFixed(1)} m`) }
    expect(Object.keys(anchors)).toHaveLength(26)
    expect(missed).toEqual([])
  }, 120000)
  it('helikoptern kan landa vid varje plats utan att hamna i ett hus', () => {
    const bad: string[] = []
    for (const [id, p] of Object.entries(anchors)) {
      const sim = patrol()
      sim.deploy('heli')
      sim.s.alt = 24; sim.s.pos.x = p.x; sim.s.pos.z = p.z
      sim.act('exit')
      run(sim, 25)
      if (sim.s.seated || sim.s.alt > 0.01) bad.push(id + ' landade inte')
      else if (city.solids.some(s => Math.abs(s.x - sim.s.pos.x) < s.w / 2 && Math.abs(s.z - sim.s.pos.z) < s.d / 2)) bad.push(id + ' i ett hus')
      else if (dist(sim.s.pos, p) > 40) bad.push(id + ' för långt bort')
    }
    expect(bad).toEqual([])
  }, 120000)
  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])('gränsen håller i riktning %i,%i', (mx, mz) => {
    for (const vehicle of ['car', 'heli'] as const) {
      const sim = patrol()
      sim.deploy(vehicle)
      run(sim, 40, mx, mz)
      expect(Math.abs(sim.s.pos.x)).toBeLessThanOrEqual(BOUND + 4)
      expect(Math.abs(sim.s.pos.z)).toBeLessThanOrEqual(BOUND + 4)
      if (vehicle === 'car') expect(isWater(sim.s.pos.x, sim.s.pos.z)).toBe(false)
    }
  })
})

describe('G04 alla tio larm', () => {
  it.each(Array.from({ length: 10 }, (_, i) => 'A' + (i + 1)))('%s: fångst 240/95/100 och missat 120/82/90, markören följer tjuven', id => {
    const caught = patrol()
    caught.trigger(id); caught.accept()
    const start = { ...caught.actor('thief')! }
    run(caught, 4)
    const t = caught.actor('thief')!
    expect(dist(t, start)).toBeGreaterThan(3)
    expect(dist(caught.goal()!, t)).toBeLessThan(0.5)
    if (t.kind === 'car') caught.stopCar(t)
    caught.s.seated = false
    const who = caught.suspectActor()!
    who.mode = 'paused'; who.t = 99; caught.s.pos.x = who.x + 1; caught.s.pos.z = who.z
    caught.arrest()
    expect([caught.s.city.points, caught.s.city.resources, caught.s.city.safety]).toEqual([240, 95, 100])
    const missed = patrol()
    missed.trigger(id); missed.resolve('escaped', 'declined')
    expect([missed.s.city.points, missed.s.city.resources, missed.s.city.safety]).toEqual([120, 82, 90])
  })
  it('larmet står stilla på stationen och i verkstaden', () => {
    const sim = patrol()
    sim.trigger('A1'); sim.accept()
    run(sim, 1)
    const left = sim.s.dispatch.live!.left
    sim.toStation(); run(sim, 30)
    sim.toGarage(); run(sim, 30)
    expect(sim.s.dispatch.live!.left).toBe(left)
  })
  it('noll resurser går att bygga upp igen med hjälpuppgifter', () => {
    const sim = patrol()
    sim.s.city.resources = 0; sim.s.city.safety = 0
    sim.act('exit'); sim.s.safeUntil = 1e9
    for (const [from, to] of [[{ x: -66, z: 14 }, { x: -22, z: -16 }], [{ x: 10, z: -10 }, { x: -10, z: -10 }]]) {
      walk(sim, from); sim.act('use')
      walk(sim, to); sim.act('use')
    }
    expect([sim.s.city.resources, sim.s.city.safety]).toEqual([8, 8])
    expect(sim.s.stats.helps).toBe(2)
  }, 120000)
})

describe('G05 återhämtning', () => {
  it('trasigt fordon stannar och kan bärgas', () => {
    const sim = patrol()
    sim.s.hp.car = 0
    const from = { ...sim.s.pos }
    run(sim, 3, 1, 0)
    expect(dist(sim.s.pos, from)).toBeLessThan(1)
    expect(sim.actions().map(a => a.id)).toContain('tow')
    sim.act('tow')
    expect(sim.s.hp.car).toBe(sim.stats('car').maxHp)
  })
  it('noll hjärtan ger "Vi provar igen" och fulla hjärtan på trottoaren', () => {
    const sim = patrol()
    sim.act('exit')
    sim.s.hearts = 0; sim.s.recover = 2.8
    run(sim, 3)
    expect(sim.s.hearts).toBe(3)
  })
})

describe('G06 lukten och fordonet', () => {
  it('tickar tyst i bilen och gäller bara resten av tiden efteråt; paus fryser den', () => {
    const sim = patrol()
    sim.act('exit'); sim.s.safeUntil = 1e9
    sim.fruitHit()
    sim.act('enter'); expect(sim.s.seated).toBe(true)
    run(sim, 4.05)
    sim.paused = true; run(sim, 30); sim.paused = false
    sim.act('exit')
    expect(sim.stink()).toBe(6)
    for (const v of ['bike', 'heli'] as const) { const other = patrol(); other.deploy(v); other.fruitHit(); expect(other.stink()).toBe(0) }
  })
})
