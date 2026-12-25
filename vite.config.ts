import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const BASE = '/muscle-log/';
const GROUND = '#bcd3d6';

export default defineConfig({
  base: BASE,
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      // The app never asks for the update, so a new version waits until every page of the old one is closed.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      includeManifestIcons: false, // the pattern below already saves them
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,bin,png,txt,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      manifest: {
        id: BASE,
        name: 'Muscle log',
        short_name: 'Muscle log',
        description: 'A workout log that lights up the muscles you used.',
        lang: 'en',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        theme_color: GROUND,
        background_color: GROUND,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/unit/**/*.test.ts'] },
});
