import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The game is served at games.bnjcs.xyz/concretekings/, so it builds into
// dist/concretekings/ with that base path. The repo's build script
// (../scripts/build.mjs) copies everything in dist/ to the site.
export default defineConfig({
  base: '/concretekings/',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist/concretekings',
    emptyOutDir: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
})
