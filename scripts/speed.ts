// The README's table: both compilers, same input, same process, alternating. `bun scripts/speed.ts`
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import solc from 'solc'
import { load } from '../src/index'
import { imports } from '../src/imports'

const root = join(import.meta.dir, '..'), read = (f: string) => readFileSync(join(root, f), 'utf8')
const wasm = readFileSync(join(root, 'bfsc.wasm')), bfsc = load(wasm)
/** `roots` and everything they import. */
function closure(roots: string[]) {
  const out: Record<string, { content: string }> = {}, todo = [...roots]
  for (let f; (f = todo.pop()); ) {
    if (out[f]) continue
    out[f] = { content: read(f.startsWith('@') ? `node_modules/${f}` : f) }
    todo.push(...imports(out[f]!.content).map((to) => (to.startsWith('.') ? join(f!, '..', to) : to)))
  }
  return out
}
const token = closure(['example/Token.sol'])
// solc needs `viaIR` for P256.sol, so what imports it is left out
const oz = closure([...new Bun.Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: join(root, 'node_modules') })].filter((f) => !Object.keys(closure([f])).some((x) => x.endsWith('/P256.sol'))))
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!.toFixed(1)
for (const [name, sources, n] of [['example/Token.sol', token, 15], [`OpenZeppelin, ${Object.keys(oz).length} files`, oz, 3]] as const) {
  const input = JSON.stringify({ language: 'Solidity', sources, settings: { outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } })
  const time = (c: { compile(i: string): string }) => {
    const t = performance.now(), o = JSON.parse(c.compile(input)), bad = o.errors?.find((e: any) => e.severity === 'error')
    if (bad) throw new Error(bad.formattedMessage ?? bad.message)
    return performance.now() - t
  }
  const ours: number[] = [], theirs: number[] = [], first = [time(bfsc), time(solc)]
  for (let i = 0; i < n; i++) { ours.push(time(bfsc)); theirs.push(time(solc)) }
  console.log(`${name}: bfsc ${median(ours)} ms, solc ${median(theirs)} ms (median of ${n}); first call ${first.map((x) => x.toFixed(1)).join(', ')}`)
}
console.log(`bfsc.wasm ${wasm.length} bytes, ${brotliCompressSync(wasm).length} brotli`)
