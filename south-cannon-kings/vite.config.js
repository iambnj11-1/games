import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served at games.bnjcs.xyz/southcannonkings/. The repo's build script
// (../scripts/build.mjs) copies everything in dist/ onto the site.
export default defineConfig({
  base: '/southcannonkings/',
  plugins: [react()],
  build: { outDir: 'dist/southcannonkings', emptyOutDir: true },
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
})
