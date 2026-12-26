/** Deterministic game simulation. No DOM or rendering. Time advances only through step(). */
import balance from '../content/balance.json' with { type: 'json' }
import calls from '../content/dispatch.json' with { type: 'json' }
import { handling, hitByDurian, settle, smellSeconds, type Outcome, type Vehicle } from '../game/rules'
import { next, shuffle } from '../game/rng'
import { anchors, pads, city, districtAt, badges, secrets, roadDistance, suspectNames, placeNames, ROADS, BOUND, type PlaceId, type Vec } from '../world/layout'
import { findPath, pathLength, snap } from '../world/nav'
import { Physics, sightBlocked } from './physics'
import { makeCars, makePeople, stepCars, stepPeople, shifted, type Mover, type Threat } from './traffic'
import { handlers, stageCtx } from '../cases/handlers'
import { caseById, isOpen, missionList, unlocks, type CaseId } from '../cases/unlocks'
import { freshState, type Actor, type Build, type CaseState, type Live, type Officer, type Ride, type State } from './state'

export const DT = 1 / 60
export interface Input { mx: number; mz: number; brake?: boolean }
export type SimEvent =
  | { t: 'toast'; text: string } | { t: 'sfx'; name: string } | { t: 'open'; screen: string; arg?: string } | { t: 'save' }
export interface Action { id: string; label: string; icon: string; primary?: boolean }
export interface Guide { x: number; z: number; label: string; dist: number; wx: number; wz: number }

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z)
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const HELI_ALT = 24
export const officerNames: Record<Officer, string> = { alex: 'Alex', kim: 'Kim', sam: 'Sam', noor: 'Noor', love: 'Love' }
export const officerUnlock: Partial<Record<Officer, number>> = { noor: 4, love: 9 }
export const vehicleNames: Record<Vehicle, string> = { car: 'Blå blixten', bike: 'Raketen', heli: 'Humlan' }

export const station = {
  lockers: { x: 7.3, z: -0.9, label: 'Byt polis', icon: 'person', screen: 'characters' },
  board: { x: -4.7, z: 0.2, label: 'Läs tavlan', icon: 'clipboard', screen: 'cases' },
  shelf: { x: -8, z: 2.6, label: 'Titta på medaljer', icon: 'star', screen: 'medals' },
  dog: { x: 0.9, z: 1.9, label: 'Klappa', icon: 'heart', screen: '' },
  garage: { x: 8, z: 3.4, label: 'Öppna porten', icon: 'wrench', screen: 'garage' },
  door: { x: 0, z: 7.4, label: 'Gå ut', icon: 'walk', screen: 'exit' },
  dogcorner: { x: -7, z: 6.2, label: 'Lek med hunden', icon: 'heart', screen: 'dogcorner' },
  lab: { x: 6.6, z: 6.2, label: 'Lös kluringar', icon: 'search', screen: 'lab' },
  bay: { x: 4.6, z: 0.9, label: 'Visa fordonen', icon: 'car', screen: 'bay' },
} as const
export const stationUnlock: Partial<Record<keyof typeof station, number>> = { dogcorner: 5, lab: 10, bay: 15 }

const HELP = [
  { name: 'Borttappad vante', a: { x: -66, z: 14 }, b: { x: -22, z: -16 }, pick: 'Plocka upp vanten', give: 'Lämna vanten', thanks: 'Vanten hittade hem!' },
  { name: 'Hjälp vid övergångsstället', a: { x: 10, z: -10 }, b: { x: -10, z: -10 }, pick: 'Hjälp över gatan', give: 'Framme!', thanks: 'Tack för hjälpen över gatan!' },
  { name: 'Lådor på kajen', a: { x: 156, z: 62 }, b: { x: 176, z: 74 }, pick: 'Lyft lådan', give: 'Ställ lådan', thanks: 'Kajen är städad!' },
]
/** Getaway vehicles. All stay below the slowest police car (heavy armour, 9.1 m/s). */
export const rides: Record<Ride, { speed: number; name: string; the: string; rider: boolean }> = {
  car: { speed: 8.0, name: 'bil', the: 'Bilen', rider: false },
  van: { speed: 7.3, name: 'skåpbil', the: 'Skåpbilen', rider: false },
  mc: { speed: 8.6, name: 'motorcykel', the: 'Motorcykeln', rider: true },
  moped: { speed: 6.8, name: 'moped', the: 'Mopeden', rider: true },
}
export const helpSpots = HELP
export const STORE_DOOR = { x: 152, z: 147.5 }
export const uniforms = [{ name: 'Klassisk', cases: 0 }, { name: 'Reflex', cases: 4 }, { name: 'Sommar', cases: 9 }]

export class Sim {
  s: State
  physics: Physics
  events: SimEvent[] = []
  paused = false
  cars: Mover[] = makeCars()
  people: Mover[] = makePeople()
  input: Input = { mx: 0, mz: 0 }
  private impactAt = 0
  private skidFruit = 0
  private guideCache: { key: string; path: Vec[]; at: number } = { key: '', path: [], at: -9 }
  private autoArrest: { id: string; until: number } | null = null

  constructor(state: State = freshState(), physics = new Physics()) {
    this.s = state
    this.physics = physics
    // Every boot starts inside the station. Saved activity stays where it was.
    this.s.scene = 'station'
    this.s.room = { x: -0.6, z: 3.4, yaw: 0 }
    this.s.puzzle = null
    this.s.siren = false
    if (this.s.active) this.restoreStage()
  }

  // ---------- helpers ----------
  toast(text: string) { this.events.push({ t: 'toast', text }) }
  sfx(name: string) { this.events.push({ t: 'sfx', name }) }
  save() { this.events.push({ t: 'save' }) }
  drain() { return this.events.splice(0) }
  actor(id: string) { return this.s.actors.find(a => a.id === id) }
  add(a: Partial<Actor> & { id: string; kind: string; look: string; x: number; z: number }): Actor {
    const full: Actor = { y: 0, yaw: 0, mode: 'idle', t: 0, speed: 0, path: [], owner: 'case', data: 0, ...a }
    if (full.id === 'thief' && full.owner === 'case' && this.s.active && caseById(this.s.active).boss) full.elite = true
    this.remove(full.id)
    this.s.actors.push(full)
    return full
  }
  remove(id: string) { this.s.actors = this.s.actors.filter(a => a.id !== id) }
  clear(owner: Actor['owner']) { this.s.actors = this.s.actors.filter(a => a.owner !== owner) }
  get flying() { return this.s.seated && this.s.vehicle === 'heli' }
  get airborne() { return this.flying && this.s.alt > HELI_ALT * 0.8 && !this.s.landing }
  get onFoot() { return !this.s.seated }
  stink() { return smellSeconds(this.s.time * 1000, this.s.stinkMs) }
  doneCount() { return missionList.filter(m => this.s.cases[m.id]?.done).length }
  isDone = (id: CaseId) => !!this.s.cases[id]?.done
  has(effect: string) { return missionList.some(m => this.isDone(m.id) && unlocks[m.id].effect === effect) }
  rank() {
    const n = this.doneCount()
    return n >= 20 ? 'Solstads hjälte' : n >= 15 ? 'Kommissarie' : n >= 9 ? 'Inspektör' : n >= 4 ? 'Spanare' : 'Aspirant'
  }
  officerOpen(o: Officer) { return this.doneCount() >= (officerUnlock[o] ?? 0) }
  stats(v: Vehicle = this.s.vehicle) { const b = this.s.builds[v]; return handling(v, b.armor, b.turbo) }

  // ---------- main tick ----------
  step(input: Input = { mx: 0, mz: 0 }) {
    if (this.paused || this.s.puzzle) return
    this.input = input
    const s = this.s
    s.time += DT
    if (s.scene === 'station') return this.stepRoom(input)
    if (s.scene === 'garage') return
    if (s.recover > 0) { s.recover -= DT; if (s.recover <= 0) this.respawn(); return }
    if (this.autoArrest) this.stepAutoArrest()
    else this.movePlayer(input)
    this.stepTraffic()
    this.stepProjectiles()
    this.stepColleague()
    if (s.active) this.stepCase()
    this.stepDispatch()
    this.stepDash()
    this.stepWorld()
  }

  private stepRoom(input: Input) {
    const r = this.s.room, m = Math.min(1, Math.hypot(input.mx, input.mz))
    if (m < 0.08) { this.s.speed = 0; return }
    const len = Math.hypot(input.mx, input.mz)
    this.s.speed = 4.4 * m
    r.yaw = Math.atan2(input.mx, input.mz)
    const nx = clamp(r.x + input.mx / len * this.s.speed * DT, -9.2, 9.2), nz = clamp(r.z + input.mz / len * this.s.speed * DT, -1.4, 7.8)
    const desk = (x: number, z: number) => Math.abs(x) < 4.1 && z < -1.3
    if (!desk(nx, r.z)) r.x = nx
    if (!desk(r.x, nz)) r.z = nz
  }
  nearStation(): keyof typeof station | null {
    let best: keyof typeof station | null = null, bd = 2.3
    for (const k of Object.keys(station) as (keyof typeof station)[]) {
      if (this.doneCount() < (stationUnlock[k] ?? 0)) continue
      const d = dist(this.s.room, station[k])
      if (d < bd) { bd = d; best = k }
    }
    return best
  }

  // ---------- player movement ----------
  private movePlayer(input: Input) {
    const s = this.s
    let m = Math.min(1, Math.hypot(input.mx, input.mz))
    if (m < 0.08) m = 0
    const want = m ? Math.atan2(input.mx, input.mz) : s.pos.yaw
    if (!s.seated) {
      const max = this.stink() ? balance.officer.stinkMps : balance.officer.walkMps
      s.speed = max * m
      if (!m) return
      s.pos.yaw = want
      const p = this.physics.move(s.pos, Math.sin(want) * s.speed * DT, Math.cos(want) * s.speed * DT, 0.4)
      s.pos.x = p.x; s.pos.z = p.z
      return
    }
    const h = this.stats()
    if (s.vehicle === 'heli') {
      if (s.landing) {
        // Glide to open ground first, so that "Landa" never puts the machine on a roof.
        const to = s.landAt
        if (to && dist(s.pos, to) > 0.3) {
          const d = dist(s.pos, to), k = Math.min(1, 9 * DT / d)
          s.pos.x += (to.x - s.pos.x) * k; s.pos.z += (to.z - s.pos.z) * k; s.speed = 9
          return
        }
        s.alt = Math.max(0, s.alt - 9 * DT)
        s.speed = 0
        if (s.alt === 0) this.touchdown()
        return
      }
      s.alt = Math.min(HELI_ALT, s.alt + 10 * DT)
      if (s.alt < 8) m = 0
      const usable = s.hp.heli > 0 ? m : 0
      const tx = Math.sin(want) * h.topSpeed * usable, tz = Math.cos(want) * h.topSpeed * usable
      const dx = tx - s.vx, dz = tz - s.vz, d = Math.hypot(dx, dz)
      const lim = (input.brake ? 20 : usable ? h.acceleration : 8) * DT
      const k = d > lim ? lim / d : 1
      s.vx = input.brake && !usable ? s.vx * 0.9 : s.vx + dx * k
      s.vz = input.brake && !usable ? s.vz * 0.9 : s.vz + dz * k
      s.pos.x = clamp(s.pos.x + s.vx * DT, -BOUND, BOUND); s.pos.z = clamp(s.pos.z + s.vz * DT, -BOUND, BOUND)
      s.speed = Math.hypot(s.vx, s.vz)
      if (usable) s.pos.yaw += clamp(angle(want - s.pos.yaw), -3 * DT, 3 * DT)
      return
    }
    const broken = s.hp[s.vehicle] <= 0
    let diff = m ? angle(want - s.pos.yaw) : 0
    let target = 0, rate = 9
    if (input.brake) { target = s.speed > 0.3 ? 0 : -4; rate = s.speed > 0.3 ? 22 : 7 }
    else if (m && !broken) {
      if (Math.abs(diff) > 2.6 && s.speed < 2.5) { target = -4.5 * m; rate = 9; diff = angle(want + Math.PI - s.pos.yaw) }
      else {
        target = h.topSpeed * m * (1 - 0.65 * clamp((Math.abs(diff) - 0.35) / 1.4, 0, 1))
        rate = target > s.speed ? h.acceleration : h.acceleration * 2
      }
    }
    if (broken) target = 0
    s.speed += clamp(target - s.speed, -rate * DT, rate * DT)
    if (m && !broken) {
      const turn = (s.vehicle === 'bike' ? 4.2 : 3.1) * clamp(Math.abs(s.speed) / 4 + 0.3, 0, 1) * DT
      s.pos.yaw = angle(s.pos.yaw + clamp(diff, -turn, turn))
    }
    if (Math.abs(s.speed) < 0.01) return
    const dx = Math.sin(s.pos.yaw) * s.speed * DT, dz = Math.cos(s.pos.yaw) * s.speed * DT
    const before = { x: s.pos.x, z: s.pos.z }
    const p = this.physics.move(before, dx, dz, s.vehicle === 'bike' ? 0.6 : 1.15)
    s.pos.x = p.x; s.pos.z = p.z
    const lost = Math.hypot(p.x - before.x - dx, p.z - before.z - dz) / DT
    if (lost > 2) { this.impact(lost); s.speed *= Math.hypot(p.x - before.x, p.z - before.z) / (Math.hypot(dx, dz) || 1) * 0.9 }
    else {
      s.stats.careful += Math.hypot(dx, dz)
    }
  }

  /** Damage from one collision, with a short cooldown so that touching a wall never drains durability. */
  impact(speed: number) {
    const s = this.s
    if (s.time < this.impactAt || speed < 3) return
    this.impactAt = s.time + 0.8
    const dmg = Math.min(80, Math.round(1.3 * (speed - 3) ** 2))
    if (!dmg) return
    s.hp[s.vehicle] = Math.max(0, s.hp[s.vehicle] - dmg)
    s.stats.crashes++
    s.stats.careful = 0
    this.sfx('crash')
    this.add({ id: 'dust' + Math.round(s.time * 10), kind: 'puff', look: 'dust', x: s.pos.x, z: s.pos.z, y: 0.6, t: 0.7, owner: 'sim' })
    if (s.hp[s.vehicle] === 0) this.toast('Fordonet behöver lagas. Välj Bärgning eller gå ur.')
    this.save()
  }

  private stepTraffic() {
    const s = this.s
    const threats: Threat[] = this.airborne ? [] : [{ x: s.pos.x, z: s.pos.z, car: s.seated }]
    for (const a of s.actors) if (a.kind === 'car' && a.mode !== 'stopped') threats.push({ x: a.x, z: a.z, car: true })
    const lights: Vec[] = s.siren && !this.airborne ? [s.pos] : []
    for (const a of s.actors) if (a.kind === 'car' && a.mode === 'flee') lights.push(a)
    stepCars(this.cars, threats, lights, DT)
    stepPeople(this.people, threats, DT)
    if (this.airborne || s.alt > 2) return
    for (const c of this.cars) {
      const p = shifted(c), d = dist(p, s.pos)
      if (!s.seated) {
        if (d < 1.7 && c.speed > 2.5 && s.time >= s.safeUntil) this.hurt(c)
      } else {
        const r = s.vehicle === 'bike' ? 1.8 : 2.5
        if (d < r && d > 0.01) {
          const rel = Math.abs(s.speed) * 0.7 + c.speed * 0.3
          this.impact(rel)
          const push = (r - d) / d
          const q = this.physics.move(s.pos, (s.pos.x - p.x) * push, (s.pos.z - p.z) * push, s.vehicle === 'bike' ? 0.6 : 1.15)
          s.pos.x = q.x; s.pos.z = q.z; s.speed *= 0.8; c.speed *= 0.5
        }
      }
    }
  }

  private hurt(car: Mover) {
    const s = this.s
    s.hearts--
    s.safeUntil = s.time + balance.officer.invulnerableSeconds
    car.speed = 0
    // Nudge to the pavement away from the vehicle.
    const side = (s.pos.x - car.x) * Math.cos(car.yaw) - (s.pos.z - car.z) * Math.sin(car.yaw) >= 0 ? 1 : -1
    const p = this.physics.move(s.pos, Math.cos(car.yaw) * side * 3.5, -Math.sin(car.yaw) * side * 3.5, 0.4)
    s.pos.x = p.x; s.pos.z = p.z
    this.sfx('bump')
    if (s.hearts <= 0) { s.hearts = 0; s.recover = 2.8; this.toast('Vi provar igen!') }
    else this.toast('Oj! Titta efter bilar. Gå upp på trottoaren.')
  }

  private respawn() {
    const s = this.s
    s.recover = 0; s.hearts = 3; s.stinkMs = 0; s.speed = 0; s.vx = s.vz = 0; s.alt = 0; s.landing = false
    let cp: Vec = s.checkpoint
    if (s.active) { s.seated = s.checkpoint.seated; s.vehicle = s.checkpoint.vehicle }
    else { s.seated = false; cp = this.curb(s.pos) }
    s.pos.x = cp.x; s.pos.z = cp.z
    for (const v of ['car', 'bike', 'heli'] as Vehicle[]) if (s.hp[v] <= 0) s.hp[v] = this.stats(v).maxHp
    if (s.active) { this.restoreStage(); if (s.seated && s.vehicle === 'heli') s.alt = HELI_ALT }
    this.save()
  }
  private curb(p: Vec): Vec {
    let best = ROADS[0]
    for (const r of ROADS) if (Math.abs(p.x - r) < Math.abs(p.x - best)) best = r
    return snap({ x: best + (p.x < best ? -7.6 : 7.6), z: clamp(p.z, -170, 170) }, 'foot')
  }

  // ---------- vehicles ----------
  freeSpot(near: Vec, radius: number): Vec {
    for (let r = 2.5; r < 40; r += 1.5) for (let a = 0; a < 16; a++) {
      const p = { x: near.x + Math.sin(a * Math.PI / 8) * r, z: near.z + Math.cos(a * Math.PI / 8) * r }
      if (this.physics.free(p, radius)) return p
    }
    return { x: near.x, z: near.z }
  }
  /** Park a vehicle beside the officer, used by stages that need a particular ride. */
  supply(v: Vehicle) {
    const s = this.s
    if (s.seated && s.vehicle === v) return
    if (dist(s.parked[v], s.pos) > 14) {
      const spot = this.freeSpot(s.pos, v === 'heli' ? 3.2 : 1.8)
      s.parked[v] = { ...spot, yaw: s.pos.yaw }
      this.toast(`${vehicleNames[v]} står och väntar på dig.`)
    }
    if (s.hp[v] <= 0) s.hp[v] = this.stats(v).maxHp
  }
  nearVehicle(): Vehicle | null {
    const s = this.s
    if (s.seated) return null
    let best: Vehicle | null = null, bd = 4.2
    for (const v of ['car', 'bike', 'heli'] as Vehicle[]) {
      const d = dist(s.pos, s.parked[v]) - (v === s.vehicle ? 0.3 : 0)
      if (d < bd) { bd = d; best = v }
    }
    return best
  }
  board(v: Vehicle) {
    const s = this.s
    s.vehicle = v; s.seated = true; s.speed = 0; s.vx = s.vz = 0; s.landing = false; s.alt = 0
    s.pos = { ...s.parked[v] }
    this.sfx(v === 'heli' ? 'rotor' : 'enter')
  }
  exit() {
    const s = this.s
    if (!s.seated) return false
    if (s.vehicle === 'heli' && s.alt > 0) {
      if (s.landing) { s.landing = false; return false }
      const spot = this.physics.free(s.pos, 3) ? { x: s.pos.x, z: s.pos.z } : this.freeSpot(s.pos, 3)
      if (!this.physics.free(spot, 3)) { this.toast('Hitta en öppen plats att landa på.'); return false }
      s.landAt = spot
      s.landing = true; s.vx = s.vz = 0
      this.sfx('rotor')
      return true
    }
    s.parked[s.vehicle] = { ...s.pos }
    const side = this.freeSpot({ x: s.pos.x, z: s.pos.z }, 0.5)
    s.seated = false; s.speed = 0; s.siren = false
    s.pos = { x: side.x, z: side.z, yaw: s.pos.yaw }
    this.sfx('enter')
    this.save()
    return true
  }
  private touchdown() {
    const s = this.s
    s.landing = false
    this.sfx('land')
    this.exit()
    if (s.active) { const c = stageCtx(this); handlers[c.o.kind].landed?.(this, c) }
  }
  deploy(v: Vehicle) {
    const s = this.s
    s.scene = 'city'; s.vehicle = v
    if (s.hp[v] <= 0) s.hp[v] = this.stats(v).maxHp
    const at = v === 'heli' ? pads.station! : { x: s.pos.x, z: s.pos.z }
    const radius = v === 'bike' ? 0.8 : 1.4
    const spot = v === 'heli' || this.physics.free(at, radius) ? { ...at, yaw: s.pos.yaw } : { ...this.freeSpot(at, radius), yaw: s.pos.yaw }
    s.parked[v] = spot
    this.board(v)
    this.entered()
  }
  patrol() {
    const s = this.s
    s.scene = 'city'
    if (!s.seated) {
      const v = s.vehicle
      if (dist(s.parked[v], s.pos) > 6) {
        const spot = this.freeSpot(s.pos, v === 'heli' ? 3.2 : 1.8)
        s.parked[v] = v === 'car' && dist(s.pos, { x: -30, z: -12 }) < 3 ? { x: -30, z: -3, yaw: Math.PI / 2 } : { ...spot, yaw: Math.PI / 2 }
      }
      if (s.hp[v] <= 0) s.hp[v] = this.stats(v).maxHp
      this.board(v)
    }
    this.entered()
  }
  walkOut() {
    const s = this.s
    s.scene = 'city'
    if (s.seated) { s.parked[s.vehicle] = { ...s.pos }; s.seated = false; s.alt = 0 }
    s.pos = { x: anchors.station.x, z: anchors.station.z, yaw: 0 }
    s.speed = 0
    this.entered()
  }
  private entered() {
    const a = districtAt(this.s.pos.x, this.s.pos.z)
    if (!this.s.stats.areas.includes(a)) this.s.stats.areas.push(a)
    this.save()
    if (this.s.dispatch.live?.phase === 'offer') this.events.push({ t: 'open', screen: 'offer' })
  }
  toStation() {
    const s = this.s
    if (s.seated) { s.parked[s.vehicle] = { ...s.pos }; s.seated = false; s.alt = 0; s.landing = false; s.pos = { ...this.freeSpot(s.pos, 0.5), yaw: s.pos.yaw } }
    s.scene = 'station'; s.room = { x: -0.6, z: 3.4, yaw: 0 }; s.speed = 0; s.siren = false
    this.autoArrest = null
    this.save()
  }
  toGarage() { this.toStation(); this.s.scene = 'garage' }
  repair(v: Vehicle = this.s.vehicle) { this.s.hp[v] = this.stats(v).maxHp; this.sfx('repair'); this.save() }
  setBuild<K extends keyof Build>(v: Vehicle, key: K, value: Build[K]) {
    const before = this.stats(v).maxHp, ratio = this.s.hp[v] / before
    this.s.builds[v][key] = value
    this.s.hp[v] = Math.round(this.stats(v).maxHp * Math.min(1, ratio))
    this.sfx('repair')
    this.save()
  }

  // ---------- world props, collectibles, help ----------
  private stepWorld() {
    const s = this.s, ground = !this.airborne && s.alt < 1
    for (const a of s.actors.slice()) if (a.t > 0 && (a.kind === 'puff' || a.kind === 'splat' || a.kind === 'strip' || a.kind === 'party')) { a.t -= DT; if (a.t <= 0) this.remove(a.id) }
    const area = districtAt(s.pos.x, s.pos.z)
    if (!s.stats.areas.includes(area)) { s.stats.areas.push(area); this.save() }
    for (const id in s.broken) if (s.time > s.broken[id]) { const p = city.props.find(o => o.id === id); if (!p || dist(p, s.pos) > 40) delete s.broken[id] }
    if (!ground) return
    if (s.seated && Math.abs(s.speed) > 2.5) for (const p of city.props) {
      if (s.broken[p.id] || dist(p, s.pos) > (s.vehicle === 'bike' ? 1.1 : 1.6)) continue
      s.broken[p.id] = s.time + 45
      this.impact(3 + Math.abs(s.speed) * 0.3)
      s.speed *= 0.8
      this.sfx('topple')
    }
    for (const b of badges) if (!s.collected.includes(b.id) && dist(b, s.pos) < 2.2) {
      s.collected.push(b.id)
      this.sfx('pickup')
      const n = badges.filter(x => x.area === b.area && s.collected.includes(x.id)).length
      this.toast(n === 5 ? 'Alla fem märken här! Du har fått en ny accessoar.' : `Stjärnmärke! ${n} av 5 i den här stadsdelen.`)
      this.save()
    }
    for (const x of secrets) if (!s.secrets.includes(x.id) && dist(x, s.pos) < 3.5) {
      s.secrets.push(x.id); this.sfx('pickup'); this.toast(`Hemlighet hittad: ${x.name}!`); this.save()
    }
    this.checkMedals()
  }
  checkMedals() {
    const s = this.s
    const rules: [string, boolean][] = [
      ['first', s.stats.captures >= 1], ['careful', s.stats.careful >= 600], ['explorer', s.stats.areas.length >= 5], ['collector', s.collected.length >= 10],
      ['dog', s.stats.pets >= 5], ['helper', s.stats.helps >= 3], ['detective', this.doneCount() >= 5], ['secret', s.secrets.length >= 5],
    ]
    for (const [id, ok] of rules) if (ok && !s.medals.includes(id)) { s.medals.push(id); this.sfx('cheer'); this.toast('Ny medalj! Titta på hyllan på stationen.'); this.save() }
  }
  helpReady(i: number) { return this.s.time >= this.s.help.ready[i] }
  private atStore() { return !this.s.seated && !this.s.storeOpen && dist(this.s.pos, STORE_DOOR) < 3.5 }
  private helpNear(): { i: number; step: 0|1 } | null {
    const s = this.s
    if (s.seated || s.dispatch.live || s.active) return null
    if (s.help.task >= 0 && s.help.step === 1) return dist(s.pos, HELP[s.help.task].b) < 3 ? { i: s.help.task, step: 1 } : null
    for (let i = 0; i < 3; i++) if (this.helpReady(i) && dist(s.pos, HELP[i].a) < 3) return { i, step: 0 }
    return null
  }
  private doHelp(h: { i: number; step: 0|1 }) {
    const s = this.s
    if (h.step === 0) { s.help.task = h.i; s.help.step = 1; this.sfx('pickup'); this.toast('Gå till den gröna markeringen.'); return }
    s.help.task = -1; s.help.step = 0; s.help.ready[h.i] = s.time + 45; s.stats.helps++
    s.city = { points: s.city.points, resources: clamp(s.city.resources + 4, 0, 100), safety: clamp(s.city.safety + 4, 0, 100) }
    this.sfx('cheer'); this.toast(`${HELP[h.i].thanks} +4 resurser · +4 trygghet`); this.save()
  }

  // ---------- radio dispatch ----------
  call(id: string) { return calls.find(c => c.id === id)! }
  thiefName(id: string) { return suspectNames[id] }
  private nextCall() {
    const d = this.s.dispatch
    if (!d.bag.length) d.bag = shuffle(this.s, calls.map(c => c.id))
    let k = d.bag.findIndex(id => { const c = this.call(id); return c.suspect !== d.lastSuspect && districtAt(anchors[c.place as PlaceId].x, anchors[c.place as PlaceId].z) !== d.lastArea })
    if (k < 0) k = d.bag.findIndex(id => this.call(id).suspect !== d.lastSuspect)
    return d.bag.splice(Math.max(0, k), 1)[0]
  }
  trigger(callId?: string) {
    const s = this.s, d = s.dispatch
    if (d.live || s.active || s.scene !== 'city') return false
    const c = this.call(callId ?? this.nextCall()), place = c.place as PlaceId, a = anchors[place]
    d.seq++
    d.lastSuspect = c.suspect
    d.lastArea = districtAt(a.x, a.z)
    const elite = --d.eliteIn <= 0
    if (elite) d.eliteIn = 10 + Math.floor(next(s) * 6)
    d.live = { id: `L${d.seq}-${c.id}`, call: c.id, phase: 'offer', left: balance.dispatch.offerSeconds, age: 0, near: 0, stopped: false, heat: 0, matAt: 0 }
    const car = c.escape === 'car'
    const at = car ? snap({ x: a.x + 2, z: a.z + 2 }, 'drive') : snap({ x: a.x + 2.5, z: a.z - 1 }, 'foot')
    this.add({ id: 'thief', kind: car ? 'car' : 'person', look: (car ? 'getaway:' : 'thief:') + c.suspect, x: at.x, z: at.z, mode: 'steal', owner: 'dispatch', data: car ? 1 : 0, path: [], elite, ...(car ? { ride: ('ride' in c ? c.ride : 'car') as Ride } : {}) })
    this.add({ id: 'witness', kind: 'person', look: 'witness', x: a.x - 2, z: a.z + 1.5, mode: 'alarm', owner: 'dispatch' })
    this.sfx('alert')
    this.events.push({ t: 'open', screen: 'offer' })
    this.save()
    return true
  }
  accept() {
    const live = this.s.dispatch.live
    if (!live || live.phase !== 'offer') return
    live.phase = 'chase'; live.left = balance.dispatch.chaseSeconds
    const t = this.actor('thief')!
    t.mode = 'flee'; t.path = this.fleePath(t)
    this.sfx('radio'); this.toast(t.kind === 'car' ? 'Biljakt! Slå på sirenen och kör efter. Stoppa med spikmatta eller vägspärr.' : 'Jakten börjar! Följ den röda pricken.'); this.save()
  }
  private fleePath(t: Actor): Vec[] {
    const mode = t.data ? 'drive' : 'foot', from = { x: t.x, z: t.z }
    for (let i = 0; i < 12; i++) {
      const r = t.data ? 70 : 35, a = next(this.s) * Math.PI * 2
      const to = { x: clamp(t.x + Math.sin(a) * r, -175, 175), z: clamp(t.z + Math.cos(a) * r, -175, 175) }
      if (dist(to, this.s.pos) < dist(from, this.s.pos) && i < 8) continue
      const path = findPath(from, to, mode)
      if (path.length && pathLength(from, path) < r * 2.2) return path
    }
    return findPath(from, anchors.torg, mode)
  }
  /** Follow waypoints at a given speed. Returns true when the path is exhausted. */
  follow(a: Actor, speed: number): boolean {
    if (a.id.startsWith('thief')) {
      // Hard thieves stay just slower than the heaviest police car and a running officer.
      if (a.elite) speed = Math.min(a.kind === 'car' ? 9 : 5.2, speed * 1.2)
      if ((a.slowUntil ?? 0) > this.s.time) speed *= 0.5
    }
    let step = speed * DT
    a.speed = speed
    while (a.path.length && step > 0) {
      const g = a.path[0], d = Math.hypot(g.x - a.x, g.z - a.z)
      if (d > 0.01) a.yaw = Math.atan2(g.x - a.x, g.z - a.z)
      if (d <= step) { a.x = g.x; a.z = g.z; step -= d; a.path.shift() }
      else { a.x += (g.x - a.x) / d * step; a.z += (g.z - a.z) / d * step; step = 0 }
    }
    return !a.path.length
  }
  private stepDispatch() {
    const s = this.s, d = s.dispatch, live = d.live
    if (!live) {
      if (s.active) return
      d.next -= DT
      if (d.next <= 0) this.trigger()
      return
    }
    const t = this.actor('thief')
    if (!t) { d.live = null; return }
    if (live.phase === 'offer') {
      live.left -= DT; live.age += DT
      if (live.left <= 0) this.resolve('escaped', 'unanswered')
      return
    }
    const gap = dist(t, s.pos)
    this.stepRoadblock(t)
    if (t.mode === 'flee') {
      if (t.data === 1) this.stepGetaway(t, live, gap)
      else {
        const slow = (s.time % 11) > 8 ? 0.6 : 1
        if (this.follow(t, 4.2 * slow)) t.path = this.fleePath(t)
        if (s.vehicle === 'bike' && s.seated && gap < 5) live.near += DT
        if (live.near > 4) { t.mode = 'surrender'; t.speed = 0; this.toast('Tjuven är andfådd. Gå ur och tryck på Fånga!') }
      }
    } else if (t.mode === 'paused') {
      t.t -= DT
      if (t.t <= 0) { t.mode = 'flee'; t.path = this.fleePath(t) }
    }
    if (this.call(live.call).suspect === 'durian' && t.mode === 'flee' && this.onFoot && gap < 18 && gap > 3 && s.time > this.skidFruit) {
      this.skidFruit = s.time + 4
      this.throwFruit(t, s.pos)
    }
    live.left -= DT
    if (live.left <= 0) this.resolve('escaped', 'timeout')
  }
  /** A driver follows the road, loses nerve under a close siren, and runs over whatever the police laid. */
  private stepGetaway(t: Actor, live: Live, gap: number) {
    const s = this.s, ride = rides[t.ride ?? 'car']
    // Commit to a long stretch of road so that a mat or a roadblock ahead is really on the way.
    while (pathLength(t, t.path) < 90) {
      const end = t.path[t.path.length - 1] ?? t
      const more = this.fleePath({ ...t, x: end.x, z: end.z })
      if (!more.length) break
      t.path.push(...more)
    }
    if (s.siren && s.seated && !this.airborne && gap < 16) live.heat = Math.min(100, live.heat + DT * 100 / (t.elite ? 26 : 18))
    else live.heat = Math.max(0, live.heat - DT * 3)
    this.follow(t, ride.speed * (1 - live.heat * 0.003))
    // The police car bumps into the getaway instead of driving through it.
    if (s.seated && !this.airborne && gap < 2.6 && gap > 0.01) {
      const p = this.physics.move(s.pos, (s.pos.x - t.x) / gap * (2.6 - gap), (s.pos.z - t.z) / gap * (2.6 - gap), 0.8)
      s.pos.x = p.x; s.pos.z = p.z; s.speed *= 0.92
    }
    const zone = this.actor('zone')
    if (zone) {
      const d = dist(zone, t)
      if (d < 8) zone.data = 1
      if (!this.actor('strip') && !this.actor('mate') && ((zone.data && d > 10) || d > 90)) this.remove('zone')
    } else {
      const z = this.aheadOf(t, 45)
      this.add({ id: 'zone', kind: 'ring', look: 'zone', x: z.x, z: z.z, yaw: z.yaw, owner: 'dispatch' })
    }
    for (const st of s.actors) if (st.kind === 'strip' && dist(st, t) < 3.5) { this.stopCar(t); this.remove(st.id); return }
    if (live.heat >= 100) this.stopCar(t)
  }
  private stepRoadblock(t: Actor) {
    const s = this.s, live = s.dispatch.live!, block = this.actor('block'), mate = this.actor('mate')
    if (mate) {
      mate.t -= DT
      if (mate.t <= 0) {
        this.remove('mate')
        const zone = this.actor('zone')
        if (zone && t.mode === 'flee') {
          this.add({ id: 'strip', kind: 'strip', look: 'strip', x: zone.x, z: zone.z, yaw: zone.yaw, t: 20, owner: 'sim' })
          this.sfx('strip'); this.toast('Spikmattan ligger framme!')
        }
      }
    }
    if (!block) return
    block.t -= DT
    if (t.mode === 'flee' && t.kind === 'car' && dist(t, block) < 5) {
      this.stopCar(t)
      live.heat = 0
      this.toast(`${rides[t.ride ?? 'car'].the} tvärstannade framför vägspärren! Gå fram och tryck på Fånga.`)
    }
    if (block.t <= 0) { this.remove('block'); this.remove('blockman') }
  }
  /** The fleeing road vehicle, if the current incident has one. */
  getaway(): Actor | null {
    const t = this.actor('thief')
    return this.s.dispatch.live?.phase === 'chase' && t?.kind === 'car' && t.mode === 'flee' ? t : null
  }
  /** A colleague runs out and lays the mat ahead, so the child can keep driving. */
  callMat() {
    const s = this.s, live = s.dispatch.live, t = this.getaway(), zone = this.actor('zone')
    if (!live || !t || !zone) { this.toast('Ingen bil att stoppa just nu.'); return false }
    if (s.time < live.matAt) { this.toast(`Kollegan hämtar en ny matta. Vänta ${Math.ceil(live.matAt - s.time)} sekunder.`); return false }
    if (this.actor('strip') || this.actor('mate')) return false
    if (dist(zone, t) < 18) { this.remove('zone'); const z = this.aheadOf(t, 45); this.add({ id: 'zone', kind: 'ring', look: 'zone', x: z.x, z: z.z, yaw: z.yaw, owner: 'dispatch' }) }
    const at = this.actor('zone')!, side = 7.5
    live.matAt = s.time + 20
    this.add({ id: 'mate', kind: 'person', look: 'colleague', x: at.x + Math.cos(at.yaw) * side, z: at.z - Math.sin(at.yaw) * side, yaw: at.yaw - Math.PI / 2, mode: 'run', t: 1.5, owner: 'dispatch' })
    this.sfx('radio'); this.toast('Kollegan: ”Jag lägger spikmattan längre fram!”')
    return true
  }
  /** A second police car across the road ahead. The driver has to reach it to be stopped. */
  callRoadblock() {
    const s = this.s, t = this.getaway()
    if (!t) return false
    if (s.time < s.radioAt) { this.toast(`Radion är upptagen i ${Math.ceil(s.radioAt - s.time)} sekunder.`); return false }
    s.radioAt = s.time + 20
    const at = this.aheadOf(t, 40)
    this.add({ id: 'block', kind: 'car', look: 'getaway:police', x: at.x, z: at.z, yaw: at.yaw + Math.PI / 2, mode: 'stopped', t: 25, owner: 'dispatch' })
    this.add({ id: 'blockman', kind: 'person', look: 'colleague', x: at.x + Math.sin(at.yaw) * 2.6, z: at.z + Math.cos(at.yaw) * 2.6, yaw: at.yaw + Math.PI, mode: 'wave', owner: 'dispatch' })
    this.sfx('radio'); this.toast('Kollegan: ”Vägspärr längre fram. Kör efter!”')
    return true
  }
  stopCar(car: Actor) {
    car.mode = 'stopped'; car.speed = 0; car.path = []
    if (car.owner === 'dispatch') this.remove('zone')
    const out = this.freeSpot(car, 0.6)
    this.add({ id: car.id + 'out', kind: 'person', look: car.look.replace('getaway:', 'thief:'), x: out.x, z: out.z, mode: 'surrender', owner: car.owner, elite: car.elite })
    if (car.owner === 'dispatch' && this.s.dispatch.live) this.s.dispatch.live.stopped = true
    this.sfx('stop')
    this.remove('mate'); this.remove('blockman'); this.remove('block')
    this.toast(`${rides[car.ride ?? 'car'].the} stannade! Gå fram till tjuven och tryck på Fånga.`)
    this.save()
  }
  /** The person who can be arrested right now, if any. */
  suspectActor(): Actor | null {
    return this.actor('thiefout') ?? (this.actor('thief')?.kind === 'person' ? this.actor('thief')! : null)
  }
  resolve(outcome: Outcome, why: 'caught'|'declined'|'unanswered'|'timeout'|'abandoned') {
    const s = this.s, d = s.dispatch, live = d.live
    if (!live || d.settled.includes(live.id)) return false
    d.settled = [...d.settled.slice(-30), live.id]
    s.city = settle(s.city, outcome)
    d.live = null
    const thief = this.actor('thiefout') ?? this.actor('thief')
    const elite = !!thief?.elite
    const [lo, hi] = balance.dispatch.intervalSeconds
    d.next = lo + next(s) * (hi - lo)
    this.autoArrest = null
    this.clear('dispatch')
    if (outcome === 'caught') {
      s.stats.captures++
      this.sfx('cheer')
      if (elite) s.city = { ...s.city, points: s.city.points + balance.dispatch.caught.points }
      if (thief) this.party(thief)
      this.events.push({ t: 'open', screen: 'caught', arg: live.call + (elite ? ':boss' : '') })
    } else {
      this.sfx('sad')
      this.toast(`${why === 'declined' ? 'Okej, ni tar det en annan gång.' : why === 'unanswered' ? 'Larmet tystnade.' : 'Tjuven kom undan.'} −8 resurser · −5 trygghet`)
    }
    this.checkMedals()
    this.save()
    return true
  }

  // ---------- tools ----------
  /** Arrest: validated at contact, on foot, within 2.4 m and with line of sight. */
  canArrest(t: Actor) { return t.mode !== 'dash' && this.onFoot && dist(t, this.s.pos) <= 2.4 && !sightBlocked(this.s.pos, t) }
  arrest(): boolean {
    const t = this.suspectActor()
    if (!t) { this.toast('Tjuven kör fortfarande. Stoppa fordonet först.'); return false }
    if (this.canArrest(t)) return this.captured(t)
    const s = this.s
    if (s.seated && !this.airborne && s.vehicle !== 'heli' && dist(t, s.pos) < 9 && Math.abs(s.speed) < 3 && (t.mode !== 'flee')) {
      this.exit()
      this.autoArrest = { id: t.id, until: s.time + 4 }
      return true
    }
    this.toast('Kom närmare tjuven!')
    return false
  }
  private captured(t: Actor) {
    if (t.elite && !t.dodged && this.wriggle(t)) return true
    t.mode = 'caught'
    this.sfx('cuffs')
    if (t.owner === 'dispatch') return this.resolve('caught', 'caught')
    const c = stageCtx(this)
    this.party(t)
    handlers[c.o.kind].arrested?.(this, c)
    return true
  }
  /** A hard thief slips free once and dashes a short way before giving up. */
  private wriggle(t: Actor) {
    for (let i = 0; i < 12; i++) {
      const a = next(this.s) * Math.PI * 2
      const to = snap({ x: clamp(t.x + Math.sin(a) * 17, -175, 175), z: clamp(t.z + Math.cos(a) * 17, -175, 175) }, 'foot')
      const path = findPath(t, to, 'foot')
      if (!path.length || pathLength(t, path) > 30 || dist(to, this.s.pos) < 9) continue
      t.dodged = true; t.mode = 'dash'; t.path = path
      this.autoArrest = null
      const live = this.s.dispatch.live
      if (t.owner === 'dispatch' && live) live.left = Math.max(live.left, 30)
      this.sfx('boing'); this.toast('Oj! Stortjuven slingrade sig loss! Spring efter!')
      this.save()
      return true
    }
    return false
  }
  private stepDash() {
    for (const t of this.s.actors) if (t.mode === 'dash' && this.follow(t, 6)) { t.mode = 'surrender'; t.speed = 0 }
  }
  /** Cosmetic only: the catch celebration, which outlives the incident. */
  private party(t: Actor) {
    this.add({ id: 'party', kind: 'party', look: t.look.replace('getaway:', 'thief:'), x: t.x, z: t.z, yaw: t.yaw, t: 3.2, owner: 'sim', elite: t.elite })
    this.sfx('party')
  }
  private stepAutoArrest() {
    const s = this.s, a = this.autoArrest!, t = this.actor(a.id)
    if (!t || s.time > a.until || s.seated) { this.autoArrest = null; return }
    if (this.canArrest(t)) { this.autoArrest = null; this.captured(t); return }
    this.movePlayer({ mx: t.x - s.pos.x, mz: t.z - s.pos.z })
  }
  useTool(tool: 'cuffs'|'spike'|'spray'|'radio'|'prank') {
    const s = this.s
    if (tool === 'radio') return this.radio()
    if (tool === 'cuffs') { if (this.suspectActor() || this.actor('thief')) return this.arrest(); this.toast('Ingen tjuv i närheten.'); return false }
    if (tool === 'spike' && s.seated && this.getaway()) return this.callMat()
    if (tool === 'prank') return this.prank()
    if (s.seated && !(tool === 'spray' && !this.airborne)) { this.toast('Gå ur fordonet först.'); return false }
    if (tool === 'spike') {
      const zone = this.spikeZone()
      if (!zone || dist(s.pos, zone) > 10) { this.toast('Lägg mattan i en grön zon framför den som flyr.'); return false }
      this.add({ id: 'strip', kind: 'strip', look: 'strip', x: zone.x, z: zone.z, yaw: zone.yaw, t: 15, owner: 'sim' })
      this.sfx('strip'); this.toast('Mattan ligger. Backa till trottoaren!')
      return true
    }
    if (this.sprayRider()) return true
    if (s.time < s.sprayAt) { this.toast(`Vänta ${Math.ceil(s.sprayAt - s.time)} sekunder.`); return false }
    s.sprayAt = s.time + 7
    this.sfx('spray')
    this.add({ id: 'puff', kind: 'puff', look: 'spray', x: s.pos.x + Math.sin(s.pos.yaw), z: s.pos.z + Math.cos(s.pos.yaw), y: 1.2, t: 0.8, owner: 'sim' })
    const t = this.suspectActor(), runner = this.runaway()
    if (this.onFoot && t && dist(t, s.pos) <= 2.5 && !sightBlocked(s.pos, t)) {
      t.mode = 'paused'; t.t = 3; t.speed = 0; t.slowUntil = s.time + 9; this.sfx('sneeze'); this.toast('Atjo! Tjuven ser stjärnor. Fånga nu!')
    } else if (runner && dist(runner, s.pos) <= this.sprayReach()) {
      runner.slowUntil = s.time + 6
      this.add({ id: 'puff', kind: 'puff', look: 'spray', x: runner.x, z: runner.z, y: 1.4, t: 0.8, owner: 'sim' })
      this.sfx('sneeze'); this.toast('Atjo! Tjuven saktar in!')
    } else this.toast('Puff! Ingen var tillräckligt nära.')
    return true
  }
  /** The thief who is getting away right now, on foot or on wheels, in a call or a mission. */
  runaway(): Actor | null {
    const t = this.actor('thief'), live = this.s.dispatch.live
    if (!t || live?.phase === 'offer') return null
    return t.mode === 'flee' || t.mode === 'paused' ? t : null
  }
  sprayReach() { return this.s.seated ? 12 : 8 }
  /** The durian fart: a smelly green cloud that drifts to the thief. Wider and longer than the spray. */
  prank() {
    const s = this.s
    if (this.airborne) { this.toast('Landa först.'); return false }
    if (s.time < s.prankAt) { this.toast(`Magen laddar om. Vänta ${Math.ceil(s.prankAt - s.time)} sekunder.`); return false }
    s.prankAt = s.time + 12
    this.sfx('fart')
    const runner = this.runaway(), hit = !!runner && dist(runner, s.pos) <= 18
    const at = hit ? runner! : { x: s.pos.x - Math.sin(s.pos.yaw) * 2, z: s.pos.z - Math.cos(s.pos.yaw) * 2 }
    this.add({ id: 'fart', kind: 'puff', look: 'fart', x: at.x, z: at.z, y: 1, t: 2.2, owner: 'sim' })
    if (hit) runner!.slowUntil = s.time + 9
    this.toast(hit ? 'PRRRUTT! Durianmoln! Tjuven tappar farten.' : 'PRRRUTT! Men tjuven är inte här.')
    return true
  }
  /** A rider on two wheels sits in the open: a puff makes them sneeze and pull over. */
  riderInReach(): Actor | null {
    const t = this.getaway()
    return t && rides[t.ride ?? 'car'].rider && !this.airborne && dist(t, this.s.pos) <= 3.5 ? t : null
  }
  private sprayRider() {
    const s = this.s, t = this.riderInReach()
    if (!t || s.time < s.sprayAt) return false
    s.sprayAt = s.time + 7
    this.add({ id: 'puff', kind: 'puff', look: 'spray', x: t.x, z: t.z, y: 1.4, t: 0.8, owner: 'sim' })
    this.sfx('spray'); this.sfx('sneeze')
    this.stopCar(t)
    this.toast('Atjo! Föraren måste stanna. Fånga nu!')
    return true
  }
  /** Green road zone for the strip: the scripted one, or the road just ahead of a fleeing car. */
  spikeZone(): (Vec & { yaw: number }) | null {
    const fixed = this.actor('zone')
    if (fixed) return fixed
    if (this.s.dispatch.live) return null
    const car = this.actor('thief')
    if (car?.kind !== 'car' || car.mode !== 'flee') return null
    return this.aheadOf(car, 24)
  }
  private aheadOf(car: Actor, metres: number): Vec & { yaw: number } {
    let prev: Vec = car, left = metres
    for (const p of car.path) {
      const d = dist(prev, p)
      if (d >= left) return { x: prev.x + (p.x - prev.x) * left / d, z: prev.z + (p.z - prev.z) * left / d, yaw: Math.atan2(p.x - prev.x, p.z - prev.z) }
      left -= d; prev = p
    }
    return { x: prev.x, z: prev.z, yaw: car.yaw }
  }
  radio() {
    const s = this.s
    if (this.getaway()) return this.callRoadblock()
    if (s.time < s.radioAt) { this.toast(`Radion är upptagen i ${Math.ceil(s.radioAt - s.time)} sekunder.`); return false }
    const c = s.active ? stageCtx(this) : null
    const caseTarget = c?.o.kind === 'radio' ? anchors[c.o.place] : null
    const thief = this.actor('thief')
    const goal = caseTarget ?? (thief && (s.dispatch.live?.phase === 'chase' || s.active) ? thief : null)
    if (!goal) { this.toast('Kollegan väntar. Det behövs ingen hjälp just nu.'); return false }
    if (caseTarget && dist(s.pos, caseTarget) > 45) { this.toast('Kom lite närmare platsen innan du ropar.'); return false }
    s.radioAt = s.time + 20
    let from = snap({ x: goal.x + 24, z: goal.z + 8 }, 'foot')
    let path = findPath(from, goal, 'foot')
    if (!path.length || pathLength(from, path) > 70) { from = this.freeSpot({ x: goal.x + 8, z: goal.z + 6 }, 0.6); path = findPath(from, goal, 'foot') }
    this.add({ id: 'colleague', kind: 'person', look: 'colleague', x: from.x, z: from.z, path, mode: 'run', owner: 'sim', t: 12 })
    this.sfx('radio'); this.toast('Kollegan: ”Jag är på väg!”')
    return true
  }
  private stepColleague() {
    const s = this.s, a = this.actor('colleague')
    if (!a) return
    if (a.mode === 'run') {
      const t = this.actor('thief')
      const moving = t && t.mode === 'flee'
      if (moving && s.time % 1 < DT) a.path = findPath(a, t, 'foot')
      const arrived = this.follow(a, 8) || (!!moving && dist(a, t) < 4) || (a.t < 2 && !moving)
      a.t -= DT
      if (!arrived) { if (a.t <= 0) this.remove('colleague'); return }
      a.mode = 'arrived'; a.t = 7; a.speed = 0
      this.sfx('radio')
      if (s.active) { const c = stageCtx(this); if (c.o.kind === 'radio') { handlers.radio.assisted!(this, c); return } }
      if (moving) {
        if (t.kind === 'car' && t.owner === 'dispatch') this.stopCar(t)
        else { t.mode = 'paused'; t.t = 6; t.speed = 0 }
        this.toast('Kollegan stoppade tjuven. Skynda dit!')
      }
    } else { a.t -= DT; if (a.t <= 0) this.remove('colleague') }
  }

  // ---------- durian ----------
  throwFruit(from: Vec, at: Vec) {
    const id = 'fruit' + Math.round(this.s.time * 60)
    this.add({ id, kind: 'fruit', look: 'fruit', x: from.x, z: from.z, y: 2, path: [{ x: from.x, z: from.z }, { x: at.x, z: at.z }], t: 1.5, owner: 'sim' })
    this.add({ id: id + 'mark', kind: 'landing', look: 'landing', x: at.x, z: at.z, t: 1.5, owner: 'sim' })
    this.sfx('whoosh')
  }
  private stepProjectiles() {
    const s = this.s
    for (const f of s.actors.filter(a => a.kind === 'fruit')) {
      f.t -= DT
      const k = clamp(1 - f.t / 1.5, 0, 1), [a, b] = f.path
      f.x = a.x + (b.x - a.x) * k; f.z = a.z + (b.z - a.z) * k
      f.y = 2 * (1 - k) + Math.sin(k * Math.PI) * 5
      f.yaw += DT * 9
      if (f.t > 0) continue
      this.remove(f.id); this.remove(f.id + 'mark')
      this.add({ id: f.id + 'splat', kind: 'splat', look: 'splat', x: b.x, z: b.z, t: 1.6, owner: 'sim' })
      this.sfx('splat')
      if (dist(b, s.pos) < 1.7 && !sightBlocked(a, b)) this.fruitHit()
    }
  }
  fruitHit() {
    const s = this.s, before = s.stinkMs
    s.stinkMs = hitByDurian(s.time * 1000, s.seated, s.stinkMs)
    if (s.stinkMs !== before) { this.sfx('stink'); this.toast('Splatt! Du luktar durian. Gå lite långsammare en stund.') }
  }

  // ---------- cases ----------
  caseState(id: CaseId): CaseState {
    return (this.s.cases[id] ??= { stage: 0, done: false, scratch: [], items: [], time: 0, assisted: false, fails: 0, clears: 0, bestTime: null, bestScore: 0, at: null, car: null })
  }
  startCase(id: CaseId, abandon = false): boolean {
    const s = this.s
    if (!isOpen(id, this.isDone)) return false
    if (s.dispatch.live) {
      if (!abandon) return false
      this.resolve('escaped', s.dispatch.live.phase === 'offer' ? 'declined' : 'abandoned')
    }
    if (s.active === id) { if (s.scene !== 'city') this.patrol(); return true }
    this.clear('case')
    const cs = this.caseState(id)
    // Finished cases restart only through an explicit replay.
    if (cs.stage >= caseById(id).objectives.length) { cs.stage = 0; cs.scratch = []; cs.items = []; cs.time = 0; cs.assisted = false; cs.fails = 0; cs.at = null; cs.car = null }
    s.active = id
    if (s.scene !== 'city') this.patrol()
    this.checkpoint()
    this.restoreStage()
    this.save()
    return true
  }
  pauseCase() {
    const s = this.s
    if (!s.active) return
    this.clear('case'); this.remove('colleague'); this.remove('strip'); s.puzzle = null; s.active = null
    s.dispatch.next = Math.max(s.dispatch.next, 15)
    this.toast('Uppdraget är pausat. Du hittar det på tavlan.')
    this.save()
  }
  /** Spawn everything the current stage needs. Safe to call repeatedly. */
  restoreStage() {
    const s = this.s
    if (!s.active) return
    this.clear('case'); this.remove('colleague'); s.puzzle = null
    const c = stageCtx(this)
    s.stageKind = c.o.kind
    handlers[c.o.kind].enter(this, c)
  }
  private checkpoint() { const s = this.s; s.checkpoint = { x: s.pos.x, z: s.pos.z, seated: s.seated, vehicle: s.vehicle } }
  completeStage() {
    const s = this.s
    if (!s.active) return
    const c = stageCtx(this)
    const car = this.s.actors.find(a => a.owner === 'case' && a.kind === 'car')
    const who = this.actor('thiefout') ?? this.s.actors.find(a => a.owner === 'case' && a.id === 'thief' && a.kind === 'person')
    const scanned = this.actor('lastscan')
    if (car) c.cs.car = { x: car.x, z: car.z }
    else if (scanned) c.cs.car = { x: scanned.x, z: scanned.z }
    if (who || car) c.cs.at = { x: (who ?? car)!.x, z: (who ?? car)!.z }
    c.cs.stage++; c.cs.scratch = []
    s.puzzle = null
    this.sfx('stage')
    if (c.cs.stage >= c.m.objectives.length) return this.finishCase()
    this.checkpoint()
    this.restoreStage()
    this.toast(c.m.objectives[c.cs.stage].instruction)
    this.save()
  }
  private finishCase() {
    const s = this.s, id = s.active!, m = caseById(id), cs = this.caseState(id)
    const first = !cs.done
    cs.done = true; cs.clears++
    cs.bestTime = cs.bestTime === null ? cs.time : Math.min(cs.bestTime, cs.time)
    if (!cs.assisted) cs.bestScore = Math.max(cs.bestScore, m.points + Math.max(0, Math.round(300 - cs.time)))
    if (first) s.city = { ...s.city, points: s.city.points + m.points }
    s.active = null; s.stageKind = null
    this.clear('case'); this.remove('colleague'); this.remove('strip')
    s.dispatch.next = Math.max(s.dispatch.next, 20)
    this.sfx('fanfare')
    this.events.push({ t: 'open', screen: 'ending', arg: id + (first ? ':first' : ':replay') })
    this.checkMedals()
    this.save()
  }
  private stepCase() {
    const c = stageCtx(this)
    c.cs.time += DT
    handlers[c.o.kind].tick?.(this, c)
  }
  answer(choice: number) {
    const p = this.s.puzzle
    if (!p || !this.s.active) return
    const c = stageCtx(this)
    if (p.type === 'circuit') p.input[choice] = (p.input[choice] + 1) % 4
    else p.input.push(choice)
    const ok = p.type === 'circuit' ? p.input.every((v, i) => v === p.answer[i]) : p.input.length === p.answer.length && p.input.every((v, i) => v === p.answer[i])
    const wrong = p.type !== 'circuit' && p.input.some((v, i) => v !== p.answer[i])
    if (ok) { p.solved = true; this.sfx('cheer'); if (p.fails >= 3) c.cs.assisted = true; this.completeStage(); return }
    if (wrong) {
      p.input = []; p.fails++; c.cs.fails++
      if (p.fails >= 2) c.cs.assisted = true
      this.sfx('retry')
      this.toast(p.fails >= 3 ? 'Titta på den lysande rutan. Tryck på den!' : p.fails === 2 ? 'Här kommer en bildledtråd.' : 'Nästan! Prova igen.')
    } else this.sfx('tick')
    this.save()
  }
  /** Circuit puzzles have no wrong answer, so an explicit hint provides help. */
  hint() {
    const p = this.s.puzzle
    if (!p) return
    p.fails++
    if (p.fails >= 2 && this.s.active) this.caseState(this.s.active).assisted = true
  }
  closePuzzle() { this.s.puzzle = null }

  // ---------- context actions ----------
  actions(): Action[] {
    const s = this.s, out: Action[] = []
    if (s.scene === 'station') {
      const k = this.nearStation()
      if (k) out.push({ id: 'use', label: station[k].label, icon: station[k].icon, primary: true })
      return out
    }
    if (s.scene !== 'city') return out
    const near = this.nearVehicle()
    if (s.seated) {
      const heli = s.vehicle === 'heli'
      out.push({ id: 'exit', label: heli ? (s.landing ? 'Avbryt' : 'Landa') : 'Gå ur', icon: heli ? 'heli' : 'walk' })
      out.push({ id: 'siren', label: 'Siren', icon: 'siren' })
      out.push({ id: 'brake', label: 'Broms', icon: 'brake' })
      if (this.getaway()) {
        out.push({ id: 'mat', label: 'Spikmatta', icon: 'spike' })
        out.push({ id: 'block', label: 'Vägspärr', icon: 'shield' })
      } else out.push({ id: 'horn', label: 'Tuta', icon: 'volume' })
      if (this.runaway() && !this.airborne) out.push({ id: 'prank', label: 'Prutt', icon: 'fart' })
      if (s.hp[s.vehicle] <= 0) out.push({ id: 'tow', label: 'Bärgning', icon: 'wrench' })
    } else {
      if (near) out.push({ id: 'enter', label: near === 'heli' ? 'Flyg' : 'Kör', icon: near })
      else out.push({ id: 'fetch', label: 'Hämta fordon', icon: s.vehicle })
      out.push({ id: 'tools', label: 'Verktyg', icon: 'shield' })
      if (this.runaway()) out.push({ id: 'prank', label: 'Prutt', icon: 'fart' })
    }
    const use = this.useLabel()
    out.push({ id: 'use', label: use.label, icon: use.icon, primary: true })
    return out
  }
  private useLabel(): { label: string; icon: string } {
    const s = this.s, live = s.dispatch.live
    if (live?.phase === 'offer') return { label: 'Larm!', icon: 'radio' }
    if (live) {
      if (s.seated && this.riderInReach()) return { label: 'Spraya', icon: 'spray' }
      const t = this.suspectActor()
      if (t && dist(t, s.pos) < (s.seated ? 9 : 4)) return { label: 'Fånga', icon: 'cuffs' }
      if (this.onFoot && this.actor('thief')?.kind === 'car' && !live.stopped) { const z = this.spikeZone(); if (z && dist(z, s.pos) < 10) return { label: 'Spikmatta', icon: 'spike' } }
    }
    if (s.active) {
      const c = stageCtx(this), l = handlers[c.o.kind].label?.(this, c)
      if (l) return l
    }
    const runner = this.runaway()
    if (runner && !this.airborne && dist(runner, s.pos) <= this.sprayReach()) return { label: 'Spraya', icon: 'spray' }
    if (this.atStore()) return { label: this.has('factoryKey') ? 'Öppna lagret' : 'Låst dörr', icon: this.has('factoryKey') ? 'key' : 'lock' }
    const h = this.helpNear()
    if (h) return { label: h.step ? HELP[h.i].give : HELP[h.i].pick, icon: 'heart' }
    return { label: 'Karta', icon: 'map' }
  }
  act(id: string) {
    const s = this.s
    if (s.scene === 'station') {
      if (id !== 'use') return
      const k = this.nearStation()
      if (!k) return
      if (k === 'dog' || k === 'dogcorner') { s.stats.pets++; this.sfx('bark'); this.toast('Vov! Hunden viftar glatt på svansen.'); this.events.push({ t: 'open', screen: 'pet' }); this.checkMedals(); this.save() }
      else if (k === 'door') this.walkOut()
      else if (k === 'garage') this.events.push({ t: 'open', screen: 'garage' })
      else this.events.push({ t: 'open', screen: station[k].screen })
      return
    }
    if (s.recover > 0) return
    if (id === 'exit') this.exit()
    else if (id === 'enter') { const v = this.nearVehicle(); if (v) this.board(v) }
    else if (id === 'fetch') { this.supplyNear(s.vehicle) }
    else if (id === 'siren') { s.siren = !s.siren }
    else if (id === 'horn') this.sfx('horn' + s.builds[s.vehicle].horn)
    else if (id === 'tow') this.tow()
    else if (id === 'mat') this.callMat()
    else if (id === 'block') this.callRoadblock()
    else if (id === 'prank') this.prank()
    else if (id === 'tools') this.events.push({ t: 'open', screen: 'tools' })
    else if (id === 'use') this.interact()
  }
  private supplyNear(v: Vehicle) {
    const s = this.s
    const spot = this.freeSpot(s.pos, v === 'heli' ? 3.2 : 1.8)
    s.parked[v] = { ...spot, yaw: s.pos.yaw }
    if (s.hp[v] <= 0) s.hp[v] = this.stats(v).maxHp
    this.sfx('horn0')
    this.toast(`${vehicleNames[v]} kommer till dig.`)
  }
  private tow() {
    const s = this.s, v = s.vehicle
    s.hp[v] = this.stats(v).maxHp
    s.speed = 0; s.alt = 0; s.landing = false
    const spot = v === 'heli' ? pads.station! : this.freeSpot(s.seated ? this.curb(s.pos) : s.pos, 1.8)
    s.parked[v] = { ...spot, yaw: s.pos.yaw }
    if (s.seated) { s.seated = false; const p = this.freeSpot(s.pos, 0.5); s.pos = { ...p, yaw: s.pos.yaw } }
    this.sfx('repair'); this.toast('Bärgaren lagade fordonet. Det står och väntar.'); this.save()
  }
  private interact() {
    const s = this.s, live = s.dispatch.live, label = this.useLabel().label
    if (live?.phase === 'offer') return this.events.push({ t: 'open', screen: 'offer' })
    if (label === 'Fånga' && live) return this.arrest()
    if (label === 'Spikmatta' && live) return this.useTool('spike')
    if (label === 'Spraya') return this.useTool('spray')
    if (s.active) {
      const c = stageCtx(this)
      if (handlers[c.o.kind].interact?.(this, c)) return
    }
    const h = this.helpNear()
    if (h) return this.doHelp(h)
    if (this.atStore()) {
      if (!this.has('factoryKey')) return this.toast('Dörren är låst. Fabriksnyckeln finns bakom Hemliga gången.')
      s.storeOpen = true; this.sfx('fanfare'); this.save()
      return this.toast('Lagret är öppet! Du har hittat fruktkronan.')
    }
    this.events.push({ t: 'open', screen: 'map' })
  }

  // ---------- guidance ----------
  goal(): (Vec & { label: string }) | null {
    const s = this.s, live = s.dispatch.live
    if (s.scene !== 'city') return null
    if (live) {
      const t = (live.phase === 'chase' ? this.suspectActor() : null) ?? this.actor('thief')
      return t ? { x: t.x, z: t.z, label: this.thiefName(this.call(live.call).suspect) } : null
    }
    if (s.active) {
      const c = stageCtx(this), p = handlers[c.o.kind].target(this, c)
      return p ? { x: p.x, z: p.z, label: p.label ?? placeNames[c.o.place] } : null
    }
    if (s.help.task >= 0) return { ...HELP[s.help.task].b, label: HELP[s.help.task].name }
    return null
  }
  /** Road-aware direction: the next waypoint towards the goal. */
  guide(): Guide | null {
    const g = this.goal()
    if (!g) return null
    const s = this.s, d = dist(s.pos, g)
    if (this.airborne || d < 5) return { ...g, dist: d, wx: g.x, wz: g.z }
    const mode = s.seated ? 'drive' : 'foot'
    const key = `${mode}:${Math.round(g.x / 3)}:${Math.round(g.z / 3)}`
    const c = this.guideCache
    if (c.key !== key || s.time - c.at > 1.5 || !c.path.length) this.guideCache = { key, path: findPath(s.pos, g, mode), at: s.time }
    const path = this.guideCache.path
    while (path.length > 1 && dist(s.pos, path[0]) < (s.seated ? 5 : 1.6)) path.shift()
    const w = path[0] ?? g
    return { ...g, dist: d, wx: w.x, wz: w.z }
  }

  /** The route last computed for the guide. The map reuses it instead of searching again. */
  route(): Vec[] { return this.airborne ? [] : this.guideCache.path }
  serialize() { return JSON.stringify(this.s) }
  roadNear(p: Vec) { return roadDistance(p.x, p.z) }
}
