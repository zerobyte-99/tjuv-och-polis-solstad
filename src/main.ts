/** Composition root: one game loop, explicit pause rules, atomic saves and teardown. */
import './ui/style.css'
import './ui/game.css'
import { Sim, DT } from './sim/sim'
import { initPhysics, Physics } from './sim/physics'
import { freshState } from './sim/state'
import { View, type Pose } from './view/view'
import { UI } from './ui/ui'
import { bindInput, readInput } from './input/input'
import { Sound } from './audio/audio'
import { load, persist, browserStore } from './save/save'

function fatal(title: string, text: string) {
  const box = document.querySelector('#error') as HTMLElement
  box.querySelector('h2')!.textContent = title
  box.querySelector('p')!.textContent = text
  box.hidden = false
  document.querySelector('#loading')?.remove()
}

async function start() {
  const canvas = document.querySelector('#w') as HTMLCanvasElement
  if (!document.createElement('canvas').getContext('webgl2')) return fatal('3D kunde inte starta', 'Öppna spelet i en webbläsare med WebGL 2 och grafikacceleration.')
  await Promise.all([600, 800, 900].map(n => document.fonts.load(n + ' 18px Barlow'))).catch(() => undefined)
  await initPhysics()
  const store = browserStore()
  const loaded = load(store)
  const physics = new Physics()
  let sim = new Sim(loaded.state, physics)
  let view: View
  try { view = new View(canvas) } catch { return fatal('3D kunde inte starta', 'Öppna spelet i en webbläsare med WebGL 2 och grafikacceleration.') }
  const sound = new Sound()
  let warned = !store, dirty = false, lastSave = 0, stopped = false
  const saveNow = () => {
    dirty = false
    if (!persist(store, sim.serialize()) && !warned) { warned = true; ui.note('Spelet kan inte spara just nu. Du kan spela vidare.') }
  }
  const ui: UI = new UI({
    get sim() { return sim }, view, sound, saveNow,
    reset() {
      const settings = sim.s.settings
      const fresh = freshState((Date.now() % 100000) | 1)
      fresh.settings = { ...settings, tipsSeen: [] }
      sim = new Sim(fresh, physics)
      view.recentre(); view.cut(); saveNow()
      ui.note('Allt börjar om. Välkommen!')
    },
  })
  document.body.classList.toggle('calm', sim.s.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) sim.s.settings.reducedMotion = true
  const unbind = bindInput(ui, view, canvas, () => ui.open('menu'))
  const off = new AbortController(), o = { signal: off.signal }
  let lost = false
  const resize = () => { view.resize(innerWidth, innerHeight); ui.clearInput() }
  window.addEventListener('resize', resize, o)
  for (const name of ['pointerdown', 'keydown']) window.addEventListener(name, () => sound.unlock(sim.s.settings), o)
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.suspend(); ui.clearInput(); saveNow() } else sound.resume(); last = 0 }, o)
  window.addEventListener('blur', () => { sound.suspend(); last = 0 }, o)
  window.addEventListener('focus', () => { sound.resume(); last = 0 }, o)
  window.addEventListener('pagehide', saveNow, o)
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; saveNow(); fatal('3D pausades', 'Vänta en liten stund. Händer inget, ladda om sidan. Ditt spel är sparat.') }, o)
  canvas.addEventListener('webglcontextrestored', () => { lost = false; (document.querySelector('#error') as HTMLElement).hidden = true }, o)

  resize()
  let last = 0, acc = 0
  // A result dialog waits a moment, so that the catch animation can be seen.
  let result: { screen: string; arg?: string; at: number } | null = null
  const prev: Pose = { x: 0, z: 0, yaw: 0, alt: 0 }
  const snapshot = () => ({ x: sim.s.pos.x, z: sim.s.pos.z, yaw: sim.s.pos.yaw, alt: sim.s.alt })
  Object.assign(prev, snapshot())
  const frame = (now: number) => {
    if (stopped) return
    requestAnimationFrame(frame)
    const ms = last ? now - last : 16
    last = now
    if (document.hidden || lost) return
    // Never skip ahead after a stall or a tab switch: at most a quarter second is caught up.
    const elapsed = Math.min(0.25, ms / 1000)
    sim.paused = ui.blocking || !document.hasFocus()
    const input = sim.paused ? { mx: 0, mz: 0 } : readInput(ui, view)
    if (sim.paused || sim.s.puzzle) acc = 0
    else acc += elapsed
    while (acc >= DT) {
      Object.assign(prev, snapshot())
      sim.step(input)
      acc -= DT
    }
    for (const e of sim.drain()) {
      if (e.t === 'toast') ui.note(e.text)
      else if (e.t === 'sfx') sound.sfx(e.name)
      else if (e.t === 'save') dirty = true
      else if (e.screen === 'exit') view.cut()
      else if (e.screen === 'pet') sound.sfx('bark')
      else if (e.screen === 'garage') ui.act('garage')
      else if (e.screen === 'offer') { if (!ui.blocking) ui.open('offer') }
      else if (e.screen === 'caught' || e.screen === 'ending') result = { screen: e.screen, arg: e.arg, at: now + (sim.actor('party') ? (sim.s.settings.reducedMotion ? 900 : 2400) : 0) }
      else ui.open(e.screen, e.arg)
    }
    if (result && now >= result.at && !ui.blocking) { ui.open(result.screen, result.arg); result = null }
    if (dirty || now - lastSave > 4000) { lastSave = now; saveNow() }
    const cur = snapshot()
    const a = sim.paused || Math.hypot(cur.x - prev.x, cur.z - prev.z) > 3 ? 1 : acc / DT
    const pose: Pose = {
      x: prev.x + (cur.x - prev.x) * a, z: prev.z + (cur.z - prev.z) * a, alt: prev.alt + (cur.alt - prev.alt) * a,
      yaw: prev.yaw + Math.atan2(Math.sin(cur.yaw - prev.yaw), Math.cos(cur.yaw - prev.yaw)) * a,
    }
    view.reducedMotion = sim.s.settings.reducedMotion
    ui.update(now)
    view.draw(sim, pose, Math.min(0.1, ms / 1000))
    sound.update(sim, elapsed)
    view.adapt(ms)
    document.body.dataset.frame = String(Number(document.body.dataset.frame ?? 0) + 1)
  }
  if (!persist(store, sim.serialize())) warned = true
  requestAnimationFrame(frame)
  document.querySelector('#loading')?.remove()
  if (loaded.notice) ui.note(loaded.notice)

  /** Explicit teardown for hot reload and page replacement. */
  const teardown = () => { stopped = true; off.abort(); unbind(); ui.dispose(); sound.dispose(); view.dispose(); physics.dispose() }
  ;(import.meta as ImportMeta & { hot?: { dispose(cb: () => void): void } }).hot?.dispose(teardown)
}
start().catch(err => { console.error(err); fatal('Något gick fel', 'Ladda om sidan så försöker vi igen.') })
