import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:4173/muscle-log/',
    channel: 'chrome',
    viewport: { width: 393, height: 851 },
    hasTouch: true,
    isMobile: true,
    // Software 3D, so the Glass body can be tested on machines without a graphics card.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/muscle-log/', reuseExistingServer: false },
});
