// Makes one random edit to a real file, and asks both compilers whether it still compiles. `mutate.ts 300 seed 0/4 [verbose]`
import { Glob } from 'bun'
import { solc, ours, tree, std } from './diff.ts'
import { files as theirs, oz } from './lib.ts'
const [count = '200', seed = '1', shard = '0/1'] = process.argv.slice(2), [k, of] = shard.split('/').map(Number)
let s = Bun.hash.crc32(seed) >>> 0
const rnd = (n: number) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return ((s ^ (s >>> 12)) >>> 0) % n }
const files = [...new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })].sort().concat(theirs)
const swaps: [RegExp, string[]][] = [
  [/\bvirtual\b/g, ['']], [/\boverride(\([^)]*\))?/g, ['', 'override']], [/\bview\b/g, ['', 'pure']], [/\bpure\b/g, ['', 'view']], [/\bpayable\b/g, ['']], [/\bexternal\b/g, ['public', 'internal']], [/\bpublic\b/g, ['external', 'internal', 'private']], [/\binternal\b/g, ['private', 'public', 'external']], [/\bprivate\b/g, ['internal']],
  [/\bmemory\b/g, ['calldata', 'storage', '']], [/\bcalldata\b/g, ['memory']], [/\bstorage\b/g, ['memory']], [/\bimmutable\b/g, ['', 'constant']], [/\bconstant\b/g, ['', 'immutable']], [/\buint256\b/g, ['uint8', 'int256', 'address', 'bytes32']], [/\baddress\b/g, ['uint256', 'address payable']], [/\bbytes32\b/g, ['uint256', 'bytes4']], [/\bbool\b/g, ['uint256']],
  [/\breturn [^;]+;/g, ['', 'return;']], [/\n +[^\n{}/*]+;(?=\n)/g, ['']], [/\n +([a-zA-Z0-9]+ [^\n{}/*]+;)(?=\n)/g, ['$&$&']], [/ is [^{]+(?=\{)/g, [' ']], [/\babstract\b/g, ['']], [/[=!]=|[<>]=?(?= )/g, ['==', '+', '&&']], [/ [-+*/%&|] /g, [' == ', ' - ', ' && ']], [/\b_\;/g, ['']],
]
let bad = 0, refused = 0, n = 0
const seen = new Map<string, number>()
for (let i = 0; i < +count; i++) {
  const f = files[rnd(files.length)]!, src = tree(f), text = src[f]!, code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, ' '))
  const names = [...new Set(code.match(/\b[a-zA-Z_]\w{2,}\b/g))]
  const [re, to] = rnd(5) === 0 ? [new RegExp(`\\b${names[rnd(names.length)]}\\b`, 'g'), [names[rnd(names.length)]!]] as [RegExp, string[]] : swaps[rnd(swaps.length)]!
  const hits = [...code.matchAll(re)], pick = rnd(1 << 30), t = to[rnd(to.length)]!
  if (!hits.length || i % of! !== k) continue
  const h = hits[pick % hits.length]!, put = t.replaceAll('$&', h[0]), input = { ...src, [f]: text.slice(0, h.index) + put + text.slice(h.index + h[0].length) }
  // solc stops after its checks: no code is asked for
  const ask = JSON.parse(std(input)); ask.settings.outputSelection = { '*': { '*': ['abi'] } }
  const errs = (c: any, q: string): any[] => { try { return (JSON.parse(c.compile(q)).errors ?? []).filter((e: any) => e.severity === 'error') } catch (e) { return [{ message: 'TRAP ' + e }] } }
  const x = errs(solc, JSON.stringify(ask)), y = errs(ours, std(input))
  n++
  if (x.length) refused++
  if (!x.length === !y.length && !y[0]?.message.startsWith('TRAP')) continue
  bad++
  const kind = `${x.length ? 'ACCEPTED' : 'REFUSED '} ${x[0]?.errorCode ?? y[0].message.slice(0, 90)}`
  seen.set(kind, (seen.get(kind) ?? 0) + 1)
  if (process.argv[5] || seen.get(kind)! <= 1) console.log(`${kind}  ${f.split('/').pop()}:${text.slice(0, h.index).split('\n').length} ${JSON.stringify(h[0].slice(0, 90))} -> ${JSON.stringify(put.slice(0, 40))}\n    ${(x[0] ?? y[0]).message.slice(0, 200)}`)
}
console.log(`mutate ${shard}: ${n} edits, ${refused} refused by solc, ${bad} different`, Object.fromEntries(seen))
process.exit(bad ? 1 : 0)
