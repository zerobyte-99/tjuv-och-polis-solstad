/** Versioned local save with validation. Storage failures never stop play. */
import { freshState, RIDES, type State, type Build, type Actor } from '../sim/state'
import { badges, secrets, BOUND } from '../world/layout'
import { missionList } from '../cases/unlocks'
import type { Vehicle } from '../game/rules'

export const KEY = 'solstad3'
export const LEGACY = 'solstad2'
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const num = (x: unknown, fallback: number, lo = -1e12, hi = 1e12) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback)
const pick = <T>(x: unknown, allowed: readonly T[], fallback: T) => (allowed.includes(x as T) ? (x as T) : fallback)
const ids = (x: unknown, allowed?: readonly string[]) => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && (!allowed || allowed.includes(v))))] : [])

/** Copy saved values only where their type matches the template. */
function merge<T>(template: T, saved: unknown): T {
  if (typeof template === 'number') return num(saved, template) as T
  if (typeof template === 'boolean' || typeof template === 'string') return (typeof saved === typeof template ? saved : template) as T
  if (Array.isArray(template)) return (Array.isArray(saved) ? saved : template) as T
  if (isObj(template)) {
    const out: Obj = {}
    for (const k of Object.keys(template)) out[k] = merge(template[k as keyof typeof template], isObj(saved) ? saved[k] : undefined)
    return out as T
  }
  return (saved ?? template) as T
}
const point = (x: unknown) => (isObj(x) && Number.isFinite(x.x) && Number.isFinite(x.z) ? { x: num(x.x, 0, -BOUND, BOUND), z: num(x.z, 0, -BOUND, BOUND) } : null)
function cleanBuild(x: unknown, base: Build): Build {
  const b = merge(base, x)
  b.paint = pick(b.paint, [0, 1, 2, 3, 4, 5, 6], 0)
  for (const k of ['style', 'armor', 'lightbar', 'trim', 'decal'] as const) b[k] = pick(b[k], [0, 1, 2] as const, base[k])
  b.horn = pick(b.horn, [0, 1, 2, 3] as const, 0)
  return b
}
export function validate(raw: unknown): State | null {
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.city) || !isObj(raw.builds)) return null
  const base = freshState()
  const s = merge(base, raw) as State
  s.officer = pick(s.officer, ['alex', 'kim', 'sam', 'noor', 'love'] as const, 'alex')
  s.uniform = pick(s.uniform, [0, 1, 2] as const, 0)
  s.vehicle = pick(s.vehicle, ['car', 'bike', 'heli'] as const, 'car')
  for (const v of ['car', 'bike', 'heli'] as Vehicle[]) {
    s.builds[v] = cleanBuild((raw.builds as Obj)[v], base.builds[v])
    s.hp[v] = num(s.hp[v], 160, 0, 250)
    for (const k of ['x', 'z'] as const) s.parked[v][k] = num(s.parked[v][k], base.parked[v][k], -BOUND, BOUND)
  }
  for (const k of ['x', 'z'] as const) { s.pos[k] = num(s.pos[k], base.pos[k], -BOUND, BOUND); s.checkpoint[k] = num(s.checkpoint[k], base.checkpoint[k], -BOUND, BOUND) }
  s.city.resources = num(s.city.resources, 90, 0, 100); s.city.safety = num(s.city.safety, 95, 0, 100); s.city.points = num(s.city.points, 120, 0)
  s.hearts = num(s.hearts, 3, 0, 3)
  s.collected = ids(s.collected, badges.map(b => b.id))
  s.secrets = ids(s.secrets, secrets.map(b => b.id))
  s.medals = ids(s.medals, ['first', 'careful', 'explorer', 'collector', 'dog', 'helper', 'detective', 'secret'])
  s.stats.areas = ids(s.stats.areas)
  s.settings.tipsSeen = ids(s.settings.tipsSeen)
  s.dispatch.settled = ids(s.dispatch.settled)
  s.dispatch.bag = ids(s.dispatch.bag)
  const live = (raw.dispatch as Obj | undefined)?.live
  s.dispatch.live = isObj(live) && typeof live.id === 'string' && /^A([1-9]|10)$/.test(String(live.call)) && (live.phase === 'offer' || live.phase === 'chase')
    ? { id: live.id, call: String(live.call), phase: live.phase, left: num(live.left, 30, 0, 125), age: num(live.age, 0, 0), near: num(live.near, 0, 0), stopped: live.stopped === true, heat: num(live.heat, 0, 0, 100), matAt: num(live.matAt, 0, 0) }
    : null
  s.cases = {}
  if (isObj(raw.cases)) for (const m of missionList) {
    const c = (raw.cases as Obj)[m.id]
    if (!isObj(c)) continue
    s.cases[m.id] = {
      stage: Math.floor(num(c.stage, 0, 0, m.objectives.length)), done: c.done === true,
      scratch: Array.isArray(c.scratch) ? c.scratch.map(v => num(v, 0)) : [], items: ids(c.items),
      time: num(c.time, 0, 0), assisted: c.assisted === true, fails: num(c.fails, 0, 0), clears: num(c.clears, 0, 0),
      bestTime: typeof c.bestTime === 'number' ? c.bestTime : null, bestScore: num(c.bestScore, 0, 0), at: point(c.at), car: point(c.car),
    }
  }
  const active = missionList.find(m => m.id === raw.active)
  s.active = active && s.cases[active.id] && s.cases[active.id]!.stage < active.objectives.length ? active.id : null
  s.actors = (Array.isArray(s.actors) ? s.actors : []).filter((a): a is Actor => isObj(a) && typeof a.id === 'string' && typeof a.kind === 'string' && typeof a.look === 'string' && Number.isFinite(a.x) && Number.isFinite(a.z) && Array.isArray(a.path))
  for (const a of s.actors) if (a.kind === 'car') a.ride = pick(a.ride, RIDES, 'car')
  s.broken = isObj(raw.broken) ? (Object.fromEntries(Object.entries(raw.broken).filter(([, v]) => typeof v === 'number')) as Record<string, number>) : {}
  if (s.dispatch.live && !s.actors.some(a => a.id === 'thief')) s.dispatch.live = null
  s.puzzle = null
  return s
}
/** Preferences and builds from the approved prototype. Its progress is deliberately not counted. */
export function importLegacy(raw: unknown): State | null {
  if (!isObj(raw) || !Array.isArray(raw.builds) || raw.builds.length !== 3) return null
  const s = freshState()
  ;(['car', 'bike', 'heli'] as Vehicle[]).forEach((v, i) => {
    const o = (raw.builds as unknown[])[i]
    if (!isObj(o)) return
    s.builds[v] = cleanBuild({ ...s.builds[v], paint: o.paint, armor: o.armor, turbo: o.engine === 1, style: o.gear, lamps: o.lights, flag: o.flag, radar: o.radar, duck: o.duck }, s.builds[v])
    s.hp[v] = [100, 160, 250][s.builds[v].armor]
  })
  s.officer = (['alex', 'kim', 'sam'] as const)[num(raw.id, 0, 0, 2) | 0]
  s.settings.muted = raw.sound === false
  return s
}
export function load(store: Store | null): { state: State; notice: string } {
  const seed = (Date.now() % 100000) | 1
  if (!store) return { state: freshState(seed), notice: 'Spelet kan inte spara på den här enheten. Du kan ändå spela.' }
  try {
    const text = store.getItem(KEY)
    if (text) {
      let parsed: unknown = null
      try { parsed = JSON.parse(text) } catch { /* handled below */ }
      const state = validate(parsed)
      return state ? { state, notice: '' } : { state: freshState(seed), notice: 'Det sparade spelet gick inte att läsa. Vi börjar på nytt.' }
    }
    const old = store.getItem(LEGACY)
    if (old) { try { const state = importLegacy(JSON.parse(old)); if (state) return { state, notice: 'Dina fordon från förra versionen är med.' } } catch { /* ignore damaged legacy data */ } }
    return { state: freshState(seed), notice: '' }
  } catch {
    return { state: freshState(seed), notice: 'Spelet kan inte spara på den här enheten. Du kan ändå spela.' }
  }
}
export function persist(store: Store | null, text: string): boolean {
  if (!store) return false
  try { store.setItem(KEY, text); return true } catch { return false }
}
export function browserStore(): Store | null {
  try { const s = window.localStorage; s.getItem(KEY); return s } catch { return null }
}
