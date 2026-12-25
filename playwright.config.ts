import { defineConfig } from '@playwright/test';

// GitHub's machines draw the 3D body in software several times slower than a laptop, so give them longer.
const slow = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: slow ? 90_000 : 20_000,
  expect: { timeout: slow ? 20_000 : 4_000 },
  fullyParallel: true,
  workers: slow ? 2 : 3,
  reporter: 'line',
  use: {
    actionTimeout: slow ? 20_000 : 4_000,
    baseURL: 'http://localhost:4173/muscle-log/',
    channel: 'chrome',
    viewport: { width: 393, height: 851 },
    timezoneId: 'Asia/Singapore',
    // Saved files would get in the way of tests that slow down or break a download. offline.spec.ts turns this back on.
    serviceWorkers: 'block',
    hasTouch: true,
    isMobile: true,
    // Software 3D, so the Glass body can be tested on machines without a graphics card.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'node node_modules/vite/bin/vite.js preview --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173/muscle-log/', reuseExistingServer: false },
});
