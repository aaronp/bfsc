// What bfsc.wasm was built from: `build.sh` runs this, and the test compares, so a source changed
// without a rebuild fails at once. That the bytes are right is for rebuild.sh, in CI.
import { Glob } from 'bun'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const pkg = join(import.meta.dir, '..'), src = pkg
const sha = (parts: (string | Uint8Array)[]) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex') }

const VERSION_FILE = 'app/version.blood'
export function hashes() {
  const files = [...new Glob('{app,uint}/**/*.blood').scanSync(src), 'workspace.blood', 'build.sh', 'env.sh', 'scripts/clang.sh'].sort()
  const of = (fs: string[]) => sha(fs.flatMap((f) => [f, '\0', readFileSync(join(src, f)), '\0']))
  return { SOURCE: of(files), BUILD: of(files.filter((f) => f !== VERSION_FILE)).slice(0, 8), WASM: sha([readFileSync(join(pkg, 'bfsc.wasm'))]) }
}
if (import.meta.main && process.argv[2] === 'version') {
  // before the build: what the wasm says it is, in every contract's metadata
  const { VERSION } = await import('../src/version')
  writeFileSync(join(src, VERSION_FILE), readFileSync(join(src, VERSION_FILE), 'utf8').replace(/(VERSION: str = ")[^"]*/, (_, a) => a + VERSION).replace(/(BUILD: str = ")[^"]*/, (_, a) => a + hashes().BUILD))
} else if (import.meta.main) {
  const h = hashes()
  writeFileSync(join(pkg, 'src/built.ts'), `// Written by build.sh: sha256 of the Blood sources and of the bfsc.wasm they gave.\nexport const SOURCE = '${h.SOURCE}'\nexport const WASM = '${h.WASM}'\n/** What metadata has in the place of solc's commit. */\nexport const BUILD = '${h.BUILD}'\n`)
}
