/** The three police vehicles. Every garage choice changes visible geometry, motion, sound or ability. */
import * as T from 'three'
import { C, pi, group, part, box, ball, cyl, ring, line, star, label, blob, bake } from './kit'
import type { Vehicle } from '../game/rules'
import type { Build } from '../sim/state'

export const paints = ['#1165ef', '#00ab94', '#ff6736', '#9a4ff4', '#ef4480', '#233757', '#86d61f']
export const paintNames = ['Blå', 'Turkos', 'Orange', 'Lila', 'Rosa', 'Midnattsblå', 'Lime']
export type Flags = Set<string>
export interface Rig extends T.Group {
  userData: { wheels: T.Group[]; steer: T.Group[]; rotors: { g: T.Group; axis: 'x'|'y' }[]; duck: T.Group|null; flag: T.Group|null; radar: T.Group|null; leds: T.Mesh[]; brakes: T.Mesh[]; reverse: T.Mesh[]; body: T.Group; kind: Vehicle; beam: T.Mesh|null }
}

const glow = (c: string, i = 0.5) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i })
function lamp(rig: Rig, list: T.Mesh[], p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
  const m = box(p, x, y, z, w, h, d, glow(c), 0.03)
  m.userData.keep = true
  m.userData.own = true
  list.push(m)
  return m
}
const trims = [['#bccddd', C.yellow], ['#ffd23f', C.white], ['#2b3a55', '#57dafa']]
function tire(rig: Rig, p: T.Object3D, x: number, y: number, z: number, r: number, trim: number, stars: boolean) {
  const hub = part(p, x, y, z), wheel = group(hub)
  wheel.rotation.z = pi / 2
  cyl(wheel, 0, 0, 0, r, 0.316, '#132036', r, 24)
  for (const q of [-1, 1]) {
    cyl(wheel, 0, q * 0.158, 0, r * 0.76, 0.029, '#536882')
    cyl(wheel, 0, q * 0.18, 0, r * 0.62, 0.018, C.ink)
    for (let a = 0; a < pi; a += pi / (trim === 1 ? 3 : 5)) box(wheel, 0, q * 0.19, 0, r * 1.1, 0.035, trim === 2 ? 0.1 : 0.057, trims[trim][0], 0.012).rotation.y = a
    cyl(wheel, 0, q * 0.21, 0, r * 0.22, 0.035, trims[trim][1])
    if (stars) { const s = star(wheel, 0, q * 0.235, 0, r * 0.4, C.yellow); s.rotation.x = -q * pi / 2 }
  }
  rig.userData.wheels.push(hub)
  return hub
}

function lightbar(rig: Rig, p: T.Object3D, y: number, z: number, kind: number, width: number) {
  box(p, 0, y - 0.11, z, width, 0.12, 0.33, C.ink, 0.05)
  if (kind === 0) for (const q of [-1, 1]) lamp(rig, rig.userData.leds, p, q * width * 0.25, y, z, width * 0.46, 0.166, 0.313, '#148fff')
  else if (kind === 1) for (let i = 0; i < 6; i++) lamp(rig, rig.userData.leds, p, (i - 2.5) * width * 0.165, y, z, width * 0.14, 0.13, 0.28, '#148fff')
  else for (const q of [-1, 1]) { const s = star(p, q * width * 0.28, y + 0.05, z, 0.22, glow('#148fff')); s.userData.keep = true; rig.userData.leds.push(s) }
}

export function vehicle(p: T.Object3D, kind: Vehicle, b: Build, has: Flags = new Set()): Rig {
  const g = group(p) as Rig
  g.userData = { wheels: [], steer: [], rotors: [], duck: null, flag: null, radar: null, leds: [], brakes: [], reverse: [], body: g, kind, beam: null }
  const c = paints[b.paint] ?? paints[0]
  const accent = b.style === 1 ? '#6dffdb' : b.style === 2 ? '#ff8b38' : C.yellow
  const stars = has.has('starRims')
  if (kind === 'car') {
    for (const q of [-1, 1]) for (const z of [-1.34, 1.34]) {
      const hub = tire(rig(), g, q * 1.003, 0.46, z, b.style === 2 ? 0.496 : 0.454, b.trim, stars)
      if (z > 0) g.userData.steer.push(hub)
      box(g, q * 1.02, 0.86, z, 0.2, 0.16, 1.14, C.ink, 0.07)
    }
    box(g, 0, 0.64, 0, 2.1, 0.57, 4.14, c, 0.23)
    box(g, 0, 0.998, 0, 2.12, 0.56, 4.17, C.white, 0.21)
    box(g, 0, 1.45, -0.22, 1.88, 0.97, 2.72, C.glass, 0.34)
    box(g, 0, 1.88, -0.25, 1.85, 0.22, 2.38, c, 0.11)
    box(g, 0, 1.252, 1.5, 1.8, 0.11, 0.88, c, 0.053)
    box(g, 0, 0.79, 2.079, 1.84, 0.38, 0.096, C.ink, 0.08)
    box(g, 0, 0.524, 2.04, 2.03, 0.17, 0.21, C.steel, 0.07)
    box(g, 0, 1, -2.059, 1.9, 0.27, 0.096, C.ink, 0.05)
    for (const q of [-1, 1]) {
      const side = group(g, 1.05 * q, 0, 0)
      side.rotation.y = q * pi / 2
      box(side, 0, 0.94, 0, 3.8, 0.35, 0.04, c, 0.02)
      box(side, 0, 1.13, 0, 3.58, 0.068, 0.035, accent)
      for (let i = 0; i < 5; i++) box(side, q * (0.92 + i * 0.17), 0.942, 0.028, 0.125, 0.32, 0.029, accent, 0.01).rotation.z = q * -0.38
      label(side, 'POLIS', 0, 0.947, 0.05, 1.25, 0.285, C.white)
      if (b.decal === 1) for (let i = 0; i < 3; i++) star(side, -q * (0.9 + i * 0.36), 0.95, 0.04, 0.12, C.white)
      if (b.decal === 2) for (let i = 0; i < 6; i++) box(side, -q * (0.75 + i * 0.2), 0.86 + (i % 2) * 0.16, 0.04, 0.17, 0.16, 0.02, i % 2 ? C.white : C.ink)
      if (has.has('starDecal')) star(side, -q * 0.62, 0.94, 0.07, 0.16, '#ffd23f')
      box(side, 0, 1.527, -0.12, 0.099, 0.65, 0.058, C.ink, 0.02)
      box(side, -q * 0.95, 1.42, 0.04, 0.3, 0.16, 0.28, c, 0.075)
      box(side, q * 0.285, 1.234, 0.002, 0.22, 0.04, 0.044, C.ink, 0.02)
      box(g, q * 0.704, 1.017, 2.059, 0.55, 0.18, 0.096, '#ccfcff', 0.06)
      lamp(g as Rig, g.userData.leds, g, q * 0.356, 0.829, 2.148, 0.22, 0.085, 0.044, '#148fff')
      lamp(g, g.userData.brakes, g, q * 0.726, 1.035, -2.124, 0.41, 0.13, 0.08, C.red)
      lamp(g, g.userData.reverse, g, q * 0.4, 1.035, -2.124, 0.16, 0.1, 0.08, '#dfe8ff')
      box(g, q * 0.616, 2, -0.25, 0.075, 0.075, 1.88, C.steel, 0.029)
      if (b.armor) {
        box(g, q * 1.04, 0.552, 0, 0.17, 0.155 + b.armor * 0.06, 1.87, C.steel, 0.055)
        if (b.armor === 2) for (const z of [-1.31, 1.31]) box(g, q * 1.063, 1.001, z, 0.17, 0.183, 0.9, C.steel, 0.06)
        box(g, 0.512 * q, 0.682, 2.207, 0.114, 0.59, 0.133, C.steel, 0.044)
      }
      box(g, q * 0.916, 1.53, 0.731, 0.076, 0.577, 0.083, c, 0.033).rotation.x = 0.29
      for (let j = 0; j < 3; j++) box(g, q * (0.113 + j * 0.126), 0.768, 2.139, 0.058, 0.206, 0.038, C.steel, 0.013)
      box(g, q * 0.48, 1.724, 1.135, 0.505, 0.042, 0.034, '#306080', 0.014).rotation.z = q * -0.09
    }
    label(g, 'POLIS', 0, 1.324, 1.5, 1.2, 0.35, C.white).rotation.x = -pi / 2
    label(g, 'POLIS', 0, 1.541, -1.594, 1.06, 0.27, C.white, pi)
    box(g, 0, 0.694, -2.103, 0.812, 0.188, 0.08, C.white, 0.03)
    label(g, 'SOL  01', 0, 0.697, -2.148, 0.648, 0.147, C.ink, pi)
    if (b.armor) box(g, 0, 0.542, 2.19, 1.52, 0.128, 0.161, C.steel, 0.05)
    if (b.armor === 2) box(g, 0, 0.94, 2.192, 1.46, 0.11, 0.13, C.steel, 0.04)
    if (b.style === 1) box(g, 0, 1.3, -2.12, 1.95, 0.08, 0.34, c, 0.03)
    if (b.style === 2) for (const q of [-1, 1]) box(g, q * 0.99, 0.42, 0, 0.3, 0.09, 1.7, C.ink, 0.03)
    if (b.extraA) { box(g, 0, 1.94, -1.62, 2.05, 0.09, 0.42, C.ink, 0.04); for (const q of [-1, 1]) box(g, q * 0.8, 1.83, -1.55, 0.09, 0.2, 0.09, C.ink) } // spoiler
    if (b.extraB) { // rescue rack
      for (const z of [-0.95, -0.5]) box(g, 0, 2.08, z, 1.6, 0.06, 0.08, C.steel)
      box(g, -0.42, 2.19, -0.72, 0.5, 0.18, 0.6, C.red, 0.06); box(g, -0.42, 2.29, -0.72, 0.3, 0.02, 0.09, C.white); box(g, -0.42, 2.29, -0.72, 0.09, 0.021, 0.3, C.white)
      ring(g, 0.45, 2.17, -0.72, 0.22, 0.08, '#ff8b38', 16).rotation.x = pi / 2
    }
    lightbar(g, g, 2.18, 0.05, b.lightbar === 2 && !has.has('starBar') ? 0 : b.lightbar, 1.5)
    if (b.lamps) for (const q of [-1, 1]) for (const x of [0.28, 0.57]) {
      cyl(g, q * x, 1.98, 0.844, 0.119, 0.135, C.ink).rotation.x = pi / 2
      const d = cyl(g, q * x, 1.98, 0.919, 0.089, 0.02, glow('#fffada', 0.9)); d.rotation.x = pi / 2; d.userData.keep = true
    }
    if (has.has('cherry')) { ball(g, 0, 2.62, -0.2, 0.3, 0.3, 0.3, '#d81f45'); line(g, [0, 2.85, -0.2], [0.2, 3.2, -0.3], 0.035, '#3a8a2f') }
  } else if (kind === 'bike') {
    const front = part(g, 0, 0, 0.56)
    tire(g, front, 0, 0.44, 0.38, 0.43, b.trim, stars)
    tire(g, g, 0, 0.44, -0.94, b.extraB ? 0.47 : 0.43, b.trim, stars)
    g.userData.steer.push(front)
    for (const q of [-1, 1]) {
      line(front, [q * 0.177, 0.45, 0.38], [q * 0.177, 1.39, -0.03], 0.063, C.steel)
      line(front, [0, 1.35, 0], [q * 0.6, 1.38, -0.21], 0.045, C.ink)
      ball(front, q * 0.55, 1.456, -0.15, 0.13, 0.092, 0.057, C.glass)
      line(g, [q * 0.177, 0.44, -0.94], [q * 0.177, 0.59, 0], 0.09, C.steel)
      for (let i = 0; i < 4; i++) ring(g, q * 0.23, 0.56 + i * 0.07, -0.78 + i * 0.02, 0.09, 0.022, C.yellow, 10).rotation.x = pi / 2
      if (b.extraA) { // side cases
        box(g, q * 0.46, 0.82, -0.72, 0.4, 0.52, 0.8, C.white, 0.094)
        box(g, q * 0.46, 0.81, -0.724, 0.415, 0.19, 0.804, c, 0.04)
        label(g, 'POLIS', q * 0.68, 0.805, -0.72, 0.6, 0.16, C.white, q * pi / 2)
      } else box(g, q * 0.3, 0.88, -0.66, 0.16, 0.3, 0.6, c, 0.07)
      box(g, q * 0.34, 0.77, 0.05, 0.098, 0.25, 0.45, C.steel, 0.034)
      lamp(g, g.userData.leds, g, q * 0.32, 1.103, 0.685, 0.144, 0.1, 0.16, '#148fff')
      if (b.armor) line(g, [q * 0.38, 0.41, 0], [q * (0.42 + 0.08 * b.armor), 1.03, 0.5], 0.055, C.steel)
      if (b.armor === 2) box(g, q * 0.425, 0.759, -0.043, 0.18, 0.399, 0.781, C.steel, 0.069)
      if (b.style === 2) line(g, [q * 0.3, 0.5, 0.2], [q * 0.3, 0.5, 0.9], 0.05, '#ff8b38')
    }
    box(g, 0, 0.696, 0, 0.62, 0.532, 1.39, C.ink, 0.135)
    box(g, 0, 1.043, -0.377, 0.59, 0.205, 1.05, C.ink, 0.095)
    ball(g, 0, 1.14, 0.224, 0.36, 0.25, 0.462, c)
    box(g, 0, 1.132, 0.715, 0.664, 0.37, 0.474, c, 0.112)
    box(g, 0, 1.423, 0.74, 0.581, b.style === 1 ? 0.3 : 0.437, 0.14, C.glass, 0.06).rotation.x = -0.3
    box(g, 0, 1.175, 0.959, 0.437, 0.177, 0.056, C.white, 0.026)
    box(g, 0, 1.078, -0.946, 0.667, 0.311, 0.53, c, 0.1)
    box(g, 0, 1.12, 0.985, 0.3, 0.06, 0.02, accent)
    lamp(g, g.userData.brakes, g, 0, 1.06, -1.22, 0.3, 0.1, 0.06, C.red)
    lamp(g, g.userData.leds, g, 0, 1.303, -0.94, b.lightbar === 1 ? 0.2 : 0.44, 0.13, 0.2, '#148fff')
    if (b.lightbar === 1) for (const q of [-1, 1]) lamp(g, g.userData.leds, g, q * 0.24, 1.3, -0.94, 0.16, 0.12, 0.18, '#148fff')
    if (b.lightbar === 2 && has.has('starBar')) { const s = star(g, 0, 1.55, -0.94, 0.17, glow('#148fff')); s.userData.keep = true; g.userData.leds.push(s) }
    if (b.decal) for (const q of [-1, 1]) { const d = star(g, q * 0.33, 1.13, 0.72, 0.13, b.decal === 1 ? C.white : C.yellow); d.rotation.y = q * pi / 2 }
    if (has.has('starDecal')) star(g, 0, 1.4, 0.24, 0.14, '#ffd23f').rotation.x = -pi / 2
    if (b.lamps) for (const q of [-1, 1]) { const m = ball(g, q * 0.238, 0.999, 0.947, 0.074, 0.075, 0.054, glow('#fff3a0', 0.9)); m.userData.keep = true }
    if (has.has('mailBag')) { box(g, -0.62, 0.95, -0.35, 0.22, 0.38, 0.42, '#e8c020', 0.08); line(g, [-0.62, 1.12, -0.35], [-0.2, 1.15, -0.35], 0.025, '#7c4a1c') }
    if (has.has('picnic')) { box(g, 0, 1.42, -1.05, 0.56, 0.3, 0.42, '#b5773c', 0.08); ring(g, 0, 1.6, -1.05, 0.2, 0.03, '#8a5524', 14) }
  } else {
    ball(g, 0, 1.222, 0.24, 1.026, 0.99, 1.565, c, 24)
    ball(g, 0, 1.504, 0.665, 0.984, 0.77, 1.203, C.glass, 24)
    ball(g, 0, 0.899, 0.47, 1.046, 0.59, 1.364, C.white, 24)
    box(g, 0, 1.222, -1.982, 0.359, 0.414, 2.892, c, 0.158)
    box(g, 0, 1.61, -3.22, 0.164, 1.28, 0.624, c, 0.08).rotation.x = -0.26
    box(g, 0, 1.29, -2.86, b.style === 1 ? 2.2 : 1.7, 0.09, 0.416, accent, 0.04)
    box(g, 0, 2.013, -0.27, 1.27, 0.41, 1.35, c, 0.17)
    cyl(g, 0, 2.394, -0.068, 0.148, 0.436, C.steel)
    const r = part(g, 0, 2.636, -0.068)
    g.userData.rotors.push({ g: r, axis: 'y' })
    for (let a = 0; a < pi; a += pi / 2) {
      const arm = group(r)
      arm.rotation.y = a
      box(arm, 0, 0, 0, 6.99, 0.062, 0.197, C.ink, 0.03)
      for (const q of [-1, 1]) box(arm, q * 3.31, 0.004, 0, 0.247, 0.067, 0.201, trims[b.trim][1])
    }
    ring(g, 0.122, 1.617, -3.314, 0.48, 0.066, C.white).rotation.y = pi / 2
    const tail = part(g, 0.167, 1.617, -3.314)
    tail.rotation.z = pi / 2
    g.userData.rotors.push({ g: tail, axis: 'x' })
    for (let a = 0; a < pi; a += pi / 2) { const blade = group(tail); blade.rotation.y = a; box(blade, 0, 0, 0, 0.865, 0.044, 0.069, C.ink, 0.02) }
    for (const q of [-1, 1]) {
      box(g, q * 0.839, 0.112, 0.02, 0.15, 0.19, 2.64, C.steel, 0.068)
      for (const z of [-0.61, 0.812]) line(g, [q * 0.841, 0.097, z], [q * 0.483, 0.794, z], 0.085, C.steel)
      box(g, q * 0.984, 1.08, 0.15, 0.15, 0.47, 1.29, c, 0.063)
      label(g, 'POLIS', q * 1.07, 1.087, 0.147, 1.1, 0.3, C.white, q * pi / 2)
      lamp(g, g.userData.leds, g, q * 0.756, 1.015, 1.305, 0.16, 0.12, 0.139, '#148fff')
      if (b.armor) box(g, q * 0.881, 0.66, 0.16, 0.251, 0.17 + 0.116 * b.armor, 1.61, C.steel, 0.09)
      if (b.extraA) ball(g, q * 0.86, 0.12, 0.02, 0.3, 0.27, 1.45, '#ff8b38') // floats
      if (b.decal) star(g, q * 0.99, 1.4, 0.2, 0.17, b.decal === 1 ? C.white : C.yellow).rotation.y = q * pi / 2
      if (has.has('starDecal')) star(g, q * 0.4, 1.75, -0.9, 0.16, '#ffd23f').rotation.y = q * pi / 2
    }
    if (b.extraB) { cyl(g, 0.9, 1.76, 0.1, 0.16, 0.34, C.steel).rotation.x = pi / 2; line(g, [0.93, 1.75, 0.2], [0.93, 1.2, 0.35], 0.025, C.ink); ring(g, 0.93, 1.1, 0.36, 0.1, 0.03, C.yellow, 12) } // winch
    lightbar(g, g, 2.29, 0.35, b.lightbar === 2 && !has.has('starBar') ? 0 : b.lightbar, 0.9)
    if (b.lamps) { const m = ball(g, 0, 0.673, 1.582, 0.208, 0.212, 0.211, glow('#fff9b8', 0.9)); m.userData.keep = true }
    if (has.has('searchlight')) {
      cyl(g, 0, 0.3, 0.9, 0.22, 0.22, C.steel)
      const beam = new T.Mesh(new T.ConeGeometry(4.5, 23, 20, 1, true), new T.MeshBasicMaterial({ color: '#fff7b0', transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide }))
      beam.geometry.userData.own = true
      beam.position.set(0, -11.2, 0.9)
      g.add(beam)
      g.userData.beam = beam
    }
  }
  const top = { car: 2.002, bike: 1.245, heli: 1.659 }[kind], back = { car: -0.788, bike: -0.927, heli: -2.523 }[kind]
  if (b.flag) {
    const flag = part(g, kind === 'heli' ? 0 : 0.44, top - (kind === 'heli' ? 0.45 : 0.16), back)
    line(flag, [0, 0, 0], [0, 0.99, 0], 0.023, C.ink)
    if (has.has('rainbowFlag')) for (const [i, col] of ['#ef354a', '#ff8b38', '#ffe24b', '#45c46a', '#2b84ff', '#9a4ff4'].entries()) box(flag, 0, 0.95 - i * 0.055, -0.28, 0.035, 0.055, 0.56, col)
    else { box(flag, 0, 0.86, -0.196, 0.037, 0.262, 0.44, C.blue, 0.013); box(flag, 0, 0.85, -0.196, 0.045, 0.058, 0.446, C.yellow); box(flag, 0, 0.85, -0.132, 0.045, 0.27, 0.058, C.yellow) }
    g.userData.flag = flag
  }
  if (b.duck) {
    const d = part(g, 0, kind === 'heli' ? 2.24 : top + 0.024, kind === 'car' ? -0.852 : kind === 'bike' ? -0.61 : -0.75)
    if (kind !== 'car') d.scale.setScalar(0.68)
    ball(d, 0, 0.152, 0, 0.256, 0.172, 0.323, '#ffcd17')
    ball(d, 0, 0.347, 0.122, 0.207, 0.209, 0.204, '#ffdc1c')
    ball(d, 0, 0.31, 0.307, 0.136, 0.065, 0.114, '#ff7320')
    for (const q of [-1, 1]) ball(d, q * 0.093, 0.384, 0.296, 0.026, 0.032, 0.021, C.ink, 8)
    cyl(d, 0, 0.528, 0.12, 0.162, 0.083, C.navy)
    star(d, 0, 0.54, 0.287, 0.051)
    g.userData.duck = d
  }
  if (kind === 'heli' && b.duck) g.userData.duck!.position.set(0, 2.2, -0.85)
  if (b.radar) {
    const r = part(g, kind === 'heli' ? 0 : -0.449, kind === 'heli' ? 1.408 : top, kind === 'heli' ? -1.881 : back)
    cyl(r, 0, 0.189, 0, 0.061, 0.478, C.steel)
    ball(r, 0, 0.423, 0, 0.265, 0.087, 0.265, C.white).rotation.x = 0.67
    ball(r, 0, 0.588, 0.11, 0.057, 0.058, 0.057, C.red)
    g.userData.radar = r
  }
  if (b.turbo) for (const q of [-1, 1]) {
    const at = { car: [0.69, 0.41, -2.08], bike: [0.351, 0.63, -1.03], heli: [0.583, 2.059, -0.919] }[kind]
    const t = group(g, q * at[0], at[1], at[2])
    cyl(t, 0, 0, 0, 0.124, 0.176, C.steel).rotation.x = pi / 2
    cyl(t, 0, 0, -0.103, 0.081, 0.176, '#57dafa').rotation.x = pi / 2
  }
  if (has.has('antenna')) { const x = kind === 'car' ? 0.7 : 0.2; line(g, [x, top - 0.2, back - 0.4], [x + 0.1, top + 1.2, back - 0.6], 0.018, C.steel); ball(g, x + 0.1, top + 1.22, back - 0.6, 0.07, 0.07, 0.07, C.red, 8) }
  // One fun accessory for each completed set of district badges.
  const side = kind === 'bike' ? 0.34 : kind === 'car' ? 1.08 : 1.06, high = kind === 'bike' ? 1.3 : kind === 'car' ? 1.3 : 1.6
  if (has.has('set:centrum')) { line(g, [-side, high, -0.6], [-side - 0.3, high + 1.3, -0.9], 0.015, C.ink); ball(g, -side - 0.3, high + 1.55, -0.9, 0.26, 0.32, 0.26, '#ff4d6d', 10) }
  if (has.has('set:park')) for (let i = 0; i < 5; i++) ball(g, side + Math.sin(i * 1.26) * 0.12, high - 0.2 + Math.cos(i * 1.26) * 0.12, 0.7, 0.09, 0.09, 0.09, i ? '#fa7eb0' : C.yellow, 8)
  if (has.has('set:hamn')) ring(g, side + 0.02, high - 0.35, -0.3, 0.24, 0.08, '#ff6736', 16).rotation.y = pi / 2
  if (has.has('set:backe')) { cyl(g, -side, high + 0.25, 0.6, 0.001, 0.5, '#2f9d55', 0.2, 8) }
  if (has.has('set:strand')) { ball(g, side + 0.03, high - 0.15, 1.1, 0.06, 0.18, 0.22, '#ffd8c2', 9) }
  blob(g, 0, 0, kind === 'bike' ? 1.6 : 3.4, kind === 'car' ? 5.2 : kind === 'bike' ? 3.2 : 5, 0.03)
  bake(g)
  return g
  function rig() { return g }
}
/** Per-frame vehicle motion: wheels, steering, rotors, duck, flag, radar and lamps. */
export function animateRig(r: Rig, t: number, dt: number, speed: number, steer: number, siren: boolean, braking: boolean, spin: number, steady: boolean) {
  const u = r.userData
  for (const w of u.wheels) w.rotation.x += speed * dt / 0.46
  for (const s of u.steer) s.rotation.y = steer * 0.45
  for (const x of u.rotors) x.g.rotation[x.axis] += dt * spin
  if (u.duck) { u.duck.rotation.x = Math.sin(t * 9) * 0.12 * Math.min(1, Math.abs(speed) / 6 + 0.15) }
  if (u.flag) u.flag.rotation.y = Math.sin(t * (5 + Math.abs(speed))) * 0.25
  if (u.radar) u.radar.rotation.y += dt * 2.4
  u.leds.forEach((l, i) => ((l.material as T.MeshStandardMaterial).emissiveIntensity = siren ? (steady ? 2.2 : (Math.floor(t * 3) + i) % 2 ? 3 : 0.3) : 0.35))
  for (const l of u.brakes) (l.material as T.MeshStandardMaterial).emissiveIntensity = braking ? 2.6 : 0.35
  for (const l of u.reverse) (l.material as T.MeshStandardMaterial).emissiveIntensity = speed < -0.2 ? 2 : 0.1
}
