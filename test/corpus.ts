// Other people's code: Solady, Solmate, Uniswap v4 and Aave v3, at fixed commits, fetched and never copied into the repo.
// For each file: do solc and we both compile it, and is every ABI the same? Then every contract, and every internal
// function of every library through a generated wrapper, is called at random on both builds.
//   corpus.ts <solady|solmate|v4|aave> [shard, 0/1] [calls per function, 4] [only this contract]     SEED=x for other calls
// `corpus.sh` runs all of it.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { Glob } from 'bun'
import { art as shape, compare, layout, libraries, ours, sameBut, show, solc, std, tree, type Art } from './diff.ts'
import { fuzz, rng } from './fuzz.ts'
import { oz } from './lib.ts'

const REPOS: Record<string, [string, string]> = {
  solady: ['Vectorized/solady', '213c210e269b143b8e5728ac823aa71dbad2719d'],
  solmate: ['transmissions11/solmate', '89365b880c4f3c786bdd453d4b8e8fe410344a69'],
  v4: ['Uniswap/v4-core', 'bea7f6d1c11cd5dc4f0d5151ffa37a1c239feee6'],
  aave: ['aave-dao/aave-v3-origin', '86f4239f036fc63919038e353bdbc8d8121f8b4f'],
  utils: ['bgd-labs/solidity-utils', '47895e3b09d29abee1165a07db643362537911c6'],
  ozu: ['OpenZeppelin/openzeppelin-contracts-upgradeable', '7bf4727aacdbfaa0f36cbd664654d0c9e1dc52bf'],
}
const FILES: Record<string, string[]> = { solady: ['src/**/*.sol', 'test/utils/mocks/*.sol'], solmate: ['src/**/*.sol'], v4: ['src/**/*.sol'], aave: ['src/contracts/**/*.sol'] }
// needs a later EVM than Cancun
const SKIP = /\/clz\/|\.t\.sol$|\/ext\/(zksync|ithaca)\//
/** What must differ: functions that measure gas (or recurse until it runs out), read their own code, show an address in memory,
 * depend on what lies next to it there (or write out of bounds), or see the balance that collects gas fees. */
const APART: Record<string, RegExp> = { Wrap_GasBurnerLib: /./, MockERC6551: /^token$/, Wrap_LibRLP: /^[pl]_/, Wrap_LibBytes: /^directReturn/, Wrap_DynamicArrayLib: /^(resize|reserve|expand|set)_/, Wrap_EfficientHashLib: /^set_/, Wrap_CurrencyLibrary: /^balanceOf/, CurrencyTest: /^balanceOf/, MockReentrancyGuardTransient: /Recursive$/ }
const apart = (contract: string, fn: string) => /gascost/i.test(fn) || Object.entries(APART).some(([c, f]) => contract.startsWith(c) && f.test(fn))
const base = process.env.CORPUS ?? join(process.env.TMPDIR ?? '/tmp', 'bfsc-corpus')
async function fetched(name: string) {
  const dir = join(base, name), [repo, commit] = REPOS[name]!
  if (existsSync(dir)) return dir
  const tmp = `${dir}.${process.pid}`; mkdirSync(tmp, { recursive: true })
  const r = await fetch(`https://codeload.github.com/${repo}/tar.gz/${commit}`)
  if (!r.ok) throw new Error(`${repo}: HTTP ${r.status}`)
  writeFileSync(join(tmp, 'x.tgz'), new Uint8Array(await r.arrayBuffer()))
  await Bun.$`tar xzf x.tgz --strip-components 1`.cwd(tmp).quiet()
  if (!existsSync(dir)) renameSync(tmp, dir)
  return dir
}
const [g = 'solady', shard = '0/1', calls = '4', only] = process.argv.slice(2), [k, of] = shard.split('/').map(Number) as [number, number]
const need = { solady: [], solmate: [], v4: ['solmate'], aave: ['utils', 'ozu'] }[g]!
const dirs = Object.fromEntries(await Promise.all([g, ...need].map(async (n) => [n, await fetched(n)])))
const MAPS: [string, () => string][] = [
  ['solmate/', () => dirs.solmate + '/'], ['solidity-utils/', () => dirs.utils + '/src/'], ['openzeppelin-contracts-upgradeable/', () => dirs.ozu + '/'],
  ['@openzeppelin/contracts-upgradeable/', () => dirs.ozu + '/contracts/'], ['openzeppelin-contracts/', () => oz + '/@openzeppelin/'], ['@openzeppelin/', () => oz + '/@openzeppelin/'],
]
const read = (n: string) => {
  const m = MAPS.find(([p]) => n.startsWith(p) && !(g === 'solmate' && p === 'solmate/'))
  return readFileSync(m ? m[1]() + n.slice(m[0].length) : join(dirs[g]!, n), 'utf8').replace(/^\s*pragma solidity[^;]*;/gm, 'pragma solidity ^0.8.0;')
}
const parse = (s: typeof solc, input: string) => { try { return JSON.parse(s.compile(input)) } catch (e) { return { errors: [{ severity: 'error', message: 'TRAP ' + e }] } } }
const fault = (r: any) => r.errors?.find((e: any) => e.severity === 'error')
/** With the libraries its code calls, if any: those come from a build of everything it imports. */
const art = (c: any, s: typeof solc, src: Record<string, string>): Art => {
  if (!c.evm.bytecode.object.includes('__$')) return shape(c)
  const r = parse(s, std(src)); if (fault(r)) throw new Error(`the libraries: ${fault(r).message}`)
  return shape(c, libraries(r.contracts))
}
/** A library names its own types in its ABI, which only a wrapper can encode. */
const named = (e: any) => /"type":"(?!tuple)[^"]*[A-Z.]/.test(JSON.stringify(e.inputs ?? []))
/** `std`, with the metadata. */
const input = (src: Record<string, string>, f: string, extra = {}) => { const x = JSON.parse(std(src, { [f]: ['*'] }, extra)); x.settings.outputSelection[f]['*'].push('metadata', 'devdoc', 'userdoc', 'storageLayout', 'transientStorageLayout'); return JSON.stringify(x) }
/** solc's default pipeline, or its other one where that gives up; ours. */
function both(src: Record<string, string>, f: string) {
  let a = parse(solc, input(src, f))
  if (/Stack too deep|old code generator/.test(fault(a)?.message ?? '')) a = parse(solc, input(src, f, { viaIR: true }))
  return [a, parse(ours, input(src, f))]
}

const files = [...new Set(FILES[g]!.flatMap((p) => [...new Glob(p).scanSync({ cwd: dirs[g]! })]))].filter((f) => !SKIP.test(f)).sort()
const n = { files: 0, solcOnly: 0, unsupported: 0, abis: 0, metadata: 0, contracts: 0, functions: 0, dropped: 0, checks: 0, ok: 0, reverts: 0, wrong: 0, dead: 0, size: [0, 0], gas: [0, 0] }
const say = (s: string) => console.log(s.slice(0, 1500))
async function run(name: string, a: Art, b: Art) {
  if (only && !name.includes(only)) return
  if (JSON.stringify(a.abi) === JSON.stringify(b.abi)) n.abis++; else { n.wrong++; const [x, y] = [a, b].map((s) => s.abi.map((e) => JSON.stringify(e))) as [string[], string[]]; say(`DIFF ABI ${name}: solc only ${x.filter((e) => !y.includes(e))}; ours only ${y.filter((e) => !x.includes(e))}`) }
  if (a.code === '0x' || !a.abi.some((e) => e.type === 'function')) return
  const r = rng(name), inputs = a.abi.find((e) => e.type === 'constructor')?.inputs ?? []
  let rep
  for (let t = 0; t < 4; t++) { rep = await compare(a, b, inputs.map(r.value), fuzz(a.abi, +calls, name + t + (process.env.SEED ?? ''), a.abi.map((e) => e.name).filter((f) => f && (apart(name, f) || a.abi.some((e) => e.name === f && named(e)))))); n.checks += rep.checks; if (rep.bad || rep.ok + rep.reverts) break }
  n.contracts++; if (!(rep!.ok + rep!.reverts)) n.dead++
  n.ok += rep!.ok; n.reverts += rep!.reverts; for (const i of [0, 1]) { n.size[i]! += rep!.size[i]!; n.gas[i]! += rep!.gas[i]! }
  if (rep!.bad) n.wrong++
  if (rep!.bad || only) say(show(name, rep!))
}
/** A contract whose external functions are a library's. */
function wrappers(f: string, src: Record<string, string>) {
  const all = JSON.stringify({ ...JSON.parse(std(src)), settings: { outputSelection: { '*': { '': ['ast'] } } } })
  const out: { name: string; lines: string[] }[] = [], ast = parse(solc, all).sources?.[f]?.ast
  for (const lib of ast?.nodes?.filter((x: any) => x.nodeType === 'ContractDefinition' && x.contractKind === 'library') ?? []) {
    const lines: string[] = [], state = new Map<string, string>()
    const type = (p: any) => (p.typeDescriptions.typeString as string).replace(/\b(struct|enum|contract) /g, '') + (p.storageLocation === 'default' ? '' : ' ' + p.storageLocation)
    for (const fn of lib.nodes.filter((x: any) => x.nodeType === 'FunctionDefinition' && x.visibility !== 'private')) {
      const ps = fn.parameters.parameters.map(type), rs = fn.returnParameters.parameters.map(type)
      if ([...ps, ...rs].some((t) => t.startsWith('function'))) continue
      const outer: string[] = [], inner: string[] = []
      ps.forEach((t: string, i: number) => {
        if (/ storage$|^mapping/.test(t)) { const s = t.replace(/ storage$/, ''); if (!state.has(s)) state.set(s, `s${state.size}`); inner.push(state.get(s)!) }
        else { outer.push(`${t} a${i}`); inner.push(`a${i}`) }
      })
      const quiet = !rs.length || rs.some((t: string) => / storage$|^mapping/.test(t)), call = `${lib.name}.${fn.name}(${inner.join(', ')})`
      const mut = fn.stateMutability === 'pure' && inner.length !== outer.length ? 'view' : fn.stateMutability === 'nonpayable' ? '' : fn.stateMutability
      lines.push(`function ${fn.name}_${lines.length}(${outer.join(', ')}) external ${mut} ${quiet ? '' : `returns (${rs.join(', ')}) `}{ ${quiet ? '' : 'return '}${call}; }`)
    }
    const vars = [...state].map(([t, s]) => `${t} ${s};`).join(' ')
    for (let i = 0; i < lines.length; i += 20) out.push({ name: `${lib.name}_${i / 20}`, lines: [vars, ...lines.slice(i, i + 20)] })
  }
  return out
}
for (const [i, f] of files.entries()) {
  if (i % of !== k) continue
  let src: Record<string, string>
  try { src = tree(f, undefined, read) } catch { continue } // Foundry's own test libraries aren't fetched
  const [x, y] = both(src, f)
  if (fault(x)) { if (!fault(y)) say(`ACCEPTED ${f}: solc says ${fault(x).message}`); continue }
  n.files++
  if (fault(y)) {
    const e = fault(y), un = e.type === 'Unsupported'
    if (un) n.unsupported++; else n.solcOnly++
    say(`${un ? 'unsupported' : 'REFUSED'} ${f}: ${e.message} @ ${e.sourceLocation?.file}:${src[e.sourceLocation?.file]?.slice(0, e.sourceLocation.start).split('\n').length}`)
    continue
  }
  for (const [name, c] of Object.entries<any>(x.contracts?.[f] ?? {})) {
    const [p, q] = sameBut(c.metadata, y.contracts[f][name].metadata)
    const z = y.contracts[f][name]
    for (const k of ['storageLayout', 'transientStorageLayout']) if (layout(c[k]) !== layout(z[k])) { n.wrong++; say(`DIFF ${k} ${f}:${name}\n  solc ${layout(c[k])}\n  ours ${layout(z[k])}`) }
    if (JSON.stringify([c.devdoc, c.userdoc]) !== JSON.stringify([z.devdoc, z.userdoc])) { n.wrong++; say(`DIFF docs ${f}:${name}`) }
    if (p === q) n.metadata++
    else { n.wrong++; let i = 0; while (p[i] === q[i]) i++; say(`DIFF metadata ${f}:${name}\n  solc …${p.slice(Math.max(0, i - 60), i + 200)}\n  ours …${q.slice(Math.max(0, i - 60), i + 200)}`) }
  }
  for (const [name, c] of Object.entries<any>(x.contracts?.[f] ?? {})) await run(name, art(c, solc, src), art(y.contracts[f][name], ours, src))
  for (const w of wrappers(f, src)) {
    const at = posix.join(posix.dirname(f), `Wrap_${w.name}.sol`)
    // a wrapper line solc doesn't take (an odd type, say) is dropped
    for (let left = w.lines, t = 0; left.length > 1; t++) {
      const text = `pragma solidity ^0.8.0;\nimport "./${posix.basename(f)}";\ncontract Wrap_${w.name} {\n${left.join('\n')}\n}`
      const s = { ...src, [at]: text }, [p, q] = both(s, at), e = fault(p)
      if (e) {
        const bad = new Set(p.errors.filter((x: any) => x.severity === 'error' && x.sourceLocation?.file === at).map((x: any) => text.slice(0, x.sourceLocation.start).split('\n').length - 4))
        if (!bad.size || bad.has(0) || t > 5) { n.dropped += left.length - 1; say(`no wrapper ${w.name}: ${e.message} @ ${e.sourceLocation?.file}`); break }
        n.dropped += bad.size; if (only) say(`dropped: ${left.filter((_, j) => bad.has(j)).join('\n')} ${e.message}`)
        left = left.filter((_, j) => !bad.has(j)); continue
      }
      if (fault(q)) { n.solcOnly++; say(`REFUSED wrapper ${w.name}: ${fault(q).message} @ ${text.slice(0, fault(q).sourceLocation?.start).split('\n').at(-1)}`); break }
      n.functions += left.length - 1
      await run(`Wrap_${w.name}`, art(p.contracts[at][`Wrap_${w.name}`], solc, s), art(q.contracts[at][`Wrap_${w.name}`], ours, s)); break
    }
  }
}
console.log(`corpus ${g} ${shard}: ${n.files} files, ${n.solcOnly} refused, ${n.unsupported} unsupported; ${n.abis} ABIs the same; ${n.contracts} contracts and ${n.functions} library functions run (${n.dropped} not), ${n.checks} checks, ${n.wrong} wrong, ${n.ok} ok, ${n.reverts} reverts, ${n.dead} never deployed; bytes ${n.size.join(' -> ')}; gas ${n.gas.join(' -> ')}`)
process.exit(n.wrong + n.solcOnly ? 1 : 0)
