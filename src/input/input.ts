/** Keyboard, camera drag and hold buttons. Every listener is removed again on teardown. */
import type { UI } from '../ui/ui'
import type { View } from '../view/view'
import type { Input } from '../sim/sim'

export function bindInput(ui: UI, view: View, canvas: HTMLCanvasElement, onPauseKey: () => void) {
  const off = new AbortController(), o = { signal: off.signal }
  const drags = new Map<number, number>()
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); drags.set(e.pointerId, e.clientX) }, o)
  canvas.addEventListener('pointermove', e => {
    const last = drags.get(e.pointerId)
    if (last === undefined) return
    const d = e.clientX - last
    drags.set(e.pointerId, e.clientX)
    if (ui.sim.s.scene === 'garage') view.garageSpin += d * 0.01
    else view.orbit -= d * 0.008
    if (ui.sim.s.scene === 'station') view.orbit = Math.max(-0.6, Math.min(0.6, view.orbit))
  }, o)
  const end = (e: PointerEvent) => drags.delete(e.pointerId)
  canvas.addEventListener('pointerup', end, o); canvas.addEventListener('pointercancel', end, o); canvas.addEventListener('lostpointercapture', end, o)
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom = Math.max(0.7, Math.min(1.35, view.zoom + e.deltaY * 0.0007)) }, { ...o, passive: false })

  // Hold-to-brake, independent of the steering thumb.
  let brakeId = -1
  document.addEventListener('pointerdown', e => {
    if (!(e.target as HTMLElement).closest?.('[data-hold=brake]')) return
    brakeId = e.pointerId; ui.braking = true
  }, o)
  const release = (e: PointerEvent) => { if (e.pointerId === brakeId) { brakeId = -1; ui.braking = false } }
  document.addEventListener('pointerup', release, o); document.addEventListener('pointercancel', release, o)

  window.addEventListener('keydown', e => {
    const target = e.target as HTMLElement
    if (target.matches?.('input, textarea, select') && e.key !== 'Escape') return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === 'escape') { e.preventDefault(); if (ui.screen) ui.close(); else onPauseKey(); return }
    if (ui.blocking) return
    if ((k === ' ' || k === 'enter') && target.matches?.('button')) return
    if (k === ' ' || k.startsWith('arrow')) e.preventDefault()
    ui.keyboard.add(k)
    if (e.repeat) return
    const s = ui.sim.s, has = (id: string) => ui.sim.actions().some(a => a.id === id)
    if (k === 'e') ui.act(has('exit') ? 'act:exit' : has('enter') ? 'act:enter' : 'act:use')
    else if (k === 'f') ui.act('act:use')
    else if (k === ' ' && has('siren')) ui.act('act:siren')
    else if (k === 'h' && has('horn')) ui.act('act:horn')
    else if (k === 'q' && has('prank')) ui.act('act:prank')
    else if (k === 'x' && s.scene === 'city') ui.act('tool:spray')
    else if (k === 'r' && s.scene === 'city') ui.act('radio')
    else if (k === 'm' && s.scene === 'city') ui.act('map')
  }, o)
  window.addEventListener('keyup', e => ui.keyboard.delete(e.key.toLowerCase()), o)
  for (const name of ['blur', 'orientationchange', 'pagehide']) window.addEventListener(name, () => { ui.clearInput(); drags.clear(); brakeId = -1 }, o)
  return () => off.abort()
}
/** Turn stick and keys into a world-space move relative to the camera. */
export function readInput(ui: UI, view: View): Input {
  const k = ui.keyboard
  let x = ui.stick[0] + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
  let y = ui.stick[1] + (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0)
  const len = Math.hypot(x, y)
  if (len > 1) { x /= len; y /= len }
  const c = Math.cos(view.orbit), s = Math.sin(view.orbit)
  return { mx: c * x + s * y, mz: -s * x + c * y, brake: ui.braking || k.has('shift') }
}
