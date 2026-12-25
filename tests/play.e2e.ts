import { test, expect } from '@playwright/test'
import { watch, seed, savedGame, ready, stored, play, Keys } from './e2e-helpers'

const cases: [string, number, string][] = [['M01', 0, 'Den försvunna guldtårtan'], ['M09', 8, 'Snabbare än glassen'], ['M20', 19, 'Den stora durianjakten']]
for (const [id, solved, title] of cases) test(`${id} spelas med tangentbord i webbläsaren`, async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(solved))
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /^Uppdrag$/ }).click()
  await page.getByRole('button', { name: new RegExp(title) }).click()
  await page.getByRole('button', { name: /^Ta uppdraget$/ }).click()
  const keys = new Keys(page)
  await play(page, /Uppdraget klart!/, (dirs, brake) => keys.set(brake ? [...dirs, 'Shift'] : dirs), 400)
  await page.screenshot({ path: `evidence/${info.project.name}-${id}-slut.png` })
  const state = await stored(page)
  expect(state.cases[id as 'M01']!.done).toBe(true)
  expect(errors).toEqual([])
})

test('Ett spontant larm jagas och fångas', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(0, s => { s.dispatch.next = 4; s.dispatch.bag = ['A1'] }))
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /^Fri patrull$/ }).click()
  await expect(page.getByText(/POLISRADIO ·/)).toBeVisible({ timeout: 30000 })
  await page.screenshot({ path: `evidence/${info.project.name}-larm.png` })
  await page.getByRole('button', { name: /Jaga!/ }).click()
  const keys = new Keys(page)
  await play(page, /Fångad!/, (dirs, brake) => keys.set(brake ? [...dirs, 'Shift'] : dirs), 130)
  await page.screenshot({ path: `evidence/${info.project.name}-fangad.png` })
  await expect(page.getByText('+120 poäng · +5 resurser · +7 trygghet')).toBeVisible()
  const state = await stored(page)
  expect([state.city.points, state.city.resources, state.city.safety]).toEqual([240, 95, 100])
  expect(errors).toEqual([])
})
