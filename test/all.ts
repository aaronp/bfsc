// Calls every function of every deployable contract in a group, at random, on both builds. `all.ts oz 0/4 3`, or `theirs` with CONTRACTS: shard, calls per function.
import { Glob } from 'bun'
import { compare, show, wrong, solc, ours, tree, std, libraries, type Art } from './diff.ts'
import { fuzz, rng } from './fuzz.ts'
import { files as theirs, oz } from './lib.ts'
import { setups } from './setup.ts'
const [g = 'oz', shard = '0/1', n = '3', only] = process.argv.slice(2), [k, of] = shard.split('/').map(Number)
const files = g === 'oz' ? [...new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })].sort() : theirs
const src = Object.assign({}, ...files.map((f) => tree(f)))
const [x, y] = [solc, ours].map((s) => JSON.parse(s.compile(std(src))).contracts)
const libs = [x, y].map(libraries)
const art = (c: any, side: number): Art => ({ abi: c.abi, code: `0x${c.evm.bytecode.object}`, run: c.evm.deployedBytecode.object, libs: libs[side] })
/** Both builds of the contract called `name`, wherever it is. */
const find = (name: string): [Art, Art] => { for (const [f, cs] of Object.entries<any>(x)) if (cs[name]?.evm.bytecode.object) return [art(cs[name], 0), art(y[f][name], 1)]; throw new Error(`no ${name}`) }
let i = 0, bad = 0, checks = 0, ok = 0, rev = 0, dead = 0, gas = [0, 0]
for (const [f, cs] of Object.entries<any>(x)) for (const [name, c] of Object.entries<any>(cs)) {
  if (!c.evm.bytecode.object || !c.abi.some((e: any) => e.type === 'function')) continue
  if (i++ % of! !== k || (only && only !== name)) continue
  const a = art(c, 0), b = art(y[f][name], 1), r = rng(name), inputs = c.abi.find((e: any) => e.type === 'constructor')?.inputs ?? []
  let rep
  // a random constructor call may well revert: that is compared too, then tried again
  const s = setups[name], opt = s && { extra: (s.before ?? []).map(([n, args]) => [...find(n), args] as [Art, Art, any[]?]), prepare: s.prepare, via: s.via }
  if (s) { rep = await compare(a, b, s.args, fuzz(c.abi, 2 * +n, name), opt); checks += rep.checks }
  else for (let t = 0; t < 6; t++) { rep = await compare(a, b, inputs.map(r.value), fuzz(c.abi, +n, name + t)); checks += rep.checks; if (rep.bad || rep.ok + rep.reverts) break }
  if (!(rep!.ok + rep!.reverts)) { dead++; console.log(`never deployed: ${f} ${name}`) }
  if (wrong(name, rep!)) bad++; ok += rep!.ok; rev += rep!.reverts; gas[0] += rep!.gas[0]; gas[1] += rep!.gas[1]
  if (rep!.bad || only) console.log(show(name, rep!))
}
console.log(`${g} ${shard}: ${checks} checks, ${bad} contracts wrong, ${ok} ok, ${rev} reverts, ${dead} contracts never deployed; gas ${gas.join(' -> ')}`)
process.exit(bad || dead ? 1 : 0)
