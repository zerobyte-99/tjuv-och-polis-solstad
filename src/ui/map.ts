/** City map drawn from the same layout as the 3D world. */
import { ROADS, city, water, land, anchors, placeNames, districtNames, badges, pads } from '../world/layout'
import { helpSpots, type Sim } from '../sim/sim'

let base: HTMLCanvasElement | null = null
const S = 1024, W = 440
function background() {
  if (base) return base
  base = document.createElement('canvas')
  base.width = base.height = S
  const c = base.getContext('2d')!
  c.setTransform(S / W, 0, 0, S / W, S / 2, S / 2)
  const rect = (x: number, z: number, w: number, d: number, col: string) => { c.fillStyle = col; c.fillRect(x - w / 2, z - d / 2, w, d) }
  rect(0, 0, W, W, '#aedf93')
  rect(0, 0, 180, 180, '#d3ddd0')
  rect(150, 100, 140, 200, '#d3ddd0')
  rect(-60, 150, 320, 120, '#f6dc97')
  for (const r of water) rect(r.x, r.z, r.w, r.d, '#57bdf0')
  for (const r of land) rect(r.x, r.z, r.w, r.d, '#d89a55')
  for (const r of ROADS) for (const [w, col] of [[15, '#f4f6ef'], [10, '#93a7b3']] as const) { rect(r, 0, w, 372, col); rect(0, r, 372, w, col) }
  for (const t of city.trees) { c.fillStyle = '#4fa35a'; c.beginPath(); c.arc(t.x, t.z, 2.2 * t.s, 0, 7); c.fill() }
  for (const s of city.solids) { rect(s.x, s.z, s.w + 1.4, s.d + 1.4, '#ffffff'); rect(s.x, s.z, s.w, s.d, s.color) }
  return base
}
export function drawMap(canvas: HTMLCanvasElement, sim: Sim, mini: boolean) {
  const c = canvas.getContext('2d')
  if (!c) return
  const n = canvas.width, s = sim.s, span = mini ? 150 : W
  const cx = mini ? s.pos.x : 0, cz = mini ? s.pos.z : 0, k = n / span
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#57bdf0'
  c.fillRect(0, 0, n, n)
  c.setTransform(k, 0, 0, k, n / 2 - cx * k, n / 2 - cz * k)
  c.drawImage(background(), -W / 2, -W / 2, W, W)
  const u = span / 100 // one hundredth of the map width in world metres
  const dot = (x: number, z: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, z, r * u, 0, 7); c.fill() }
  const clamp = (p: { x: number; z: number }) => { const h = span / 2 - 6 * u; return mini ? { x: cx + Math.max(-h, Math.min(h, p.x - cx)), z: cz + Math.max(-h, Math.min(h, p.z - cz)) } : p }
  const goal = sim.goal()
  if (goal) {
    const path = sim.airborne || !sim.route().length ? [goal] : sim.route()
    c.strokeStyle = '#1261df'; c.lineWidth = (mini ? 2.6 : 0.9) * u; c.setLineDash([3 * u, 2 * u]); c.lineJoin = 'round'
    c.beginPath(); c.moveTo(s.pos.x, s.pos.z)
    for (const p of path) c.lineTo(p.x, p.z)
    c.stroke(); c.setLineDash([])
  }
  if (!mini) {
    c.font = `900 ${3 * u}px Barlow, sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'
    const label = (t: string, x: number, z: number, col = '#122642') => { c.lineWidth = 1.1 * u; c.strokeStyle = '#ffffffee'; c.strokeText(t, x, z); c.fillStyle = col; c.fillText(t, x, z) }
    for (const [id, p] of Object.entries(anchors)) if (['station', 'torg', 'fontan', 'kaj', 'fyr', 'museum', 'utsikt', 'skola', 'bad', 'camping', 'lager', 'fabrik'].includes(id)) label(placeNames[id as keyof typeof anchors], p.x, p.z + (id === 'kaj' ? -8 : id === 'station' ? -12 : 9))
    c.font = `900 ${3.6 * u}px Barlow, sans-serif`
    for (const [t, x, z] of [[districtNames.centrum, 30, 46], [districtNames.park, -130, -90], [districtNames.backe, 120, -90], [districtNames.hamn, 140, 100], [districtNames.strand, -110, 100]] as const) label(t, x, z, '#1261df')
    for (const p of Object.values(pads)) { dot(p!.x, p!.z, 1.3, '#2b4a77'); c.fillStyle = '#ffe24b'; c.font = `900 ${2 * u}px sans-serif`; c.fillText('H', p!.x, p!.z + 0.7 * u) }
  }
  if (s.active === null && !s.dispatch.live) helpSpots.forEach((h, i) => { if (sim.helpReady(i)) { dot(h.a.x, h.a.z, mini ? 3 : 1.2, '#fff'); dot(h.a.x, h.a.z, mini ? 2 : 0.8, '#22a85a') } })
  if (sim.has('fruitRadar')) for (const b of badges) if (!s.collected.includes(b.id) && (!mini || Math.hypot(b.x - cx, b.z - cz) < span / 2)) { dot(b.x, b.z, mini ? 2.6 : 1, '#fff'); dot(b.x, b.z, mini ? 1.8 : 0.7, '#ffb300') }
  if (goal) {
    const g = clamp(goal), thief = !!s.dispatch.live
    if (thief) {
      for (let i = 0; i < 3; i++) {
        const f = (s.settings.reducedMotion ? i / 3 : (performance.now() / 1900 + i / 3) % 1)
        c.strokeStyle = `rgba(233,21,56,${1 - f})`; c.lineWidth = (mini ? 1.6 : 0.6) * u; c.beginPath(); c.arc(g.x, g.z, (3 + f * 9) * u, 0, 7); c.stroke()
      }
    }
    const size = mini ? 5 : 2.4
    dot(g.x, g.z, size, '#fff'); dot(g.x, g.z, size * 0.78, thief ? '#ed193a' : '#ed9900')
    if (thief) { // a little masked face marks the thief
      dot(g.x, g.z, size * 0.5, '#ffd2a6'); c.fillStyle = '#1c1830'; c.fillRect(g.x - size * 0.45 * u, g.z - size * 0.22 * u, size * 0.9 * u, size * 0.24 * u)
    }
  }
  c.save()
  c.translate(s.pos.x, s.pos.z)
  c.rotate(Math.PI - s.pos.yaw)
  const a = (mini ? 6 : 2.6) * u
  c.beginPath(); c.moveTo(0, -a); c.lineTo(a * 0.7, a * 0.65); c.lineTo(0, a * 0.35); c.lineTo(-a * 0.7, a * 0.65); c.closePath()
  c.lineWidth = a * 0.4; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#175bff'; c.fill()
  c.restore()
}
