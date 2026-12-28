// The README's table: both compilers, same input, taking turns. The native programs (needs `make native`, and solc's as
// SOLC=<path>), or else both as wasm. `bun scripts/speed.ts`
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
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!
const program = (path: string) => ({ compile: (input: string) => Bun.spawnSync([path, '--standard-json'], { stdin: Buffer.from(input) }).stdout.toString() })
const [ours, theirs] = process.env.SOLC ? [program(join(root, `dist/native/${process.platform}-${process.arch}/bfsc`)), program(process.env.SOLC)] : [bfsc, solc]
for (const [name, sources, n] of [['example/Token.sol', token, 15], [`OpenZeppelin, ${Object.keys(oz).length} files`, oz, 3]] as const) {
  for (const enabled of [false, true]) {
    // without the metadata solc adds to each contract, so that the sizes are of code alone
    const settings = { optimizer: { enabled }, metadata: { appendCBOR: false }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } }
    const input = JSON.stringify({ language: 'Solidity', sources, settings })
    const [a, b] = [ours, theirs].map((c: { compile(i: string): string }) => ({ c, ms: [] as number[], bytes: 0 })) as [any, any]
    for (let i = 0; i <= n; i++) for (const x of [a, b]) {
      const t = performance.now(), text = x.c.compile(input), ms = performance.now() - t, o = JSON.parse(text), bad = o.errors?.find((e: any) => e.severity === 'error')
      if (bad) throw new Error(bad.formattedMessage ?? bad.message)
      if (i) x.ms.push(ms) // the first is a warm-up
      x.bytes = Object.values<any>(o.contracts).flatMap((f) => Object.values<any>(f)).reduce((sum, c) => sum + c.evm.deployedBytecode.object.length / 2, 0)
    }
    const [m, s] = [median(a.ms), median(b.ms)], less = (x: number, y: number) => `${Math.round((1 - x / y) * 100)}% less`
    console.log(`${name}, solc's optimizer ${enabled ? 'on ' : 'off'}: bfsc ${m.toFixed(1)} ms, solc ${s.toFixed(1)} ms (${less(m, s)}, ${(s / m).toFixed(1)}x); code ${a.bytes}, ${b.bytes} bytes (${less(a.bytes, b.bytes)})`)
  }
}
console.log(`bfsc.wasm ${wasm.length} bytes, ${brotliCompressSync(wasm).length} brotli`)
