/** Three.js presentation. Reads the simulation, never changes it. */
import * as T from 'three'
import { buildCity, type CityView } from '../art/city'
import { buildStation, buildGarage, type Room } from '../art/rooms'
import { person, animatePerson, officerLooks, thiefLooks, npcLooks, type Person, type Extras } from '../art/people'
import { vehicle, animateRig, type Rig, type Flags } from '../art/vehicles'
import { actorModel, civilianCar, lootModel, twoWheeler } from '../art/props'
import { C, pi, group, part, box, ball, cyl, ring, line, star, bake, release, disposeCaches, fadedMaterial, vertexMaterial, shinyMaterial, shine } from '../art/kit'
import { environment, backdrop } from '../art/sky'
import { celebration, crown, type Party } from '../art/party'
import { badges, heightAt, secrets, type Vec } from '../world/layout'
import { helpSpots, HELI_ALT, STORE_DOOR, type Sim } from '../sim/sim'
import { shifted } from '../sim/traffic'
import { unlocks, missionList } from '../cases/unlocks'
import type { Vehicle } from '../game/rules'

export function accessories(sim: Sim): Flags {
  const out: Flags = new Set(missionList.filter(m => sim.isDone(m.id)).map(m => unlocks[m.id].effect))
  for (const area of ['centrum', 'park', 'hamn', 'backe', 'strand']) if (badges.filter(b => b.area === area).every(b => sim.s.collected.includes(b.id))) out.add('set:' + area)
  return out
}

interface Shown { g: T.Group; sig: string; p?: Person; rider?: Person; loot?: T.Group; x: number; z: number }
export interface Pose { x: number; z: number; yaw: number; alt: number }

export class View {
  renderer: T.WebGLRenderer
  camera = new T.PerspectiveCamera(40, 1, 0.3, 520)
  orbit = 0
  zoom = 1
  garageSpin = -0.7
  reducedMotion = false
  private cityScene = new T.Scene()
  private env: T.WebGLRenderTarget | null = null
  private cityView: CityView
  private room: { scene: T.Scene; sig: string; station?: Room; word?: T.Object3D; hero?: Person; rig?: Rig } | null = null
  private sun = this.light(this.cityScene, 34)
  private readonly sunOffset = new T.Vector3(-12, 32, 14)
  private hero: Person | null = null
  private heroSig = ''
  private rigs: Partial<Record<Vehicle, { rig: Rig; sig: string }>> = {}
  private shown = new Map<string, Shown>()
  private party: Party | null = null
  private cars: T.Group[] = []
  private people: Person[] = []
  private badgeModels = new Map<string, T.Group>()
  private helpModels: T.Group[] = []
  private trail: T.Mesh[] = []
  private arrow: T.Group
  private storeDoor: T.Group
  private treasure: T.Group
  private stinkPuffs: T.Group
  private stripes: T.Group
  private look = new T.Vector3()
  private camPos = new T.Vector3()
  private fresh = true
  private slow = 0
  private quality = 2
  private lastSpeed = 0
  private lastYaw = 0
  time = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.renderer.toneMapping = T.NeutralToneMapping
    this.renderer.toneMappingExposure = 1.04
    this.env = environment(this.renderer)
    shinyMaterial.envMap = this.env.texture
    this.lit(this.cityScene, false)
    this.sun.shadow.mapSize.set(2048, 2048)
    // A restored context has lost the rendered sky, so draw it again.
    canvas.addEventListener('webglcontextrestored', () => {
      if (!this.quality) return
      this.env?.dispose()
      this.env = environment(this.renderer)
      this.reflect(this.quality > 1)
      if (this.room) this.lit(this.room.scene, this.quality > 1)
    })
    this.cityScene.background = backdrop('#4f9fe8', '#cfe9fb')
    this.cityScene.fog = new T.Fog('#c3e2f6', 75, 225)
    this.cityView = buildCity(this.cityScene)
    for (const b of badges) { const g = group(this.cityScene, b.x, heightAt(b.x, b.z) + 1.1, b.z); star(g, 0, 0, 0, 0.55, C.yellow); ring(g, 0, 0, 0.06, 0.8, 0.06, C.white, 24); bake(g); this.badgeModels.set(b.id, g) }
    for (const x of secrets) { const g = group(this.cityScene, x.x, heightAt(x.x, x.z), x.z); box(g, 0, 0.35, 0, 0.8, 0.7, 0.6, '#8a35a6', 0.1); box(g, 0, 0.74, 0, 0.85, 0.14, 0.65, C.yellow, 0.05); bake(g); this.badgeModels.set(x.id, g) }
    for (let i = 0; i < 3; i++) { const g = group(this.cityScene); ring(g, 0, 0.12, 0, 1.3, 0.12, '#3ee06a', 30).rotation.x = pi / 2; if (i === 1) { const kid = person(g, npcLooks.guest1); kid.scale.setScalar(0.8); kid.position.x = 1.6 } else { box(g, 0, 0.45, 0, 0.6, 0.6, 0.6, i ? '#c98d4a' : '#ef4480', 0.15) } this.helpModels.push(g) }
    const dot = new T.MeshBasicMaterial({ color: '#ffcb30' })
    const chevron = new T.Shape()
    chevron.moveTo(0, 0.55); chevron.lineTo(0.55, -0.15); chevron.lineTo(0.55, -0.55); chevron.lineTo(0, 0.1); chevron.lineTo(-0.55, -0.55); chevron.lineTo(-0.55, -0.15)
    const dotGeo = new T.ShapeGeometry(chevron)
    this.storeDoor = group(this.cityScene, STORE_DOOR.x, 0, 149.9)
    box(this.storeDoor, 0, 1.2, 0, 2.6, 2.4, 0.2, '#7c4a1c', 0.05); box(this.storeDoor, 0.8, 1.2, -0.15, 0.3, 0.4, 0.1, C.yellow)
    bake(this.storeDoor)
    this.treasure = group(this.cityScene, STORE_DOOR.x, 0, 149.4)
    box(this.treasure, 0, 0.5, 0, 1.8, 1, 0.9, '#b5773c', 0.1); cyl(this.treasure, 0, 1.2, 0, 0.45, 0.35, C.yellow)
    for (let i = 0; i < 6; i++) ball(this.treasure, Math.sin(i) * 0.4, 1.5, Math.cos(i) * 0.4, 0.14, 0.14, 0.14, '#a8c534', 8)
    bake(this.treasure)
    for (let i = 0; i < 9; i++) { const m = new T.Mesh(dotGeo, dot); m.rotation.order = 'YXZ'; m.rotation.x = -pi / 2; this.cityScene.add(m); this.trail.push(m) }
    this.arrow = group(this.cityScene)
    cyl(this.arrow, 0, 0, 0, 0.75, 1.1, '#ffcb30', 0.001, 4)
    cyl(this.arrow, 0, 0.95, 0, 0.3, 0.9, '#ffcb30', 0.3, 8)
    bake(this.arrow)
    this.stinkPuffs = group(this.cityScene)
    for (let i = 0; i < 6; i++) { const g = part(this.stinkPuffs); ball(g, 0, 0, 0, 0.22, 0.18, 0.22, '#a6d84a', 8); ring(g, 0.15, 0.2, 0, 0.14, 0.035, '#8ac43a', 10) }
    bake(this.stinkPuffs)
    this.stripes = group(this.cityScene)
    for (const x of [-0.9, 0, 0.9]) box(this.stripes, x, 0.7 + Math.abs(x) * 0.3, -4, 0.08, 0.05, 2.8, '#b77cff')
    bake(this.stripes)
  }

  private light(scene: T.Scene, extent: number) {
    const sun = new T.DirectionalLight('#ffe8c2', 2.6)
    sun.position.set(-7, 14, 9)
    sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 90 })
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.normalBias = 0.03
    sun.shadow.bias = -0.0003
    scene.add(sun, sun.target, new T.HemisphereLight('#dbeaff', '#a39a86', 1.05))
    const rim = new T.DirectionalLight('#aff8ff', 0.45)
    rim.position.set(3, 5, -5)
    scene.add(rim)
    return sun
  }

  /** Reflected sky on capable devices. Without it, more ambient light keeps shade and metal as bright. */
  private lit(scene: T.Scene, sky: boolean) {
    scene.environment = sky ? this.env?.texture ?? null : null
    scene.environmentIntensity = 0.55
    for (const o of scene.children) if (o instanceof T.HemisphereLight) o.intensity = sky ? 1.05 : 1.75
  }

  private reflect(on: boolean) {
    shinyMaterial.envMap = on ? this.env?.texture ?? null : null
    shinyMaterial.needsUpdate = true
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.fresh = true
  }
  recentre() { this.orbit = 0; this.zoom = 1 }
  cut() { this.fresh = true }

  private extras(sim: Sim, flags: Flags): Extras {
    return { catEars: flags.has('catEars'), bookPattern: flags.has('bookUniform'), goldBadge: flags.has('goldBadge'), uniform: sim.s.uniform, fruitCrown: sim.s.storeOpen, helmet: sim.s.seated && sim.s.vehicle === 'bike' ? (flags.has('silverHelmet') ? '#d5dde8' : C.blue) : undefined }
  }
  private makeHero(p: T.Object3D, sim: Sim, flags: Flags) {
    const h = person(p, officerLooks[sim.s.officer], this.extras(sim, flags))
    h.scale.setScalar(1.15)
    return h
  }

  private roomScene(sim: Sim) {
    const s = sim.s, flags = accessories(sim)
    const sig = s.scene + JSON.stringify([s.officer, s.uniform, s.storeOpen, s.vehicle, s.builds, [...flags], s.medals, sim.doneCount(), s.city.resources < 40, s.city.safety >= 70, Math.round(s.hp[s.vehicle])])
    if (this.room?.sig === sig) return this.room
    if (this.room) release(this.room.scene as unknown as T.Object3D)
    const scene = new T.Scene()
    scene.background = new T.Color(s.scene === 'garage' ? '#234b78' : '#84dafa')
    this.light(scene, 14)
    this.lit(scene, this.quality > 1)
    this.room = { scene, sig }
    if (s.scene === 'station') {
      this.room.station = buildStation(scene, sim)
      this.room.hero = this.makeHero(scene, sim, flags)
      if (s.city.resources < 40) { const g = group(scene); for (let i = 0; i < 6; i++) box(g, -3 + i * 0.5, 0.25 + (i % 2) * 0.5, 4.8 + (i % 3) * 0.3, 0.5, 0.5, 0.5, '#c98d4a', 0.04); const helper = person(g, npcLooks.witness); helper.position.set(-3.6, 0, 4.6); bake(g) }
      if (s.city.safety >= 70) { const g = group(scene); for (let i = 0; i < 26; i++) box(g, -6.5 + i * 0.52, 5.2 - Math.sin((i % 9) / 8 * pi) * 0.5, -3.4, 0.3, 0.34, 0.03, [C.red, C.yellow, '#45c46a', '#2b84ff'][i % 4]); bake(g) }
    } else {
      this.room.word = buildGarage(scene).word
      const rig = vehicle(scene, s.vehicle, s.builds[s.vehicle], flags)
      shine(rig)
      rig.position.y = 0.056
      if (rig.userData.beam) rig.userData.beam.visible = false
      this.room.rig = rig
      if (s.hp[s.vehicle] < sim.stats().maxHp) { const g = group(rig); box(g, 0.9, 0.9, 1.6, 0.4, 0.3, 0.7, C.steel, 0.1).rotation.z = 0.5; box(g, -0.7, 1, 1.8, 0.5, 0.1, 0.3, C.ink).rotation.y = 0.7; bake(g) }
    }
    return this.room
  }

  draw(sim: Sim, pose: Pose, dt: number) {
    const s = sim.s
    this.time += dt
    const t = this.time
    if (s.scene !== 'city') {
      const room = this.roomScene(sim)
      const a = this.camera.aspect, portrait = a < 0.8
      this.camera.clearViewOffset()
      if (s.scene === 'station') {
        const hero = room.hero!
        hero.position.set(s.room.x, 0.04, s.room.z)
        hero.rotation.y = s.speed ? s.room.yaw : 0.2
        animatePerson(hero, t, s.speed)
        const dog = room.station!.dog
        dog.userData.tail.rotation.y = Math.sin(t * (sim.s.stats.pets ? 12 : 6)) * 0.5
        dog.userData.head.rotation.y = 0.2 * Math.sin(t * 1.4)
        this.camera.fov = 40
        const d = Math.max(10.6, 10.6 / a ** 0.62) * this.zoom, r = Math.max(-0.6, Math.min(0.6, this.orbit))
        const fx = portrait ? Math.max(-4, Math.min(4, s.room.x * 0.7)) : s.room.x * 0.2, fz = 0.9 + (s.room.z - 3) * 0.3
        this.camera.position.set(fx + Math.sin(r) * d, 1.5 + d * 0.38, fz + Math.cos(r) * d)
        this.camera.lookAt(fx, 1.35, fz)
      } else {
        const rig = room.rig!
        rig.rotation.y = this.garageSpin
        animateRig(rig, t, dt, 0, 0, false, false, s.vehicle === 'heli' ? 1.4 : 0, this.reducedMotion)
        if (room.word) room.word.visible = !portrait
        this.camera.fov = 38
        // Frame the longest configuration, rotor and flag included.
        const radius = s.vehicle === 'heli' ? 4.3 : s.vehicle === 'car' ? 2.9 : 1.9
        const w = innerWidth, h = innerHeight, panelW = portrait ? 0 : Math.min(360, w * 0.38), panelH = portrait ? h * 0.46 : 0
        const freeW = (w - panelW) / w, freeH = (h - panelH - 110) / h
        const tan = Math.tan(this.camera.fov * pi / 360)
        const d = Math.max(radius / (tan * a * freeW), radius * 0.8 / (tan * Math.max(0.25, freeH)), 6) * 1.04
        this.camera.position.set(0, 1.1 + d * 0.33, d * 0.95)
        this.camera.lookAt(0, 1.2, 0)
        this.camera.setViewOffset(w, h, panelW / 2, portrait ? panelH / 2 - 20 : 0, w, h)
      }
      this.camera.updateProjectionMatrix()
      this.renderer.render(room.scene, this.camera)
      return
    }
    this.syncCity(sim, pose, dt)
    this.renderer.render(this.cityScene, this.camera)
  }

  private syncCity(sim: Sim, pose: Pose, dt: number) {
    const s = sim.s, t = this.time, flags = accessories(sim)
    const ground = heightAt(pose.x, pose.z)
    // Officer and the three vehicles.
    const sig = s.officer + JSON.stringify(this.extras(sim, flags))
    if (sig !== this.heroSig) { if (this.hero) release(this.hero); this.hero = this.makeHero(this.cityScene, sim, flags); this.heroSig = sig }
    const hero = this.hero!, bike = s.seated && s.vehicle === 'bike'
    hero.visible = !s.seated || bike
    hero.position.set(pose.x, ground + (bike ? 0.62 : 0.02), pose.z)
    hero.rotation.set(bike ? 0.28 : 0, pose.yaw, 0, 'YXZ')
    if (bike) { hero.position.x -= Math.sin(pose.yaw) * 0.42; hero.position.z -= Math.cos(pose.yaw) * 0.42 }
    animatePerson(hero, t, bike ? 0 : s.speed, s.recover > 0 ? 'paused' : '')
    if (bike) { hero.userData.legs.forEach(l => (l.rotation.x = -1.2)); hero.userData.arms.forEach(a => (a.rotation.x = -1.25)) }
    if (s.time < s.safeUntil) hero.visible = hero.visible && Math.floor(t * 8) % 2 === 0
    const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(pose.yaw - this.lastYaw), Math.cos(pose.yaw - this.lastYaw)) / (dt * 3 || 1)))
    this.lastYaw = pose.yaw
    const braking = s.speed < this.lastSpeed - 0.05 || !!sim.input.brake
    this.lastSpeed = s.speed
    for (const v of ['car', 'bike', 'heli'] as Vehicle[]) {
      const key = JSON.stringify([s.builds[v], [...flags], s.hp[v] < sim.stats(v).maxHp])
      let entry = this.rigs[v]
      if (entry?.sig !== key) {
        if (entry) release(entry.rig)
        const rig = vehicle(this.cityScene, v, s.builds[v], flags)
        shine(rig)
        if (s.hp[v] < sim.stats(v).maxHp) { const g = group(rig); box(g, 0.95, 0.8, 1.55, 0.36, 0.26, 0.6, C.steel, 0.1).rotation.z = 0.5; box(g, -0.8, 1.25, 1.7, 0.5, 0.08, 0.3, C.ink).rotation.y = 0.7; bake(g) }
        this.rigs[v] = entry = { rig, sig: key }
      }
      const rig = entry.rig, active = s.seated && s.vehicle === v
      const at = active ? pose : s.parked[v]
      const alt = active && v === 'heli' ? pose.alt : 0
      rig.position.set(at.x, heightAt(at.x, at.z) + alt + 0.05, at.z)
      rig.rotation.set(active && v === 'bike' ? 0 : 0, at.yaw, active && v === 'bike' ? -steer * 0.3 : 0, 'YXZ')
      const spin = v === 'heli' ? (active ? 26 : 1) : 0
      animateRig(rig, t, dt, active ? s.speed : 0, active ? steer : 0, active && s.siren, active && braking, spin, this.reducedMotion)
      if (rig.userData.beam) rig.userData.beam.visible = active && alt > 10
    }
    // Ambient life, culled away from the camera.
    while (this.cars.length < sim.cars.length) {
      const car = civilianCar(this.cityScene, sim.cars[this.cars.length].look)
      shine(car)
      this.cars.push(car)
    }
    sim.cars.forEach((c, i) => {
      const g = this.cars[i], p = shifted(c)
      g.visible = Math.hypot(p.x - pose.x, p.z - pose.z) < (this.quality ? 150 : 90)
      g.position.set(p.x, heightAt(p.x, p.z) + 0.05, p.z)
      g.rotation.y = c.yaw
    })
    while (this.people.length < sim.people.length) {
      const i = this.people.length, look = sim.people[i].look
      const g = person(this.cityScene, npcLooks['walker' + (i % 4)])
      g.scale.setScalar(i % 5 === 0 ? 0.75 : 0.95)
      if (look === 'stroller') { const k = group(g); box(k, 0, 0.55, 0.75, 0.55, 0.3, 0.7, '#3a87c8', 0.14); for (const q of [-1, 1]) cyl(k, q * 0.28, 0.2, 0.75, 0.18, 0.08, C.ink).rotation.z = pi / 2; line(k, [0, 0.7, 0.45], [0, 1, 0.25], 0.04, C.steel); bake(k) }
      if (look === 'cyclist') { const k = group(g); for (const z of [-0.6, 0.6]) ring(k, 0, 0.38, z, 0.36, 0.05, C.ink, 18).rotation.y = pi / 2; line(k, [0, 0.38, -0.6], [0, 0.75, 0], 0.04, C.red); line(k, [0, 0.75, 0], [0, 0.38, 0.6], 0.04, C.red); bake(k) }
      this.people.push(g)
    }
    const many = this.quality ? this.people.length : this.people.length >> 1
    sim.people.forEach((c, i) => {
      const g = this.people[i], p = shifted(c)
      g.visible = i < many && Math.hypot(p.x - pose.x, p.z - pose.z) < 75
      if (!g.visible) return
      g.position.set(p.x, heightAt(p.x, p.z) + (c.look === 'cyclist' ? 0.25 : 0.07), p.z)
      g.rotation.y = c.yaw
      animatePerson(g, c.phase / 7, c.speed, s.city.safety < 40 && i % 3 === 0 ? 'steal' : s.city.safety >= 70 && i % 9 === 0 ? 'cheer' : '')
    })
    this.syncActors(sim, dt)
    this.syncParty(sim, dt)
    // Props, collectibles and markers.
    for (const [id, g] of this.cityView.props) {
      const broken = !!s.broken[id]
      g.rotation.z += ((broken ? 1.45 : 0) - g.rotation.z) * Math.min(1, dt * 9)
    }
    for (const b of badges) { const g = this.badgeModels.get(b.id)!; g.visible = !s.collected.includes(b.id); g.rotation.y = t * 1.8 }
    for (const x of secrets) this.badgeModels.get(x.id)!.visible = !s.secrets.includes(x.id)
    this.helpModels.forEach((g, i) => {
      const carrying = s.help.task === i && s.help.step === 1
      g.visible = !s.active && !s.dispatch.live && (carrying || (s.help.task < 0 && sim.helpReady(i)))
      const p = carrying ? helpSpots[i].b : helpSpots[i].a
      g.position.set(p.x, heightAt(p.x, p.z), p.z)
    })
    this.storeDoor.visible = !s.storeOpen
    this.treasure.visible = s.storeOpen
    this.cityView.party.visible = s.city.safety >= 70
    this.cityView.concern.visible = s.city.safety < 40
    this.guide(sim, pose)
    const smelly = sim.stink() > 0 && !s.seated
    this.stinkPuffs.visible = smelly
    if (smelly) this.stinkPuffs.children.filter(c => c.userData.part).forEach((c, i) => {
      const k = (t * 0.7 + i / 6) % 1
      c.position.set(pose.x - Math.sin(pose.yaw) * (0.4 + k * 2) + Math.sin(i * 2) * 0.4, ground + 1 + k * 1.3, pose.z - Math.cos(pose.yaw) * (0.4 + k * 2))
      c.scale.setScalar(1 - k * 0.6)
    })
    this.stripes.visible = flags.has('windStripes') && s.seated && Math.abs(s.speed) > 7
    this.stripes.position.set(pose.x, ground + pose.alt, pose.z)
    this.stripes.rotation.y = pose.yaw
    this.follow(sim, pose, dt)
  }

  private guide(sim: Sim, pose: Pose) {
    const g = sim.guide(), t = this.time
    this.arrow.visible = !!g
    for (const d of this.trail) d.visible = false
    if (!g) return
    // Stay clear of a hard thief's crown.
    const big = sim.actor('thiefout')?.elite || sim.actor('thief')?.elite ? 2.6 : 0
    const high = sim.s.stageKind === 'airCollect' ? HELI_ALT + 4 : sim.airborne ? 6 : 4.2 + big
    this.arrow.position.set(g.x, heightAt(g.x, g.z) + high + (this.reducedMotion ? 0 : Math.sin(t * 4) * 0.35), g.z)
    this.arrow.rotation.y = t
    if (sim.airborne) return
    const dx = g.wx - pose.x, dz = g.wz - pose.z, len = Math.hypot(dx, dz)
    this.trail.forEach((m, i) => {
      const d = 3 + i * 2.2 + (this.reducedMotion ? 0 : (t * 3) % 2.2)
      m.visible = d < len
      if (!m.visible) return
      const x = pose.x + dx / len * d, z = pose.z + dz / len * d
      m.position.set(x, heightAt(x, z) + 0.14, z)
      m.rotation.y = Math.atan2(dx, dz) + pi
    })
  }

  private syncActors(sim: Sim, dt: number) {
    const s = sim.s, t = this.time, alive = new Set<string>()
    for (const a of s.actors) {
      if (a.kind === 'none' || a.kind === 'party') continue
      alive.add(a.id)
      const loot = a.owner === 'dispatch' && a.id !== 'witness' && s.dispatch.live ? sim.call(s.dispatch.live.call).loot : a.id === 'thief' && a.kind === 'person' ? 'sack' : ''
      const sig = a.kind + a.look + loot + (a.ride ?? '') + (a.elite ? '*' : '')
      let e = this.shown.get(a.id)
      if (e?.sig !== sig) {
        if (e) release(e.g)
        const g = group(this.cityScene)
        let p: Person | undefined, rider: Person | undefined
        if (a.kind === 'person') {
          const look = a.look.startsWith('thief:') ? thiefLooks[a.look.slice(6)] : a.look === 'colleague' ? officerLooks[s.officer === 'sam' ? 'alex' : 'sam'] : npcLooks[a.look] ?? npcLooks.witness
          p = person(g, look)
          p.scale.multiplyScalar(1.12)
        } else if (a.kind === 'car' && (a.ride === 'mc' || a.ride === 'moped')) {
          const who = a.look.slice(8)
          twoWheeler(g, a.ride === 'moped', who === 'mira' ? '#8a3fc8' : who === 'nisse' ? '#3f9d78' : who === 'durian' ? '#8fae23' : C.red)
          // The rider sits astride and hops off when the vehicle is stopped.
          rider = person(g, thiefLooks[who])
          rider.position.set(0, a.ride === 'moped' ? 0.25 : 0.42, -0.3)
          rider.scale.setScalar(0.82)
        } else if (a.kind === 'car') civilianCar(g, a.look.slice(8), a.ride === 'van')
        else actorModel(g, a.kind, a.look)
        if (a.kind === 'car') shine(g)
        if (a.elite) {
          // Bigger than life, with a crown that shows who is the hard one.
          const model = group(g)
          for (const child of [...g.children]) if (child !== model) model.add(child)
          model.scale.setScalar(a.kind === 'car' ? 1.25 : 1.45)
          crown(g, a.kind === 'car' ? 3.7 : 3.6)
        }
        e = { g, sig, p, rider, x: a.x, z: a.z }
        if (loot && loot !== 'sack' && (a.kind === 'car' || a.kind === 'person')) {
          e.loot = lootModel(g, loot)
          const two = a.ride === 'mc' || a.ride === 'moped'
          e.loot.position.set(0, two ? 1.15 : a.kind === 'car' ? 1.55 : 1.05, two ? -1.05 : a.kind === 'car' ? -0.3 : 0.55)
          e.loot.scale.setScalar(two ? 0.6 : a.kind === 'car' ? 1.1 : 0.7)
        }
        this.shown.set(a.id, e)
      }
      e.g.position.set(a.x, heightAt(a.x, a.z) + a.y, a.z)
      e.g.rotation.y = a.kind === 'ring' && a.look !== 'zone' ? (a.look === 'airring' ? Math.sin(t * 0.6) * 0.5 : 0) : a.yaw
      if (e.p) animatePerson(e.p, t, a.speed, a.mode)
      if (e.rider) {
        e.rider.visible = a.mode !== 'stopped'
        for (const leg of e.rider.userData.legs) leg.rotation.x = -1.2
        for (const arm of e.rider.userData.arms) arm.rotation.x = -1.1
        e.g.rotation.z = a.mode === 'stopped' ? 0.32 : 0
      }
      if (a.kind === 'sound') (e.g.children[0].userData.waves as T.Object3D[] | undefined)?.forEach((w, i) => { const k = (t * 0.5 + i / 3) % 1; w.scale.setScalar(1 + k * 7); w.visible = true })
      if (a.kind === 'gate' || a.kind === 'trace') e.g.position.y += a.kind === 'trace' && a.look === 'cloud' ? Math.sin(t * 2 + a.data) * 0.15 : 0
      if (a.kind === 'gate') e.g.rotation.y = this.gateYaw(sim, a)
      if (a.kind === 'scan') e.g.scale.setScalar(1 + (a.t > 0 ? Math.sin(t * 12) * 0.08 : 0))
      if (a.id === 'thief' && a.kind === 'car' && a.mode === 'stopped' && a.owner !== 'case' && e.loot) e.loot.visible = true
    }
    for (const [id, e] of this.shown) if (!alive.has(id)) { release(e.g); this.shown.delete(id) }
    void dt
  }
  private syncParty(sim: Sim, dt: number) {
    const a = sim.actor('party')
    if (this.party && this.party.id !== (a ? a.look + a.x + a.z : '')) { release(this.party.g); this.party = null }
    if (!a) return
    this.party ??= celebration(this.cityScene, a.look.slice(6), a.look + a.x + a.z, !!a.elite)
    this.party.g.position.set(a.x, heightAt(a.x, a.z), a.z)
    this.party.update(dt, sim.s.settings.reducedMotion)
    // The officer joins in.
    if (this.hero?.visible && !sim.s.settings.reducedMotion) animatePerson(this.hero, this.time, 0, 'cheer')
  }
  private gateYaw(sim: Sim, a: { x: number; z: number; data: number }) {
    const next = sim.actor('gate' + (a.data + 1)), prev = sim.actor('gate' + (a.data - 1))
    const to = next ?? a, from = next ? a : prev ?? sim.s.pos
    return Math.atan2(to.x - from.x, to.z - from.z)
  }

  private follow(sim: Sim, pose: Pose, dt: number) {
    const s = sim.s, a = this.camera.aspect
    const fly = s.seated && s.vehicle === 'heli'
    const base = fly ? 21 : s.seated ? 15 : 11.5
    const r = base * Math.max(1, 0.82 / a) ** 0.8 * this.zoom * (innerHeight < 520 ? 0.92 : 1)
    const ground = heightAt(pose.x, pose.z)
    const lead = s.seated ? Math.min(1, Math.abs(s.speed) / 10) * 3 : 0
    const target = new T.Vector3(pose.x + Math.sin(pose.yaw) * lead, ground + pose.alt * 0.82 + 1.1, pose.z + Math.cos(pose.yaw) * lead)
    const eye = new T.Vector3(target.x + Math.sin(this.orbit) * r, target.y + r * (fly ? 0.62 : 0.86), target.z + Math.cos(this.orbit) * r)
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 7)
    this.look.lerp(target, k)
    this.camPos.lerp(eye, k)
    this.fresh = false
    this.camera.clearViewOffset()
    this.camera.fov = 50
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.look)
    this.camera.updateProjectionMatrix()
    // Move the shadow camera in whole texels, so that edges do not crawl while driving.
    const forward = this.sunOffset.clone().normalize(), right = new T.Vector3(0, 1, 0).cross(forward).normalize(), up = forward.clone().cross(right)
    const texel = 68 / this.sun.shadow.mapSize.x, at = new T.Vector3(pose.x, ground, pose.z)
    const snap = (axis: T.Vector3) => { const v = at.dot(axis); at.addScaledVector(axis, Math.round(v / texel) * texel - v) }
    snap(right); snap(up)
    this.sun.position.copy(at).add(this.sunOffset)
    this.sun.target.position.copy(at)
    // Fade only the buildings that stand between the camera and the officer.
    for (const b of this.cityView.buildings) {
      let hide = false
      if (Math.abs(b.s.x - pose.x) < 45 && Math.abs(b.s.z - pose.z) < 45) for (let j = 1; j <= 12 && !hide; j++) {
        const v = j / 13
        const x = pose.x + (this.camPos.x - pose.x) * v, z = pose.z + (this.camPos.z - pose.z) * v, y = ground + pose.alt + 1 + (this.camPos.y - ground - pose.alt - 1) * v
        hide = Math.abs(x - b.s.x) < b.s.w / 2 + 0.8 && Math.abs(z - b.s.z) < b.s.d / 2 + 0.8 && y < heightAt(b.s.x, b.s.z) + b.s.h + 1.5
      }
      if (hide === b.faded) continue
      b.faded = hide
      b.g.traverse(o => { const m = o as T.Mesh; if (m.isMesh && (m.material === vertexMaterial || m.material === fadedMaterial)) m.material = hide ? fadedMaterial : vertexMaterial; else if (m.isMesh) m.visible = !hide })
    }
  }

  /** Lower resolution and shadows on slow devices. Called with the measured frame time. */
  adapt(ms: number) {
    this.slow += ms > 36 ? 1 : ms < 20 ? -0.5 : 0
    this.slow = Math.max(0, this.slow)
    if (this.slow < 90 || !this.quality) return
    this.slow = 0
    this.degrade()
  }
  /** One step down: first reflections and half the shadow map, then resolution and all shadows. */
  private degrade() {
    this.quality--
    this.reflect(false)
    if (this.room) this.lit(this.room.scene, false)
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map = null
    this.renderer.setPixelRatio(this.quality ? Math.min(1, devicePixelRatio) : 0.7)
    if (!this.quality) { this.renderer.shadowMap.enabled = false; this.sun.castShadow = false }
    this.renderer.setSize(innerWidth, innerHeight, false)
  }
  info() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, quality: this.quality, ratio: this.renderer.getPixelRatio(), geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures } }
  project(p: Vec, y: number): { x: number; y: number; behind: boolean } {
    const v = new T.Vector3(p.x, heightAt(p.x, p.z) + y, p.z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, behind: v.z > 1 }
  }
  dispose() {
    for (const scene of [this.cityScene, this.room?.scene]) scene?.traverse(o => { const m = o as T.Mesh; if (m.isMesh) m.geometry.dispose() })
    disposeCaches()
    this.env?.dispose()
    ;(this.cityScene.background as T.Texture).dispose()
    this.renderer.dispose()
  }
}
