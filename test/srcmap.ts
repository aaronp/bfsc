// Every source map: one entry for each instruction; every place in it is that of a node of solc's syntax tree; and what a
// caller can see (events, calls, creations, storage writes) comes from the same lines as in solc's code. `srcmap.ts`
import { Glob } from 'bun'
import { oz } from './lib.ts'
import { ours, solc, tree } from './diff.ts'

// what solc compiles without viaIR, whose code points at other places
const src: Record<string, string> = Object.assign({ 'z.sol': 'contract Uni { string s = unicode"é"; /* é */ function f(uint a) external { if (a > 1) s = unicode"ü"; emit E(a); } event E(uint); }' },
  ...[...new Glob('sol/*.sol').scanSync(import.meta.dir), ...new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })].sort().map((f) => tree(f)).filter((t) => !Object.keys(t).some((f) => /P256\.sol$|sol\/(Data|Order|Math)\.sol$/.test(f))))
const out = ['abi', 'evm.bytecode.object', 'evm.bytecode.sourceMap', 'evm.deployedBytecode.object', 'evm.deployedBytecode.sourceMap']
const input = JSON.stringify({ language: 'Solidity', sources: Object.fromEntries(Object.entries(src).map(([k, content]) => [k, { content }])), settings: { evmVersion: 'cancun', metadata: { appendCBOR: false }, outputSelection: { '*': { '*': out, '': ['ast'] } } } })
const [a, b] = [solc, ours].map((s) => JSON.parse(s.compile(input))) as [any, any]
for (const r of [a, b]) for (const e of (r.errors ?? []).filter((e: any) => e.severity === 'error').slice(0, 3)) { console.log('DIFF', e.formattedMessage ?? e.message); process.exit(1) }

const nodes = new Map<string, string>()
const walk = (x: any) => { if (!x || typeof x !== 'object') return; if (typeof x.src === 'string' && x.nodeType) nodes.set(x.src, `${nodes.get(x.src) ?? ''} ${x.nodeType}`); for (const v of Object.values(x)) walk(v) }
for (const s of Object.values<any>(a.sources)) walk(s.ast)
type Step = { op: number; at: string; jump: string }
function steps(e: any): Step[] | string {
  // library placeholders aren't hex, and only their length matters
  const code = Buffer.from(e.object.replace(/__\$\w{34}\$__/g, '0'.repeat(40)), 'hex'), map = e.sourceMap === '' ? [] : e.sourceMap.split(';'), out: Step[] = []
  let was = ['-1', '-1', '-1', '-', '0'], i = 0
  for (const m of map) {
    if (i >= code.length) return `${map.length} entries for ${out.length} instructions`
    const f = m.split(':'); was = was.map((x, k) => f[k] || x)
    out.push({ op: code[i]!, at: was.slice(0, 3).join(':'), jump: was[3]! })
    i += code[i]! >= 0x60 && code[i]! <= 0x7f ? code[i]! - 0x5e : 1
  }
  return i < code.length && code[i] !== 0xfe ? `ends at ${i}, before ${code[i]!.toString(16)}` : out
}
const text = Object.fromEntries(Object.entries<any>(a.sources).map(([k, s]) => [s.id, Buffer.from(src[k]!)]))
const line = (at: string) => { const [s, , f] = at.split(':').map(Number) as [number, number, number]; return f === -1 || !text[f] ? 'none' : `${f}:${text[f]!.subarray(0, s).toString('latin1').split('\n').length}` }
const SEEN: Record<string, (op: number) => boolean> = { event: (o) => o >= 0xa0 && o <= 0xa4, call: (o) => [0xf1, 0xf4, 0xfa].includes(o), create: (o) => o === 0xf0 || o === 0xf5, store: (o) => o === 0x55 }
let bad = 0, n = 0; const kinds: Record<string, [same: number, of: number]> = {}
const wrong = (s: string) => { if (++bad < 15) console.log(`DIFF ${s}`) }
if (JSON.stringify(Object.entries<any>(a.sources).map(([k, v]) => [k, v.id])) !== JSON.stringify(Object.entries<any>(b.sources).map(([k, v]) => [k, v.id]))) wrong('the ids of the sources')
for (const [f, cs] of Object.entries<any>(a.contracts)) for (const [name, c] of Object.entries<any>(cs)) for (const part of ['bytecode', 'deployedBytecode']) {
  const x = steps(c.evm[part]), y = steps(b.contracts[f][name].evm[part]), who = `${f}:${name} ${part}`
  if (typeof y === 'string') { wrong(`${who}: ${y}`); continue }
  n++
  for (const at of new Set(y.map((s) => s.at))) if (at !== '-1:-1:-1' && !nodes.has(at)) { const [s, l, k] = at.split(':').map(Number) as [number, number, number]; wrong(`${who}: ${at} is no node: ${text[k]?.subarray(s, s + Math.min(l, 120))}`) }
  for (const s of y) if (s.jump !== '-' && s.op !== 0x56) wrong(`${who}: jump ${s.jump} on ${s.op.toString(16)}`)
  if (typeof x === 'string') continue // solc's has more than code after the end of some
  for (const [k, is] of Object.entries(SEEN)) {
    const [p, q] = [x, y].map((v) => [...new Set(v.filter((s) => is(s.op)).map((s) => line(s.at)))].sort())
    const t = kinds[k] ??= [0, 0]
    t[1]++; if (p!.join() === q!.join()) { t[0]++; continue }
    // a routine that several places share has no one line, in either compiler
    const lost = (x: string[], y: string[]) => !y.includes('none') && x.some((l) => l !== 'none' && !y.includes(l))
    if (lost(p!, q!) || lost(q!, p!)) wrong(`${who} ${k}\n  solc ${p!.join(' ')}\n  ours ${q!.join(' ')}`)
  }
}
console.log(`source maps ${n} wrong ${bad}; the same lines: ${Object.entries(kinds).map(([k, [s, t]]) => `${k} ${s}/${t}`).join(', ')}`)
process.exit(bad ? 1 : 0)
