import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

// Auf GitHub Pages liegt das Spiel unter /<repo-name>/. Der Workflow setzt BASE_PATH.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', assetsInlineLimit: 0 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Kronenerbe',
        short_name: 'Kronenerbe',
        description: 'Ein entspanntes Stadtbauspiel auf einer schwebenden Insel.',
        lang: 'de',
        theme_color: '#2a1f17',
        background_color: '#2a1f17',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2,woff}'] },
    }),
  ],
});
