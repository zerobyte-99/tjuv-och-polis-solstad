/** The single source of truth for the city. Scenery, map, collision and routing are all derived from this. */
import world from '../content/world.json' with { type: 'json' }

export type District = keyof typeof world.districts
export type PlaceId = keyof typeof world.places
export interface Vec { x: number; z: number }
export interface Rect { x: number; z: number; w: number; d: number }
export type SolidKind = 'house' | 'station' | 'fountain' | 'stage' | 'greenhouse' | 'lighthouse' | 'crane' | 'treehouse' | 'statue' | 'wall' | 'kiosk' | 'tent' | 'boat' | 'school' | 'museum' | 'rail'
export interface Solid extends Rect { kind: SolidKind; h: number; color: string; sign?: string; face?: number }
export interface Tree extends Vec { s: number; palm?: boolean }
export interface Breakable extends Vec { id: string; kind: 'cone' | 'mailbox' | 'box' | 'fence' | 'sign' }

export const SIZE = 440
export const BOUND = 216
export const ROADS = [-180, -90, 0, 90, 180]
export const ROAD_HALF = 6
export const WALK_HALF = 9

export const placeNames = Object.fromEntries(Object.entries(world.places).map(([k, v]) => [k, v.name])) as Record<PlaceId, string>
export const districtNames = world.districts as Record<District, string>
export const suspectNames = world.suspects as Record<string, string>

const P = (x: number, z: number): Vec => ({ x, z })
/** Interaction anchor (and safe approach point) for every place in world.json. */
export const anchors: Record<PlaceId, Vec> = {
  station: P(-30, -20), bageri: P(-40, 20), kafe: P(30, 20), torg: P(36, -30), bio: P(-55, -60), post: P(60, 58),
  fontan: P(-135, -121), scen: P(-45, -120), koja: P(-155, -40), bro: P(-118, -45), vaxthus: P(-150, -144),
  kaj: P(168, 42), fyr: P(202, 162), kran: P(178, 116), lager: P(128, 46), fabrik: P(135, 142),
  skola: P(45, -118), museum: P(135, -118), utsikt: P(140, -158), bibliotek: P(135, -28), verkstad: P(45, -152),
  bad: P(-45, 130), glass: P(30, 134), brygga: P(-76, 192), camping: P(-138, 134), pir: P(-10, 194),
}
export const pads: Partial<Record<PlaceId, Vec>> = { station: P(-58, -20), fyr: P(204, 152), kaj: P(170, 62), scen: P(-68, -118) }

export const water: Rect[] = [
  { x: -35, z: 214, w: 370, d: 28 }, // sea south of the beach
  { x: 210, z: 118, w: 28, d: 220 }, // harbour east
  { x: -136, z: -47, w: 12, d: 70 }, // park stream
]
/** Land that wins over water: pier, jetty, lighthouse head and park bridge. */
export const land: Rect[] = [
  { x: -10, z: 208, w: 10, d: 24 }, { x: -82, z: 206, w: 10, d: 20 }, { x: 208, z: 162, w: 24, d: 30 }, { x: -136, z: -45, w: 14, d: 14 },
]
const inside = (r: Rect, x: number, z: number, m = 0) => Math.abs(x - r.x) < r.w / 2 + m && Math.abs(z - r.z) < r.d / 2 + m
export const isWater = (x: number, z: number) => water.some(r => inside(r, x, z)) && !land.some(r => inside(r, x, z))

export const roadDistance = (x: number, z: number) => {
  let d = 1e9
  for (const r of ROADS) {
    if (Math.abs(z) <= 186) d = Math.min(d, Math.abs(x - r))
    if (Math.abs(x) <= 186) d = Math.min(d, Math.abs(z - r))
  }
  return d
}
export type Surface = 'road' | 'walk' | 'grass' | 'sand' | 'stone' | 'water'
export function districtAt(x: number, z: number): District {
  if (z > 90) return x >= 60 ? 'hamn' : 'strand'
  if (x > 90) return z >= 0 ? 'hamn' : 'backe'
  if (z < -90) return x < 0 ? 'park' : 'backe'
  if (x < -90) return z < 0 ? 'park' : 'strand'
  return 'centrum'
}
export function surfaceAt(x: number, z: number): Surface {
  if (isWater(x, z)) return 'water'
  const d = roadDistance(x, z)
  if (d < ROAD_HALF) return 'road'
  if (d < WALK_HALF) return 'walk'
  const a = districtAt(x, z)
  if (a === 'strand' && z > 108) return 'sand'
  if (a === 'centrum' || a === 'hamn') return 'stone'
  return 'grass'
}
/** Solbacken rises towards the lookout. Collision is planar, so slopes never block. */
export function heightAt(x: number, z: number): number {
  const d = Math.hypot(x - 138, z + 160) / 85
  if (d >= 1) return 0
  const t = 1 - d * d
  return 9 * t * t
}

const S = (kind: SolidKind, x: number, z: number, w: number, d: number, h: number, color: string, sign?: string, face?: number): Solid => ({ kind, x, z, w, d, h, color, sign, face })
const landmarks: Solid[] = [
  S('station', -30, -36, 24, 14, 8, '#5196ce', 'POLIS'), S('house', -40, 34, 13, 10, 5.5, '#f8ce75', 'BAGERI', Math.PI), S('house', 30, 34, 13, 10, 5.2, '#ee9676', 'KAFÉ', Math.PI),
  S('statue', 46, -40, 3, 3, 3, '#88bdcc'), S('house', -55, -73, 16, 9, 7, '#ee9072', 'BIO'), S('house', 60, 72, 13, 11, 6, '#ffe18b', 'POST', Math.PI),
  S('fountain', -135, -136, 8, 8, 1, '#88bdcc'), S('stage', -45, -135, 18, 9, 6, '#cb8abc', 'SCENEN'), S('treehouse', -162, -52, 5, 5, 8, '#a5683c'),
  S('greenhouse', -150, -162, 20, 11, 5, '#a8e6d5', 'VÄXTHUS'), S('school', 45, -136, 22, 11, 7, '#ffb440', 'SKOLA'), S('museum', 135, -136, 22, 11, 8, '#d9d4c4', 'MUSEUM'),
  S('rail', 150, -168, 14, 1, 1, '#f4f4ee'), S('house', 135, -47, 17, 11, 7, '#6497df', 'BÖCKER'), S('house', 45, -168, 16, 9, 5, '#7c8ba0', 'VERKSTAD'),
  S('house', -45, 113, 18, 11, 5.5, '#39adba', 'BADHUS'), S('kiosk', 30, 122, 8, 6, 4, '#69c4bc', 'GLASS', 0), S('tent', -150, 126, 7, 6, 3, '#ff8b38'), S('tent', -126, 122, 6, 5, 3, '#45b760'),
  S('house', 125, 30, 26, 14, 8, '#b0704c', 'MAGASIN'), S('lighthouse', 213, 170, 6, 6, 18, '#f4f4ee'), S('crane', 176, 132, 5, 5, 20, '#ffb62e'), S('boat', 204, 90, 8, 22, 3, '#d9484f'), S('boat', 204, 30, 7, 18, 3, '#3a87c8'),
  S('boat', 24, 208, 16, 7, 2.5, '#f2a13a'), S('boat', -50, 209, 12, 6, 2.5, '#3fbd9a'),
  // Fruit factory: roofless compound so the camera can look inside. Gate faces west towards the secret passage.
  S('wall', 137, 117, 50, 1.4, 4, '#8a6fae'), S('wall', 137, 167, 50, 1.4, 4, '#8a6fae'), S('wall', 162, 142, 1.4, 50, 4, '#8a6fae'),
  S('wall', 112, 126, 1.4, 18, 4, '#8a6fae'), S('wall', 112, 158, 1.4, 18, 4, '#8a6fae'), S('house', 152, 156, 12, 12, 3, '#6cae4a', 'FRUKT', Math.PI),
  // Secret passage from the warehouse to the factory gate.
  S('wall', 103, 92, 1.2, 68, 2.6, '#9a7b63'), S('wall', 115, 82, 1.2, 46, 2.6, '#9a7b63'),
]
export const secrets: (Vec & { id: string; area: District; name: string })[] = [
  { id: 'S1', area: 'centrum', x: -66, z: -40, name: 'Hundens gömda ben' }, { id: 'S2', area: 'park', x: -170, z: -68, name: 'Trollets brevlåda' },
  { id: 'S3', area: 'hamn', x: 109, z: 80, name: 'Hemliga gången' }, { id: 'S4', area: 'backe', x: 170, z: -150, name: 'Stjärnkikaren' }, { id: 'S5', area: 'strand', x: -8, z: 214, name: 'Flaskposten' },
]
export const badges: (Vec & { id: string; area: District })[] = ([
  ['centrum', [[-70, -16], [66, -66], [-20, 66], [20, -70], [72, 24]]], ['park', [[-160, -110], [-110, -160], [-20, -150], [-160, -24], [-110, -24]]],
  ['hamn', [[150, 16], [185, 70], [135, 155], [176, 150], [208, 150]]], ['backe', [[20, -110], [70, -160], [112, -70], [150, -156], [165, -40]]],
  ['strand', [[-165, 160], [-110, 150], [-60, 165], [50, 165], [-10, 212]]],
] as [District, number[][]][]).flatMap(([area, list]) => list.map(([x, z], i) => ({ id: area + i, area, x, z })))

function scatter() {
  const solids = landmarks.slice(), trees: Tree[] = [], props: Breakable[] = []
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const keep: Vec[] = [...Object.values(anchors), ...Object.values(pads), ...secrets, ...badges]
  const clear = (x: number, z: number, w: number, d: number, m: number) =>
    !solids.some(s => Math.abs(s.x - x) < (s.w + w) / 2 + m && Math.abs(s.z - z) < (s.d + d) / 2 + m) &&
    !keep.some(k => Math.abs(k.x - x) < w / 2 + 8 && Math.abs(k.z - z) < d / 2 + 8) &&
    !water.some(r => inside(r, x, z, Math.max(w, d) / 2 + 2))
  const colors = ['#ee9676', '#f8ce75', '#69c4bc', '#cb8abc', '#76bcbd', '#eb8087', '#6497df', '#dd804d', '#94c973']
  const signs = ['LEKSAKER', 'BLOMMOR', 'CYKLAR', 'FRISÖR', 'BOKHANDEL', 'FRUKT', 'HATTAR', 'SKOR', 'GLASS']
  // Buildings line the streets; blocks keep open middles that work as alleys and shortcuts.
  for (const r of ROADS) for (let t = -165; t <= 165; t += 15) for (const side of [-1, 1]) for (const vertical of [false, true]) {
    const off = r + side * (WALK_HALF + 6.5)
    const x = vertical ? off : t, z = vertical ? t : off
    if (Math.abs(x) > 172 || Math.abs(z) > 172 || roadDistance(x, z) < WALK_HALF + 6) continue
    const area = districtAt(x, z)
    const chance = area === 'centrum' ? 0.72 : area === 'park' ? 0.07 : area === 'strand' ? (z > 100 ? 0.08 : 0.4) : 0.45
    if (rnd() > chance) continue
    const w = 8 + rnd() * 4, d = 8 + rnd() * 3, i = Math.floor(rnd() * 9)
    if (clear(x, z, w, d, 3.5)) solids.push(S('house', x, z, w, d, 4.5 + rnd() * 4, colors[i], rnd() < 0.3 ? signs[i] : undefined, vertical ? -side * Math.PI / 2 : side > 0 ? Math.PI : 0))
  }
  for (let i = 0; i < 2600 && trees.length < 520; i++) {
    const x = rnd() * 392 - 196, z = rnd() * 392 - 196, area = districtAt(x, z)
    if (area !== 'park' && rnd() < (area === 'centrum' ? 0.82 : 0.6)) continue
    if (roadDistance(x, z) < WALK_HALF + 2 || !clear(x, z, 2, 2, 1.8) || trees.some(o => Math.hypot(o.x - x, o.z - z) < 6)) continue
    trees.push({ x, z, s: 0.7 + rnd() * 0.5, palm: area === 'strand' && z > 100 })
  }
  // A welcoming forecourt: the first view outside the station is planted on purpose.
  for (const [x, z] of [[-46, -12], [-13, -13], [-13, -30], [-46, -40], [-52, 13], [-27, 13], [-13, 16], [14, -14], [18, 13], [-64, -12], [-20, -55], [-40, -55]]) if (clear(x, z, 2, 2, 0.5) || !solids.some(s => Math.abs(s.x - x) < s.w / 2 + 2 && Math.abs(s.z - z) < s.d / 2 + 2)) trees.push({ x, z, s: 0.85 })
  const kinds = ['cone', 'mailbox', 'box', 'fence', 'sign'] as const
  for (let i = 0; i < 700 && props.length < 110; i++) {
    const r = ROADS[Math.floor(rnd() * 5)], t = rnd() * 340 - 170, side = rnd() < 0.5 ? -1 : 1, vertical = rnd() < 0.5
    const x = vertical ? r + side * 7.6 : t, z = vertical ? t : r + side * 7.6
    if (roadDistance(x, z) < 7 || !clear(x, z, 1, 1, 0.8) || props.some(o => Math.hypot(o.x - x, o.z - z) < 9)) continue
    props.push({ id: 'p' + props.length, kind: kinds[Math.floor(rnd() * 5)], x, z })
  }
  return { solids, trees, props }
}
export const city = scatter()
