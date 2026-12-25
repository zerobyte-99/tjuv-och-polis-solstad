import { defineConfig } from '@playwright/test'
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
// PW_GPU=nvidia renders on the discrete GPU through Vulkan; PW_GPU=intel uses EGL. Default is headless software GL.
const gpu = process.env.PW_GPU === 'nvidia' ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-vulkan-surface']
  : process.env.PW_GPU === 'intel' ? ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] : []
const chromium = { channel: 'chromium', launchOptions: { args: [...gpu, '--autoplay-policy=no-user-gesture-required'] } }
const phone = (width: number, height: number) => ({ viewport: { width, height }, hasTouch: true, isMobile: true })
export default defineConfig({
  testDir: './tests', testMatch: '**/*.e2e.ts', workers: 1, timeout: 420000,
  reporter: [['list']],
  use: { baseURL, actionTimeout: 20000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', testIgnore: /(touch|perf)\.e2e\.ts/, use: { ...chromium, viewport: { width: 1366, height: 768 } } },
    { name: 'portrait', testMatch: /(start|touch|layout|flows)\.e2e\.ts/, use: { ...chromium, ...phone(390, 844) } },
    { name: 'landscape', testMatch: /(start|touch|layout|flows)\.e2e\.ts/, use: { ...chromium, ...phone(844, 390) } },
    { name: 'small', testMatch: /layout\.e2e\.ts/, use: { ...chromium, ...phone(360, 800) } },
    { name: 'tablet', testMatch: /layout\.e2e\.ts/, use: { ...chromium, ...phone(768, 1024) } },
    { name: 'fullhd', testMatch: /layout\.e2e\.ts/, use: { ...chromium, viewport: { width: 1920, height: 1080 } } },
    { name: 'perf', testMatch: /perf\.e2e\.ts/, use: { ...chromium, viewport: { width: 1366, height: 768 } } },
    { name: 'perf-mobile', testMatch: /perf\.e2e\.ts/, use: { ...chromium, ...phone(390, 844) } },
    { name: 'webkit', testMatch: /(start|layout)\.e2e\.ts/, use: { browserName: 'webkit', ...phone(390, 844) } },
  ],
  webServer: process.env.BASE_URL ? undefined : {
    command: 'npm exec -- vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL, reuseExistingServer: false,
  },
})
