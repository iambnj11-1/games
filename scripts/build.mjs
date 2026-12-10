// Builds the whole games site into dist/ (what Cloudflare serves).
//
//   Root files (index.html, 404.html, _headers, robots.txt, feedback.js)  -> dist/
//   A game folder with no package.json (plain HTML)           -> dist/<folder>/
//   A game folder with a package.json (built game)            -> npm ci + npm run build
//                                                               inside it, then its own
//                                                               dist/ is copied into dist/
//
// A built game decides its own URL by where it builds to: Concrete Kings
// builds to concrete-kings/dist/concretekings/, so it is served at /concretekings/.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const out = join(root, 'dist')
const ROOT_FILES = ['index.html', '404.html', '_headers', 'robots.txt', 'feedback.js', 'gamepad.js']
const SKIP = new Set(['dist', 'scripts', 'worker', 'node_modules', '.git', '.github', '.wrangler'])

rmSync(out, { recursive: true, force: true })
mkdirSync(out)
for (const f of ROOT_FILES) cpSync(join(root, f), join(out, f))

for (const name of readdirSync(root)) {
  const dir = join(root, name)
  if (SKIP.has(name) || name.startsWith('.') || !statSync(dir).isDirectory()) continue

  if (existsSync(join(dir, 'package.json'))) {
    console.log(`\n== building ${name}`)
    const run = cmd => execSync(cmd, { cwd: dir, stdio: 'inherit' })
    if (!existsSync(join(dir, 'node_modules'))) run('npm ci')
    run('npm run build')
    cpSync(join(dir, 'dist'), out, { recursive: true })
  } else if (existsSync(join(dir, 'index.html'))) {
    console.log(`== copying ${name}`)
    cpSync(dir, join(out, name), { recursive: true })
  }
}
console.log('\nSite built in dist/')
