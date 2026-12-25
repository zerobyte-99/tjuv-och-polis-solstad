/** Acceptance rules at simulation level. Browser behaviour is covered by the e2e files. */
import { describe, it, expect, beforeAll } from 'vitest'
import { Sim, DT, dist } from '../src/sim/sim'
import { initPhysics, Physics } from '../src/sim/physics'
import { freshState, type State } from '../src/sim/state'
import { load, persist, validate, importLegacy, KEY, LEGACY, type Store } from '../src/save/save'
import { handling } from '../src/game/rules'
import { badges, secrets } from '../src/world/layout'

let physics: Physics
beforeAll(async () => { await initPhysics(); physics = new Physics() })

function city(): Sim {
  const sim = new Sim(freshState(7), physics)
  sim.patrol(); sim.drain()
  return sim
}
const memory = (data: Record<string, string> = {}): Store & { data: Record<string, string> } => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v }, removeItem: k => { delete data[k] } })
const reload = (sim: Sim) => {
  const store = memory()
  expect(persist(store, sim.serialize())).toBe(true)
  const loaded = load(store)
  expect(loaded.notice).toBe('')
  return new Sim(loaded.state, physics)
}
const values = (sim: Sim) => [sim.s.city.points, sim.s.city.resources, sim.s.city.safety]
const run = (sim: Sim, seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) sim.step() }
/** Put the officer beside a stopped suspect. Test setup only. */
function besideThief(sim: Sim) {
  const t = sim.actor('thief')!
  if (t.kind === 'car') sim.stopCar(t)
  sim.s.seated = false
  const who = sim.suspectActor()!
  who.mode = 'paused'; who.t = 99
  sim.s.pos.x = who.x + 1.2; sim.s.pos.z = who.z
  return who
}

describe('G04 larm: fånga, avstå, tystnad, omladdning, sista tick', () => {
  it('fångst ger 240/95/100 exakt en gång, även efter omladdning mitt i jakten', () => {
    let sim = city()
    expect(sim.trigger('A1')).toBe(true)
    sim = reload(sim)
    expect(sim.s.dispatch.live?.phase).toBe('offer')
    sim.accept(); sim.accept()
    sim = reload(sim)
    expect(sim.s.dispatch.live?.phase).toBe('chase')
    besideThief(sim)
    expect(sim.arrest()).toBe(true)
    expect(values(sim)).toEqual([240, 95, 100])
    sim.arrest(); sim.resolve('caught', 'caught'); sim.resolve('escaped', 'timeout')
    expect(values(reload(sim))).toEqual([240, 95, 100])
  })
  it.each(['declined', 'unanswered'] as const)('%s ger 120/82/90 en gång', why => {
    const sim = city()
    sim.trigger('A2')
    if (why === 'declined') { expect(sim.resolve('escaped', why)).toBe(true); expect(sim.resolve('escaped', why)).toBe(false) }
    else run(sim, 33)
    expect(sim.s.dispatch.live).toBeNull()
    expect(values(sim)).toEqual([120, 82, 90])
  })
  it('erbjudandet räknar ned 32 s och jakten 125 s', () => {
    const sim = city()
    sim.trigger('A1')
    run(sim, 31.9)
    expect(sim.s.dispatch.live).not.toBeNull()
    run(sim, 0.3)
    expect(sim.s.dispatch.live).toBeNull()
    sim.trigger('A3'); sim.accept()
    expect(sim.s.dispatch.live!.left).toBe(125)
  })
  it('pausat spel fryser klockan', () => {
    const sim = city()
    sim.trigger('A1'); sim.paused = true; run(sim, 60)
    expect(sim.s.dispatch.live!.left).toBe(32)
  })
  it('fångst på sista tick vinner; efter utgången tid går det inte', () => {
    const win = city()
    win.trigger('A1'); win.accept(); besideThief(win)
    win.s.dispatch.live!.left = DT / 2
    win.arrest(); run(win, 0.1)
    expect(values(win)).toEqual([240, 95, 100])
    const late = city()
    late.trigger('A1'); late.accept(); besideThief(late)
    late.s.dispatch.live!.left = DT / 2
    run(late, 0.1); late.arrest()
    expect(values(late)).toEqual([120, 82, 90])
  })
})

describe('G05 utrustning', () => {
  it('handbojor kräver 2,4 m', () => {
    const sim = city()
    sim.trigger('A1'); sim.accept(); const t = besideThief(sim)
    sim.s.pos.x = t.x + 2.6
    expect(sim.canArrest(t)).toBe(false)
    sim.s.pos.x = t.x + 2.3
    expect(sim.canArrest(t)).toBe(true)
  })
  it('pepparspray pausar 3 s och kan användas igen efter 7 s', () => {
    const sim = city()
    sim.trigger('A2'); sim.accept(); const t = besideThief(sim)
    t.mode = 'flee'; sim.s.pos.x = t.x + 2.4
    expect(sim.useTool('spray')).toBe(true)
    if (sim.suspectActor()?.mode === 'paused') expect(sim.suspectActor()!.t).toBe(3)
    expect(sim.useTool('spray')).toBe(false)
    run(sim, 7.05)
    expect(sim.useTool('spray')).toBe(true)
  })
  it('spikmatta nekas utan grön zon och ligger 15 s i zonen', () => {
    const sim = city()
    sim.s.seated = false
    expect(sim.useTool('spike')).toBe(false)
    sim.trigger('A1'); sim.accept()
    if (sim.actor('thief')!.kind === 'car') {
      run(sim, 0.1)
      const z = sim.spikeZone()!
      sim.s.pos.x = z.x; sim.s.pos.z = z.z
      expect(sim.useTool('spike')).toBe(true)
      expect(sim.actor('strip')!.t).toBe(15)
    }
  })
  it('komradion kallar en kollega och är upptagen i 20 s', () => {
    const sim = city()
    sim.trigger('A1'); sim.accept()
    expect(sim.radio()).toBe(true)
    expect(sim.actor('colleague')).toBeTruthy()
    expect(sim.radio()).toBe(false)
    run(sim, 20.1)
    if (sim.s.dispatch.live) expect(sim.radio()).toBe(true)
  })
  it('krockskada följer round(1,3*(v-3)^2) med tak 80', () => {
    for (const [v, damage] of [[2, 0], [3, 0], [6, 12], [10, 64], [20, 80]]) {
      const sim = city(), before = sim.s.hp.car
      sim.impact(v)
      expect(before - sim.s.hp.car).toBe(damage)
    }
  })
})

describe('G06 durianlukt', () => {
  it('10 s vid t=0, 1 s kvar vid 9,999 och borta vid 10', () => {
    const sim = city()
    sim.s.seated = false
    const t0 = sim.s.time
    sim.fruitHit()
    expect(sim.stink()).toBe(10)
    sim.s.time = t0 + 9.999; expect(sim.stink()).toBe(1)
    sim.s.time = t0 + 10; expect(sim.stink()).toBe(0)
  })
  it('staplas inte och biter inte på den som sitter i fordonet', () => {
    const sim = city()
    sim.fruitHit(); expect(sim.stink()).toBe(0)
    sim.s.seated = false
    sim.fruitHit(); run(sim, 4); sim.fruitHit()
    expect(sim.stink()).toBe(10)
  })
  it('går 5,7 m/s normalt och 2,36 m/s med lukt', () => {
    const speed = (smelly: boolean) => {
      const sim = city()
      sim.s.seated = false; sim.s.pos.x = -60; sim.s.pos.z = 0
      if (smelly) sim.fruitHit()
      run(sim, 0.5)
      const from = { x: sim.s.pos.x, z: sim.s.pos.z }
      for (let i = 0; i < 60; i++) sim.step({ mx: -1, mz: 0 })
      return dist(from, sim.s.pos)
    }
    expect(speed(false)).toBeCloseTo(5.7, 0)
    expect(speed(true)).toBeCloseTo(2.36, 0)
    expect(speed(true)).toBeLessThan(2.6)
  })
})

describe('G07 18 kombinationer av fordon, pansar och motor', () => {
  const combos = (['car', 'bike', 'heli'] as const).flatMap(v => ([0, 1, 2] as const).flatMap(a => [false, true].map(t => [v, a, t] as const)))
  it.each(combos)('%s pansar %i turbo %s', (v, armor, turbo) => {
    const sim = city()
    sim.setBuild(v, 'armor', armor); sim.setBuild(v, 'turbo', turbo)
    const got = sim.stats(v), want = handling(v, armor, turbo)
    expect(got).toEqual(want)
    expect(sim.s.hp[v]).toBeLessThanOrEqual(got.maxHp)
    if (armor) expect(got.topSpeed).toBeLessThan(handling(v, (armor - 1) as 0, turbo).topSpeed)
    if (turbo) expect(got.topSpeed).toBeGreaterThan(handling(v, armor, false).topSpeed)
    const again = reload(sim)
    expect([again.s.builds[v].armor, again.s.builds[v].turbo]).toEqual([armor, turbo])
  })
})

describe('G09 samlande och sparning', () => {
  it('alla 25 märken och 5 hemligheter kan plockas upp en gång', () => {
    let sim = city()
    sim.s.seated = false
    for (const p of [...badges, ...secrets]) {
      sim.s.pos.x = p.x; sim.s.pos.z = p.z; sim.s.hearts = 3; sim.s.safeUntil = 1e9
      run(sim, 0.05)
    }
    expect(sim.s.collected).toHaveLength(25)
    expect(sim.s.secrets).toHaveLength(5)
    expect(sim.s.medals).toEqual(expect.arrayContaining(['collector', 'secret', 'explorer']))
    sim = reload(sim)
    expect([sim.s.collected.length, sim.s.secrets.length]).toEqual([25, 5])
  })
  it('trasig sparfil ger nytt spel med förklaring', () => {
    for (const text of ['{', '[]', '"x"', '{"v":99}', '{"v":1}']) {
      const got = load(memory({ [KEY]: text }))
      expect(got.notice).toMatch(/gick inte att läsa/)
      expect(got.state.city.points).toBe(120)
    }
  })
  it('värden utanför gränser rättas', () => {
    const raw = JSON.parse(JSON.stringify(freshState(1))) as State
    raw.city = { points: -5, resources: 900, safety: -3 }; raw.hearts = 40; raw.officer = 'x' as 'alex'; raw.collected = ['nope', 'nope']
    raw.pos.x = 1e9; (raw.builds.car as { paint: number }).paint = 55
    const s = validate(raw)!
    expect([s.city.points, s.city.resources, s.city.safety, s.hearts, s.officer, s.builds.car.paint]).toEqual([0, 100, 0, 3, 'alex', 0])
    expect(s.collected).toEqual([])
    expect(Math.abs(s.pos.x)).toBeLessThan(300)
  })
  it('nekad lagring stoppar aldrig spelet', () => {
    const refuse: Store = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') }, removeItem: () => undefined }
    expect(load(refuse).notice).toMatch(/kan inte spara/)
    expect(load(null).notice).toMatch(/kan inte spara/)
    expect(persist(refuse, '{}')).toBe(false)
    expect(persist(null, '{}')).toBe(false)
  })
  it('gamla versionens val följer med men inte framsteg', () => {
    const old = { builds: [{ paint: 2, armor: 2, engine: 1 }, {}, {}], id: 1, sound: false, points: 9999 }
    const s = load(memory({ [LEGACY]: JSON.stringify(old) })).state
    expect([s.builds.car.paint, s.builds.car.armor, s.builds.car.turbo, s.officer, s.settings.muted, s.city.points]).toEqual([2, 2, true, 'kim', true, 120])
    expect(importLegacy({ builds: 3 })).toBeNull()
  })
  it('ett pågående uppdrag överlever sparning', () => {
    let sim = city()
    expect(sim.startCase('M01')).toBe(true)
    sim = reload(sim)
    expect(sim.s.active).toBe('M01')
    expect(sim.s.cases.M01!.stage).toBe(0)
  })
})
