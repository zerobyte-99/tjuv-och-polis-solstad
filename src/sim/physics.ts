/** Rapier statics built from the layout, plus one swept character collider for the officer and their vehicle. */
import RAPIER from '@dimforge/rapier3d-compat'
import { SIZE, BOUND, city, isWater, water, type Vec } from '../world/layout'

let ready: Promise<void> | null = null
export const initPhysics = () => (ready ??= RAPIER.init())

export class Physics {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  private controller = this.world.createCharacterController(0.02)
  private player = this.world.createCollider(RAPIER.ColliderDesc.ball(0.4))
  private radius = 0.4

  constructor() {
    const box = (x: number, z: number, w: number, d: number) =>
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, 10, d / 2).setTranslation(x, 1, z))
    for (const s of city.solids) box(s.x, s.z, s.w, s.d)
    for (const t of city.trees) box(t.x, t.z, 0.6, 0.6)
    // Water is rasterised into row strips so that piers and bridges remain walkable.
    const minZ = Math.min(...water.map(r => r.z - r.d / 2)), maxZ = Math.max(...water.map(r => r.z + r.d / 2))
    for (let z = Math.max(-SIZE / 2, minZ) + 1; z < Math.min(SIZE / 2, maxZ); z += 2) {
      let start: number | null = null
      for (let x = -SIZE / 2 + 1; x <= SIZE / 2 + 1; x += 2) {
        const wet = x <= SIZE / 2 && isWater(x, z)
        if (wet && start === null) start = x - 1
        if (!wet && start !== null) { box((start + x - 1) / 2, z, x - 1 - start, 2); start = null }
      }
    }
    const e = BOUND + 2
    box(0, -e, 2 * e + 4, 2); box(0, e, 2 * e + 4, 2); box(-e, 0, 2, 2 * e); box(e, 0, 2, 2 * e)
    this.world.step()
  }

  move(from: Vec, dx: number, dz: number, radius: number): Vec {
    if (radius !== this.radius) { this.radius = radius; this.player.setShape(new RAPIER.Ball(radius)) }
    this.player.setTranslation({ x: from.x, y: 1, z: from.z })
    this.controller.computeColliderMovement(this.player, { x: dx, y: 0, z: dz })
    const m = this.controller.computedMovement()
    this.player.setTranslation({ x: from.x + m.x, y: 1, z: from.z + m.z })
    return { x: from.x + m.x, z: from.z + m.z }
  }

  /** True when a circle at p overlaps nothing solid. */
  free(p: Vec, radius: number): boolean {
    return Math.abs(p.x) < BOUND - radius && Math.abs(p.z) < BOUND - radius &&
      !city.solids.some(s => Math.abs(s.x - p.x) < s.w / 2 + radius && Math.abs(s.z - p.z) < s.d / 2 + radius) &&
      !city.trees.some(t => Math.hypot(t.x - p.x, t.z - p.z) < 0.3 + radius) &&
      ![[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]].some(([a, b]) => isWater(p.x + a, p.z + b))
  }

  dispose() { this.world.removeCharacterController(this.controller); this.world.free() }
}

/** Line of sight against buildings, used for arrests and thrown fruit. */
export function sightBlocked(a: Vec, b: Vec): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5)
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n
    if (city.solids.some(s => s.h > 1.5 && Math.abs(s.x - x) < s.w / 2 && Math.abs(s.z - z) < s.d / 2)) return true
  }
  return false
}
