/** One handler per objective kind. enter() is idempotent: it rebuilds everything the stage needs from stable data. */
import { next, shuffle } from '../game/rng'
import { anchors, pads, placeNames, ROADS, type Vec } from '../world/layout'
import { findPath, pathLength, snap } from '../world/nav'
import { DT, dist, HELI_ALT, type Sim } from '../sim/sim'
import { caseById, type CaseId, type Kind, type Mission, type Objective } from './unlocks'
import type { CaseState, PuzzleType } from '../sim/state'

export interface Ctx { m: Mission; o: Objective; i: number; cs: CaseState; at: Vec }
export interface Handler {
  enter(sim: Sim, c: Ctx): void
  target(sim: Sim, c: Ctx): (Vec & { label?: string }) | null
  tick?(sim: Sim, c: Ctx): void
  label?(sim: Sim, c: Ctx): { label: string; icon: string } | null
  interact?(sim: Sim, c: Ctx): boolean
  arrested?(sim: Sim, c: Ctx): void
  landed?(sim: Sim, c: Ctx): void
  assisted?(sim: Sim, c: Ctx): void
}
export function stageCtx(sim: Sim): Ctx {
  const id = sim.s.active as CaseId, m = caseById(id), cs = sim.caseState(id), o = m.objectives[cs.stage]
  return { m, o, i: cs.stage, cs, at: anchors[o.place] }
}

const foot = (x: number, z: number) => snap({ x, z }, 'foot')
const drive = (x: number, z: number) => snap({ x, z }, 'drive')
const previous = (c: Ctx): Vec | null => (c.i ? anchors[c.m.objectives[c.i - 1].place] : null)
const within = (sim: Sim, p: Vec, r: number) => sim.onFoot && dist(sim.s.pos, p) <= r
const RECEIVERS: Partial<Record<string, string>> = { bageri: 'baker', torg: 'florist', post: 'mailer', bibliotek: 'librarian', glass: 'icecream', skola: 'teacher', station: 'mayor', kaj: 'captain', museum: 'guide', bad: 'lifeguard' }

/** A route that starts where the last stage ended, so that traces and gates lead somewhere. */
function route(c: Ctx, mode: 'foot'|'drive', count: number): Vec[] {
  const end = snap(c.at, mode)
  let from = previous(c)
  if (!from || dist(from, c.at) < 25) {
    const options = [[34, 12], [-34, 12], [12, 34], [-12, -34], [34, -12], [-30, -6]].map(([x, z]) => snap({ x: c.at.x + x, z: c.at.z + z }, mode))
    from = options.find(p => dist(p, end) > 20 && findPath(p, end, mode).length && pathLength(p, findPath(p, end, mode)) < 90) ?? options[0]
  }
  const start = snap(from, mode), path = [start, ...findPath(start, end, mode)]
  const total = pathLength(start, path), out: Vec[] = []
  let walked = 0, k = 1
  for (let i = 1; i < path.length && k <= count; i++) {
    const a = path[i - 1], b = path[i], len = dist(a, b)
    while (k <= count && walked + len >= total * k / count - 0.001) {
      const t = len ? (total * k / count - walked) / len : 0
      out.push({ x: a.x + (b.x - a.x) * Math.min(1, t), z: a.z + (b.z - a.z) * Math.min(1, t) }); k++
    }
    walked += len
  }
  while (out.length < count) out.push(end)
  return out
}

/** Walk or drive up, look, done. */
function prop(look: (c: Ctx) => string, verb: string, icon: string, kind = 'clue', offset = [2.2, -1.2]): Handler {
  const spot = (c: Ctx) => foot(c.at.x + offset[0], c.at.z + offset[1])
  return {
    enter(sim, c) { sim.add({ id: 'obj', kind, look: look(c), ...spot(c) }) },
    target: (_s, c) => spot(c),
    label: (sim, c) => (within(sim, spot(c), 3) ? { label: verb, icon } : null),
    interact(sim, c) {
      if (!within(sim, spot(c), 3)) { if (sim.s.seated && dist(sim.s.pos, spot(c)) < 8) sim.toast('Gå ur fordonet för att titta.'); return false }
      sim.sfx('pickup'); sim.toast('Ledtråd sparad!'); c.cs.items.push('clue:' + c.i); sim.completeStage(); return true
    },
  }
}

// ---------- puzzles ----------
/** Stable identity clues: the pattern that must match for each case. */
export const PATTERN: Partial<Record<CaseId, number>> = { M01: 1, M05: 2, M12: 0, M08: 0, M13: 1, M17: 2 }
function makePuzzle(sim: Sim, c: Ctx, type: PuzzleType) {
  const rng = { seed: Number(c.m.id.slice(1)) * 977 + c.i * 31 + c.cs.clears * 13 + 5 }
  let options = shuffle(rng, [0, 1, 2]), answer = [PATTERN[c.m.id] ?? Math.floor(next(rng) * 3)], input: number[] = []
  if (type === 'match' && c.m.id === 'M04') { answer = shuffle(rng, [0, 1, 2]); options = shuffle(rng, [0, 1, 2]) }
  if (type === 'count') { const n = 2 + Math.floor(next(rng) * 3); answer = [n]; options = shuffle(rng, [n - 1, n, n + 1]) }
  if (type === 'sequence') { answer = [0, 1, 2].map(() => Math.floor(next(rng) * 3)); options = [0, 1, 2] }
  if (type === 'code') { options = [0, 1, 2, 3, 4]; answer = shuffle(rng, options).slice(0, 3) }
  if (type === 'circuit') { options = [0, 1, 2]; answer = [2, 0, 3]; input = answer.map((v, i) => (v + 1 + (i % 3 === 2 ? 1 : Math.floor(next(rng) * 3))) % 4) }
  return { type, answer, options, input, fails: 0, showing: type === 'sequence' || type === 'code', solved: false }
}
function puzzle(type: PuzzleType, look: string, verb: string): Handler {
  const base = prop(() => look, verb, 'search', 'clue', [-2.2, -1])
  return {
    ...base,
    interact(sim, c) {
      const p = foot(c.at.x - 2.2, c.at.z - 1)
      if (!within(sim, p, 3)) return false
      sim.s.puzzle = makePuzzle(sim, c, type)
      sim.sfx('tick')
      return true
    },
  }
}

// ---------- pursuit ----------
const thiefLook = (c: Ctx) => 'thief:' + c.m.suspect
const carLook = (c: Ctx) => 'getaway:' + (c.m.id === 'M09' ? 'icecream' : c.m.suspect)
function chase(car: boolean): Handler {
  const speed = car ? 8 : 4.2
  const startPath = (c: Ctx) => {
    const mode = car ? 'drive' : 'foot', end = snap(c.at, mode)
    let from = c.cs.car ?? previous(c)
    if (!from || (!c.cs.car && dist(from, c.at) < 40)) from = snap({ x: c.at.x + (c.at.x > 0 ? -70 : 70), z: c.at.z + (c.at.z > 0 ? -30 : 30) }, mode)
    const start = snap(from, mode)
    return { start, path: findPath(start, end, mode) }
  }
  return {
    enter(sim, c) {
      const { start, path } = startPath(c)
      // scratch: [travelled metres, x, z]
      let pos = start, rest = path.slice(), left = c.cs.scratch[0] ?? 0
      while (rest.length && left >= dist(pos, rest[0])) { left -= dist(pos, rest[0]); pos = rest.shift()! }
      if (rest.length && left > 0) { const d = dist(pos, rest[0]); pos = { x: pos.x + (rest[0].x - pos.x) * left / d, z: pos.z + (rest[0].z - pos.z) * left / d } }
      sim.add({ id: 'thief', kind: car ? 'car' : 'person', look: car ? carLook(c) : thiefLook(c), x: pos.x, z: pos.z, path: rest, mode: 'flee', data: car ? 1 : 0 })
      if (car && !(sim.s.seated && sim.s.vehicle !== 'heli')) sim.supply(sim.s.vehicle === 'bike' ? 'bike' : 'car')
      if (car && sim.flying) sim.toast('Landa och ta bilen, den står och väntar.')
    },
    tick(sim, c) {
      const t = sim.actor('thief')
      if (!t) return
      const gap = dist(t, sim.s.pos)
      const ready = !car || sim.s.seated
      if (t.mode === 'paused') { t.t -= DT; if (t.t <= 0) t.mode = 'flee'; return }
      if (t.path.length) {
        if (ready && gap < (car ? 42 : 24)) {
          const before = { x: t.x, z: t.z }
          sim.follow(t, speed)
          c.cs.scratch[0] = (c.cs.scratch[0] ?? 0) + dist(before, t)
        } else t.speed = 0
      } else {
        t.speed = 0; t.mode = 'stopped'
        if (gap < 16 && ready) { sim.toast(car ? 'Bra kört! Du hängde med hela vägen.' : 'Du hann ikapp!'); sim.completeStage() }
      }
    },
    target: sim => { const t = sim.actor('thief'); return t ? { x: t.x, z: t.z, label: 'Följ efter!' } : null },
    label: () => null,
  }
}

// ---------- helicopter ----------
function needHeli(sim: Sim) { if (!sim.flying) sim.supply('heli') }
const heliTarget = (sim: Sim, goal: Vec & { label?: string }) => (sim.flying ? goal : { ...sim.s.parked.heli, label: 'Helikoptern' })
function scanSubjects(c: Ctx) {
  const n = /tre/.test(c.o.instruction) ? 3 : 1
  const moving = /bil/.test(c.o.instruction)
  const look = c.m.id === 'M07' ? 'helipad' : c.m.id === 'M11' ? 'pennant' : c.m.id === 'M13' ? 'stripedbox' : c.m.id === 'M15' ? 'antenna' : moving ? (c.m.id === 'M18' ? 'getaway:mira' : 'getaway:durian') : 'helipad'
  const base = c.m.id === 'M07' ? pads.fyr! : c.at
  const points = Array.from({ length: n }, (_, i) => (n === 1 ? { x: base.x, z: base.z } : { x: c.at.x + [-20, 16, 4][i], z: c.at.z + [10, 14, -18][i] }))
  return { look, moving, points }
}

const collectCount = (c: Ctx) => (/tre/.test(c.o.instruction) ? 3 : 1)
function collectLook(c: Ctx) {
  const t = c.o.instruction
  return /melon/.test(t) ? 'melon' : /tårtan/.test(t) ? 'cake' : /väskan/.test(t) ? 'mailbag' : /lamp/.test(t) ? 'lamp' : /sida/.test(t) ? 'page' : /staty/.test(t) ? 'statue' : /kartbit/.test(t) ? 'mappiece' : 'fruitbox'
}
function itemSpots(c: Ctx): Vec[] {
  return Array.from({ length: collectCount(c) }, (_, i) => foot(c.at.x + [2.5, -4, 5][i], c.at.z + [1.8, 3.5, -3][i]))
}
const nextItem = (sim: Sim, c: Ctx) => sim.s.actors.filter(a => a.id.startsWith('item')).sort((a, b) => dist(a, sim.s.pos) - dist(b, sim.s.pos))[0]

export const handlers: Record<Kind, Handler> = {
  inspect: prop(c => (/smulor/.test(c.o.instruction) ? 'crumbs' : /fjädrar/.test(c.o.instruction) ? 'feathers' : /däckspår/.test(c.o.instruction) ? 'tracks' : /skalet/.test(c.o.instruction) ? 'peel' : /bokhyllan/.test(c.o.instruction) ? 'shelf' : /frimärket/.test(c.o.instruction) ? 'stamp' : 'ribbon'), 'Undersök', 'search'),
  talk: prop(c => RECEIVERS[c.o.place] ?? 'witness', 'Prata', 'person', 'person'),
  print: puzzle('print', 'footprint', 'Jämför'),
  tread: puzzle('tread', 'tracks', 'Jämför'),
  fingerprint: puzzle('fingerprint', 'fingerprint', 'Jämför'),
  match: puzzle('match', 'packages', 'Para ihop'),
  count: puzzle('count', 'raft', 'Räkna'),
  sequence: puzzle('sequence', 'drums', 'Spela'),
  circuit: puzzle('circuit', 'pipes', 'Koppla'),
  code: puzzle('code', 'lock', 'Öppna låset'),

  collect: {
    enter(sim, c) { itemSpots(c).forEach((p, i) => { if (!c.cs.scratch[i]) sim.add({ id: 'item' + i, kind: 'item', look: collectLook(c), ...p, data: i }) }) },
    tick(sim, c) {
      if (collectLook(c) !== 'melon') return
      const spots = itemSpots(c)
      for (const a of sim.s.actors) if (a.id.startsWith('item')) { a.x = spots[a.data].x + Math.sin(sim.s.time * 0.9 + a.data * 2) * 1.6; a.yaw += DT * 3 }
    },
    target: (sim, c) => nextItem(sim, c) ?? c.at,
    label: (sim, c) => { const a = nextItem(sim, c); return a && within(sim, a, 2.6) ? { label: 'Plocka upp', icon: 'shield' } : null },
    interact(sim, c) {
      const a = nextItem(sim, c)
      if (!a || !within(sim, a, 2.6)) return false
      c.cs.scratch[a.data] = 1
      c.cs.items.push(a.look)
      sim.remove(a.id); sim.sfx('pickup'); sim.save()
      if (!sim.s.actors.some(x => x.id.startsWith('item'))) sim.completeStage()
      else sim.toast('En till i korgen!')
      return true
    },
  },

  return: {
    enter(sim, c) {
      sim.add({ id: 'obj', kind: 'person', look: RECEIVERS[c.o.place] ?? 'witness', ...foot(c.at.x, c.at.z - 1.5) })
      if (c.cs.items.includes('cat')) sim.add({ id: 'cat', kind: 'cat', look: 'cat', ...foot(sim.s.pos.x + 1, sim.s.pos.z + 1), mode: 'follow' })
    },
    tick(sim) {
      const cat = sim.actor('cat')
      if (!cat) return
      const d = dist(cat, sim.s.pos)
      if (d > 30) { Object.assign(cat, foot(sim.s.pos.x + 1.5, sim.s.pos.z + 1.5)); return }
      cat.speed = 0
      if (d > 1.8 && !sim.airborne) {
        const k = Math.min(1, (d - 1.8) / d, (sim.s.seated ? 17 : 6.5) * DT / d)
        cat.yaw = Math.atan2(sim.s.pos.x - cat.x, sim.s.pos.z - cat.z)
        cat.x += (sim.s.pos.x - cat.x) * k; cat.z += (sim.s.pos.z - cat.z) * k; cat.speed = 4
      }
    },
    target: sim => { const a = sim.actor('obj'); return a ? { x: a.x, z: a.z } : null },
    label: sim => { const a = sim.actor('obj'); return a && within(sim, a, 3.2) ? { label: 'Lämna', icon: 'check' } : null },
    interact(sim, c) {
      const a = sim.actor('obj')
      if (!a || !within(sim, a, 3.2)) { if (sim.s.seated && a && dist(sim.s.pos, a) < 9) sim.toast('Gå ur och lämna över.'); return false }
      c.cs.items = c.cs.items.filter(x => x.startsWith('clue:'))
      sim.sfx('cheer'); sim.toast('Tack så mycket!'); sim.completeStage(); return true
    },
  },

  rescue: {
    enter(sim, c) {
      if (c.m.id === 'M02') { sim.add({ id: 'cat', kind: 'cat', look: 'cat', ...foot(c.at.x + 3, c.at.z - 2), y: 3.2, mode: 'sit' }); return }
      sim.add({ id: 'bench', kind: 'item', look: 'bench', ...foot(c.at.x + 9, c.at.z + 9) })
      for (let i = 0; i < 2; i++) sim.add({ id: 'guest' + i, kind: 'person', look: 'guest' + i, ...foot(c.at.x + i * 3 - 4, c.at.z + 3 - i * 4), mode: 'alarm', data: c.cs.scratch[i] ?? 0 })
    },
    tick(sim, c) {
      if (c.m.id === 'M02') return
      const bench = sim.actor('bench')!
      let home = 0
      for (let i = 0; i < 2; i++) {
        const g = sim.actor('guest' + i)!
        g.speed = 0
        if (!g.data) continue
        const atBench = dist(g, bench) < 3.5
        const goal = atBench || dist(sim.s.pos, bench) < 6 ? bench : sim.s.pos
        const d = dist(g, goal)
        if (atBench) { home++; g.mode = 'cheer'; continue }
        g.mode = 'run'
        if (d > 1.6 + i) { const k = Math.min(1, 5 * DT / d); g.yaw = Math.atan2(goal.x - g.x, goal.z - g.z); g.x += (goal.x - g.x) * k; g.z += (goal.z - g.z) * k; g.speed = 4 }
      }
      if (home === 2) { sim.toast('Alla sitter tryggt på bänken.'); sim.completeStage() }
    },
    target(sim, c) {
      if (c.m.id === 'M02') return sim.actor('cat') ?? c.at
      return [0, 1].map(i => sim.actor('guest' + i)!).find(g => g && !g.data) ?? sim.actor('bench') ?? c.at
    },
    label(sim, c) {
      if (c.m.id === 'M02') { const cat = sim.actor('cat'); return cat && within(sim, cat, 4) ? { label: 'Visa leksaken', icon: 'heart' } : null }
      return [0, 1].some(i => { const g = sim.actor('guest' + i); return g && !g.data && within(sim, g, 2.8) }) ? { label: 'Följ med mig', icon: 'walk' } : null
    },
    interact(sim, c) {
      if (c.m.id === 'M02') {
        const cat = sim.actor('cat')
        if (!cat || !within(sim, cat, 4)) return false
        cat.y = 0; c.cs.items.push('cat'); sim.sfx('meow'); sim.toast('Misse hoppar ner och följer dig.'); sim.completeStage(); return true
      }
      for (let i = 0; i < 2; i++) {
        const g = sim.actor('guest' + i)
        if (g && !g.data && within(sim, g, 2.8)) { g.data = 1; c.cs.scratch[i] = 1; sim.sfx('tick'); sim.toast('”Visa vägen till bänken!”'); sim.save(); return true }
      }
      return false
    },
  },

  trail: {
    enter(sim, c) {
      const look = /blöta/.test(c.o.instruction) ? 'drops' : /smulor/.test(c.o.instruction) ? 'crumbs' : /lukt/.test(c.o.instruction) ? 'cloud' : 'tracks'
      route(c, 'foot', 5).forEach((p, i) => { if (i >= (c.cs.scratch[0] ?? 0)) sim.add({ id: 'trace' + i, kind: 'trace', look, ...p, data: i }) })
    },
    tick(sim, c) {
      const i = c.cs.scratch[0] ?? 0, t = sim.actor('trace' + i)
      if (!t || sim.airborne || dist(sim.s.pos, t) > (sim.s.seated ? 4 : 2.4)) return
      sim.remove(t.id); c.cs.scratch[0] = i + 1; sim.sfx('tick'); sim.save()
      if (i + 1 >= 5) sim.completeStage()
    },
    target: (sim, c) => sim.actor('trace' + (c.cs.scratch[0] ?? 0)) ?? c.at,
  },

  listen: {
    enter(sim, c) {
      const k = Number(c.m.id.slice(1))
      const p = foot(c.at.x + ((k % 2) * 2 - 1) * 11, c.at.z + 7 + (k % 3))
      const sound = /jamandet/.test(c.o.instruction) ? 'meow' : /trumman/.test(c.o.instruction) ? 'drum' : 'signal'
      sim.add({ id: 'obj', kind: 'sound', look: sound, ...p })
    },
    tick(sim) {
      const a = sim.actor('obj')
      if (!a) return
      a.t -= DT
      const d = dist(a, sim.s.pos)
      if (a.t <= 0 && d < 45) { a.t = 1.8; sim.sfx('listen:' + a.look + ':' + Math.max(0.1, 1 - d / 45).toFixed(2)) }
    },
    target: (sim, c) => { const a = sim.actor('obj'); return a && dist(a, sim.s.pos) < 18 ? { x: a.x, z: a.z, label: dist(a, sim.s.pos) < 6 ? 'Het!' : 'Varmare…' } : { ...c.at, label: 'Lyssna här omkring' } },
    label: sim => { const a = sim.actor('obj'); return a && within(sim, a, 3.2) ? { label: 'Här är det!', icon: 'search' } : null },
    interact(sim) {
      const a = sim.actor('obj')
      if (!a || !within(sim, a, 3.2)) return false
      sim.sfx('cheer'); sim.toast('Du hittade ljudet!'); sim.completeStage(); return true
    },
  },

  heliScan: {
    enter(sim, c) {
      needHeli(sim)
      const { look, moving, points } = scanSubjects(c)
      points.forEach((p, i) => { if (!c.cs.scratch[i + 1]) sim.add({ id: 'scan' + i, kind: 'scan', look, ...p, data: i, mode: moving ? 'move' : 'still' }) })
    },
    tick(sim, c) {
      const { points } = scanSubjects(c)
      let holding = false
      for (const a of sim.s.actors.filter(x => x.kind === 'scan')) {
        if (a.mode === 'move') { const k = sim.s.time * 0.22; a.x = points[0].x + Math.sin(k) * 16; a.z = points[0].z + Math.cos(k) * 16; a.yaw = k + Math.PI / 2 }
        if (!sim.airborne || dist(a, sim.s.pos) > 10 || holding) continue
        holding = true
        c.cs.scratch[0] = (c.cs.scratch[0] ?? 0) + DT
        a.t = c.cs.scratch[0] / 2
        if (c.cs.scratch[0] < 2) continue
        c.cs.scratch[0] = 0; c.cs.scratch[a.data + 1] = 1
        if (a.mode === 'move') sim.add({ id: 'lastscan', kind: 'none', look: '', x: a.x, z: a.z })
        sim.remove(a.id); sim.sfx('pickup'); sim.save()
        if (!sim.s.actors.some(x => x.kind === 'scan')) { sim.completeStage(); return }
        sim.toast('Hittad! Sök vidare.')
      }
      if (!holding) c.cs.scratch[0] = Math.max(0, (c.cs.scratch[0] ?? 0) - DT)
    },
    target(sim, c) {
      const a = sim.s.actors.filter(x => x.kind === 'scan').sort((p, q) => dist(p, sim.s.pos) - dist(q, sim.s.pos))[0]
      return heliTarget(sim, a ? { x: a.x, z: a.z, label: 'Håll i siktet' } : c.at)
    },
  },

  land: {
    enter(sim, c) {
      const pad = pads[c.o.place] ?? c.at
      sim.add({ id: 'obj', kind: 'ring', look: 'pad', ...pad })
      // Already standing on the pad still requires a real landing.
      needHeli(sim)
    },
    target(sim, c) {
      const pad = pads[c.o.place] ?? c.at
      return heliTarget(sim, { ...pad, label: 'Landa här' })
    },
    landed(sim, c) {
      if (dist(sim.s.parked.heli, pads[c.o.place] ?? c.at) < 8) { sim.toast('Snyggt landat!'); sim.completeStage() }
      else sim.toast('Landa inne i den blå ringen.')
    },
  },

  airCollect: {
    enter(sim, c) { needHeli(sim); sim.add({ id: 'obj', kind: 'ring', look: 'airring', x: c.at.x, z: c.at.z, y: HELI_ALT }) },
    tick(sim, c) {
      if (sim.airborne && dist(sim.s.pos, c.at) < 6) { c.cs.items.push('pennant'); sim.sfx('pickup'); sim.completeStage() }
    },
    target: (sim, c) => heliTarget(sim, { ...c.at, label: 'Flyg genom ringen' }),
  },

  bikeTrail: {
    enter(sim, c) {
      const gates = route(c, 'drive', 5)
      gates.forEach((p, i) => { if (i >= (c.cs.scratch[0] ?? 0)) sim.add({ id: 'gate' + i, kind: 'gate', look: /noter/.test(c.o.instruction) ? 'note' : /klocko/.test(c.o.instruction) ? 'bell' : 'arrow', ...p, data: i }) })
      if (!(sim.s.seated && sim.s.vehicle === 'bike')) sim.supply('bike')
    },
    tick(sim, c) {
      const i = c.cs.scratch[0] ?? 0, g = sim.actor('gate' + i)
      if (!g || !sim.s.seated || sim.s.vehicle !== 'bike' || dist(sim.s.pos, g) > 4.5) return
      sim.remove(g.id); c.cs.scratch[0] = i + 1; sim.sfx('bell'); sim.save()
      if (i + 1 >= 5) sim.completeStage()
    },
    target(sim, c) {
      if (!(sim.s.seated && sim.s.vehicle === 'bike')) return { ...sim.s.parked.bike, label: 'Motorcykeln' }
      return sim.actor('gate' + (c.cs.scratch[0] ?? 0)) ?? c.at
    },
    label: sim => (sim.onFoot && sim.nearVehicle() !== 'bike' && dist(sim.s.pos, sim.s.parked.bike) > 14 ? { label: 'Byt till hoj', icon: 'bike' } : null),
    interact(sim) {
      if (!sim.onFoot || dist(sim.s.pos, sim.s.parked.bike) <= 14) return false
      sim.supply('bike'); return true
    },
  },

  chaseFoot: chase(false),
  chaseCar: chase(true),

  cuff: {
    enter(sim, c) {
      const p = c.cs.at ? foot(c.cs.at.x, c.cs.at.z) : foot(c.at.x + 3, c.at.z + 1)
      sim.add({ id: 'thief', kind: 'person', look: thiefLook(c), ...p, mode: 'surrender' })
      const before = c.m.objectives.slice(0, c.i).map(o => o.kind)
      if (before.includes('chaseCar')) sim.add({ id: 'stoppedcar', kind: 'car', look: carLook(c), ...(c.cs.car ?? drive(p.x + 4, p.z + 3)), mode: 'stopped' })
      if (c.m.id === 'M15') sim.add({ id: 'mic', kind: 'item', look: 'mic', x: p.x + 0.8, z: p.z })
    },
    tick(sim) { const t = sim.actor('thief'); if (t?.mode === 'paused') { t.t -= DT; if (t.t <= 0) t.mode = 'surrender' } },
    target: (sim, c) => sim.actor('thief') ?? c.at,
    label: sim => { const t = sim.actor('thief'); return t && dist(t, sim.s.pos) < (sim.s.seated ? 9 : 3.2) ? { label: 'Fånga', icon: 'cuffs' } : null },
    interact(sim) { const t = sim.actor('thief'); return t && dist(t, sim.s.pos) < 10 ? (sim.arrest(), true) : false },
    arrested(sim, c) { c.cs.items.push('loot'); sim.s.stats.captures++; sim.toast('Fångad! Prylarna lämnas tillbaka.'); sim.completeStage() },
  },

  dodge: {
    enter(sim, c) {
      const start = foot(c.at.x, c.at.z + 3)
      const goal = [[0, -24], [24, 2], [-24, 2], [0, 24], [18, -16], [-18, -16]].map(([x, z]) => foot(c.at.x + x, c.at.z + z))
        .find(p => dist(p, start) > 17 && findPath(start, p, 'foot').length && pathLength(start, findPath(start, p, 'foot')) < 45) ?? foot(c.at.x, c.at.z + 24)
      const side = foot(goal.x + 6, goal.z + 1)
      sim.add({ id: 'start', kind: 'ring', look: 'start', ...start })
      sim.add({ id: 'goal', kind: 'ring', look: 'goal', ...goal })
      sim.add({ id: 'thrower', kind: 'person', look: 'thief:durian', ...side, mode: 'throw' })
    },
    tick(sim, c) {
      const start = sim.actor('start')!, goal = sim.actor('goal')!, thrower = sim.actor('thrower')!
      // scratch: [phase, next throw time]
      if (!c.cs.scratch[0]) { if (sim.onFoot && dist(sim.s.pos, start) < 3) { c.cs.scratch[0] = 1; c.cs.scratch[1] = sim.s.time + 1; sim.toast('Spring till flaggan! Se upp för ringarna.') } return }
      if (sim.onFoot && dist(sim.s.pos, goal) < 2.5) { sim.toast('Du klarade fruktregnet!'); sim.completeStage(); return }
      if (sim.onFoot && sim.s.time >= c.cs.scratch[1] && dist(sim.s.pos, goal) < 40) {
        c.cs.scratch[1] = sim.s.time + 2
        thrower.yaw = Math.atan2(sim.s.pos.x - thrower.x, sim.s.pos.z - thrower.z)
        sim.throwFruit(thrower, sim.s.pos)
      }
    },
    target(sim, c) {
      const a = sim.actor(c.cs.scratch[0] ? 'goal' : 'start')
      return a ? { x: a.x, z: a.z, label: c.cs.scratch[0] ? 'Flaggan' : 'Börja här' } : c.at
    },
  },

  mat: {
    enter(sim, c) {
      // The strip zone sits on the road nearest the place. The car loops the block until it is stopped.
      const near = (v: number) => ROADS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))
      const zr = near(c.at.z), xr = near(c.at.x)
      const along = Math.abs(c.at.z) > 186 || Math.abs(c.at.z - zr) <= Math.abs(c.at.x - xr)
      const zone = along ? { x: c.at.x, z: zr } : { x: xr, z: c.at.z }
      const inward = (r: number, v: number) => { const k = ROADS.indexOf(r); return ROADS[k === 0 ? 1 : k === 4 ? 3 : v >= r ? k + 1 : k - 1] }
      const x1 = along ? near(c.at.x - 45) : inward(xr, c.at.x), x2 = along ? (ROADS[ROADS.indexOf(x1) + 1] ?? ROADS[ROADS.indexOf(x1) - 1]) : xr
      const z1 = along ? zr : near(c.at.z - 45), z2 = along ? inward(zr, c.at.z) : (ROADS[ROADS.indexOf(z1) + 1] ?? ROADS[ROADS.indexOf(z1) - 1])
      const loop = [{ x: x1, z: z1 }, { x: x2, z: z1 }, { x: x2, z: z2 }, { x: x1, z: z2 }]
      sim.add({ id: 'zone', kind: 'ring', look: 'zone', ...zone, yaw: along ? Math.PI / 2 : 0 })
      // Begin on the far side so that the officer has time to get ahead.
      const far = loop.map((p, i) => ({ i, d: dist(p, zone) })).sort((a, b) => b.d - a.d)[0].i
      const from = c.cs.car ?? loop[far]
      const first = c.cs.car ? findPath(from, loop[far], 'drive') : []
      const path = [...first, ...[1, 2, 3, 4].map(k => loop[(far + k) % 4])]
      sim.add({ id: 'thief', kind: 'car', look: carLook(c), ...from, path, mode: 'flee', data: 1 })
      sim.add({ id: 'loop', kind: 'none', look: '', ...zone, path: loop })
    },
    tick(sim) {
      const t = sim.actor('thief'), loop = sim.actor('loop'), zone = sim.actor('zone')
      if (t?.mode === 'paused') { t.t -= DT; if (t.t <= 0) t.mode = 'flee'; return }
      if (!t || !loop || !zone || t.mode !== 'flee') return
      if (sim.follow(t, 8.5)) t.path = loop.path.slice()
      const strip = sim.actor('strip')
      if (strip && dist(strip, t) < 3.5) { sim.remove('strip'); sim.stopCar(t); sim.completeStage() }
    },
    target: sim => { const z = sim.actor('zone'); return z ? { x: z.x, z: z.z, label: 'Grön zon' } : null },
    label: sim => { const z = sim.actor('zone'); return z && sim.onFoot && dist(z, sim.s.pos) <= 10 ? { label: 'Spikmatta', icon: 'spike' } : null },
    interact(sim) { const z = sim.actor('zone'); if (!z || !sim.onFoot || dist(z, sim.s.pos) > 10) return false; sim.useTool('spike'); return true },
  },

  radio: {
    enter(sim, c) {
      sim.add({ id: 'obj', kind: 'ring', look: 'radio', ...c.at })
      sim.s.radioAt = Math.min(sim.s.radioAt, sim.s.time)
      if (c.m.id === 'M05') {
        const to = drive(c.at.x + 6, c.at.z), from = c.cs.car ?? to
        sim.add({ id: 'thief', kind: 'car', look: carLook(c), ...from, path: findPath(from, to, 'drive'), mode: 'idle', data: 1 })
      }
    },
    tick(sim) { const t = sim.actor('thief'); if (t?.path.length) sim.follow(t, 8); else if (t) t.speed = 0 },
    target: (_s, c) => ({ ...c.at, label: `Ropa vid ${placeNames[c.o.place].toLowerCase()}` }),
    label: (sim, c) => (dist(sim.s.pos, c.at) < 45 && !sim.actor('colleague') ? { label: 'Ropa på hjälp', icon: 'radio' } : null),
    interact(sim, c) { if (dist(sim.s.pos, c.at) >= 45 || sim.actor('colleague')) return false; sim.radio(); return true },
    assisted(sim) { sim.toast('Kollegan är här och hjälper till!'); sim.completeStage() },
  },
}
