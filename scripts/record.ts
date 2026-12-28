// What bfsc.wasm was built from: `build.sh` runs this, and the test compares, so a source changed
// without a rebuild fails at once. That the bytes are right is for rebuild.sh, in CI.
import { Glob } from 'bun'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const pkg = join(import.meta.dir, '..'), src = pkg
const sha = (parts: (string | Uint8Array)[]) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex') }

export function hashes() {
  const files = [...new Glob('{app,uint}/**/*.blood').scanSync(src), 'workspace.blood', 'build.sh', 'env.sh'].sort()
  return { SOURCE: sha(files.flatMap((f) => [f, '\0', readFileSync(join(src, f)), '\0'])), WASM: sha([readFileSync(join(pkg, 'bfsc.wasm'))]) }
}
if (import.meta.main) {
  const h = hashes()
  writeFileSync(join(pkg, 'src/built.ts'), `// Written by build.sh: sha256 of the Blood sources and of the bfsc.wasm they gave.\nexport const SOURCE = '${h.SOURCE}'\nexport const WASM = '${h.WASM}'\n`)
}
