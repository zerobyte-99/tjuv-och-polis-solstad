/** Builds Solstad from the same layout data that drives collision, routing and the map. */
import * as T from 'three'
import { C, pi, group, box, ball, cyl, ring, line, star, shield, label, blob, bake, textured, clump } from './kit'
import { applyGroundFinish } from './finish'
import { SIZE, ROADS, city, surfaceAt, heightAt, roadDistance, districtAt, anchors, pads, secrets, type Solid, type Tree } from '../world/layout'

const CHUNK = 88
const chunkOf = (x: number, z: number) => Math.min(4, Math.max(0, Math.floor((x + SIZE / 2) / CHUNK))) + 5 * Math.min(4, Math.max(0, Math.floor((z + SIZE / 2) / CHUNK)))

// The order is the ground shader's aKind.
const surfaceColor = { road: '#4c586c', walk: '#c9cdc9', grass: '#7cbf58', sand: '#efd394', stone: '#b9c6b9', water: '#2793d4' }
const kinds = Object.keys(surfaceColor)
const groundMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
applyGroundFinish(groundMaterial)
function ground(scene: T.Scene) {
  const color = new T.Color(), step = 2, n = CHUNK / step
  for (let cz = 0; cz < 5; cz++) for (let cx = 0; cx < 5; cx++) {
    const pos: number[] = [], col: number[] = [], kind: number[] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -SIZE / 2 + cx * CHUNK + i * step, z = -SIZE / 2 + cz * CHUNK + j * step
      const s = surfaceAt(x + 1, z + 1)
      color.set(surfaceColor[s])
      const shade = s === 'road' ? 1 : 1 + (((i * 7 + j * 13) % 5) - 2) * 0.012
      const y = (a: number, b: number) => (s === 'water' ? -0.45 : heightAt(a, b))
      for (const [dx, dz] of [[0, 0], [0, 2], [2, 0], [2, 0], [0, 2], [2, 2]]) {
        pos.push(x + dx, y(x + dx, z + dz), z + dz)
        col.push(color.r * shade, color.g * shade, color.b * shade)
        kind.push(kinds.indexOf(s))
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.setAttribute('aKind', new T.Float32BufferAttribute(kind, 1))
    g.computeVertexNormals()
    g.userData.own = true
    const m = new T.Mesh(g, groundMaterial)
    m.receiveShadow = true
    scene.add(m)
  }
  const sea = new T.Mesh(new T.PlaneGeometry(1400, 1400), new T.MeshStandardMaterial({ color: '#2a9fdc', roughness: 0.35 }))
  sea.geometry.userData.own = true
  sea.rotation.x = -pi / 2; sea.position.y = -0.8
  scene.add(sea)
}

function building(p: T.Object3D, s: Solid): T.Group {
  const g = group(p, s.x, heightAt(s.x, s.z), s.z)
  const turned = s.face !== undefined && Math.abs(Math.abs(s.face) - pi / 2) < 0.1
  g.rotation.y = s.face ?? 0
  const w = turned ? s.d : s.w, d = turned ? s.w : s.d, h = s.h, c = s.color
  const lab = (text: string, y: number, z: number, lw: number, lh: number) => { box(g, 0, y, z, lw, lh + 0.25, 0.2, C.navy, 0.08); label(g, text, 0, y, z + 0.12, lw * 0.9, lh) }
  if (s.kind === 'wall') { box(g, 0, h / 2, 0, w, h, d, c, 0.1); box(g, 0, h + 0.1, 0, w + 0.2, 0.2, d + 0.2, C.white) }
  else if (s.kind === 'rail') for (let i = 0; i < 9; i++) { box(g, -6.5 + i * 1.62, 0.55, 0, 0.12, 1.1, 0.12, C.steel); box(g, -5.7 + i * 1.62, 1.05, 0, 1.62, 0.1, 0.1, c) }
  else if (s.kind === 'fountain') { cyl(g, 0, 0.35, 0, 4, 0.6, C.white, 4.2, 32); cyl(g, 0, 0.68, 0, 3.6, 0.06, '#1fc6fc', 3.6, 32); cyl(g, 0, 1.6, 0, 0.5, 2, '#88bdcc'); ball(g, 0, 2.8, 0, 1, 0.7, 1, '#5be7ff'); for (let i = 0; i < 6; i++) line(g, [0, 2.9, 0], [Math.sin(i) * 2.4, 0.8, Math.cos(i) * 2.4], 0.07, '#a7efff') }
  else if (s.kind === 'statue') { box(g, 0, 0.6, 0, w, 1.2, d, '#c6ccd4', 0.15); ball(g, 0, 1.9, 0, 0.6, 0.9, 0.5, '#88bdcc'); ball(g, 0, 3, 0, 0.45, 0.45, 0.45, '#88bdcc'); star(g, 0, 3.7, 0, 0.45) }
  else if (s.kind === 'treehouse') { cyl(g, 0, 2.3, 0, 0.9, 4.6, '#8a5524', 1.3, 10); box(g, 0, 5, 0, 5, 0.3, 5, '#ad613c'); box(g, 0, 6.2, -0.5, 3.6, 2.2, 3, c, 0.1); cyl(g, 0, 7.9, -0.5, 0.01, 1.6, C.red, 3, 4).rotation.y = pi / 4; for (let i = 0; i < 9; i++) box(g, 0, 0.4 + i * 0.5, 2.3, 1, 0.1, 0.1, '#e3a65c'); ball(g, -2, 7, -2, 2.6, 2.4, 2.6, '#3aa85a'); ball(g, 2.4, 6.4, -1, 2, 2, 2, '#77c84e') }
  else if (s.kind === 'greenhouse') { box(g, 0, 0.4, 0, w, 0.8, d, C.white); box(g, 0, 2.4, 0, w - 0.4, 3.2, d - 0.4, '#9fe3e0', 0.3); for (let i = -3; i <= 3; i++) box(g, i * w / 7, 2.5, d / 2 - 0.15, 0.14, 3.4, 0.1, C.white); cyl(g, 0, 4.3, 0, d / 2 - 0.3, w - 1, '#c5f2ee', d / 2 - 0.3, 16).rotation.z = pi / 2; lab(s.sign!, 3, d / 2 + 0.05, 7, 0.9) }
  else if (s.kind === 'stage') { box(g, 0, 0.5, 0, w, 1, d, '#ad613c', 0.1); box(g, 0, 3.6, -d / 2 + 0.5, w, 5.4, 0.7, c, 0.2); for (const q of [-1, 1]) { cyl(g, q * (w / 2 - 0.5), 3.2, d / 2 - 0.5, 0.22, 4.6, C.white); box(g, q * (w / 2 - 2), 1.8, d / 2 - 2, 1.4, 1.7, 1, C.ink, 0.1) } box(g, 0, 5.8, 0, w + 0.6, 0.5, d + 0.4, '#8a35a6', 0.2); lab(s.sign!, 4.6, -d / 2 + 1, 9, 1.2); for (let i = 0; i < 5; i++) star(g, -5 + i * 2.5, 2.8, -d / 2 + 0.9, 0.45) }
  else if (s.kind === 'lighthouse') { for (let i = 0; i < 6; i++) cyl(g, 0, 1.4 + i * 2.6, 0, 2.5 - i * 0.2, 2.6, i % 2 ? C.red : C.white, 2.7 - i * 0.2, 18); cyl(g, 0, 16.3, 0, 1.7, 0.3, C.ink); cyl(g, 0, 17.1, 0, 1.1, 1.3, '#cfd9e6'); cyl(g, 0, 18.3, 0, 0.01, 1.2, C.red, 1.5, 14) }
  else if (s.kind === 'crane') { for (const q of [-1, 1]) for (const r of [-1, 1]) line(g, [q * 2.2, 0, r * 2.2], [q, 15, r], 0.3, c); box(g, 0, 15.6, 0, 3.4, 2, 3.4, c, 0.2); box(g, -6, 17, 0, 18, 0.7, 0.8, c); line(g, [-13, 16.8, 0], [-13, 9, 0], 0.07, C.ink); box(g, -13, 8.4, 0, 2.2, 1.5, 2.2, '#3a87c8', 0.1) }
  else if (s.kind === 'boat') { const long = s.d > s.w, lx = long ? s.d : s.w, ly = long ? s.w : s.d; const b = group(g); b.rotation.y = long ? pi / 2 : 0; box(b, 0, 0.5, 0, lx, 1.4, ly, c, 0.6); box(b, 0, 1.3, 0, lx * 0.9, 0.3, ly * 0.88, '#e3a65c', 0.1); box(b, -lx * 0.14, 2.2, 0, lx * 0.32, 1.6, ly * 0.66, C.white, 0.25); cyl(b, -lx * 0.14, 3.5, 0, 0.45, 1.2, C.red); line(b, [lx * 0.25, 1.4, 0], [lx * 0.25, 4.6, 0], 0.09, C.ink); box(b, lx * 0.25 + 0.6, 4.2, 0, 1.2, 0.6, 0.05, C.yellow) }
  else if (s.kind === 'tent') { const t = cyl(g, 0, h / 2, 0, 0.01, h, c, w * 0.62, 4); t.rotation.y = pi / 4; box(g, 0, 0.8, d * 0.4, 1.2, 1.5, 0.2, C.ink, 0.2) }
  else {
    // Houses, shops and public buildings share the friendly facade from the approved prototype.
    const seed = Math.abs(Math.round(s.x * 3 + s.z * 5))
    box(g, 0, h / 2, 0, w, h, d, textured(c, seed % 5 < 2 ? 2 : 1), 0.142)
    // Cornice, drainpipes and things on the roof.
    box(g, 0, h - 0.22, 0, w + 0.16, 0.16, d + 0.16, C.white, 0.03)
    for (const q of [-1, 1]) cyl(g, q * (w / 2 + 0.06), h / 2, d / 2 - 0.25, 0.07, h - 0.3, C.steel, 0.07, 8)
    if (s.kind !== 'school' && s.kind !== 'museum' && s.kind !== 'kiosk') {
      box(g, -w * 0.24, h + 0.6, -d * 0.18, 1.3, 0.55, 1, '#c9d0d6', 0.08)
      cyl(g, -w * 0.24, h + 0.89, -d * 0.18, 0.34, 0.06, C.ink)
      if (seed % 2) box(g, w * 0.26, h + 0.85, -d * 0.24, 0.7, 1.1, 0.7, textured('#a9583f', 2))
      else { box(g, w * 0.22, h + 0.45, d * 0.1, 1.7, 0.2, 1.2, '#306080', 0.03); cyl(g, w * 0.3, h + 0.75, -d * 0.2, 0.14, 0.8, C.steel, 0.14, 8) }
    }
    box(g, 0, h + 0.062, 0, w + 0.33, 0.293, d + 0.31, C.white, 0.068)
    box(g, 0, h + 0.239, 0, w - 0.21, 0.19, d - 0.21, '#557da2', 0.05)
    box(g, 0, 0.324, 0, w + 0.1, 0.63, d + 0.1, C.white)
    for (const q of [-1, 1]) for (let dir = 0; dir < 2; dir++) {
      const side = group(g)
      side.rotation.y = (q < 0 ? pi : 0) + dir * pi / 2
      const span = dir ? d : w, half = (dir ? w : d) / 2
      for (let i = -span / 2 + 1.3; i < span / 2 - 0.8; i += 2.5) for (let y = 3.4; y < h - 0.55; y += 2) {
        box(side, i, y, half + 0.04, 1.25, 1.3, 0.1, C.white)
        box(side, i, y + 0.05, half + 0.11, 1.05, 1.1, 0.05, '#3f7fa8')
        box(side, i, y + 0.05, half + 0.15, 0.07, 1.1, 0.03, C.white)
        box(side, i, y + 0.2, half + 0.15, 1.05, 0.06, 0.03, C.white)
        box(side, i, y + 0.74, half + 0.09, 1.45, 0.13, 0.18, '#dfe2dc')
        const pick = Math.abs(Math.round(i * 4 + y * 7 + seed + dir * 3 + q)) % 7
        if (pick === 0) box(side, i - 0.3, y + 0.12, half + 0.14, 0.34, 0.92, 0.02, '#f2c98a')
        if (pick === 3) { box(side, i, y - 0.56, half + 0.2, 1.1, 0.2, 0.24, '#8a5524'); for (let k = -2; k <= 2; k++) ball(side, i + k * 0.22, y - 0.42, half + 0.22, 0.12, 0.12, 0.12, k % 2 ? '#e8507a' : '#3f9e4f', 7) }
        box(side, i, y - 0.7, half + 0.1, 1.4, 0.14, 0.28, C.white)
      }
    }
    box(g, 0, 1.082, d / 2 + 0.08, w * 0.86, 2.168, 0.181, '#275e85')
    for (let j = -1; j < 2; j++) box(g, j * w * 0.28, 1.142, d / 2 + 0.164, w * 0.23, 1.83, 0.112, '#69bddd')
    for (let j = -1; j < 2; j++) { box(g, j * w * 0.28, 1.142, d / 2 + 0.225, 0.08, 1.83, 0.03, C.white); box(g, j * w * 0.28, 1.62, d / 2 + 0.225, w * 0.23, 0.07, 0.03, C.white) }
    box(g, 0, 0.09, d / 2 + 0.5, w * 0.86, 0.18, 0.7, '#9aa3a8', 0.03)
    for (const j of [-1, 1]) box(g, j * w * 0.14, 1.05, d / 2 + 0.24, 0.09, 0.3, 0.06, C.yellow, 0.02)
    for (let i = 0; i < 10; i++) box(g, (i - 4.5) * w * 0.094, 2.42, d / 2 + 0.55, w * 0.095, 0.17, 1.15, i % 2 ? C.white : s.kind === 'station' ? C.blue : c === '#ee9676' ? '#2a9d8f' : C.red, 0.031).rotation.x = 0.29
    if (s.sign) lab(s.sign, Math.min(h - 0.7, 3.5), d / 2 + 0.32, Math.min(6, w * 0.8), 0.8)
    if (s.kind === 'station') { shield(g, -4.6, 5.6, d / 2 + 0.3, 1.2); shield(g, 4.6, 5.6, d / 2 + 0.3, 1.2); for (const q of [-1, 1]) { box(g, q * 9, h + 1, 0, 0.8, 1.4, 0.8, C.blue, 0.2); ball(g, q * 9, h + 2, 0, 0.5, 0.5, 0.5, '#57dafa') } }
    if (s.kind === 'school') { box(g, 0, h + 1.3, 0, 3, 2.4, 3, c); cyl(g, 0, h + 1.3, 1.55, 0.8, 0.1, C.white).rotation.x = pi / 2; cyl(g, 0, h + 3.2, 0, 0.01, 1.6, C.red, 2.4, 4).rotation.y = pi / 4 }
    if (s.kind === 'museum') { for (let i = 0; i < 6; i++) cyl(g, -w / 2 + 2 + i * (w - 4) / 5, h / 2, d / 2 + 1.1, 0.45, h, C.white); box(g, 0, h + 0.5, d / 2 + 0.9, w, 0.8, 1.6, '#c6ccd4'); ball(g, 0, h + 0.2, 0, 4, 2.4, 4, '#7ac0c8') }
    if (s.kind === 'kiosk') { cyl(g, 0, h + 1, 0, 0.3, 1.4, '#e8b062', 0.01, 10); ball(g, 0, h + 2.2, 0, 1, 0.9, 1, '#ff9fc0'); ball(g, 0, h + 3.2, 0, 0.7, 0.65, 0.7, '#fff3d0') }
  }
  bake(g)
  return g
}

function tree(p: T.Object3D, t: Tree) {
  const g = group(p, t.x, heightAt(t.x, t.z), t.z)
  g.scale.setScalar(t.s)
  if (t.palm) {
    cyl(g, 0, 1.6, 0, 0.17, 3.2, '#b57b42', 0.26, 7)
    for (let i = 0; i < 6; i++) { const leaf = group(g, 0, 3.2, 0); leaf.rotation.y = i; ball(leaf, 1, -0.1, 0, 1.2, 0.12, 0.35, textured(i % 2 ? '#3fb06a' : '#57bd5c', 3), 8).rotation.z = -0.3 }
  } else {
    cyl(g, 0, 1.05, 0, 0.175, 2.1, '#975634', 0.26, 7)
    const green = ['#3f9e4f', '#5fb247', '#2c8a5c', '#84bf42']
    const seed = Math.abs(Math.round(t.x * 7 + t.z * 3))
    for (const [i, [x, y, z, r]] of ([[0, 2.9, 0, 1.15], [-0.8, 2.45, 0.1, 0.85], [0.75, 2.5, 0.4, 0.82], [0.3, 3.55, 0, 0.78], [-0.45, 3.3, -0.35, 0.7], [0.15, 2.45, -0.8, 0.78], [-0.15, 2.6, 0.75, 0.66]] as const).entries()) clump(g, x, y, z, r, green[(seed + i * 3) % 4], (seed + i) % 4)
    for (const q of [-1, 1]) line(g, [0, 1.6, 0], [q * 0.6, 2.4, q * 0.15], 0.07, '#8a5030')
  }
  blob(g, 0, 0, 4, 3.4, 0.1)
}

export interface CityView { buildings: { s: Solid; g: T.Group; faded: boolean }[]; props: Map<string, T.Group>; decor: T.Group; party: T.Group; concern: T.Group }

export function buildCity(scene: T.Scene): CityView {
  ground(scene)
  const chunks = Array.from({ length: 25 }, () => group(scene))
  const at = (x: number, z: number) => chunks[chunkOf(x, z)]
  // Road markings and crossings.
  for (const r of ROADS) for (let t = -184; t < 184; t += 4) {
    if (ROADS.some(o => Math.abs(t - o) < 9)) continue
    box(at(r, t), r, heightAt(r, t) + 0.05, t, 0.16, 0.02, 1.9, C.white).castShadow = false
    box(at(t, r), t, heightAt(t, r) + 0.05, r, 1.9, 0.02, 0.16, C.white).castShadow = false
  }
  for (const x of ROADS) for (const z of ROADS) for (const q of [-1, 1]) for (let n = -4; n <= 4; n += 2) {
    box(at(x, z), x + n, heightAt(x + n, z + q * 7.5) + 0.06, z + q * 7.5, 0.9, 0.02, 2, C.white).castShadow = false
    box(at(x, z), x + q * 7.5, heightAt(x + q * 7.5, z + n) + 0.06, z + n, 2, 0.02, 0.9, C.white).castShadow = false
  }
  // Kerbstones along the roads.
  for (const r of ROADS) for (let t = -182; t < 184; t += 4) {
    if (ROADS.some(o => Math.abs(t - o) < 10)) continue
    for (const q of [-1, 1]) {
      box(at(r + q * 6.1, t), r + q * 6.1, heightAt(r + q * 6.1, t) + 0.06, t, 0.24, 0.14, 3.94, '#e3e5e0').castShadow = false
      box(at(t, r + q * 6.1), t, heightAt(t, r + q * 6.1) + 0.06, r + q * 6.1, 3.94, 0.14, 0.24, '#e3e5e0').castShadow = false
    }
  }
  // Fruit store door and the treasure behind it.
  box(at(152, 149), 152, 0.1, 148.2, 3.4, 0.2, 2.4, '#d89a55')
  const buildings = city.solids.map(s => ({ s, g: building(scene, s), faded: false }))
  for (const t of city.trees) tree(at(t.x, t.z), t)

  // Street lamps.
  for (const x of ROADS) for (let z = -150; z <= 150; z += 30) {
    if (ROADS.some(o => Math.abs(z - o) < 14)) continue
    const p = at(x + 8.4, z), y = heightAt(x + 8.4, z)
    cyl(p, x + 8.4, y + 1.42, z, 0.075, 2.86, C.steel, 0.09, 6)
    box(p, x + 8.4, y + 2.95, z, 0.41, 0.56, 0.41, '#fffccd', 0.07)
    box(p, x + 8.4, y + 3.24, z, 0.53, 0.08, 0.53, C.navy)
  }
  // Flower beds, benches, parasols and district character.
  let seed = 3
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const free = (x: number, z: number) => roadDistance(x, z) > 11 && surfaceAt(x, z) !== 'water' && !city.solids.some(s => Math.abs(s.x - x) < s.w / 2 + 2 && Math.abs(s.z - z) < s.d / 2 + 2) && !Object.values(anchors).some(a => Math.hypot(a.x - x, a.z - z) < 7)
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 380 - 190, z = rnd() * 380 - 190
    if (!free(x, z)) continue
    const p = at(x, z), y = heightAt(x, z), area = districtAt(x, z)
    if (area === 'strand' && z > 108) {
      if (i % 2) { cyl(p, x, y + 1, z, 0.06, 2, C.white, 0.06, 6); cyl(p, x, y + 2.1, z, 0.05, 0.6, i % 4 === 1 ? C.red : C.blue, 1.5, 8); box(p, x + 1.2, y + 0.1, z, 0.8, 0.08, 1.7, i % 6 === 1 ? C.yellow : C.mint) }
      else ball(p, x, y + 0.15, z, 0.25, 0.18, 0.25, ['#ff8b38', C.white, '#57dafa'][i % 3], 8)
    } else if (area === 'hamn') {
      if (i % 3 === 0) { box(p, x, y + 0.5, z, 1, 1, 1, '#b5773c', 0.05); box(p, x + 1.05, y + 0.4, z + 0.2, 0.8, 0.8, 0.8, '#d89a55', 0.05) } else if (i % 3 === 1) cyl(p, x, y + 0.55, z, 0.45, 1.1, i % 2 ? '#3a87c8' : C.red, 0.45, 10)
    } else if (area === 'park' || area === 'backe') {
      box(p, x, y + 0.1, z, 2, 0.2, 2, '#7bbf55', 0.08)
      for (let k = 0; k < 6; k++) ball(p, x + Math.sin(k) * 0.7, y + 0.34, z + Math.cos(k * 2) * 0.7, 0.18, 0.18, 0.18, ['#fa557e', C.yellow, C.white, '#b48cff'][(i + k) % 4], 7)
    } else if (i % 2) {
      box(p, x, y + 0.35, z, 2.24, 0.52, 0.7, '#ad613c', 0.08)
      for (let k = -1; k <= 1; k++) { ball(p, x + k * 0.63, y + 0.75, z, 0.54, 0.4, 0.42, '#49b443', 9); ball(p, x + k * 0.63, y + 1.1, z + 0.1, 0.1, 0.1, 0.1, k ? C.yellow : '#fa557e', 7) }
    } else { box(p, x, y + 0.5, z, 1.8, 0.1, 0.55, '#ad613c'); box(p, x, y + 0.85, z - 0.26, 1.8, 0.4, 0.08, '#ad613c'); for (const q of [-1, 1]) box(p, x + q * 0.75, y + 0.25, z, 0.1, 0.5, 0.5, C.ink) }
  }
  // Picnic blanket, school yard, lookout telescope, park bridge rails, piers.
  const bro = at(-136, -45)
  for (const q of [-1, 1]) { box(bro, -136, 0.9, -45 + q * 6.6, 14, 0.14, 0.16, '#ad613c'); for (let i = -3; i <= 3; i++) box(bro, -136 + i * 2.2, 0.45, -45 + q * 6.6, 0.16, 0.95, 0.16, '#8a5524') }
  box(bro, -136, 0.05, -45, 13.5, 0.1, 12.5, '#d89a55')
  for (const [x, z, d] of [[-10, 208, 24], [-82, 206, 20]] as const) for (let i = 0; i < d; i += 1.4) box(at(x, z), x, 0.06, z - d / 2 + i, 9.6, 0.14, 1.2, i % 2.8 < 1 ? '#c98d4a' : '#d89a55')
  const look = at(170, -150)
  cyl(look, 170, heightAt(170, -150) + 0.7, -153, 0.09, 1.4, C.steel); cyl(look, 170, heightAt(170, -150) + 1.5, -153, 0.22, 1.4, C.navy).rotation.x = pi / 2 - 0.3
  // Factory yard with the fruit machine, seen from above.
  const fab = at(150, 140)
  cyl(fab, 150, 1.4, 132, 2.6, 2.8, '#8a6fae'); cyl(fab, 150, 3.2, 132, 1, 0.9, '#6cae4a', 1.6); for (let i = 0; i < 4; i++) ring(fab, 147.3, 1.4, 130.5 + i, 0.45, 0.13, C.yellow, 12).rotation.y = pi / 2
  box(fab, 138, 0.6, 130, 14, 0.3, 1.6, C.steel); for (let i = 0; i < 6; i++) ball(fab, 132 + i * 2.3, 1.1, 130, 0.45, 0.45, 0.45, '#a8c534', 9)
  // Passage gate posts and arrow.
  for (const x of [103, 115]) { box(at(109, 58), x, 1.8, 58, 1.6, 3.6, 1.6, '#7d5f4c', 0.2); ball(at(109, 58), x, 3.9, 58, 0.4, 0.4, 0.4, C.yellow) }
  // Station forecourt: flag and helipads.
  const front = at(-30, -20)
  line(front, [-44, 0, -24], [-44, 6, -24], 0.1, C.steel); box(front, -42.8, 5.4, -24, 2.4, 1.2, 0.06, C.blue); box(front, -43.3, 5.4, -24, 0.3, 1.22, 0.08, C.yellow); box(front, -42.8, 5.4, -24, 2.42, 0.25, 0.08, C.yellow)
  for (const p of Object.values(pads)) { const c = at(p!.x, p!.z); cyl(c, p!.x, 0.04, p!.z, 4.6, 0.05, '#7d8ea8', 4.6, 32); ring(c, p!.x, 0.09, p!.z, 3.8, 0.14, C.yellow, 40).rotation.x = pi / 2; label(c, 'H', p!.x, 0.1, p!.z, 5, 3, C.white).rotation.x = -pi / 2 }
  // Hills around the town.
  for (let q of [-1, 1]) for (let k = -4; k <= 4; k++) {
    const h = 8 + 5 * (1 + Math.sin(k * 2.3 + q))
    ball(at(q * 219, k * 45), -238, 0, k * 52, 26, h, 30, '#74bb78', 10)
    ball(at(k * 45, -219), k * 52, 0, -238, 30, h, 26, q < 0 ? '#68ad6c' : '#80c684', 10)
  }
  chunks.forEach(c => bake(c))

  for (const x of secrets) { const g = group(scene, x.x, heightAt(x.x, x.z), x.z); g.userData.secret = x.id }
  const props = new Map<string, T.Group>()
  for (const o of city.props) {
    const g = group(scene, o.x, heightAt(o.x, o.z), o.z)
    if (o.kind === 'cone') { box(g, 0, 0.05, 0, 0.6, 0.1, 0.6, C.ink); cyl(g, 0, 0.5, 0, 0.06, 0.9, '#ff6a2a', 0.25, 10); cyl(g, 0, 0.5, 0, 0.15, 0.18, C.white, 0.18, 10) }
    else if (o.kind === 'mailbox') { box(g, 0, 0.4, 0, 0.12, 0.8, 0.12, C.steel); box(g, 0, 0.98, 0, 0.55, 0.45, 0.4, '#f2cf1d', 0.15) }
    else if (o.kind === 'box') { box(g, 0, 0.4, 0, 0.8, 0.8, 0.8, '#c98d4a', 0.04); box(g, 0, 0.81, 0, 0.82, 0.02, 0.16, '#8a5524') }
    else if (o.kind === 'fence') { for (let i = -2; i <= 2; i++) box(g, i * 0.34, 0.4, 0, 0.14, 0.8, 0.08, C.white); box(g, 0, 0.55, 0, 1.7, 0.1, 0.1, C.white) }
    else { cyl(g, 0, 0.9, 0, 0.05, 1.8, C.steel, 0.05, 8); box(g, 0, 1.9, 0, 0.7, 0.7, 0.1, C.blue, 0.06); star(g, 0, 1.9, 0.07, 0.22) }
    bake(g)
    props.set(o.id, g)
  }
  // City mood: festival bunting returns when safety is high; a concerned corner when it is low.
  const party = group(scene), concern = group(scene), decor = group(scene)
  for (let i = 0; i < 40; i++) { const x = 8 + i * 0.9; box(party, x, 4.6 - Math.sin((i % 10) / 9 * pi) * 0.8, -10, 0.5, 0.6, 0.04, ['#ef354a', C.yellow, '#45c46a', '#2b84ff'][i % 4]); box(party, -10, 4.6 - Math.sin((i % 10) / 9 * pi) * 0.8, x, 0.04, 0.6, 0.5, ['#ef354a', C.yellow, '#45c46a', '#2b84ff'][i % 4]) }
  for (let i = 0; i < 8; i++) { const x = -20 + i * 5, z = -9.5; ball(party, x, 5.4 + (i % 3) * 0.4, z, 0.45, 0.55, 0.45, ['#ff5a8a', C.yellow, '#57dafa'][i % 3], 10); line(party, [x, 3.4, z], [x, 5, z], 0.02, C.steel) }
  for (let i = 0; i < 9; i++) box(concern, -18 + i * 1.7, 0.3, 11, 0.7, 0.5, 0.7, i % 2 ? '#a9793f' : '#8a8f99', 0.05)
  bake(party); bake(concern)
  return { buildings, props, decor, party, concern }
}
