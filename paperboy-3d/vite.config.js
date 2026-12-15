import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Served at games.bnjcs.xyz/paperboy-3d/. The repo's build script
// (../scripts/build.mjs) copies everything in dist/ onto the site.
// Two pages: index.html (Maple Lane race) and downtown.html (Downtown Dash).
export default defineConfig({
  base: '/paperboy-3d/',
  build: {
    outDir: 'dist/paperboy-3d',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        downtown: resolve(import.meta.dirname, 'downtown.html'),
      },
    },
  },
})
