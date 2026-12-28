// Every contract of OpenZeppelin, and of $CONTRACTS: the same ABI as solc's, entry for entry in order. Prints sizes and times.
import { Glob } from 'bun'
import { ours, solc, tree, std } from './diff.ts'
import { files as theirs, oz } from './lib.ts'
const groups: Record<string, string[]> = {
  oz: [...new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })].sort(),
  theirs,
}
let same = 0, bad = 0
for (const [g, files] of Object.entries(groups)) {
  if (process.argv[2] && process.argv[2] !== g) continue
  const src = Object.assign({}, ...files.map((f) => tree(f)))
  const out = [solc, ours].map((s) => { const t = performance.now(), r = JSON.parse(s.compile(std(src))); return { r, ms: performance.now() - t } })
  for (const o of out) for (const e of (o.r.errors ?? []).filter((e: any) => e.severity === 'error').slice(0, 5)) console.log(e.formattedMessage.slice(0, 300))
  const big: string[] = [], size = [0, 0]
  for (const [f, cs] of Object.entries<any>(out[0]!.r.contracts)) for (const [n, c] of Object.entries<any>(cs)) {
    const o = out[1]!.r.contracts[f]?.[n]
    if (!o) { bad++; console.log('missing', f, n); continue }
    const x = c.abi.map((e: any) => JSON.stringify(e)), y = o.abi.map((e: any) => JSON.stringify(e))
    if (x.join() === y.join()) same++
    else if (++bad < 25) console.log('ABI', f, n, '\n  solc only', x.filter((e: string) => !y.includes(e)).join(' ').slice(0, 500), '\n  ours only', y.filter((e: string) => !x.includes(e)).join(' ').slice(0, 500), x.length === y.length && [...x].sort().join() === [...y].sort().join() ? 'ORDER' : '')
    const [p, q] = [c.evm.deployedBytecode.object.length / 2, o.evm.deployedBytecode.object.length / 2]
    if (!p !== !q) console.log('code or none', f, n, p, q)
    const [u, v] = [c, o].map((k: any) => Object.keys(k.evm.deployedBytecode.immutableReferences ?? {}).length)
    if (u !== v) { bad++; console.log('ABI immutables', f, n, u, v) }
    size[0] += p; size[1] += q
    if (p > 6000) big.push(`${n} ${p}->${q}`)
  }
  console.log(g, 'ms solc', out[0]!.ms.toFixed(0), 'ours', out[1]!.ms.toFixed(0), 'bytes', size, big.join(', '))
}
console.log('ABIs the same', same, 'different', bad)
process.exit(bad ? 1 : 0)
