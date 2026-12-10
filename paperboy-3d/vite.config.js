import { defineConfig } from 'vite'

// Served at games.bnjcs.xyz/paperboy-3d/. The repo's build script
// (../scripts/build.mjs) copies everything in dist/ onto the site.
export default defineConfig({
  base: '/paperboy-3d/',
  build: { outDir: 'dist/paperboy-3d', emptyOutDir: true, chunkSizeWarningLimit: 900 },
})
