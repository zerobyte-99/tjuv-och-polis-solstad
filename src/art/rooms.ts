/** The walkable station and the garage turntable, ported from the approved prototype and extended. */
import * as T from 'three'
import { C, pi, TAU, group, part, box, ball, cyl, ring, star, shield, label, blob, bake, line } from './kit'
import { person, officerLooks, puppy, type Person, type Dog } from './people'
import { vehicle } from './vehicles'
import type { Sim } from '../sim/sim'

function plant(p: T.Object3D, x: number, z: number) {
  const a = group(p, x, 0, z)
  cyl(a, 0, 0.39, 0, 0.438, 0.743, '#ce6944', 0.316)
  cyl(a, 0, 0.74, 0, 0.464, 0.154, '#f28a55')
  for (let i = 0; i < 8; i++) { const b = group(a); b.rotation.y = i * 2.39; ball(b, 0.24, 1.1 + i * 0.054, 0, 0.144, 0.49, 0.225, ['#149779', '#65c35a', '#0d896b'][i % 3]).rotation.z = -0.66 + i * 0.052 }
  blob(a, 0, 0, 1.83, 1.44)
}
const medalColors: Record<string, string> = { first: '#ffcb30', careful: '#57dafa', explorer: '#45c46a', collector: '#ff8b38', dog: '#b5773c', helper: '#ff5a8a', detective: '#9a4ff4', secret: '#dfe8ff' }

export interface Room { dog: Dog; clerk: Person|null; door: T.Group|null }
export function buildStation(scene: T.Scene, sim: Sim): Room {
  const s = sim.s, done = sim.doneCount()
  const p = group(scene)
  box(p, 0, -0.153, 2, 38, 0.3, 30, '#d7e3ed')
  for (let i = -12; i <= 12; i++) { box(p, i * 1.44, 0.001, 2, 0.014, 0.005, 30, '#91a7bc'); box(p, 0, 0.001, i * 1.44, 38, 0.005, 0.014, '#91a7bc') }
  box(p, 0, 3, -4.5, 29, 6, 0.22, '#fff0cc')
  box(p, 0, 1.01, -4.33, 29, 2.04, 0.22, '#1a77b1')
  box(p, 0, 2, -4.2, 29, 0.155, 0.14, C.yellow)
  for (const x of [-7.8, 7.8]) {
    box(p, x, 2.8, -4.21, 6.42, 4.8, 0.192, C.white, 0.07)
    box(p, x, 2.82, -4.076, 6.13, 4.5, 0.1, '#74d8ff')
    for (let i = -3; i <= 3; i++) {
      const h = 1.2 + ((i + 3) % 3) * 0.4
      box(p, x + i * 0.838, h / 2 + 0.63, -3.983, 0.789, h, 0.08, i % 2 ? '#3eb5d4' : '#acdcf1')
      for (const j of [-0.173, 0.173]) box(p, x + i * 0.838 + j, h + 0.192, -3.91, 0.197, 0.26, 0.05, C.white)
    }
    for (const i of [-1, 1]) box(p, x + i, 2.78, -3.87, 0.122, 4.6, 0.184, C.white)
    box(p, x, 2.78, -3.862, 6.2, 0.122, 0.153, C.white)
    box(p, x, 0.55, -3.9, 6.6, 0.186, 0.52, C.white)
  }
  box(p, 0, 2.9, -4.004, 8.73, 6, 0.73, '#205295', 0.306)
  for (const x of [-4, 4]) box(p, x, 2.9, -3.604, 0.075, 6, 0.06, '#47b7e5')
  shield(p, -1.521, 3.46, -3.53, 0.967)
  label(p, 'POLIS', 0.738, 3.49, -3.55, 3.46, 0.913)
  for (const q of [-1, 1]) for (let i = 0; i < 4; i++) box(p, q * (2.92 + i * 0.26), 3.49, -3.56, 0.127, 0.477, 0.07, '#59aaeb').rotation.z = -0.4
  box(p, 0, 0.765, -2.682, 7.1, 1.47, 1.47, '#116ab6', 0.18)
  box(p, 0, 1.521, -2.681, 7.28, 0.222, 1.68, '#ffb459', 0.09)
  box(p, 0, 0.18, -2.683, 7.1, 0.2, 1.51, C.navy, 0.06)
  for (let i = -10; i <= 10; i++) box(p, i * 0.307, 0.806, -1.938, 0.039, 0.94, 0.055, '#348bd7', 0.015)
  for (const x of [-2.05, 0.926]) {
    box(p, x, 1.808, -2.59, 0.189, 0.44, 0.144, C.ink)
    box(p, x, 2.096, -2.59, 1.105, 0.721, 0.153, C.ink, 0.06)
    box(p, x, 2.102, -2.493, 0.19, 0.102, 0.056, C.steel, 0.025)
  }
  const clerk = person(scene, officerLooks[s.officer === 'kim' ? 'sam' : 'kim'])
  clerk.position.set(1.94, 0.278, -3.266)
  for (let j = 0; j < 3; j++) box(p, 2.627, 1.7 + j * 0.121, -2.57, 0.732, 0.11, 0.676, [C.red, C.white, C.yellow][j], 0.03).rotation.y = 0.15 * j
  for (const x of [-4.47, 4.47]) plant(p, x, -2.53)
  // Noticeboard.
  const board = group(p, -4.9, 0, -0.9)
  board.rotation.y = 0.47
  for (const q of [-1, 1]) box(board, q * 1.27, 1.26, 0, 0.105, 2.52, 0.146, C.steel)
  box(board, 0, 2, 0, 3.565, 2.425, 0.22, '#975236', 0.09)
  box(board, 0, 2, 0.122, 3.31, 2.19, 0.08, '#e3a65c')
  box(board, 0, 3.185, 0.081, 2.61, 0.585, 0.19, C.navy, 0.072)
  label(board, 'UPPDRAG', 0, 3.191, 0.191, 2.09, 0.425)
  for (let i = -1; i <= 1; i++) {
    const a = group(board, i * 0.956, 1.956, 0.196)
    a.rotation.z = i * 0.13 + 0.04
    box(a, 0, 0, 0, 0.804, 1.256, 0.058, C.white, 0.023)
    box(a, 0, 0.159, 0.05, 0.64, 0.59, 0.041, ['#62ceba', '#f7a350', '#91c9ef'][i + 1])
    star(a, 0, 0.179, 0.077, 0.23, i ? C.yellow : C.navy)
    for (let j = 0; j < 2; j++) box(a, 0, -0.3 - j * 0.14, 0.072, 0.46 - j * 0.093, 0.046, 0.026, C.steel)
    ball(a, 0, 0.556, 0.07, 0.07, 0.07, 0.07, C.red)
  }
  // Medal shelf with every earned award.
  const shelf = group(p, -9.1, 0, 2.6)
  shelf.rotation.y = pi / 2
  box(shelf, 0, 1.55, -0.12, 3.4, 2.9, 0.16, '#8a5524', 0.05)
  for (const y of [0.9, 2]) box(shelf, 0, y, 0.18, 3.3, 0.12, 0.55, '#e3a65c')
  label(shelf, 'MEDALJER', 0, 2.78, 0.0, 2, 0.36, C.white)
  s.medals.forEach((m, i) => { const x = -1.2 + (i % 4) * 0.8, y = i < 4 ? 2.45 : 1.35; cyl(shelf, x, y, 0.2, 0.28, 0.08, medalColors[m]).rotation.x = pi / 2; star(shelf, x, y, 0.25, 0.14, C.white); box(shelf, x, y - 0.32, 0.18, 0.16, 0.2, 0.05, C.red) })
  for (let i = 0; i < Math.min(5, Math.floor(done / 4)); i++) { const x = -1.2 + i * 0.6; cyl(shelf, x, 0.35, 0.25, 0.17, 0.3, C.yellow, 0.09); ball(shelf, x, 0.56, 0.25, 0.14, 0.1, 0.14, C.yellow) }
  // Lockers for changing officer.
  for (let i = 0; i < 3; i++) {
    const x = 6.55 + i * 0.74
    box(p, x, 1.42, -2.0, 0.713, 2.82, 1.043, '#3994b8', 0.065)
    for (let j = 0; j < 3; j++) box(p, x, 2.24 + j * 0.118, -1.454, 0.433, 0.041, 0.046, C.navy)
    box(p, x + 0.204, 1.518, -1.45, 0.068, 0.313, 0.05, C.white)
  }
  // Garage door and city exit.
  const gd = group(p, 9.6, 0, 3.4)
  gd.rotation.y = -pi / 2
  box(gd, 0, 1.7, 0, 4.2, 3.4, 0.25, '#6d7f99', 0.05)
  for (let i = 0; i < 8; i++) box(gd, 0, 0.3 + i * 0.4, 0.14, 3.8, 0.3, 0.06, '#aebbd0', 0.02)
  box(gd, 0, 3.6, 0.1, 3, 0.6, 0.2, C.navy, 0.07); label(gd, 'VERKSTAD', 0, 3.6, 0.23, 2.6, 0.42)
  const door = part(scene as unknown as T.Group, 0, 0, 8.6)
  // The exit stands between the camera and the officer, so it stays low and never hides them.
  for (const q of [-1, 1]) box(door, q * 1.25, 0.3, 0, 0.3, 0.6, 0.3, C.navy, 0.06)
  label(door, 'UT', 0, 0.06, -0.4, 1.2, 0.55, C.navy, pi).rotation.set(-pi / 2, 0, 0)
  box(door, 0, 0.02, -0.4, 2.2, 0.05, 1.4, '#3ee06a', 0.02)
  bake(door)
  // Rug.
  const rug = group(p, 0, 0.021, 1.59)
  cyl(rug, 0, 0, 0, 2.68, 0.016, '#176fc1', 2.68, 56)
  for (const [r, c] of [[2.52, C.white], [2.43, '#28b2e2']] as const) ring(rug, 0, 0.012, 0, r, 0.028, c, 56).rotation.x = -pi / 2
  for (let i = 0; i < 8; i++) { const a = group(rug); a.rotation.y = i * pi / 4; star(a, 0, 0.021, 2.102, 0.139, '#9bdcff').rotation.x = -pi / 2 }
  if (done >= 5) { // dog corner
    const c = group(p, -7.4, 0, 6.4)
    cyl(c, 0, 0.14, 0, 1.1, 0.28, C.red, 1.2, 28); cyl(c, 0, 0.27, 0, 0.85, 0.1, '#ffe29a', 0.85, 28)
    ball(c, 1.4, 0.18, -0.4, 0.18, 0.18, 0.18, C.yellow)
    for (const q of [-1, 1]) ball(c, -1.3 + q * 0.22, 0.12, 0.5, 0.1, 0.1, 0.1, C.white, 8)
    line(c, [-1.52, 0.12, 0.5], [-1.08, 0.12, 0.5], 0.06, C.white)
    const second = puppy(scene, '#4a4f5c'); second.position.set(-7.4, 0.2, 6.4); second.scale.setScalar(0.75); second.rotation.y = 2.3
  }
  if (done >= 10) { // clue lab
    const c = group(p, 7.2, 0, 6.6)
    box(c, 0, 0.55, 0, 2.6, 1.1, 1.1, '#f4f7fb', 0.1); box(c, 0, 1.12, 0, 2.7, 0.08, 1.2, C.mint)
    ring(c, -0.7, 1.55, 0, 0.28, 0.06, C.steel, 20); line(c, [-0.7, 1.15, 0.3], [-0.7, 1.35, 0.15], 0.06, C.ink)
    cyl(c, 0.3, 1.45, 0, 0.12, 0.6, '#57dafa', 0.22); ball(c, 0.85, 1.35, 0, 0.2, 0.2, 0.2, '#b6d94c')
    label(c, 'LABB', 0, 0.6, -0.57, 1.2, 0.36, C.navy, pi)
  }
  if (done >= 15) { // vehicle display bay
    const c = group(p, 5, 0, 0.2)
    cyl(c, 0, 0.06, 0, 1.7, 0.12, C.navy, 1.8, 36); ring(c, 0, 0.14, 0, 1.6, 0.04, '#5edaff', 36).rotation.x = pi / 2
    const mini = vehicle(scene, 'car', s.builds.car, new Set()); mini.position.set(5, 0.15, 0.2); mini.scale.setScalar(0.62); mini.rotation.y = -0.6
  } else {
    const car = vehicle(scene, 'car', s.builds.car, new Set()); car.position.set(5.6, 0.04, -0.1); car.scale.setScalar(0.55); car.rotation.y = -0.65
  }
  bake(p)
  const dog = puppy(scene)
  dog.position.set(0.9, 0.055, 1.9)
  dog.rotation.y = -0.19
  dog.scale.setScalar(1.12)
  return { dog, clerk, door: null }
}

export function buildGarage(scene: T.Scene): { word: T.Object3D } {
  const p = group(scene)
  cyl(p, 0, -0.31, 0, 40, 0.33, '#193b62', 40, 48)
  for (const x of [-11, -7, 7, 11]) { box(p, x, 3, -8, 0.3, 7, 0.25, '#4e80ae'); box(p, x, 3, -7.848, 0.083, 7, 0.05, '#89e7ff') }
  box(p, 0, 3.35, -8.6, 44, 7.6, 0.72, '#164777')
  for (let j = 0; j < 10; j++) box(p, 0, j * 0.63, -8.211, 42, 0.038, 0.045, '#113867')
  for (const x of [-5, 5]) {
    box(p, x, 1, -5.3, 2, 2, 1.04, '#0860cc', 0.104)
    for (let i = 0; i < 5; i++) { box(p, x, 0.262 + i * 0.375, -4.767, 1.896, 0.301, 0.067, '#2389dc', 0.018); box(p, x, 0.301 + i * 0.376, -4.71, 0.62, 0.053, 0.051, '#bfd4dd') }
  }
  for (const x of [-3, 3]) { box(p, x, 2.936, -8.04, 0.181, 5.89, 0.216, '#85eeff'); for (let i = 0; i < 4; i++) cyl(p, x, 0.17 + i * 0.345, -5.36, 0.581, 0.336, C.ink) }
  cyl(p, 0, -0.105, 0, 3.868, 0.21, '#0e223c', 3.981, 72)
  cyl(p, 0, -0.023, 0, 3.604, 0.05, '#779bb3', 3.604, 72)
  for (const [r, c] of [[3.754, '#5edaff'], [3.471, '#b8daed'], [2.728, '#b6d6e8']] as const) ring(p, 0, 0.014, 0, r, 0.026, c, 72).rotation.x = pi / 2
  for (let i = 0; i < 56; i++) { const g = group(p); g.rotation.y = i * TAU / 56; box(g, 0, 0.014, 3.288, 0.057, 0.019, i % 4 ? 0.132 : 0.261, i % 4 ? '#b8d7e4' : C.yellow) }
  bake(p)
  const word = label(scene, 'SOLSTAD', 0, 2.956, -8.018, 4.477, 1.044, '#89ddff')
  return { word }
}
