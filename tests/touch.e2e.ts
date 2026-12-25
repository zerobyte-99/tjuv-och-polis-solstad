/** Two fingers at once, cancelled touches and rotation, with real touch events. */
import { test, expect, type Page, type CDPSession } from '@playwright/test'
import { watch, seed, savedGame, ready, stored, play } from './e2e-helpers'

type Finger = { x: number; y: number; id: number }
const touch = (cdp: CDPSession, type: 'touchStart'|'touchMove'|'touchEnd'|'touchCancel', points: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
const centre = async (page: Page, q: string) => { const r = (await page.locator(q).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }
const kmh = async (page: Page) => parseInt((await page.locator('#speed').textContent()) ?? '0', 10)
const pos = async (page: Page) => (await stored(page)).pos

test('styrning och broms samtidigt, avbruten touch och rotation', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(0))
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /^Fri patrull$/ }).tap()
  const cdp = await page.context().newCDPSession(page)
  const stick = await centre(page, '.stick'), brake = await centre(page, '[data-a="act:brake"]')
  // Drag far outside the ring: pointer capture has to keep steering alive.
  await touch(cdp, 'touchStart', [{ ...stick, id: 1 }])
  await touch(cdp, 'touchMove', [{ x: stick.x + 190, y: stick.y, id: 1 }])
  await page.waitForTimeout(1800)
  const fast = await kmh(page)
  expect(fast).toBeGreaterThan(15)
  // A second finger on the brake while the first keeps steering.
  await touch(cdp, 'touchStart', [{ x: stick.x + 190, y: stick.y, id: 1 }, { ...brake, id: 2 }])
  await page.waitForTimeout(500)
  expect(await kmh(page)).toBeLessThan(fast)
  await touch(cdp, 'touchEnd', [{ x: stick.x + 190, y: stick.y, id: 1 }])
  await page.screenshot({ path: `evidence/${info.project.name}-touch-kor.png` })
  await touch(cdp, 'touchCancel', [])
  await page.waitForTimeout(2500)
  expect(await kmh(page)).toBeLessThanOrEqual(1)
  // Rotating the device drops any held input.
  await touch(cdp, 'touchStart', [{ ...stick, id: 3 }])
  await touch(cdp, 'touchMove', [{ x: stick.x, y: stick.y - 40, id: 3 }])
  await page.waitForTimeout(600)
  const size = page.viewportSize()!
  await page.setViewportSize({ width: size.height, height: size.width })
  await page.waitForTimeout(3000)
  expect(await kmh(page)).toBeLessThanOrEqual(1)
  await touch(cdp, 'touchCancel', [])
  await page.setViewportSize(size)
  const before = await pos(page)
  await page.waitForTimeout(4500)
  const after = await pos(page)
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.5)
  // Sound and calmer motion are reachable by touch and are remembered.
  await page.getByRole('button', { name: /^Stäng av ljud$/ }).tap()
  await page.getByRole('button', { name: /^Paus och meny$/ }).tap()
  await page.getByRole('button', { name: /^Inställningar$/ }).tap()
  await page.getByRole('button', { name: /Lugnare rörelser/ }).tap()
  await page.getByRole('button', { name: /^Klar$/ }).tap()
  await expect.poll(async () => { const s = await stored(page); return [s.settings.muted, s.settings.reducedMotion] }).toEqual([true, true])
  expect(errors).toEqual([])
})

test('M01 spelas med en tumme på spaken', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(0))
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /^Uppdrag$/ }).tap()
  await page.getByRole('button', { name: /Den försvunna guldtårtan/ }).tap()
  await page.getByRole('button', { name: /^Ta uppdraget$/ }).tap()
  const cdp = await page.context().newCDPSession(page)
  let held = false
  const lift = async () => { if (held) { held = false; await touch(cdp, 'touchEnd', []) } }
  await play(page, /Uppdraget klart!/, async dirs => {
    if (!dirs.length || !(await page.locator('.stick').count())) return lift()
    const c = await centre(page, '.stick')
    const dx = (dirs.includes('d') ? 1 : 0) - (dirs.includes('a') ? 1 : 0), dy = (dirs.includes('s') ? 1 : 0) - (dirs.includes('w') ? 1 : 0)
    // Buttons are tapped by a second finger in play(); here the thumb only steers.
    if (!held) { held = true; await touch(cdp, 'touchStart', [{ ...c, id: 7 }]) }
    await touch(cdp, 'touchMove', [{ x: c.x + dx * 45, y: c.y + dy * 45, id: 7 }])
  }, 300)
  await page.screenshot({ path: `evidence/${info.project.name}-M01-touch-slut.png` })
  expect((await stored(page)).cases.M01!.done).toBe(true)
  expect(errors).toEqual([])
})
