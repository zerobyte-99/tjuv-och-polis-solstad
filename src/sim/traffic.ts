/** Ambient cars and people. Deterministic, regenerated on load, never a source of rewards. */
import { ROADS, type Vec } from '../world/layout'

export interface Mover extends Vec { id: number; yaw: number; look: string; loop: Vec[]; leg: number; speed: number; top: number; off: number; phase: number }

function loopFor(i: number, inset: number): Vec[] {
  const a = i % 4, b = (i * 3 >> 2) % 4
  const x0 = ROADS[a] + inset, x1 = ROADS[a + 1] - inset, z0 = ROADS[b] + inset, z1 = ROADS[b + 1] - inset
  return [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]
}
function make(id: number, look: string, loop: Vec[], top: number): Mover {
  const leg = id % 4, a = loop[leg], b = loop[(leg + 1) % 4], t = ((id * 37) % 90) / 100 + 0.05
  return { id, look, loop, leg: (leg + 1) % 4, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: 0, speed: 0, top, off: 0, phase: id }
}
export const makeCars = () => Array.from({ length: 16 }, (_, i) => make(i, ['red', 'yellow', 'mint', 'bus', 'mail', 'taxi', 'van', 'red'][i % 8], loopFor(i * 5 + (i >> 2), 3), 5 + (i % 4) * 0.8))
export const makePeople = () => Array.from({ length: 44 }, (_, i) => make(i, ['walker', 'walker', 'walker', 'stroller', 'walker', 'cyclist', 'walker', 'walker'][i % 8], loopFor(i * 7 + (i >> 4), i % 2 ? 7.6 : -7.6).map(p => ({ x: p.x, z: p.z })), i % 8 === 5 ? 3.6 : 1.1 + (i % 3) * 0.2))

export interface Threat extends Vec { car: boolean }
export function stepCars(cars: Mover[], threats: Threat[], siren: Vec | null, dt: number) {
  for (const c of cars) {
    const goal = c.loop[c.leg]
    const dx = goal.x - c.x, dz = goal.z - c.z, d = Math.hypot(dx, dz)
    const fx = dx / (d || 1), fz = dz / (d || 1)
    let want = d < 7 ? c.top * 0.55 : c.top
    // Drivers brake for anyone clearly ahead. Someone who jumps out very close can still be bumped.
    for (const t of threats) {
      const ax = t.x - c.x, az = t.z - c.z, ahead = ax * fx + az * fz, side = Math.abs(ax * fz - az * fx)
      if (ahead > (t.car ? 2 : 4.2) && ahead < 11 && side < 2.6) want = 0
    }
    for (const o of cars) if (o !== c) {
      const ax = o.x - c.x, az = o.z - c.z, ahead = ax * fx + az * fz
      if (ahead > 0 && ahead < 7 && Math.abs(ax * fz - az * fx) < 1.6 && (ahead > 4 || o.id < c.id)) want = 0
    }
    const yielding = !!siren && Math.hypot(siren.x - c.x, siren.z - c.z) < 26
    if (yielding) want *= 0.35
    c.off += ((yielding ? 2.1 : 0) - c.off) * Math.min(1, dt * 3)
    c.speed += Math.max(-14 * dt, Math.min(4 * dt, want - c.speed))
    const step = c.speed * dt
    c.yaw = Math.atan2(fx, fz)
    if (d <= step + 0.1) { c.x = goal.x; c.z = goal.z; c.leg = (c.leg + 1) % c.loop.length }
    else { c.x += fx * step; c.z += fz * step }
  }
}
export function stepPeople(people: Mover[], threats: Threat[], dt: number) {
  for (const c of people) {
    const goal = c.loop[c.leg]
    const dx = goal.x - c.x, dz = goal.z - c.z, d = Math.hypot(dx, dz)
    const fx = dx / (d || 1), fz = dz / (d || 1)
    const scared = threats.some(t => t.car && Math.hypot(t.x - c.x, t.z - c.z) < 7)
    c.off += ((scared ? 3 : 0) - c.off) * Math.min(1, dt * 6)
    c.speed = scared ? c.top * 0.3 : c.top
    const step = c.speed * dt
    c.yaw = Math.atan2(fx, fz)
    c.phase += dt * 7
    if (d <= step + 0.1) { c.x = goal.x; c.z = goal.z; c.leg = (c.leg + 1) % c.loop.length }
    else { c.x += fx * step; c.z += fz * step }
  }
}
/** Visual position including the sideways yield offset. */
export const shifted = (m: Mover): Vec => ({ x: m.x - Math.cos(m.yaw) * m.off, z: m.z + Math.sin(m.yaw) * m.off })
