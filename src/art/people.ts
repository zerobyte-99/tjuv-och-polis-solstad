import * as T from 'three'
import { C, pi, part, group, box, ball, cyl, line, star, shield, label, blob, bake } from './kit'
import type { Officer } from '../sim/state'

export interface Look {
  skin: string; hair: string; coat: string; style: 'short'|'long'|'curly'|'bun'|'spiky'|'none'
  hat: 'police'|'beanie'|'chef'|'captain'|'cap'|'sun'|'crown'|'none'; uniform?: boolean; rogue?: string; stripes?: string
}
export const officerLooks: Record<Officer, Look> = {
  alex: { skin: '#ffbb7a', hair: '#643729', coat: C.navy, style: 'short', hat: 'police', uniform: true },
  kim: { skin: '#ae6643', hair: '#321f27', coat: '#17507e', style: 'curly', hat: 'police', uniform: true },
  sam: { skin: '#ed9964', hair: '#b75424', coat: '#0d3f5f', style: 'long', hat: 'police', uniform: true },
  noor: { skin: '#c98a5a', hair: '#141018', coat: '#25406f', style: 'bun', hat: 'police', uniform: true, stripes: '#c9ff3d' },
  love: { skin: '#ffd2a6', hair: '#f2c14e', coat: '#123d52', style: 'spiky', hat: 'police', uniform: true, stripes: '#ff9d2e' },
}
/** Five thieves with distinct faces, silhouettes and props. */
export const thiefLooks: Record<string, Look & { prop: 'sack'|'drum'|'sneakers'|'ribbons'|'fruit'; mask?: string; wide?: number; tall?: number }> = {
  bosse: { skin: '#f0a878', hair: '#5b3a22', coat: '#b652bd', style: 'short', hat: 'beanie', rogue: '#8a35a6', stripes: C.white, prop: 'sack', mask: '#1c1830', wide: 1.18 },
  kalle: { skin: '#e79566', hair: '#c73f22', coat: '#e0573c', style: 'curly', hat: 'cap', rogue: '#2d6fd0', stripes: C.yellow, prop: 'drum', wide: 1.1, tall: 1.05 },
  nisse: { skin: '#ffcaa0', hair: '#d9a441', coat: '#3f9d78', style: 'spiky', hat: 'none', stripes: '#1f5d46', prop: 'sneakers', wide: 0.82, tall: 1.14 },
  mira: { skin: '#b97a55', hair: '#5b2a86', coat: '#7b3fb0', style: 'long', hat: 'none', stripes: '#f7a8e6', prop: 'ribbons', mask: '#d0399a', tall: 1.02 },
  durian: { skin: '#cfd85a', hair: '#6d8a1f', coat: '#6f8f2a', style: 'spiky', hat: 'none', stripes: '#d9e86a', prop: 'fruit', wide: 1.3, tall: 0.96 },
}
export const npcLooks: Record<string, Look> = {
  witness: { skin: '#f3b187', hair: '#4a3428', coat: '#f08a4b', style: 'short', hat: 'none' },
  baker: { skin: '#f4c09a', hair: '#8a5a32', coat: '#fdfdf6', style: 'short', hat: 'chef' },
  florist: { skin: '#c68a63', hair: '#20150f', coat: '#4bb46a', style: 'bun', hat: 'sun' },
  mailer: { skin: '#f3b187', hair: '#b5772f', coat: '#e8c020', style: 'short', hat: 'cap', rogue: '#1d63c4' },
  librarian: { skin: '#e0a37c', hair: '#9aa0a8', coat: '#8d5a9e', style: 'bun', hat: 'none' },
  icecream: { skin: '#a86a48', hair: '#1c1310', coat: '#ff9fc0', style: 'curly', hat: 'cap', rogue: '#fdfdf6' },
  teacher: { skin: '#f7c6a0', hair: '#c9612c', coat: '#2aa5a0', style: 'long', hat: 'none' },
  captain: { skin: '#eeb08a', hair: '#e8e8e8', coat: '#1c3760', style: 'short', hat: 'captain' },
  mayor: { skin: '#dc9a70', hair: '#2b1b14', coat: '#933a4c', style: 'short', hat: 'crown' },
  guide: { skin: '#f1b792', hair: '#6c6c74', coat: '#5f7d55', style: 'short', hat: 'none' },
  lifeguard: { skin: '#b97a55', hair: '#f0cf6a', coat: '#f0473f', style: 'long', hat: 'sun' },
  guest0: { skin: '#f3b187', hair: '#2f221b', coat: '#4f8ff0', style: 'long', hat: 'sun' },
  guest1: { skin: '#9a5f3f', hair: '#120d0a', coat: '#ffd23f', style: 'curly', hat: 'none' },
  walker0: { skin: '#ffbb7a', hair: '#7a4a2a', coat: '#e86a8a', style: 'long', hat: 'none' },
  walker1: { skin: '#ae6643', hair: '#1d130e', coat: '#57b0d8', style: 'short', hat: 'cap', rogue: '#e04c3c' },
  walker2: { skin: '#f2c3a0', hair: '#d8d2c4', coat: '#8cbf5a', style: 'short', hat: 'sun' },
  walker3: { skin: '#d69168', hair: '#35180f', coat: '#f2a13a', style: 'bun', hat: 'none' },
}
export interface Person extends T.Group { userData: { legs: T.Group[]; arms: T.Group[]; head: T.Group; body: T.Group } }
export interface Extras { catEars?: boolean; bookPattern?: boolean; goldBadge?: boolean; helmet?: string; uniform?: number; fruitCrown?: boolean }

export function person(p: T.Object3D, look: Look & { prop?: string; mask?: string; wide?: number; tall?: number }, extras: Extras = {}): Person {
  const g = group(p) as Person, legs: T.Group[] = [], arms: T.Group[] = []
  // Unlockable uniforms: a reflective set and a light summer set.
  const coat = look.uniform && extras.uniform === 1 ? '#c6f23a' : look.uniform && extras.uniform === 2 ? '#3d9be0' : look.coat
  const body = part(g), head = part(g, 0, 1.66, 0), s = look.skin, hair = look.hair
  const trim = look.uniform && extras.uniform === 1 ? '#dfe8ff' : look.uniform && extras.uniform === 2 ? C.white : look.stripes ?? C.yellow
  for (const q of [-1, 1]) {
    const l = part(g, 0.172 * q, 0.62, 0)
    box(l, 0, -0.24, 0, 0.29, 0.5, 0.34, look.uniform ? C.navy : '#3b4c70', 0.11)
    box(l, 0, -0.49, 0.05, 0.33, 0.23, 0.47, look.prop === 'sneakers' ? C.red : C.ink, 0.1)
    box(l, 0, -0.565, 0.06, 0.345, 0.09, 0.48, look.prop === 'sneakers' ? C.white : '#213453', 0.04)
    legs.push(l)
    const a = part(g, 0.37 * q, 1.09, 0)
    a.rotation.z = q * 0.2
    box(a, 0, -0.2, 0, 0.23, 0.51, 0.31, coat, 0.1)
    box(a, 0, -0.28, 0, 0.24, 0.085, 0.32, trim, 0.035)
    ball(a, 0, -0.5, 0.015, 0.135, 0.16, 0.145, s)
    arms.push(a)
  }
  box(body, 0, 0.92, 0, 0.722, 0.77, 0.48, coat, 0.18)
  box(body, 0, 1.17, 0.23, 0.27, 0.12, 0.07, C.white, 0.03)
  box(body, 0, 0.73, 0, 0.76, 0.14, 0.515, C.ink, 0.055)
  box(body, 0, 0.73, 0.265, 0.16, 0.11, 0.025, C.yellow, 0.018)
  if (look.uniform) {
    shield(body, 0.172, 1.026, 0.251, extras.goldBadge ? 0.19 : 0.112)
    box(body, -0.19, 1, 0.27, 0.16, 0.22, 0.07, C.ink, 0.03)
    box(body, -0.23, 1.17, 0.26, 0.025, 0.17, 0.025, C.ink)
    label(body, 'POLIS', 0, 1, -0.252, 0.55, 0.13, C.white, pi)
    if (extras.bookPattern) for (let i = 0; i < 3; i++) for (const q of [-1, 1]) box(body, q * 0.25, 0.82 + i * 0.13, 0.25, 0.09, 0.07, 0.012, ['#ffd23f', '#6fe0c8', '#ff8ab0'][i])
  } else if (look.stripes) for (let i = 0; i < 3; i++) box(body, 0, 0.88 + i * 0.11, 0.246, 0.6, 0.05, 0.03, look.stripes)
  if (look.prop === 'sack') { ball(body, 0.05, 0.98, -0.4, 0.46, 0.5, 0.35, '#c78139'); line(body, [-0.2, 1.3, -0.25], [0.3, 1.45, -0.4], 0.05, '#7c4a1c') }
  if (look.prop === 'drum') { const d = cyl(body, 0, 0.83, 0.42, 0.3, 0.3, '#d8363f'); d.rotation.x = pi / 2 - 0.35; const top = cyl(body, 0, 0.89, 0.56, 0.31, 0.04, C.white); top.rotation.x = d.rotation.x }
  if (look.prop === 'ribbons') for (const [i, c] of ['#ff6fd0', '#5ee7ff', '#ffe24b'].entries()) line(body, [0.2, 1.2, -0.26], [0.45 + i * 0.12, 0.4 + i * 0.2, -0.65 - i * 0.1], 0.028, c)
  if (look.prop === 'fruit') for (let i = 0; i < 16; i++) { const a = i * 2.4; const m = cyl(body, Math.sin(a) * 0.39, 0.72 + (i % 4) * 0.15, Math.cos(a) * 0.27, 0.001, 0.2, '#e3ee55', 0.07, 6); m.rotation.set(Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4) }
  box(head, 0, 0, 0, 1.01, 0.92, 0.89, s, 0.34)
  if (look.style !== 'none') ball(head, 0, 0.24, -0.08, 0.54, 0.39, 0.45, hair)
  for (const q of [-1, 1]) {
    ball(head, q * 0.49, -0.02, 0, 0.104, 0.15, 0.11, s)
    box(head, q * 0.455, 0.135, 0.1, 0.11, 0.34, 0.34, hair, 0.05)
    if (look.mask) box(head, q * 0.2, -0.01, 0.43, 0.36, 0.2, 0.04, look.mask, 0.02)
    box(head, q * 0.185, 0.098, 0.452, 0.15, 0.036, 0.024, look.mask ? '#271d2d' : '#3d2a22', 0.01).rotation.z = q * (look.mask ? 0.22 : -0.08)
    ball(head, q * 0.185, -0.018, 0.455, 0.047, 0.069, 0.024, look.mask ? C.white : '#271d2d', 8)
    ball(head, q * 0.176, 0.01, 0.475, 0.014, 0.017, 0.007, look.mask ? '#271d2d' : C.white, 8)
    ball(head, q * 0.275, -0.115, 0.414, 0.071, 0.037, 0.018, '#ec8268', 8)
    if (look.style === 'long') ball(head, q * 0.42, -0.22, -0.31, 0.19, 0.44, 0.17, hair)
    if (look.style === 'curly') for (let i = 0; i < 3; i++) ball(head, q * (0.46 - i * 0.04), 0.16 - i * 0.2, -0.17 - i * 0.07, 0.16, 0.16, 0.16, hair, 8)
  }
  if (look.style === 'bun') ball(head, 0, 0.25, -0.55, 0.22, 0.22, 0.2, hair)
  if (look.style === 'spiky') for (let i = 0; i < 7; i++) { const m = cyl(head, (i - 3) * 0.13, 0.55 - Math.abs(i - 3) * 0.04, -0.05, 0.001, 0.3, hair, 0.09, 6); m.rotation.z = -(i - 3) * 0.2 }
  for (let i = -3; i < 3; i++) line(head, [i * 0.032, -0.213 + i * i * 0.005, 0.446], [(i + 1) * 0.032, -0.213 + (i + 1) ** 2 * 0.005, 0.446], 0.013, '#74372b')
  if (look.hat === 'police') {
    cyl(head, 0, 0.415, 0, 0.596, 0.235, extras.helmet ?? C.navy, 0.515, 24)
    ball(head, 0, 0.524, 0, 0.589, 0.112, 0.589, extras.helmet ?? C.navy)
    cyl(head, 0, 0.352, 0, 0.555, 0.077, C.blue, 0.54, 24)
    ball(head, 0, 0.308, 0.32, 0.5, 0.056, 0.38, C.ink)
    shield(head, 0, 0.458, 0.574, 0.145)
    if (extras.catEars) for (const q of [-1, 1]) { const e = cyl(head, q * 0.3, 0.72, 0, 0.001, 0.32, '#ff9ec4', 0.15, 4); e.rotation.z = -q * 0.3 }
  } else if (look.hat === 'beanie') {
    ball(head, 0, 0.42, 0, 0.58, 0.35, 0.55, look.rogue!)
    box(head, 0, 0.285, 0, 1.15, 0.17, 1.02, '#67318f', 0.08)
    ball(head, 0, 0.78, 0, 0.14, 0.14, 0.14, C.yellow)
  } else if (look.hat === 'chef') { cyl(head, 0, 0.55, 0, 0.36, 0.35, C.white); ball(head, 0, 0.78, 0, 0.45, 0.25, 0.42, C.white) }
  else if (look.hat === 'captain') { cyl(head, 0, 0.46, 0, 0.52, 0.2, C.white, 0.47); ball(head, 0, 0.36, 0.3, 0.45, 0.05, 0.34, C.ink); star(head, 0, 0.47, 0.5, 0.11) }
  else if (look.hat === 'cap') { ball(head, 0, 0.4, 0, 0.52, 0.3, 0.5, look.rogue ?? C.blue); box(head, 0, 0.37, 0.46, 0.5, 0.07, 0.34, look.rogue ?? C.blue, 0.03) }
  else if (look.hat === 'sun') { cyl(head, 0, 0.4, 0, 0.78, 0.07, '#ffe29a'); cyl(head, 0, 0.52, 0, 0.4, 0.24, '#ffe29a', 0.45); cyl(head, 0, 0.46, 0, 0.47, 0.07, C.red) }
  else if (look.hat === 'crown') { cyl(head, 0, 0.55, 0, 0.3, 0.22, C.yellow); for (let i = 0; i < 6; i++) ball(head, Math.sin(i) * 0.28, 0.72, Math.cos(i) * 0.28, 0.07, 0.07, 0.07, C.yellow, 8) }
  if (look.uniform && extras.uniform === 1) for (const y of [0.82, 1.08]) box(body, 0, y, 0, 0.74, 0.07, 0.5, '#dfe8ff', 0.02)
  if (extras.fruitCrown) for (let i = 0; i < 5; i++) { const m = cyl(head, Math.sin(i * 1.26) * 0.3, 0.78, Math.cos(i * 1.26) * 0.3, 0.001, 0.26, '#ffcb30', 0.09, 6); m.castShadow = false }
  g.userData = { legs, arms, head, body }
  g.scale.set(look.wide ?? 1, look.tall ?? 1, look.wide ?? 1)
  blob(g, 0, 0, 1.66, 1.15)
  bake(g)
  return g
}
/** Walk cycle driven by speed. */
export function animatePerson(g: Person, time: number, speed: number, pose = '') {
  const m = Math.min(1, speed / 4)
  const { legs, arms, head } = g.userData
  for (let i = 0; i < 2; i++) {
    const q = i ? 1 : -1, swing = q * Math.sin(time * (7 + speed)) * 0.7 * m
    legs[i].rotation.x = swing
    arms[i].rotation.x = -swing * 0.8
    arms[i].rotation.z = q * 0.2
    if (pose === 'alarm' || pose === 'cheer') arms[i].rotation.z = q * (2.4 + Math.sin(time * 9) * 0.3)
    if (pose === 'surrender' || pose === 'caught') arms[i].rotation.z = q * 2.6
    if (pose === 'throw' && i) arms[i].rotation.x = -2.4 + Math.sin(time * 4) * 1.2
  }
  head.rotation.y = 0.06 * Math.sin(time * 2.1)
  head.rotation.x = pose === 'paused' ? Math.sin(time * 14) * 0.2 : pose === 'steal' ? 0.25 : 0
  head.position.y = 1.66 + 0.017 * Math.sin(time * 3)
}
export interface Dog extends T.Group { userData: { tail: T.Group; head: T.Group } }
export function puppy(p: T.Object3D, color = '#ad5b2a'): Dog {
  const g = group(p) as Dog, f = '#ffb659'
  const head = part(g, 0, 0.74, 0.19), tail = part(g, 0, 0.38, -0.5)
  box(g, 0, 0.37, -0.12, 0.54, 0.5, 0.9, color, 0.2)
  for (const q of [-1, 1]) {
    for (const z of [-0.4, 0.18]) box(g, q * 0.18, 0.17, z, 0.18, 0.32, 0.23, f, 0.08)
    const e = box(head, q * 0.244, 0.28, -0.03, 0.206, 0.4, 0.21, color, 0.09)
    e.rotation.z = -q * 0.32
    ball(head, q * 0.139, 0.06, 0.28, 0.045, 0.059, 0.03, C.ink, 8)
  }
  box(head, 0, 0, 0, 0.72, 0.68, 0.59, f, 0.24)
  ball(head, 0, -0.09, 0.3, 0.185, 0.13, 0.133, '#ffdea4')
  ball(head, 0, -0.04, 0.413, 0.081, 0.055, 0.048, C.ink)
  ball(head, 0, -0.186, 0.36, 0.06, 0.088, 0.035, '#fb6c78')
  box(g, 0, 0.485, 0.08, 0.56, 0.165, 0.66, C.blue, 0.05)
  star(g, 0, 0.49, 0.44, 0.095)
  line(tail, [0, 0, 0], [0, 0.34, -0.36], 0.067, color)
  blob(g, 0, 0, 1.5, 1.5)
  g.userData = { tail, head }
  bake(g)
  return g
}
