/** Every screen at every target size: controls on screen, at least 48 px, not overlapping. */
import { test, expect, type Page } from '@playwright/test'
import { watch, seed, savedGame, ready } from './e2e-helpers'

/** Visible buttons of the current layer, with anything wrong about them. */
async function faults(page: Page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('#veil [role=dialog]')
    const scope: ParentNode = dialog ?? document
    const out: string[] = []
    const boxes: { name: string; r: DOMRect; scrolls: boolean }[] = []
    for (const el of scope.querySelectorAll<HTMLElement>('button, input')) {
      const r = el.getBoundingClientRect()
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue
      const name = el.getAttribute('aria-label') || el.textContent!.trim().slice(0, 30) || el.className
      const scrolls = !!el.closest('.box, .scroll')
      if (r.width < 47.5 || r.height < 47.5) out.push(`${name}: ${Math.round(r.width)}x${Math.round(r.height)}`)
      if (r.left < -1 || r.right > innerWidth + 1 || (!scrolls && (r.top < -1 || r.bottom > innerHeight + 1))) out.push(`${name}: utanför skärmen`)
      boxes.push({ name, r, scrolls })
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      if (a.scrolls !== b.scrolls) continue
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (w > 2 && h > 2) out.push(`${a.name} ligger över ${b.name}`)
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('sidan rullar i sidled')
    return out
  })
}

test('alla skärmar får plats', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!), found: string[] = []
  await seed(page, savedGame(12, s => { s.collected = ['centrum0', 'park0']; s.dispatch.bag = ['A7'] }))
  await page.goto('/')
  await ready(page)
  const check = async (name: string) => {
    await page.waitForTimeout(700)
    await page.screenshot({ path: `evidence/${info.project.name}-${name}.png` })
    for (const f of await faults(page)) found.push(`${name}: ${f}`)
  }
  const click = (name: RegExp) => page.getByRole('button', { name }).first().click()
  const menu = async (item: RegExp) => { await click(/^Paus och meny$/); await click(item) }
  const back = () => page.keyboard.press('Escape')
  await check('01-station')
  await click(/^Uppdrag$/); await check('02-uppdrag')
  await click(/Den försvunna guldtårtan/); await check('03-uppdragskort'); await back()
  await menu(/^Medaljer$/); await check('04-medaljer'); await back()
  await menu(/^Inställningar$/); await check('05-installningar'); await back()
  await menu(/^Hjälp$/); await check('06-hjalp'); await back()
  await menu(/^Välj polis$/); await check('07-poliser'); await back()
  await click(/^Verkstad$/); await check('08-verkstad')
  await click(/^Motorcykel$/); await check('09-motorcykel')
  await click(/^Helikopter$/); await check('10-helikopter')
  await click(/^Polisbil$/)
  await click(/^Till stationen$/)
  await click(/^Fri patrull$/); await check('11-stad')
  await click(/^Gå ur$/); await check('12-till-fots')
  await click(/^Verktyg$/); await check('13-verktyg'); await back()
  await click(/^Öppna stadskartan$/); await check('14-karta'); await back()
  await click(/^Radio$/); await check('15-radio')
  await click(/Prova ett larm/); await check('16-larm')
  await click(/Jaga!/); await check('17-jakt')
  await click(/^Kör$/); await check('17b-biljakt')
  await expect(page.getByRole('button', { name: /Vägspärr/ })).toBeVisible()
  await menu(/^Uppdrag$/); await check('18-meny'); await back()
  expect(found).toEqual([])
  expect(errors).toEqual([])
})

test('tappad grafikkontext visar svenska och återhämtar sig', async ({ page, baseURL }) => {
  watch(page, baseURL!)
  await page.goto('/')
  await ready(page)
  await page.evaluate(() => {
    const gl = (document.querySelector('#w') as HTMLCanvasElement).getContext('webgl2')!
    const lose = gl.getExtension('WEBGL_lose_context')!
    ;(window as unknown as { back_: () => void }).back_ = () => lose.restoreContext()
    lose.loseContext()
  })
  await expect(page.getByText('3D pausades')).toBeVisible()
  await page.evaluate(() => (window as unknown as { back_: () => void }).back_())
  await expect(page.getByText('3D pausades')).toBeHidden({ timeout: 15000 })
})

test('utan WebGL 2 förklaras det på svenska', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) { return type === 'webgl2' ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest) } as typeof real
  })
  await page.goto('/')
  await expect(page.getByText('3D kunde inte starta')).toBeVisible({ timeout: 30000 })
})
