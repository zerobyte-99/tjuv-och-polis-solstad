/** Every dynamic thing the simulation can spawn has a model here. */
import * as T from 'three'
import { C, pi, group, part, box, ball, cyl, ring, line, star, label, blob, bake } from './kit'

const flat = (color: string, opacity: number) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide })
function circle(p: T.Object3D, r: number, color: string, opacity = 0.35, y = 0.08) {
  const m = new T.Mesh(new T.RingGeometry(r * 0.82, r, 40), flat(color, opacity + 0.4))
  const f = new T.Mesh(new T.CircleGeometry(r * 0.82, 40), flat(color, opacity * 0.5))
  for (const x of [m, f]) { x.rotation.x = -pi / 2; x.position.y = y; x.geometry.userData.own = true; p.add(x) }
}
export function civilianCar(p: T.Object3D, look: string, tallBody = false) {
  const g = group(p)
  const body: Record<string, string> = { red: C.red, yellow: '#eda925', mint: C.mint, bus: '#ff8b38', mail: '#f2cf1d', taxi: '#2e3648', van: '#7b93b8', icecream: '#ff9fc0', kalle: '#2d6fd0', nisse: '#3f9d78', mira: '#8a3fc8', bosse: '#a83d9e', durian: '#8fae23', police: '#1565e8' }
  const c = body[look] ?? C.red, tall = tallBody || ['bus', 'mail', 'van', 'icecream'].includes(look)
  box(g, 0, 0.569, 0, 1.66, 0.814, 3.193, c, 0.213)
  box(g, 0, tall ? 1.35 : 1.029, tall ? -0.3 : 0, 1.6, tall ? 1.3 : 0.819, tall ? 2.4 : 1.913, tall ? c : C.glass, 0.22)
  if (tall) box(g, 0, 1.5, 0.92, 1.4, 0.55, 0.06, C.glass)
  box(g, 0, tall ? 2.04 : 1.428, tall ? -0.3 : 0, 1.35, 0.124, 1.7, C.white, 0.061)
  for (const q of [-1, 1]) {
    for (const z of [-0.96, 0.96]) cyl(g, q * 0.797, 0.344, z, 0.329, 0.2, C.ink).rotation.z = pi / 2
    box(g, q * 0.52, 0.663, 1.58, 0.384, 0.162, 0.083, '#ffedb9', 0.032)
    box(g, q * 0.6, 0.663, -1.6, 0.3, 0.12, 0.05, C.red)
  }
  if (look === 'icecream') { cyl(g, 0, 2.45, -0.4, 0.3, 0.6, '#e8b062', 0.001, 10); ball(g, 0, 2.85, -0.4, 0.34, 0.3, 0.34, '#fff3d0') }
  if (look === 'police') for (const q of [-1, 1]) { box(g, q * 0.35, 1.58, 0, 0.6, 0.2, 0.34, q < 0 ? '#2b9fff' : '#7fd0ff', 0.06); label(g, 'POLIS', q * 0.85, 0.68, 0, 1.5, 0.34, C.white, q * pi / 2) }
  if (look === 'taxi') box(g, 0, 1.6, 0, 0.6, 0.18, 0.26, C.yellow)
  if (look === 'mail') for (const q of [-1, 1]) label(g, 'POST', q * 0.82, 1.35, -0.3, 1.3, 0.35, C.ink, q * pi / 2)
  if (look === 'durian') for (let i = 0; i < 9; i++) cyl(g, (i % 3 - 1) * 0.45, 1.6, -0.6 + Math.floor(i / 3) * 0.55, 0.001, 0.35, '#e3ee55', 0.13, 6)
  blob(g, 0, 0, 2.8, 4.6, 0.05)
  bake(g)
  return g
}
/** A motorcycle or moped, without its rider. The front points along +z. */
export function twoWheeler(p: T.Object3D, moped: boolean, color: string) {
  const g = group(p), r = moped ? 0.32 : 0.45
  for (const z of [-0.8, 0.8]) { ring(g, 0, r, z, r - 0.09, 0.11, C.ink, 18).rotation.y = pi / 2; cyl(g, 0, r, z, 0.09, 0.2, C.steel).rotation.z = pi / 2 }
  box(g, 0, moped ? 0.55 : 0.72, -0.2, 0.42, moped ? 0.38 : 0.46, 1.25, color, 0.16)
  box(g, 0, moped ? 0.84 : 1.02, -0.42, 0.36, 0.14, 0.7, C.ink, 0.06)
  line(g, [0, r, 0.8], [0, 1.2, 0.45], 0.07, C.steel)
  line(g, [-0.38, 1.22, 0.45], [0.38, 1.22, 0.45], 0.045, C.ink)
  ball(g, 0, 1.05, 0.6, 0.16, 0.14, 0.12, '#ffedb9')
  box(g, 0, 0.7, -0.92, 0.24, 0.12, 0.08, C.red)
  if (moped) box(g, 0, 1.0, -0.92, 0.55, 0.3, 0.42, '#b5773c', 0.05)
  else for (const q of [-1, 1]) line(g, [q * 0.2, 0.45, -0.1], [q * 0.2, 0.5, -1.05], 0.08, C.steel)
  blob(g, 0, 0, 1.3, 2.6, 0.05)
  bake(g)
  return g
}
function bag(g: T.Group, c: string) { ball(g, 0, 0.45, 0, 0.42, 0.45, 0.36, c); ring(g, 0, 0.92, 0, 0.18, 0.04, c, 14) }
export function lootModel(p: T.Object3D, loot: string) {
  const g = group(p)
  if (loot === 'bullkorg') { cyl(g, 0, 0.2, 0, 0.45, 0.35, '#b5773c', 0.34); for (let i = 0; i < 5; i++) ball(g, Math.sin(i * 1.3) * 0.22, 0.45, Math.cos(i * 1.3) * 0.22, 0.17, 0.11, 0.17, '#e0a04a') }
  else if (loot === 'badankor') for (let i = 0; i < 3; i++) { ball(g, i * 0.34 - 0.34, 0.2, 0, 0.18, 0.15, 0.2, C.yellow); ball(g, i * 0.34 - 0.34, 0.42, 0.08, 0.12, 0.12, 0.12, C.yellow) }
  else if (loot === 'fruktvagn') { box(g, 0, 0.3, 0, 0.9, 0.3, 0.6, '#b5773c'); for (let i = 0; i < 6; i++) ball(g, (i % 3 - 1) * 0.25, 0.55, (i > 2 ? 0.14 : -0.14), 0.13, 0.13, 0.13, ['#ff5a4a', '#ffb020', '#7ac943'][i % 3]) }
  else if (loot === 'simringar') for (let i = 0; i < 3; i++) ring(g, 0, 0.12 + i * 0.18, 0, 0.35, 0.09, ['#ff5a4a', C.white, '#2b9fff'][i], 18).rotation.x = pi / 2
  else if (loot === 'guldhatt') { cyl(g, 0, 0.1, 0, 0.5, 0.08, '#ffcb30'); cyl(g, 0, 0.4, 0, 0.28, 0.55, '#ffcb30'); star(g, 0, 0.42, 0.29, 0.14, C.white) }
  else if (loot === 'popcornmaskin') { box(g, 0, 0.35, 0, 0.6, 0.6, 0.5, C.red, 0.08); for (let i = 0; i < 7; i++) ball(g, Math.sin(i) * 0.2, 0.72 + (i % 2) * 0.1, Math.cos(i * 2) * 0.15, 0.11, 0.11, 0.11, '#fff2c0', 8) }
  else if (loot === 'glasslåda') { box(g, 0, 0.3, 0, 0.8, 0.5, 0.55, C.white, 0.08); ball(g, 0, 0.7, 0, 0.2, 0.2, 0.2, '#b6d94c') }
  else if (loot === 'högtalare') { box(g, 0, 0.55, 0, 0.6, 1, 0.45, C.ink, 0.07); cyl(g, 0, 0.45, 0.24, 0.2, 0.05, C.steel).rotation.x = pi / 2 }
  else bag(g, loot === 'glasskassa' ? '#ff9fc0' : '#e8c020')
  blob(g, 0, 0, 1.2, 1.2)
  bake(g)
  return g
}
/** Returns a model for an actor kind/look. Animated pieces are tagged in userData. */
export function actorModel(p: T.Object3D, kind: string, look: string): T.Group {
  const g = group(p)
  if (kind === 'item' || kind === 'scan' || kind === 'clue' || kind === 'trace') {
    if (look === 'cake') { cyl(g, 0, 0.341, 0, 0.551, 0.52, '#d59319'); cyl(g, 0, 0.627, 0, 0.56, 0.127, C.yellow); star(g, 0, 0.949, 0, 0.281) }
    else if (look === 'melon') { ball(g, 0, 0.35, 0, 0.42, 0.34, 0.36, '#3f9d42'); for (let i = 0; i < 4; i++) ring(g, 0, 0.35, 0, 0.37, 0.02, '#1f6b2a', 18).rotation.y = i * pi / 4 }
    else if (look === 'mailbag') { bag(g, '#e8c020'); box(g, 0, 0.5, 0.37, 0.3, 0.2, 0.03, C.white) }
    else if (look === 'lamp') { cyl(g, 0, 0.2, 0, 0.2, 0.3, C.steel); ball(g, 0, 0.6, 0, 0.32, 0.36, 0.32, '#fff27a') }
    else if (look === 'page') { box(g, 0, 0.45, 0, 0.6, 0.8, 0.05, C.white); for (let i = 0; i < 4; i++) box(g, 0, 0.65 - i * 0.13, 0.04, 0.42, 0.04, 0.01, C.steel) }
    else if (look === 'statue') { cyl(g, 0, 0.12, 0, 0.3, 0.24, '#8b95a5'); ball(g, 0, 0.5, 0, 0.2, 0.3, 0.2, '#d8dde6'); ball(g, 0, 0.9, 0, 0.16, 0.16, 0.16, '#d8dde6') }
    else if (look === 'mappiece') { box(g, 0, 0.45, 0, 0.7, 0.55, 0.04, '#f6e2a8'); line(g, [-0.25, 0.35, 0.04], [0.15, 0.6, 0.04], 0.03, C.red); star(g, 0.2, 0.6, 0.05, 0.1, C.red) }
    else if (look === 'fruitbox') { box(g, 0, 0.3, 0, 0.8, 0.5, 0.6, '#b5773c', 0.05); for (let i = 0; i < 4; i++) ball(g, (i % 2 - 0.5) * 0.4, 0.65, (i > 1 ? 0.14 : -0.14), 0.18, 0.18, 0.18, '#a8c534') }
    else if (look === 'bench') { box(g, 0, 0.5, 0, 2.4, 0.12, 0.6, '#ad613c'); box(g, 0, 0.9, -0.28, 2.4, 0.45, 0.1, '#ad613c'); for (const q of [-1, 1]) box(g, q, 0.25, 0, 0.12, 0.5, 0.55, C.ink) }
    else if (look === 'mic') { line(g, [0, 0, 0], [0, 1.4, 0], 0.04, C.steel); ball(g, 0, 1.5, 0, 0.14, 0.18, 0.14, C.ink) }
    else if (look === 'crumbs') for (let i = 0; i < 12; i++) ball(g, Math.sin(i * 2.4) * (0.2 + i * 0.04), 0.07, Math.cos(i * 2.4) * (0.2 + i * 0.04), 0.09, 0.06, 0.09, '#e0a04a', 7)
    else if (look === 'drops') for (let i = 0; i < 7; i++) ball(g, Math.sin(i * 2) * 0.5, 0.04, Math.cos(i * 3) * 0.5, 0.17, 0.03, 0.2, '#35b6ff', 8)
    else if (look === 'tracks') for (let i = 0; i < 8; i++) box(g, (i % 2 ? 0.25 : -0.25), 0.06, i * 0.22 - 0.8, 0.22, 0.04, 0.12, '#2c3552')
    else if (look === 'cloud') for (let i = 0; i < 5; i++) ball(g, Math.sin(i * 2) * 0.4, 0.6 + (i % 3) * 0.25, Math.cos(i * 2) * 0.4, 0.34, 0.28, 0.34, '#a6d84a', 8)
    else if (look === 'feathers') for (let i = 0; i < 6; i++) ball(g, Math.sin(i * 2.3) * 0.6, 0.1, Math.cos(i * 1.7) * 0.6, 0.06, 0.03, 0.28, C.yellow, 7).rotation.y = i
    else if (look === 'peel') for (let i = 0; i < 5; i++) { const m = cyl(g, Math.sin(i * 1.3) * 0.4, 0.14, Math.cos(i * 1.3) * 0.4, 0.001, 0.35, '#8fae23', 0.18, 6); m.rotation.z = 1.2; m.rotation.y = i }
    else if (look === 'ribbon') for (let i = 0; i < 6; i++) line(g, [Math.sin(i) * 0.5, 0.06, i * 0.14 - 0.4], [Math.sin(i + 1) * 0.5, 0.06, i * 0.14 - 0.26], 0.05, '#e06ad8')
    else if (look === 'shelf') { box(g, 0, 0.9, 0, 1.6, 1.8, 0.4, '#8a5524'); for (let i = 0; i < 3; i++) box(g, 0, 0.45 + i * 0.5, 0.21, 1.4, 0.34, 0.04, '#3d2410'); box(g, -0.4, 0.5, 0.25, 0.14, 0.3, 0.2, C.red) }
    else if (look === 'stamp') { box(g, 0, 0.6, 0, 1, 0.7, 0.08, '#f6e2a8'); box(g, 0.26, 0.74, 0.05, 0.3, 0.3, 0.02, '#8fae23'); ball(g, -0.15, 0.5, 0.07, 0.2, 0.14, 0.03, '#b6d94c') }
    else if (look === 'footprint' || look === 'fingerprint') { box(g, 0, 0.7, 0, 1.2, 1, 0.1, C.white, 0.05); line(g, [0, 0, 0], [0, 0.3, 0], 0.07, C.steel); for (let i = 0; i < 4; i++) ring(g, 0, 0.7, 0.07, 0.1 + i * 0.09, 0.022, C.navy, 22) }
    else if (look === 'packages') for (let i = 0; i < 3; i++) { box(g, (i - 1) * 0.75, 0.3, 0, 0.6, 0.55, 0.55, '#c98d4a', 0.05); star(g, (i - 1) * 0.75, 0.32, 0.3, 0.17, [C.red, C.blue, C.yellow][i]) }
    else if (look === 'raft') { box(g, 0, 0.12, 0, 2, 0.22, 1.4, '#ad613c'); for (let i = 0; i < 3; i++) { ball(g, i * 0.5 - 0.5, 0.4, 0, 0.2, 0.17, 0.22, C.yellow); ball(g, i * 0.5 - 0.5, 0.64, 0.1, 0.13, 0.13, 0.13, C.yellow) } }
    else if (look === 'drums') for (let i = 0; i < 3; i++) { cyl(g, (i - 1) * 0.8, 0.4, 0, 0.34, 0.6, [C.red, C.blue, '#45b760'][i]); cyl(g, (i - 1) * 0.8, 0.72, 0, 0.36, 0.05, C.white) }
    else if (look === 'pipes') { box(g, 0, 0.7, 0, 1.6, 1.4, 0.2, C.navy, 0.08); for (let i = 0; i < 3; i++) ring(g, (i - 1) * 0.48, 0.7, 0.13, 0.17, 0.06, C.mint, 12) }
    else if (look === 'lock') { box(g, 0, 0.8, 0, 1, 1, 0.35, '#ffcb30', 0.12); ring(g, 0, 1.4, 0, 0.3, 0.1, C.steel, 20); for (let i = 0; i < 3; i++) box(g, (i - 1) * 0.28, 0.75, 0.19, 0.2, 0.3, 0.03, C.white) }
    else if (look === 'helipad') { ring(g, 0, 0.1, 0, 2.2, 0.12, C.yellow).rotation.x = pi / 2; box(g, 0, 0.1, 0, 2, 0.05, 0.3, C.yellow); for (const q of [-1, 1]) box(g, q, 0.1, 0, 0.3, 0.05, 1.8, C.yellow) }
    else if (look === 'pennant') { line(g, [0, 0, 0], [0, 2.4, 0], 0.07, C.steel); for (let i = 0; i < 4; i++) box(g, 0, 2.3 - i * 0.18, -0.6 + i * 0.05, 0.06, 0.18, 1.2 - i * 0.1, i % 2 ? C.white : C.red) }
    else if (look === 'stripedbox') for (let i = 0; i < 4; i++) box(g, 0, 0.3 + i * 0.35, 0, 1.6, 0.35, 1.6, i % 2 ? C.white : '#8a35a6')
    else if (look === 'antenna') { line(g, [0, 0, 0], [0, 3, 0], 0.1, C.steel); for (let i = 0; i < 5; i++) ball(g, 0, 0.6 + i * 0.55, 0, 0.3, 0.3, 0.3, i % 2 ? C.yellow : C.red, 9) }
    else if (look.startsWith('getaway:')) civilianCar(g, look.slice(8))
    else star(g, 0, 0.8, 0, 0.4)
    if (kind !== 'trace') blob(g, 0, 0, 1.4, 1.4)
  } else if (kind === 'sound') {
    for (let i = 0; i < 3; i++) { const h = part(g); const m = new T.Mesh(new T.RingGeometry(0.92, 1, 36), flat('#ffffff', 0.8)); m.rotation.x = -pi / 2; m.position.y = 0.15 + i * 0.02; m.geometry.userData.own = true; h.add(m) }
    g.userData.waves = g.children.slice()
  } else if (kind === 'ring') {
    if (look === 'airring') { const r = ring(g, 0, 0, 0, 3.6, 0.28, C.yellow, 40); r.userData.keep = true }
    else if (look === 'pad') { circle(g, 6, '#2b84ff'); label(g, 'H', 0, 0.12, 0, 5, 3.2, C.white).rotation.x = -pi / 2 }
    else if (look === 'zone') { const m = new T.Mesh(new T.PlaneGeometry(11, 4), flat('#3ee06a', 0.45)); m.geometry.userData.own = true; m.rotation.x = -pi / 2; m.position.y = 0.09; g.add(m) }
    else if (look === 'radio') { circle(g, 2.5, '#2b84ff', 0.25) }
    else { circle(g, 1.8, look === 'goal' ? '#3ee06a' : C.yellow); line(g, [0, 0, 0], [0, 2.6, 0], 0.07, C.steel); box(g, 0.45, 2.3, 0, 0.9, 0.6, 0.06, look === 'goal' ? '#22a85a' : '#eda925') }
  } else if (kind === 'gate') {
    for (const q of [-1, 1]) { cyl(g, q * 3, 1.3, 0, 0.14, 2.6, C.white); ball(g, q * 3, 2.7, 0, 0.3, 0.3, 0.3, C.mint) }
    box(g, 0, 2.6, 0, 6, 0.16, 0.16, C.mint)
    const icon = part(g, 0, 3.3, 0)
    if (look === 'note') { ball(icon, -0.15, -0.3, 0, 0.24, 0.18, 0.14, C.yellow); line(icon, [0.07, -0.3, 0], [0.07, 0.4, 0], 0.05, C.yellow); box(icon, 0.25, 0.32, 0, 0.36, 0.14, 0.08, C.yellow) }
    else if (look === 'bell') { ball(icon, 0, 0, 0, 0.34, 0.34, 0.34, C.yellow); ball(icon, 0, -0.34, 0, 0.1, 0.1, 0.1, C.steel) }
    else { box(icon, 0, 0, 0, 0.9, 0.2, 0.1, C.yellow); for (const q of [-1, 1]) box(icon, 0.3, q * 0.16, 0, 0.5, 0.18, 0.1, C.yellow).rotation.z = -q * 0.7 }
  } else if (kind === 'fruit') {
    ball(g, 0, 0, 0, 0.34, 0.4, 0.34, '#9cb52a')
    for (let i = 0; i < 18; i++) { const a = i * 2.4, y = 1 - (i / 17) * 2, r = Math.sqrt(1 - y * y); const d = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); const m = cyl(g, d.x * 0.38, d.y * 0.44, d.z * 0.38, 0.001, 0.2, '#e3ee55', 0.08, 5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d) }
  } else if (kind === 'landing') circle(g, 1.7, '#ff3b4e', 0.5)
  else if (kind === 'splat') for (let i = 0; i < 9; i++) ball(g, Math.sin(i * 2.4) * i * 0.18, 0.06, Math.cos(i * 2.4) * i * 0.18, 0.5 - i * 0.04, 0.05, 0.5 - i * 0.04, '#b6d94c', 9)
  else if (kind === 'strip') { box(g, 0, 0.1, 0, 11, 0.08, 0.8, C.ink); for (let i = 0; i < 22; i++) cyl(g, -5.2 + i * 0.49, 0.24, (i % 2 - 0.5) * 0.4, 0.001, 0.22, '#dfe8ff', 0.11, 6) }
  else if (kind === 'puff' && look === 'fart') { for (let i = 0; i < 16; i++) ball(g, Math.sin(i * 2.4) * (0.5 + i * 0.09), Math.cos(i * 1.7) * 0.5 + (i % 4) * 0.25, Math.cos(i * 2.4) * (0.5 + i * 0.09), 0.5, 0.45, 0.5, i % 3 ? '#9ccc3c' : '#c8e05a', 8) }
  else if (kind === 'puff') { const c = look === 'spray' ? '#ffb347' : '#cdbfa8'; for (let i = 0; i < 7; i++) ball(g, Math.sin(i * 2.4) * 0.5, Math.cos(i * 1.7) * 0.3, Math.cos(i * 2.4) * 0.5, 0.3, 0.3, 0.3, c, 8) }
  else if (kind === 'cat') {
    const f = '#f2973c'
    box(g, 0, 0.32, 0, 0.36, 0.34, 0.62, f, 0.15); ball(g, 0, 0.68, 0.3, 0.27, 0.24, 0.23, f)
    for (const q of [-1, 1]) { cyl(g, q * 0.14, 0.93, 0.3, 0.001, 0.2, f, 0.1, 4); ball(g, q * 0.1, 0.7, 0.52, 0.035, 0.05, 0.02, C.ink, 7); for (const z of [-0.2, 0.2]) box(g, q * 0.12, 0.1, z, 0.11, 0.22, 0.13, C.white, 0.04) }
    ball(g, 0, 0.61, 0.53, 0.04, 0.03, 0.02, '#ff7a9a', 7); line(g, [0, 0.4, -0.3], [0.1, 0.95, -0.55], 0.06, f)
    blob(g, 0, 0, 1, 1.2)
  }
  bake(g)
  return g
}
