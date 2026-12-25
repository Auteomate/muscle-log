import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 20_000,
  expect: { timeout: 4_000 },
  fullyParallel: true,
  workers: 3,
  reporter: 'line',
  use: {
    actionTimeout: 4_000,
    baseURL: 'http://localhost:4173/muscle-log/',
    channel: 'chrome',
    viewport: { width: 393, height: 851 },
    timezoneId: 'Asia/Singapore',
    hasTouch: true,
    isMobile: true,
    // Software 3D, so the Glass body can be tested on machines without a graphics card.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'node node_modules/vite/bin/vite.js preview --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173/muscle-log/', reuseExistingServer: false },
});
