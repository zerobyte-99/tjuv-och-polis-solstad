/** Procedural toy-style geometry. Static parts are baked into one vertex-coloured mesh to keep draw calls low. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { applyFinish, finishFor, type Finish } from './finish'

export const pi = Math.PI, TAU = Math.PI * 2
export const C = { white: '#fbfbf4', ink: '#122642', steel: '#50637a', navy: '#0a3466', blue: '#116bff', yellow: '#ffe24b', glass: '#163a56', red: '#f34147', mint: '#16ab97' }

const geos = new Map<string, T.BufferGeometry>()
const mats = new Map<string, T.MeshStandardMaterial>()
const textures = new Map<string, T.CanvasTexture>()
export const vertexMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.03 })
export const fadedMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, opacity: 0.22, depthWrite: false })
/** For vehicles. In the city only these reflect the sky, which keeps the per-pixel cost small. */
export const shinyMaterial = vertexMaterial.clone()
shinyMaterial.envMapIntensity = 0.55
for (const m of [vertexMaterial, fadedMaterial, shinyMaterial]) applyFinish(m)
export function shine(o: T.Object3D) {
  o.traverse(child => { const m = child as T.Mesh; if (m.isMesh && m.material === vertexMaterial) m.material = shinyMaterial })
}

export function mat(c: string | T.Material): T.Material {
  if (typeof c !== 'string') return c
  let m = mats.get(c)
  if (!m) {
    const [gloss, metal] = finishFor(c)
    mats.set(c, (m = new T.MeshStandardMaterial({ color: c, roughness: 0.66 - gloss * 0.52, metalness: metal * 0.7 })))
    m.userData.finish = finishFor(c)
  }
  return m
}
/** A colour with procedural detail: 1 plaster, 2 brick, 3 leaves. */
export function textured(c: string, detail: number): T.Material {
  const key = c + '/' + detail
  let m = mats.get(key)
  if (!m) { mats.set(key, (m = new T.MeshStandardMaterial({ color: c, roughness: 0.82 }))); m.userData.finish = [0, 0, detail] }
  return m
}
/** An irregular clump of foliage. */
export function clump(p: T.Object3D, x: number, y: number, z: number, r: number, c: string, variant: number) {
  const m = mesh(p, geometry('clump' + variant, () => {
    const source = new T.IcosahedronGeometry(1, 1)
    source.deleteAttribute('uv'); source.deleteAttribute('normal')
    const g = mergeVertices(source), at = g.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const k = 1 + 0.2 * Math.sin(at.getX(i) * 7 + variant * 2) * Math.cos(at.getY(i) * 5 + variant) + 0.12 * Math.sin(at.getZ(i) * 11)
      at.setXYZ(i, at.getX(i) * k, at.getY(i) * k, at.getZ(i) * k)
    }
    g.computeVertexNormals()
    return g
  }), textured(c, 3), x, y, z)
  m.scale.set(r, r * 1.05, r)
  return m
}
function geometry<G extends T.BufferGeometry>(key: string, make: () => G): G {
  let g = geos.get(key)
  if (!g) geos.set(key, (g = make()))
  return g as G
}
export function group(p: T.Object3D, x = 0, y = 0, z = 0): T.Group {
  const g = new T.Group()
  g.position.set(x, y, z)
  p.add(g)
  return g
}
export function mesh(p: T.Object3D, g: T.BufferGeometry, c: string | T.Material, x = 0, y = 0, z = 0): T.Mesh {
  const m = new T.Mesh(g, mat(c))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  p.add(m)
  return m
}
export function box(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string | T.Material, r = 0) {
  return mesh(p, geometry(`b${w}/${h}/${d}/${r}`, () => (r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w / 2, h / 2, d / 2, r)) : new T.BoxGeometry(w, h, d))), c, x, y, z)
}
export function ball(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string | T.Material, seg = 14) {
  const m = mesh(p, geometry('s' + seg, () => new T.SphereGeometry(1, seg, Math.max(6, seg * 0.65 | 0))), c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function cyl(p: T.Object3D, x: number, y: number, z: number, r: number, h: number, c: string | T.Material, r2 = r, n = 18) {
  return mesh(p, geometry(`c${r}/${h}/${r2}/${n}`, () => new T.CylinderGeometry(r, r2, h, n)), c, x, y, z)
}
export function ring(p: T.Object3D, x: number, y: number, z: number, r: number, t: number, c: string | T.Material, n = 36) {
  return mesh(p, geometry(`r${r}/${t}/${n}`, () => new T.TorusGeometry(r, t, 6, n)), c, x, y, z)
}
export function line(p: T.Object3D, a: [number, number, number], b: [number, number, number], t: number, c: string) {
  const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from)
  const len = d.length(), mid = from.addScaledVector(d, 0.5)
  const m = cyl(p, mid.x, mid.y, mid.z, t, Math.round(len * 1000) / 1000, c, t, 8)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
  return m
}
export function star(p: T.Object3D, x: number, y: number, z: number, size: number, c: string | T.Material = C.yellow) {
  const m = mesh(p, geometry('star', () => {
    const s = new T.Shape()
    for (let i = 0; i < 10; i++) { const a = i * pi / 5, r = i % 2 ? 0.46 : 1; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r) }
    s.closePath()
    return new T.ExtrudeGeometry(s, { depth: 0.13, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 1 })
  }), c, x, y, z)
  m.scale.setScalar(size)
  return m
}
export function shield(p: T.Object3D, x: number, y: number, z: number, r: number, rim: string = C.yellow) {
  const g = group(p, x, y, z)
  g.scale.setScalar(r)
  for (const [a, c, b] of [[1, rim, 0], [0.85, C.navy, 0.085]] as [number, string, number][]) {
    const m = mesh(g, geometry('shield', () => {
      const s = new T.Shape()
      s.moveTo(-0.7, 0.67); s.lineTo(0, 0.82); s.lineTo(0.7, 0.67)
      s.quadraticCurveTo(0.83, -0.4, 0, -0.87); s.quadraticCurveTo(-0.83, -0.4, -0.7, 0.67)
      return new T.ExtrudeGeometry(s, { depth: 0.07, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 1 })
    }), c, 0, 0, b)
    m.scale.setScalar(a)
  }
  star(g, 0, 0.03, 0.19, 0.52, rim)
  return g
}
export function texture(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  let t = textures.get(key)
  if (!t) {
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    paint(canvas.getContext('2d')!, w, h)
    t = new T.CanvasTexture(canvas)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    textures.set(key, t)
  }
  return t
}
const decals = new Map<string, T.MeshBasicMaterial>()
export function decal(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, key: string, t: T.Texture, rot = 0) {
  let m = decals.get(key)
  if (!m) decals.set(key, (m = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: T.DoubleSide })))
  const q = mesh(p, geometry('plane', () => new T.PlaneGeometry()), m, x, y, z)
  q.scale.set(w, h, 1)
  q.rotation.y = rot
  q.castShadow = false
  return q
}
export function label(p: T.Object3D, text: string, x: number, y: number, z: number, w: number, h: number, color: string = C.white, rot = 0) {
  const key = 'l' + text + color
  return decal(p, x, y, z, w, h, key, texture(key, 512, 128, (c, width) => {
    c.fillStyle = color
    c.font = '900 109px Barlow, sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(text, width / 2, 66, 501)
  }), rot)
}
/** Soft contact shadow. */
export function blob(p: T.Object3D, x: number, z: number, w: number, d: number, y = 0.02) {
  const q = decal(p, x, y, z, w, d, 'ao', texture('ao', 64, 64, c => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32)
    g.addColorStop(0, '#071c39a0'); g.addColorStop(0.6, '#071c3940'); g.addColorStop(1, '#071c3900')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  }))
  q.rotation.x = -pi / 2
  return q
}

const tint = new T.Color()
/**
 * Merge every opaque static mesh below g into one vertex-coloured mesh.
 * Meshes marked keep, transparent meshes and groups marked part (animated pivots) stay separate.
 */
export function bake(g: T.Group): T.Group {
  g.updateWorldMatrix(true, true)
  const inverse = g.matrixWorld.clone().invert(), list: T.Mesh[] = [], parts: T.Group[] = []
  const visit = (o: T.Object3D) => {
    for (const child of o.children) {
      if (child.userData.part) { parts.push(child as T.Group); continue }
      const m = child as T.Mesh
      if (m.isMesh && !m.userData.keep) {
        const material = m.material as T.MeshStandardMaterial
        if (!material.transparent && !(material.emissiveIntensity > 0 && material.emissive?.getHex())) list.push(m)
      }
      visit(child)
    }
  }
  visit(g)
  if (list.length) {
    const sources = list.map(m => {
      const source = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      source.applyMatrix4(inverse.clone().multiply(m.matrixWorld))
      const n = source.getAttribute('position').count
      let colors = source.getAttribute('color') as T.BufferAttribute | undefined
      let surf = source.getAttribute('aSurf') as T.BufferAttribute | undefined
      const baked = m.material === vertexMaterial || m.material === fadedMaterial || m.material === shinyMaterial
      if (!baked || !colors || !surf) {
        const material = m.material as T.MeshStandardMaterial, finish = (material.userData.finish as Finish | undefined) ?? [0, 0, 0]
        tint.copy(material.color)
        colors = new T.BufferAttribute(new Float32Array(n * 3), 3)
        surf = new T.BufferAttribute(new Float32Array(n * 3), 3)
        for (let i = 0; i < n; i++) { colors.setXYZ(i, tint.r, tint.g, tint.b); surf.setXYZ(i, ...finish) }
      }
      const out = new T.BufferGeometry()
      out.setAttribute('position', source.getAttribute('position'))
      out.setAttribute('normal', source.getAttribute('normal'))
      out.setAttribute('color', colors)
      out.setAttribute('aSurf', surf)
      m.removeFromParent()
      return out
    })
    const merged = mergeGeometries(sources, false)!
    merged.userData.own = true
    mesh(g, merged, vertexMaterial)
    sources.forEach(s => s.dispose())
  }
  for (const part of parts) bake(part)
  return g
}
/** An animated pivot that keeps its own mesh after baking. */
export function part(p: T.Object3D, x = 0, y = 0, z = 0) {
  const g = group(p, x, y, z)
  g.userData.part = true
  return g
}
/** Free geometry owned by a discarded object. Shared caches are kept for reuse. */
export function release(o: T.Object3D) {
  o.traverse(child => {
    const m = child as T.Mesh
    if (m.isMesh && m.geometry.userData.own) m.geometry.dispose()
  })
  o.removeFromParent()
}
export function disposeCaches() {
  geos.forEach(g => g.dispose()); geos.clear()
  textures.forEach(t => t.dispose()); textures.clear()
  mats.forEach(m => m.dispose()); mats.clear()
  decals.forEach(m => m.dispose()); decals.clear()
}
