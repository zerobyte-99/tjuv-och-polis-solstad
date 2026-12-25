/** Station door, radio panel, sound, station additions and a fully equipped workshop. */
import { test, expect } from '@playwright/test'
import { watch, seed, savedGame, ready, stored, Keys } from './e2e-helpers'

test('ut genom dörren börjar till fots, figur och byggen sparas', async ({ page, baseURL }) => {
  const errors = watch(page, baseURL!)
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /Alex/ }).click()
  await page.getByRole('button', { name: /^Kim$/ }).click()
  await page.getByRole('button', { name: /^Verkstad$/ }).click()
  await page.getByRole('button', { name: /^Tungt$/ }).click()
  await page.getByRole('button', { name: /^Motorcykel$/ }).click()
  await page.getByRole('button', { name: /^Turbo$/ }).click()
  await page.getByRole('button', { name: /^Till stationen$/ }).click()
  const keys = new Keys(page)
  await keys.set(['s'])
  await expect(page.locator('[data-a="act:use"]')).toHaveText(/Gå ut|Ut/, { timeout: 8000 })
  await keys.set([])
  await page.keyboard.press('e')
  await expect(page.getByText('Till fots', { exact: true })).toBeVisible()
  await page.reload()
  await ready(page)
  const s = await stored(page)
  expect([s.officer, s.builds.car.armor, s.builds.bike.turbo, s.builds.heli.armor]).toEqual(['kim', 2, true, 1])
  expect(errors).toEqual([])
})

test('larmpanelen fälls ihop efter 10 s och öppnas igen med Radio; ljudet startar och stängs av', async ({ page, baseURL }) => {
  const errors = watch(page, baseURL!)
  await page.addInitScript(() => {
    const Real = window.AudioContext, made: AudioContext[] = []
    ;(window as unknown as { audio_: AudioContext[] }).audio_ = made
    window.AudioContext = class extends Real { constructor() { super(); made.push(this) } }
  })
  await page.goto('/')
  await ready(page)
  const states = () => page.evaluate(() => (window as unknown as { audio_: AudioContext[] }).audio_.map(a => a.state))
  expect(await states()).toEqual([])
  await page.getByRole('button', { name: /^Fri patrull$/ }).click()
  await expect.poll(states).toEqual(['running'])
  await page.getByRole('button', { name: /^Radio$/ }).click()
  await page.getByRole('button', { name: /Prova ett larm/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 14000 })
  expect((await stored(page)).dispatch.live?.phase).toBe('offer')
  await page.getByRole('button', { name: /^Radio$/ }).click()
  await expect(page.getByText(/POLISRADIO ·/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Stäng av ljud$/ }).click()
  await expect(page.getByRole('button', { name: /^Sätt på ljud$/ })).toBeVisible()
  await expect.poll(async () => (await stored(page)).settings.muted).toBe(true)
  expect(errors).toEqual([])
})

test('full utrustning och 20 lösta fall: station och verkstad', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(20, s => {
    for (const b of Object.values(s.builds)) Object.assign(b, { paint: 6, style: 2, armor: 2, turbo: true, lightbar: 2, trim: 1, decal: 2, horn: 1, lamps: true, flag: true, radar: true, duck: true, extraA: true, extraB: true })
    s.medals = ['first', 'careful', 'explorer', 'collector', 'dog', 'helper', 'detective', 'secret']
    s.collected = ['centrum', 'park', 'hamn', 'sol', 'strand'].flatMap(a => [0, 1, 2, 3, 4].map(i => a + i))
    s.storeOpen = true
  }))
  await page.goto('/')
  await ready(page)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `evidence/${info.project.name}-full-station.png` })
  await page.getByRole('button', { name: /^Verkstad$/ }).click()
  for (const [name, file] of [[/^Polisbil$/, 'bil'], [/^Motorcykel$/, 'cykel'], [/^Helikopter$/, 'heli']] as const) {
    await page.getByRole('button', { name }).click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `evidence/${info.project.name}-full-${file}.png` })
  }
  expect(errors).toEqual([])
})
