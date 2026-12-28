import { build, compare, show, wrong, solc, ours, tree, type Step } from './diff.ts'
import { fuzz } from './fuzz.ts'
const which = process.argv[2] ?? 'Math,Data,Flow,Security,Dirty,Order,Calls,Copies,Linked', n = Number(process.argv[3] ?? 12)
let bad = 0
for (const name of which.split(',')) {
  const f = `sol/${name}.sol`, t = tree(f)
  const [a, b] = [solc, ours].map((s) => build(s, t, f, name)) as any
  // our contract with solc's libraries, and the other way round: selectors and encodings are the same
  const pairs = a.libs ? [[a, b], [a, { ...b, libs: a.libs }], [a, { ...a, libs: b.libs }]] : [[a, b]]
  for (const [a, b] of pairs) {
  const r = await compare(a, b, name === 'Flow' ? [3n, 7] : name === 'Security' ? ['Bond', 'BND', 5n] : [], [...(name === 'Math' ? Array.from({ length: 8 }, (_, i): Step => ({ fn: 'pwsAll', args: [BigInt(i)] })) : []), ...fuzz(a.abi, n, name)], { slots: 45, value: ['Flow', 'Order', 'Calls', 'Linked'].includes(name) ? 10n ** 18n : 0n })
  if (wrong(name, r)) bad++; console.log(show(name, r))
  }
}
process.exit(bad ? 1 : 0)
