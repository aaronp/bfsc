// OpenZeppelin tokens and utilities, called at random on both builds. `tokens.ts Coin,Nft 8`
import { build, compare, show, wrong, solc, ours, tree } from './diff.ts'
import { fuzz } from './fuzz.ts'
const ctors: Record<string, any[]> = { Plain: ['Token', 'TKN', 10n ** 24n], Vault: ['$0'] }
const f = 'sol/Tokens.sol', t = tree(f), n = Number(process.argv[3] ?? 8)
let bad = 0
for (const name of (process.argv[2] ?? 'Plain,Coin,Nft,Multi,Vault,Vest,Utils').split(',')) {
  const get = (name: string) => [solc, ours].map((s) => build(s, t, f, name))
  const [a, b] = get(name)
  const r = await compare(a!, b!, ctors[name] ?? [], fuzz(a!.abi, n, name, ['renounceOwnership']), { slots: 30, value: name === 'Vest' ? 10n ** 18n : 0n, extra: name === 'Vault' ? [[...get('Plain'), ctors.Plain] as any] : [] })
  if (wrong(name, r)) bad++; console.log(show(name, r))
}
process.exit(bad ? 1 : 0)
