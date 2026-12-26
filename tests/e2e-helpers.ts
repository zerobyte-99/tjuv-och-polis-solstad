/** Browser player: reads what is on screen and uses real keys and buttons. It never writes game state. */
import { expect, type Page } from '@playwright/test'
import { freshState, type State } from '../src/sim/state'
import { missionList } from '../src/cases/unlocks'

export function watch(page: Page, baseURL: string) {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin !== new URL(baseURL).origin) errors.push('external ' + u.href) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
  return errors
}
/** A legal save with the first n cases already solved, so that later cases are unlocked. */
export function savedGame(solved: number, change: (s: State) => void = () => undefined) {
  const s = freshState(4321)
  for (const m of missionList.slice(0, solved)) s.cases[m.id] = { stage: m.objectives.length, done: true, scratch: [], items: [], time: 90, assisted: false, fails: 0, clears: 1, bestTime: 90, bestScore: 0, at: null, car: null }
  s.settings.tipsSeen = ['station', 'move', 'car', 'call', 'task']
  change(s)
  return JSON.stringify(s)
}
export async function seed(page: Page, save: string) {
  await page.addInitScript(text => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('solstad3', text); sessionStorage.setItem('seeded', '1') } }, save)
}
export const ready = (page: Page) => expect(page.getByText('Solstads polisstation', { exact: true })).toBeVisible({ timeout: 45000 })
export const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('solstad3') || '{}') as State)

interface Seen { dialog: string; goal: { dx: number; dz: number; dist: number } | null; ride: string; acts: Record<string, string> }
const look = (page: Page) => page.evaluate((): Seen => {
  const goal = document.getElementById('goal') as HTMLElement | null
  const acts: Record<string, string> = {}
  document.querySelectorAll<HTMLElement>('[data-a^="act:"]').forEach(b => (acts[b.dataset.a!.slice(4)] = b.textContent!.trim()))
  return {
    dialog: document.querySelector('#veil [role=dialog] h2')?.textContent ?? '',
    goal: goal && !goal.hidden ? { dx: +goal.dataset.dx!, dz: +goal.dataset.dz!, dist: +goal.dataset.dist! } : null,
    ride: document.getElementById('speed')?.dataset.ride ?? 'foot', acts,
  }
})

/** Solve whatever puzzle is open, the way a child would: compare pictures and tap. */
export async function solvePuzzle(page: Page, wrongFirst: boolean) {
  const box = page.locator('#veil .box.puzzle')
  if (!(await box.count())) return
  const tap = (i: number) => box.locator(`[data-option="${i}"]`).click({ timeout: 3000 }).catch(() => undefined)
  const info = await page.evaluate(() => {
    const root = document.querySelector('#veil .box.puzzle')!
    const norm = (e: Element) => e.querySelector('svg')!.innerHTML
    const options = [...root.querySelectorAll<HTMLElement>('[data-option]')].map(b => ({ id: +b.dataset.option!, svg: b.querySelector('svg')?.innerHTML ?? '', rot: b.dataset.rot }))
    const clue = [...root.querySelectorAll('.pattern.row3 span')].map(norm)
    const single = root.querySelector('.pattern:not(.row3) svg')?.innerHTML ?? ''
    return { options, clue, single, ducks: root.querySelectorAll('.ducks svg').length, circuit: !!root.querySelector('.circuit') }
  })
  if (info.circuit) {
    for (let guard = 0; guard < 14 && (await box.count()); guard++) {
      const wrong = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#veil .circuit .tile')].findIndex(t => !t.classList.contains('right')))
      if (wrong < 0) break
      await tap(wrong)
    }
    return
  }
  let answer: number[]
  if (info.ducks) answer = [info.ducks]
  else if (info.clue.length) answer = info.clue.map(c => info.options.find(o => o.svg === c)!.id)
  else {
    const exact = info.options.find(o => o.svg === info.single)
    answer = exact ? [exact.id] : []
  }
  if (wrongFirst) await tap(info.options.find(o => o.id !== answer[0])!.id)
  if (answer.length) for (const a of answer) await tap(a)
  else for (const o of info.options) { if (!(await box.count())) break; await tap(o.id) } // silhouettes and map halves: try them
}

export class Keys {
  private down = new Set<string>()
  constructor(private page: Page) {}
  async set(want: string[]) {
    for (const k of [...this.down]) if (!want.includes(k)) { await this.page.keyboard.up(k); this.down.delete(k) }
    for (const k of want) if (!this.down.has(k)) { await this.page.keyboard.down(k); this.down.add(k) }
  }
}
export function directions(dx: number, dz: number) {
  const out: string[] = []
  if (dx > 0.38) out.push('d'); if (dx < -0.38) out.push('a')
  if (dz > 0.38) out.push('s'); if (dz < -0.38) out.push('w')
  return out
}

/** Play the running activity until a dialog titled `until` appears. */
export async function play(page: Page, until: RegExp, steer: (dirs: string[], brake: boolean) => Promise<void>, seconds = 360) {
  const end = Date.now() + seconds * 1000
  let lastDist = 0, progress = Date.now(), side = 1, unstick = 0, pressed = 0, puzzles = 0
  const log: string[] = []
  const press = async (id: string) => {
    if (Date.now() - pressed < 700) return
    pressed = Date.now()
    await page.locator(`[data-a="act:${id}"]`).click({ timeout: 2000 }).catch(() => undefined)
  }
  while (Date.now() < end) {
    const seen = await look(page)
    if (until.test(seen.dialog)) { await steer([], false); return }
    if (seen.dialog) {
      await steer([], false)
      if (await page.locator('#veil .box.puzzle').count()) await solvePuzzle(page, puzzles++ === 0)
      else if (/^Larm/.test(seen.dialog)) await page.getByRole('button', { name: /Jaga!/ }).click()
      else await page.keyboard.press('Escape')
      continue
    }
    const kind = (await stored(page)).stageKind
    const use = seen.acts.use ?? '', g = seen.goal
    let dirs: string[] = [], brake = false
    const flying = 'exit' in seen.acts && /Landa|Avbryt/.test(seen.acts.exit)
    if ('block' in seen.acts && g) {
      // A getaway is on the move: siren on, follow the route, and ask for a roadblock and a mat in turn.
      if (await page.locator('[data-a="act:siren"][aria-pressed="false"]').count()) await press('siren')
      else if (Math.floor(Date.now() / 3000) % 4 === 0 && 'prank' in seen.acts) await press('prank')
      else await press(Math.floor(Date.now() / 9000) % 2 ? 'mat' : 'block')
      dirs = g.dist > 7 ? directions(g.dx, g.dz) : []
      brake = g.dist <= 7
    } else if (g) {
      const heli = kind === 'land' || kind === 'heliScan' || kind === 'airCollect'
      const car = kind === 'chaseCar', bike = kind === 'bikeTrail'
      const toward = directions(g.dx, g.dz)
      if (heli) {
        if (flying) {
          dirs = g.dist > 3 ? toward : []; brake = g.dist <= 3
          if (kind === 'land' && g.dist < 3.5 && seen.acts.exit === 'Landa') await press('exit')
          if (seen.acts.exit === 'Avbryt') { dirs = []; brake = false }
        } else if (seen.ride !== 'foot') await press('exit')
        else if (seen.acts.enter === 'Flyg') await press('enter')
        else dirs = toward
      } else if (car || bike) {
        if (flying) await press('exit')
        else if (bike && seen.ride !== 'foot' && seen.ride !== 'bike') await press('exit')
        else if (seen.ride === 'foot') {
          if (seen.acts.enter === 'Kör') await press('enter')
          else if (use === 'Byt till hoj') await press('use')
          else dirs = toward
        } else { dirs = car && g.dist < 11 ? [] : toward; brake = car && g.dist < 11 }
      } else if (flying) {
        if (g.dist < 9) { brake = true; await press('exit') } else dirs = seen.acts.exit === 'Avbryt' ? [] : toward
      } else if (seen.ride !== 'foot') {
        if (g.dist < (kind === null ? 9 : 25) || kind !== null) await press('exit')
        else dirs = toward
      } else {
        dirs = g.dist > 0.6 ? toward : []
        if (use && !['Karta', 'Larm!', 'Låst dörr'].includes(use)) await press('use')
      }
    } else if (use && !['Karta', 'Larm!'].includes(use)) await press('use')
    if (Math.abs((g?.dist ?? 0) - lastDist) > 1.2) { lastDist = g?.dist ?? 0; progress = Date.now() }
    else if (dirs.length && Date.now() - progress > 3500) { unstick = Date.now() + 800; progress = Date.now(); side = -side }
    if (Date.now() < unstick && g) dirs = directions(-g.dz * side, g.dx * side)
    await steer(dirs, brake)
    await page.waitForTimeout(40)
    const tag = `${kind} ${use}`
    if (log[log.length - 1] !== tag) log.push(tag)
  }
  const s = await stored(page)
  throw new Error(`Timed out. stage=${JSON.stringify(s.active && s.cases[s.active])} kind=${s.stageKind} pos=${JSON.stringify(s.pos)} last=${log.slice(-8).join(' | ')}`)
}
