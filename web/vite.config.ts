/// <reference types="vitest/config" />
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { buildKeys } from './scripts/signingKeys.mjs'

// The keys this build trusts (signed-web-app D3, D11): the official keys, or
// the public half of WEB_SIGNING_KEY. Built into the service worker, which
// trusts them on first use, and into the page, which names official ones.
const signing = buildKeys()

// The production bundle is written into the Go module so it can be embedded in
// the single binary (see internal/web/web.go).
/**
 * The task page (task-pages D8) is not the app: no web app manifest and no service
 * worker registration in t.html, so a guest's browser never installs or precaches
 * the app. The PWA plugin adds both to every page; this takes them out of that one.
 */
function taskPageWithoutPwa(): Plugin {
  return {
    name: 'opentodo-task-page-without-pwa',
    enforce: 'post',
    // After everything is written: the PWA plugin adds its tags late in the build.
    writeBundle(options) {
      const file = path.join(options.dir ?? '', 't.html')
      if (!fs.existsSync(file)) return
      const html = fs.readFileSync(file, 'utf8')
        .replace(/<link rel="manifest"[^>]*>/g, '')
        .replace(/<script id="vite-plugin-pwa:register-sw"[^>]*><\/script>/g, '')
      fs.writeFileSync(file, html)
    },
  }
}

export default defineConfig({
  define: {
    __APP_KEYS__: JSON.stringify(signing.keys.map((k: { spki: string }) => k.spki)),
    __OFFICIAL_KEYS__: JSON.stringify(signing.official),
  },
  plugins: [
    react(),
    taskPageWithoutPwa(),
    tailwindcss(),
    VitePWA({
      // Our own worker (OpenSpec attachments D9, signed-web-app): it installs
      // the app from the signed file list (scripts/app-manifest.mjs, whose
      // install/lazy rule matches the globs below) and handles the share
      // sheet's POST with files. The Workbox-format list is still injected, as
      // data for the Android apps that read it from sw.js (signed-web-app D6).
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-maskable-512.png'],
      manifest: {
        name: 'OpenTodo',
        short_name: 'OpenTodo',
        description: 'Your tasks, your server. Open-source, local-first task manager.',
        theme_color: '#047857',
        // The dark canvas (DARK_BAR in src/ui/tokens/accents.ts): a manifest has one splash
        // colour, and a bright flash on a phone in dark mode is worse than a dark splash
        // before a light app. appearance.test.ts pins it to DARK_BAR.
        background_color: '#080d1d',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        // OpenSpec share-capture and attachments D9: the installed app is offered in
        // the system share sheet, files included. The service worker (src/sw.ts)
        // answers the POST offline and hands the files to /share through IndexedDB.
        share_target: {
          action: '/share',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title', text: 'text', url: 'url',
            files: [{ name: 'files', accept: ['image/*', 'application/pdf', 'text/*', 'audio/*', 'video/*', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip'] }],
          },
        },
        // voice-notes-capture D4: a long press on the installed app's icon offers New voice note.
        shortcuts: [{ name: 'New voice note', short_name: 'Voice note', url: '/notes?record=1', icons: [{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png' }] }],
        // Rendered from web/src/ui/icons/brand.svg by scripts/brand-icons.mjs (sidebar-v2
        // D3). The paths stay, so installed apps pick up a new mark by content; the
        // maskable icon fills its square, the mark inside the safe zone.
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      injectManifest: {
        // Precache only the built assets. The worker has deliberately no runtime
        // caching: nothing under /api/ (in particular the live event stream
        // /api/v1/sync/events) may ever be served from or stored in a cache.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,md}'],
        // The map (task-locations D5) is not precached: it needs the network for
        // its tiles anyway, and a device with maps off should never download it.
        globIgnores: ['**/MapView-*', '**/maplibre-gl-worker-*', 't.html', '**/assets/t-*'],
        // The in-app help (every docs page, one lazy chunk) is precached so it reads
        // offline. It passed Workbox's default limit of 2 MiB per file on 2026-11-13,
        // and a file over the limit fails the build instead of being left out.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // A classic worker: no module syntax, so every browser that runs the app runs it.
        rollupFormat: 'iife',
      },
    }),
  ],
  build: {
    outDir: '../internal/web/dist',
    // Kept false so internal/web/dist/.gitkeep survives; `npm run build` removes the
    // previous hashed assets first, so old bundles never pile up in the embed.
    emptyOutDir: false,
    sourcemap: false,
    // Dynamic imports: the optional Vim layer (vim-keybindings), the note document
    // code lib/richtext (Yjs) and the notes editor (ProseMirror), both
    // collaborative-rich-text. All are precached by the service worker, so the
    // preload helper would only add bytes to the main chunk; skip it.
    modulePreload: false,
    rollupOptions: {
      // The task page (task-pages D8) is its own small document: no app shell, no
      // local database, no editor. The server serves t.html for /t/<secret>.
      input: { main: 'index.html', t: 't.html' },
      // An interface catalogue is named lang-<code>-<hash>.js (precache-device-language
      // D1), so the signed list can tell it from the aisle vocabularies, which share
      // their file names: the worker installs a catalogue only once the device uses it.
      output: {
        chunkFileNames: (chunk) => (/\/src\/locales\/[a-z]{2,3}(-[A-Za-z]+)?\.json$/.test(chunk.facadeModuleId ?? '') ? 'assets/lang-[name]-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  server: {
    port: 5173,
    // changeOrigin stays false: the API's cross-site check compares Origin with Host,
    // and the browser's Origin is this dev server (localhost:5173).
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: false },
      '/healthz': { target: 'http://localhost:8080', changeOrigin: false },
    },
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
    // Interaction tests seed IndexedDB and render whole screens; with every core
    // busy (parallel workers) a few take seconds. Conditions are awaited with
    // waitFor (ui/test-utils, 10 s), so the cap only has to catch a hang
    // (web-lint-and-test-hygiene).
    testTimeout: 30_000,
    // After-hooks run in the order they are declared: the shared teardown of
    // test-setup.ts first, while a file's own mocks still answer, then the file's.
    sequence: { hooks: 'list' },
    // Floating and zoned dates are pinned in UTC, as CI runs (planView's zoned due,
    // the "Calendars as of" time): a developer's own zone must not change results.
    env: { TZ: 'UTC' },
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    // Scale tests (2,000 rows) run alone in their own run, `npm run test:perf`
    // (vitest.perf.config.ts): inside the parallel pool they raced every other file
    // for the CPU and timed out under load (test audit F4). Contract tests need the
    // server binary: `npm run test:contract` (vitest.contract.config.ts).
    exclude: [...configDefaults.exclude, 'src/**/*.perf.test.{ts,tsx}', 'src/**/*.contract.test.ts'],
    // Token tests read index.css as text (src/ui/tokens); other CSS stays stubbed.
    css: { include: [/index\.css/] },
  },
})
