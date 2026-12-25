/** At least 60 seconds of driving a busy route; frame times come from the page itself. */
import { test, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { watch, seed, savedGame, ready, Keys } from './e2e-helpers'

test('bildtider på en livlig rutt i minst 60 s', async ({ page, baseURL }, info) => {
  const errors = watch(page, baseURL!)
  await seed(page, savedGame(0))
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /^Fri patrull$/ }).click()
  const renderer = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2')!; const e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) })
  await page.evaluate(() => {
    const w = window as unknown as { frames_: number[] }
    w.frames_ = []
    let last = performance.now()
    const tick = (now: number) => { w.frames_.push(now - last); last = now; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  const keys = new Keys(page), route = ['d', 'w', 'a', 's', 'a', 'w', 'd', 's']
  const end = Date.now() + 68000
  for (let i = 0; Date.now() < end; i++) {
    await keys.set([route[i % route.length]])
    await page.waitForTimeout(2800)
    const offer = page.getByRole('button', { name: /^Avstå$/ })
    if (await offer.count()) await offer.click()
  }
  await keys.set([])
  const frames = await page.evaluate(() => (window as unknown as { frames_: number[] }).frames_.slice(30))
  const sorted = [...frames].sort((a, b) => a - b), at = (q: number) => +sorted[Math.floor(q * (sorted.length - 1))].toFixed(1)
  const total = frames.reduce((a, b) => a + b, 0)
  const memory = await page.evaluate(() => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0)
  const result = { renderer, viewport: page.viewportSize(), seconds: +(total / 1000).toFixed(1), frames: frames.length, fps: +(frames.length / total * 1000).toFixed(1), medianMs: at(0.5), p95Ms: at(0.95), p99Ms: at(0.99), worstMs: at(1), heapMB: +(memory / 1e6).toFixed(0) }
  writeFileSync(`evidence/perf-${process.env.PW_GPU || 'software'}-${info.project.name}.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result))
  await page.screenshot({ path: `evidence/${info.project.name}-rutt.png` })
  expect(result.seconds).toBeGreaterThan(60)
  expect(errors).toEqual([])
})
