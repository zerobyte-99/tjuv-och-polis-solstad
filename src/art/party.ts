/** Catch celebrations: one friendly gag per thief, plus confetti. Pure decoration. */
import * as T from 'three'
import { C, pi, group, part, box, ball, cyl, ring, star, bake } from './kit'
import { person, animatePerson, thiefLooks } from './people'

export interface Party { g: T.Group; id: string; update(dt: number, calm: boolean): void }
const bright = ['#ff4f6d', '#ffd23f', '#45c46a', '#2b9fff', '#b77cff', '#fbfbf4']

export function crown(p: T.Object3D, y: number) {
  const g = group(p, 0, y, 0)
  cyl(g, 0, 0, 0, 0.55, 0.3, C.yellow, 0.45, 16)
  for (let i = 0; i < 5; i++) { const a = i * pi * 0.4; cyl(g, Math.sin(a) * 0.45, 0.33, Math.cos(a) * 0.45, 0.001, 0.4, C.yellow, 0.13, 8); ball(g, Math.sin(a) * 0.45, 0.55, Math.cos(a) * 0.45, 0.09, 0.09, 0.09, C.red, 8) }
  bake(g)
  return g
}

export function celebration(scene: T.Object3D, who: string, id: string, elite: boolean): Party {
  const g = group(scene), look = thiefLooks[who] ?? thiefLooks.bosse
  const actor = group(g), thief = person(actor, look)
  actor.scale.setScalar(elite ? 1.5 : 1.15)
  if (elite) crown(actor, 2.6)
  const confetti = Array.from({ length: elite ? 90 : 50 }, (_, i) => {
    const m = box(g, 0, 0, 0, 0.16, 0.03, 0.11, bright[i % bright.length])
    m.castShadow = false
    return m
  })
  // The gag that belongs to this thief.
  const prop = part(g)
  if (who === 'bosse') { // a cage drops over him
    for (let i = 0; i < 10; i++) { const a = i * pi / 5; cyl(prop, Math.sin(a) * 1.2, 1.3, Math.cos(a) * 1.2, 0.07, 2.6, '#bccddd', 0.07, 8) }
    ring(prop, 0, 2.6, 0, 1.2, 0.1, '#50637a', 30).rotation.x = pi / 2; ring(prop, 0, 0.1, 0, 1.2, 0.1, '#50637a', 30).rotation.x = pi / 2; ball(prop, 0, 2.75, 0, 0.3, 0.22, 0.3, C.yellow)
  } else if (who === 'kalle') { for (let i = 0; i < 5; i++) star(prop, Math.sin(i * pi * 0.4) * 1.1, 2.8, Math.cos(i * pi * 0.4) * 1.1, 0.28) } // dizzy stars
  else if (who === 'mira') { for (let i = 0; i < 5; i++) ring(prop, 0, 0.35 + i * 0.38, 0, 0.75 - (i % 2) * 0.08, 0.07, bright[i], 30).rotation.x = pi / 2 + Math.sin(i) * 0.2 } // wrapped in her own ribbons
  else if (who === 'nisse') { for (let i = 0; i < 8; i++) { const a = i * pi / 4; box(prop, Math.sin(a) * 0.9, 0.08, Math.cos(a) * 0.9, 0.5, 0.14, 0.22, i % 2 ? C.red : C.white, 0.06).rotation.y = a } } // sneakers everywhere
  bake(prop)
  let bubble: T.Mesh | null = null
  if (who === 'durian') { // floats up in a soap bubble
    bubble = new T.Mesh(new T.SphereGeometry(1.8, 24, 16), new T.MeshStandardMaterial({ color: '#bfefff', transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false }))
    bubble.geometry.userData.own = true
    g.add(bubble)
  }
  let age = 0
  return {
    g, id,
    update(dt, calm) {
      age += dt
      const t = calm ? 3 : age, grow = Math.min(1, t * 2.5)
      animatePerson(thief, calm ? 0 : age, 0, 'surrender')
      actor.position.set(0, 0, 0); actor.rotation.y = 0; actor.scale.y = actor.scale.x
      prop.position.set(0, 0, 0); prop.rotation.y = 0
      if (who === 'bosse') prop.position.y = Math.max(0, 7 - t * t * 22) + (t > 0.56 && t < 0.9 ? Math.sin((t - 0.56) * pi / 0.34) * 0.4 : 0)
      else if (who === 'kalle') { actor.rotation.y = calm ? 0 : Math.max(0, 2 - t) ** 2 * 6; prop.rotation.y = t * 4; prop.position.y = Math.sin(t * 6) * 0.1 }
      else if (who === 'mira') { actor.rotation.y = calm ? 0 : Math.min(t, 1.4) * 9; prop.scale.set(1, grow, 1); prop.rotation.y = -t * 5 }
      else if (who === 'nisse') { const hop = Math.abs(Math.sin(t * 6)); actor.position.y = calm ? 0 : hop * 1.6; actor.scale.y = actor.scale.x * (calm ? 1 : 0.8 + Math.min(0.3, hop)); prop.scale.setScalar(grow) }
      else { const up = calm ? 0.3 : Math.min(2.2, t * 0.9); actor.position.y = up; actor.rotation.y = t * 1.5; bubble!.position.y = up + 1.3; bubble!.scale.setScalar(grow * (1 + Math.sin(t * 9) * 0.03)) }
      confetti.forEach((m, i) => {
        const a = i * 2.4, out = 0.8 + (i % 7) * 0.35, fall = calm ? 0.6 : age
        m.visible = !calm
        m.position.set(Math.sin(a) * out * Math.min(1, fall * 2), Math.max(0.05, 2 + (i % 5) * 0.5 + fall * 3.5 - fall * fall * 2.6), Math.cos(a) * out * Math.min(1, fall * 2))
        m.rotation.set(age * (3 + (i % 4)), a, age * 5)
      })
    },
  }
}
