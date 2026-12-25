/** Grid A* shared by player guidance, thieves, colleagues and connectivity tests. */
import { BOUND, SIZE, city, isWater, roadDistance, ROAD_HALF, WALK_HALF, type Vec } from './layout'

export const CELL = 2
export const N = SIZE / CELL
export type Mode = 'foot' | 'drive'
const center = (i: number) => -SIZE / 2 + i * CELL + CELL / 2
export const cellOf = (x: number) => Math.max(0, Math.min(N - 1, Math.floor((x + SIZE / 2) / CELL)))

function build(mode: Mode) {
  const cost = new Uint8Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = center(i), z = center(j)
    if (Math.abs(x) > BOUND || Math.abs(z) > BOUND || isWater(x, z)) continue
    const d = roadDistance(x, z)
    cost[j * N + i] = mode === 'foot' ? (d < ROAD_HALF ? 3 : 2) : d < ROAD_HALF - 1 ? 2 : d < WALK_HALF ? 5 : 8
  }
  const block = (x: number, z: number, w: number, d: number, m: number) => {
    for (let j = cellOf(z - d / 2 - m); j <= cellOf(z + d / 2 + m); j++) for (let i = cellOf(x - w / 2 - m); i <= cellOf(x + w / 2 + m); i++)
      if (Math.abs(center(i) - x) < w / 2 + m && Math.abs(center(j) - z) < d / 2 + m) cost[j * N + i] = 0
  }
  const m = mode === 'foot' ? 0.6 : 1.6
  for (const s of city.solids) block(s.x, s.z, s.w, s.d, m)
  for (const t of city.trees) block(t.x, t.z, 0.9, 0.9, m)
  return cost
}
const grids: Partial<Record<Mode, Uint8Array>> = {}
export const grid = (mode: Mode) => (grids[mode] ??= build(mode))
export const open = (p: Vec, mode: Mode) => grid(mode)[cellOf(p.z) * N + cellOf(p.x)] > 0

/** Closest walkable cell centre, searched in rings. */
export function snap(p: Vec, mode: Mode): Vec {
  const g = grid(mode), ci = cellOf(p.x), cj = cellOf(p.z)
  for (let r = 0; r < 30; r++) {
    let best: Vec | null = null, bd = 1e9
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= N || j >= N || !g[j * N + i]) continue
      const d = Math.hypot(center(i) - p.x, center(j) - p.z)
      if (d < bd) { bd = d; best = { x: center(i), z: center(j) } }
    }
    if (best) return best
  }
  return { x: p.x, z: p.z }
}
export function clearLine(a: Vec, b: Vec, mode: Mode, maxCost = 255): boolean {
  const g = grid(mode), n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2))
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0, c = g[cellOf(a.z + (b.z - a.z) * t) * N + cellOf(a.x + (b.x - a.x) * t)]
    if (!c || c > maxCost) return false
  }
  return true
}
const gScore = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Int32Array(N * N)
let stamp = 0
/** Returns smoothed waypoints ending at the goal (or its nearest open cell). Empty when unreachable. */
export function findPath(a: Vec, b: Vec, mode: Mode): Vec[] {
  const g = grid(mode), s = snap(a, mode), e = snap(b, mode)
  const start = cellOf(s.z) * N + cellOf(s.x), goal = cellOf(e.z) * N + cellOf(e.x)
  const gi = goal % N, gj = (goal / N) | 0
  const h = (k: number) => { const dx = Math.abs((k % N) - gi), dz = Math.abs(((k / N) | 0) - gj); return 2 * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * 1.05 }
  const heap: number[] = [], key: number[] = []
  const push = (k: number, f: number) => {
    let i = heap.length
    heap.push(k); key.push(f)
    while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p }
    heap[i] = k; key[i] = f
  }
  const pop = () => {
    const top = heap[0], k = heap.pop()!, f = key.pop()!
    let i = 0
    while (heap.length) {
      let c = i * 2 + 1
      if (c >= heap.length) break
      if (c + 1 < heap.length && key[c + 1] < key[c]) c++
      if (key[c] >= f) break
      heap[i] = heap[c]; key[i] = key[c]; i = c
    }
    if (heap.length) { heap[i] = k; key[i] = f }
    return top
  }
  stamp++
  seen[start] = stamp; gScore[start] = 0; from[start] = -1
  push(start, h(start))
  while (heap.length) {
    const k = pop()
    if (k === goal) {
      const raw: Vec[] = []
      for (let c = k; c !== -1; c = from[c]) raw.push({ x: center(c % N), z: center((c / N) | 0) })
      raw.reverse()
      // Greedy smoothing that never shortcuts across more expensive ground.
      const out: Vec[] = []
      let i = 0
      while (i < raw.length - 1) {
        let j = Math.min(raw.length - 1, i + 14)
        while (j > i + 1) {
          let dear = 0
          for (let q = i; q <= j; q++) dear = Math.max(dear, g[cellOf(raw[q].z) * N + cellOf(raw[q].x)])
          if (clearLine(raw[i], raw[j], mode, dear)) break
          j--
        }
        out.push(raw[j]); i = j
      }
      return out.length ? out : [e]
    }
    const x = k % N, z = (k / N) | 0
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue
      const i = x + dx, j = z + dz
      if (i < 0 || j < 0 || i >= N || j >= N) continue
      const n = j * N + i
      if (!g[n] || (dx && dz && (!g[z * N + i] || !g[j * N + x]))) continue
      const nd = gScore[k] + g[n] * (dx && dz ? 1.414 : 1)
      if (seen[n] !== stamp || nd < gScore[n]) { seen[n] = stamp; gScore[n] = nd; from[n] = k; push(n, nd + h(n)) }
    }
  }
  return []
}
export const pathLength = (a: Vec, path: Vec[]) => path.reduce((sum, p, i) => sum + Math.hypot(p.x - (i ? path[i - 1] : a).x, p.z - (i ? path[i - 1] : a).z), 0)
