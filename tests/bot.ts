/** A player robot: it only reads what the HUD shows and only sends movement and button presses. */
import { Sim, DT, dist, type Input } from '../src/sim/sim'

export function makeBot() {
  let lastPos = { x: 0, z: 0 }, stuckAt = 0, unstick = 0, pressed = -9, side = 1
  return function play(sim: Sim): Input {
    const s = sim.s, idle = { mx: 0, mz: 0 }
    if (s.recover > 0) return idle
    if (s.puzzle) {
      const p = s.puzzle
      // The clock stands still while a puzzle is open, so answer straight away.
      {
        if (p.type === 'circuit') sim.answer(p.input.findIndex((v, i) => v !== p.answer[i]))
        else if (p.fails === 0) sim.answer(p.options.find(o => o !== p.answer[0]) ?? p.answer[0])
        else sim.answer(p.answer[p.input.length])
      }
      return idle
    }
    const acts = sim.actions(), has = (id: string) => acts.some(a => a.id === id)
    const goal = sim.goal(), guide = sim.guide(), kind = sim.s.stageKind, live = s.dispatch.live
    const press = (id: string) => { if (s.time - pressed > 0.5) { pressed = s.time; sim.act(id) } }
    const towards = (p: { x: number; z: number }, stop = 0.8): Input => {
      const d = dist(s.pos, p)
      return d < stop ? idle : { mx: (p.x - s.pos.x) / d, mz: (p.z - s.pos.z) / d }
    }
    const walk = (): Input => (guide ? towards({ x: guide.wx, z: guide.wz }, 0.3) : idle)
    const use = acts.find(a => a.id === 'use')?.label
    let out: Input = idle
    const heliStage = !live && (kind === 'land' || kind === 'heliScan' || kind === 'airCollect')
    const carStage = live ? false : kind === 'chaseCar'
    const bikeStage = !live && kind === 'bikeTrail'
    if (!goal) return idle
    if (heliStage) {
      if (!sim.flying) { if (s.seated) press('exit'); else if (sim.nearVehicle() === 'heli') press('enter'); else out = walk() }
      else {
        const d = dist(s.pos, goal)
        out = towards(goal)
        out = { mx: out.mx * Math.min(1, d / 18), mz: out.mz * Math.min(1, d / 18), brake: d < 3 }
        if (kind === 'land' && d < 2.5 && s.speed < 2 && !s.landing && sim.airborne) press('exit')
        if (s.landing) out = idle
      }
    } else if (carStage || bikeStage) {
      const want = bikeStage ? 'bike' : s.seated && s.vehicle !== 'heli' ? s.vehicle : null
      if (sim.flying) press('exit')
      else if (s.seated && bikeStage && s.vehicle !== 'bike') press('exit')
      else if (!s.seated) {
        const near = sim.nearVehicle()
        if (near && near !== 'heli' && (!want || near === want)) press('enter')
        else if (use === 'Byt till hoj') press('use')
        else { const v = s.parked[bikeStage ? 'bike' : 'car']; out = towards(v, 0.5) }
      } else {
        const d = dist(s.pos, goal)
        out = guide ? towards({ x: guide.wx, z: guide.wz }, 0.2) : idle
        if (carStage && d < 10) out = { mx: 0, mz: 0, brake: s.speed > 0.5 }
        if (bikeStage) { const k = d < 12 ? 0.45 : 1; out = { mx: out.mx * k, mz: out.mz * k } }
      }
    } else {
      if (s.seated) {
        if (sim.flying) { out = towards(goal); if (dist(s.pos, goal) < 9 && !s.landing && sim.airborne) press('exit'); if (dist(s.pos, goal) < 9) out = { mx: 0, mz: 0, brake: true }; if (s.landing) out = idle }
        else press('exit')
      } else {
        out = walk()
        if (use && !['Karta', 'Larm!'].includes(use) && !(use === 'Spikmatta' && sim.actor('strip'))) press('use')
      }
    }
    // Slide around corners the way a child would: try sideways for a moment.
    if ((out.mx || out.mz) && !sim.airborne) {
      if (dist(s.pos, lastPos) > 1.5) { lastPos = { x: s.pos.x, z: s.pos.z }; stuckAt = s.time }
      else if (s.time - stuckAt > 2.5) { unstick = s.time + 0.7; stuckAt = s.time; side = -side }
      if (s.time < unstick) out = { mx: -out.mz * side - out.mx * 0.3, mz: out.mx * side - out.mz * 0.3 }
    } else stuckAt = s.time
    void has; void DT
    return out
  }
}
