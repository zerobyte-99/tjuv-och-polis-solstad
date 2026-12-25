/** Small serialisable PRNG (mulberry32). The seed lives in the save so replays are deterministic. */
export function next(holder: { seed: number }): number {
  let t = (holder.seed = (holder.seed + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function shuffle<T>(holder: { seed: number }, list: T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(holder) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
