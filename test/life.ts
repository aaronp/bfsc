// Whole lives of contracts: many calls that build on each other, on solc's build and on ours, side by side.
// Every return value, revert, event and, at the end, the whole state (all storage, balances and nonces) must be the same.
// The scripts also say what should happen, so a scenario that stops doing its job fails instead of agreeing on nothing.
import { build, createNode, logs, me, ours, revertData, solc, tree, users, V } from './diff.ts'

type Addr = `0x${string}`
const accounts = [me, ...users]
/** Who acts: 0 deploys everything. */
export const who = (i: number) => accounts[i]!.address
const text = (x: any) => V.stringify(x)
const START = 1_900_000_000

export async function life(name: string, file: string, contracts: string[]) {
  const sources = tree(file)
  // SABOTAGE='from=>to' edits what our side compiles: a check that a wrong build is noticed
  const [from, to] = (process.env.SABOTAGE ?? '').split('=>')
  const wrong = from ? Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, v.replaceAll(from, to!)])) : sources
  const arts = [solc, ours].map((s, i) => Object.fromEntries(contracts.map((c) => [c, build(s, i ? wrong : sources, file, c)])))
  const env = { timestamp: BigInt(START), baseFeePerGas: 0n } // read by the node at every block
  const balances = Object.fromEntries(accounts.map((a) => [a.address, 10n ** 24n]))
  const nodes = await Promise.all([0, 1].map(() => createNode({ chainId: 31337, miningConfig: { type: 'auto' }, initialBalances: balances, blockEnv: env })))
  const nonce = accounts.map(() => 0), at: Record<string, Addr> = {}, abi: Record<string, any[]> = {}, all: any[] = Object.values(arts[0]!).flatMap((a) => a.abi)
  const r = { name, checks: 0, bad: 0, ok: 0, reverts: 0, gas: [0, 0], lines: [] as string[] }
  const same = (what: string, [x, y]: any[]) => { r.checks++; if (text(x) !== text(y)) { r.bad++; if (r.lines.length < 8) r.lines.push(`${what}\n     solc ${text(x).slice(0, 400)}\n     ours ${text(y).slice(0, 400)}`) } }
  const broken = (what: string): never => { throw new Error(`${name}: the scenario itself is wrong, ${what}`) }
  const both = <T>(f: (node: any, i: number) => Promise<T>) => Promise.all(nodes.map(f))
  async function send(i: number, tx: { to?: Addr; value?: bigint; gas?: bigint }, data: (side: number) => Addr, what: string) {
    const n = nonce[i]!++
    const rcs = await both(async (node, side) => {
      const raw = await accounts[i]!.signTransaction({ chainId: 31337, type: 'legacy', gasPrice: 0n, gas: 16_000_000n, nonce: n, ...tx, data: data(side) })
      return node.request({ method: 'eth_getTransactionReceipt', params: [await node.request({ method: 'eth_sendRawTransaction', params: [raw] })] }) as any
    })
    same(`${what} receipt`, rcs.map((c) => [c.status, c.contractAddress, logs(c)]))
    rcs.forEach((c, k) => { r.gas[k]! += Number(c.gasUsed) })
    return rcs[0]
  }
  const call = async (i: number, to: string, fn: string, args: any[], value: bigint, what: string) => {
    const data = V.encodeFunctionData({ abi: abi[to]!, functionName: fn, args }) as Addr
    const out = await both(async (node) => {
      try { return { ok: await node.request({ method: 'eth_call', params: [{ from: who(i), to: at[to], data, value: V.numberToHex(value), gas: '0xf42400' }, 'latest'] }) } } catch (e) { return { revert: revertData(e) } }
    }) as any[]
    same(what, out)
    return { data, out: out[0] }
  }
  const result = (to: string, fn: string, args: any[], hex: Addr): any => V.decodeFunctionResult({ abi: abi[to]!, functionName: fn, args, data: hex })
  const why = (hex: any) => { try { const e = V.decodeErrorResult({ abi: all, data: hex }) as any; return e.errorName === 'Error' || e.errorName === 'Panic' ? String(e.args[0]) : e.errorName } catch { return String(hex) } }
  const say = (i: number, to: string, fn: string, args: any[]) => `t+${Number(env.timestamp) - START} ${i}: ${to}.${fn}(${text(args).slice(1, -1).slice(0, 160)})`
  const l = {
    at, r,
    now: () => Number(env.timestamp),
    /** Time passes, and an empty block is mined: a call sees the last block's time. */
    async warp(s: number) { env.timestamp += BigInt(s); await both((node) => node.mine()) },
    async deploy(as: string, contract: string, args: any[] = [], value = 0n) {
      const inputs = arts[0]![contract]!.abi.find((x) => x.type === 'constructor')?.inputs ?? []
      const rc = await send(0, { value, gas: 25_000_000n }, (s) => (arts[s]![contract]!.code + V.encodeAbiParameters(inputs, args).slice(2)) as Addr, `deploy ${as}`)
      if (rc.status !== '0x1') broken(`${as} doesn't deploy`)
      at[as] = V.getAddress(rc.contractAddress); abi[as] = arts[0]![contract]!.abi
    },
    /** A call that must work, then the same as a transaction. */
    async ok(i: number, to: string, fn: string, args: any[] = [], value = 0n): Promise<any> {
      const what = say(i, to, fn, args), { data, out } = await call(i, to, fn, args, value, what)
      if (out.revert !== undefined) broken(`${what} reverts: ${why(out.revert)}`)
      await send(i, { to: at[to], value }, () => data, what); r.ok++
      return result(to, fn, args, out.ok)
    },
    /** A call that must be refused, for this reason: an error's name, a require's message or a panic's code. */
    async no(reason: string, i: number, to: string, fn: string, args: any[] = [], value = 0n) {
      const what = say(i, to, fn, args), { out } = await call(i, to, fn, args, value, what); r.reverts++
      if (out.revert === undefined) broken(`${what} works, but should be ${reason}`)
      if (why(out.revert) !== reason) broken(`${what} is ${why(out.revert)}, not ${reason}`)
    },
    /** Whatever happens, the same: true if it worked. For random calls. */
    async any(i: number, to: string, fn: string, args: any[] = [], value = 0n) {
      const what = say(i, to, fn, args), { data, out } = await call(i, to, fn, args, value, what)
      if (out.revert === undefined) r.ok++; else r.reverts++
      await send(i, { to: at[to], value }, () => data, what) // a refused one too: it must change nothing
      return out.revert === undefined
    },
    async see(to: string, fn: string, args: any[] = [], want?: any): Promise<any> {
      const what = say(0, to, fn, args), { out } = await call(0, to, fn, args, 0n, what)
      if (out.revert !== undefined) broken(`${what} reverts: ${why(out.revert)}`)
      const got = result(to, fn, args, out.ok)
      if (want !== undefined && text(got) !== text(want)) broken(`${what} is ${text(got)}, not ${text(want)}`)
      return got
    },
    eth: async (a: Addr) => BigInt(await nodes[0]!.request({ method: 'eth_getBalance', params: [a, 'latest'] }) as any),
    must(what: string, x: any, y: any) { if (text(x) !== text(y)) broken(`${what}: ${text(x)}, not ${text(y)}`) },
    sign: (i: number, domain: any, types: any, primaryType: string, message: any) => accounts[i]!.signTypedData({ domain: { version: '1', chainId: 31337, ...domain }, types, primaryType, message } as any),
    async end() {
      const states = await both((node) => node.dumpState()) as any[]
      const slots = states.map((s) => Object.values<any>(s.storage).reduce((n, x) => n + Object.keys(x).length, 0))
      if (!slots[0]) broken('no storage to compare')
      const sorted = (o: any): any => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o)
      const accts = (s: any) => Object.fromEntries(Object.entries<any>(s.accounts).map(([k, a]) => [k, [String(a.balance), String(a.nonce)]]))
      same('final accounts', states.map((s) => sorted(accts(s))))
      for (const a of new Set(states.flatMap((s) => Object.keys(s.storage)))) same(`final storage of ${Object.keys(at).find((k) => at[k]!.toLowerCase() === a.toLowerCase()) ?? a}`, states.map((s) => sorted(s.storage[a] ?? {})))
      await both((node) => node.dispose?.())
      console.log(`${r.bad ? 'DIFF' : 'ok  '} life ${name}: ${r.checks} checks, ${r.bad} different (${r.ok} ok, ${r.reverts} reverts, ${slots[0]} slots); gas ${r.gas[0]} -> ${r.gas[1]}${r.lines.map((x) => '\n   ' + x).join('')}`)
      return r.bad
    },
  }
  return l
}
