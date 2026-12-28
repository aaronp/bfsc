// Runs the same calls against solc's build and ours, in an EVM, and compares everything a caller can see:
// ABI, results, revert data, events, storage and balances.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import { load, oz, theirs } from './lib.ts'

export const ours = load()
const real = (await import('solc')).default as unknown as { version(): string; compile(input: string): string }
const cache = join(process.env.TMPDIR ?? '/tmp', 'bfsc-solc')
/** solc, remembering its answers on disk: the same input always gives the same output. */
export const solc = {
  compile(input: string): string {
    const f = join(cache, Bun.hash(real.version() + input).toString(36) + '.json')
    if (existsSync(f)) return readFileSync(f, 'utf8')
    const out = real.compile(input)
    mkdirSync(cache, { recursive: true }); writeFileSync(f, out)
    return out
  },
}
export const { createNode } = await import('webevm')
export const V = await import('viem')
const { privateKeyToAccount } = await import('viem/accounts')
export const me = privateKeyToAccount(`0x${'11'.repeat(32)}`)

const local = (name: string) => readFileSync([join(oz, name), join(theirs ?? import.meta.dir, name), join(import.meta.dir, name)].find((p) => existsSync(p)) ?? name, 'utf8')
/** A file and everything it imports, by the names solc gives them. */
export function tree(entry: string, text?: string, read = local): Record<string, string> {
  const out: Record<string, string> = {}
  const visit = (name: string, src?: string) => {
    if (out[name] !== undefined) return
    out[name] = src ?? read(name)
    const code = out[name]!.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
    for (const m of code.matchAll(/\bimport\s+(?:[^"';]*?\bfrom\s+)?["']([^"']+)["']/g)) visit(m[1]!.startsWith('.') ? posix.join(posix.dirname(name), m[1]!) : m[1]!)
  }
  visit(entry, text)
  return out
}
/** Two `metadata` outputs, without what must differ: the compiler's name, solc's pipeline (`both` in corpus.ts), Swarm hashes. */
export const sameBut = (...m: string[]) => m.map((s) => {
  const x = JSON.parse(s); delete x.compiler; delete x.settings.viaIR
  for (const f of Object.values<any>(x.sources)) if (f.urls) f.urls = f.urls.filter((u: string) => u.startsWith('dweb'))
  return JSON.stringify(x)
}) as [string, string]
/** A `storageLayout` with its nodes numbered in the order they are met, so that two compilers' can be compared. */
export function layout(l: any): string {
  const ids = new Map<string, number>(), types: any = {}, num = (k: string) => { if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k)! }
  const name = (t: string) => t.replace(/(t_(?:struct|enum|contract|userDefinedValueType)\([^()]*\))(\d+)/g, (_, a, id) => `${a}#${num(`type ${id}`)}`)
  const vars = (v: any[]): any[] => v.map((x) => ({ ...x, astId: num(`var ${x.astId}`), type: type(x.type) }))
  const type = (t: string): string => {
    const n = name(t); if (types[n]) return n
    const d = types[n] = { ...l.types[t] }
    for (const k of ['base', 'key', 'value']) if (d[k]) d[k] = type(d[k])
    if (d.members) d.members = vars(d.members)
    return n
  }
  const storage = vars(l.storage)
  return JSON.stringify([storage, types, Object.keys(l.types ?? {}).length], (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
}
export const std = (sources: Record<string, string>, only?: Record<string, string[]>, extra = {}) => {
  const want = ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.deployedBytecode.immutableReferences']
  return JSON.stringify({
    language: 'Solidity', sources: Object.fromEntries(Object.entries(sources).map(([k, content]) => [k, { content }])),
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun', ...extra, outputSelection: only ? Object.fromEntries(Object.entries(only).map(([f, cs]) => [f, Object.fromEntries(cs.map((c) => [c, want]))])) : { '*': { '*': want } } },
  })
}
/** `libs`: the libraries its code calls (and those they call), by the placeholder solc and we leave for their addresses. */
export type Art = { abi: any[]; code: `0x${string}`; run: string; imms: [name: string, start: number][]; libs?: Record<string, `0x${string}`> }
export const art = (c: any, libs?: Art['libs']): Art => ({
  abi: c.abi, code: `0x${c.evm.bytecode.object}`, run: c.evm.deployedBytecode.object, libs,
  imms: Object.entries<any>(c.evm.deployedBytecode.immutableReferences ?? {}).flatMap(([k, v]) => v.map((p: any) => [k, p.start])),
})
/** What an explorer does: is `code`, from the chain, what the compiler printed? Only the places it names for immutables (each
 * with one value) and libraries' addresses may differ. */
function verified(code: string, a: Art): string {
  let x = code.slice(2); const values = new Map<string, string>()
  if (x.length !== a.run.length) return `${x.length / 2} bytes, printed ${a.run.length / 2}`
  for (const [k, at] of a.imms) {
    const v = x.slice(2 * at, 2 * at + 64)
    if ((values.get(k) ?? v) !== v) return `two values for immutable ${k}`
    if (!/^0{64}$/.test(a.run.slice(2 * at, 2 * at + 64))) return `no room for immutable ${k} at ${at}`
    values.set(k, v); x = x.slice(0, 2 * at) + '0'.repeat(64) + x.slice(2 * at + 64)
  }
  for (const m of a.run.matchAll(HOLE)) x = x.slice(0, m.index) + m[0] + x.slice(m.index + 40)
  let i = 0; while (i < x.length && x[i] === a.run[i]) i++
  return i === x.length ? 'verified' : `differs at ${i >> 1}`
}
/** The creation code of every library of a build, by its placeholder. */
export const libraries = (contracts: any): Record<string, `0x${string}`> => Object.fromEntries(Object.entries<any>(contracts).flatMap(([f, cs]) => Object.entries<any>(cs).map(([n, c]) => [V.keccak256(V.toHex(`${f}:${n}`)).slice(2, 36), `0x${c.evm.bytecode.object}` as const])))
const HOLE = /__\$([0-9a-f]{34})\$__/g
/** The placeholders in `code`, and in the libraries those stand for: what a library needs comes before it. */
function needs(code: string, libs: Record<string, string>, out: string[] = []): string[] {
  for (const k of [...new Set([...code.matchAll(HOLE)].map((m) => m[1]!))].sort()) if (!out.includes(k)) { needs(libs[k]!, libs, out); if (!out.includes(k)) out.push(k) }
  return out
}
export function build(s: { compile(x: string): string }, sources: Record<string, string>, file: string, name: string): Art {
  // VIA_IR=1 compares with solc's newer pipeline, which checks corrupted calldata where the default one doesn't
  let r = JSON.parse(s.compile(std(sources, { [file]: [name] }, s === solc && process.env.VIA_IR ? { viaIR: true } : {})))
  // where solc's default pipeline gives up, its other one is the reference
  if (s === solc && (r.errors ?? []).some((e: any) => /Stack too deep|old code generator/.test(e.message))) r = JSON.parse(s.compile(std(sources, { [file]: [name] }, { viaIR: true })))
  const bad = (r.errors ?? []).filter((e: any) => e.severity === 'error')
  const c = r.contracts?.[file]?.[name]
  if (bad.length || !c) throw new Error(bad.map((e: any) => e.formattedMessage).join('\n') || 'no output')
  const code = `0x${c.evm.bytecode.object}` as const
  return art(c, code.includes('__$') ? libraries(JSON.parse(s.compile(std(sources))).contracts) : undefined)
}
export type Step = { fn?: string; args?: any[]; value?: bigint; from?: number; data?: `0x${string}`; view?: boolean; warp?: number }
/** A call to a contract deployed before the one under test: its number there, the function, the arguments. */
export type Call = [to: number, fn: string, args: any[]]
export type Report = { checks: number; bad: number; lines: string[]; gas: [number, number]; size: [number, number]; reverts: number; ok: number }

export const users = Array.from({ length: 6 }, (_, i) => privateKeyToAccount(`0x${(i + 1).toString(16).padStart(64, 'a')}`))
const who = (i: number) => users[i]!.address
export const user = who
const norm = (x: any) => V.stringify(x)

/** Deploys both builds at the same address on fresh chains and runs `steps` on each. `extra`: contracts to deploy first (both builds, arguments),
 * `prepare` calls on them before the one under test is deployed, `via` after. Those calls must do the same on both sides. */
export async function compare(a: Art, b: Art, ctor: any[], steps: Step[], opt: { slots?: number; value?: bigint; extra?: [a: Art, b: Art, args?: any[]][]; prepare?: Call[]; via?: Call[] } = {}): Promise<Report> {
  const rep: Report = { checks: 0, bad: 0, lines: [], gas: [0, 0], size: [a.run.length / 2, b.run.length / 2], reverts: 0, ok: 0 }
  const same = (what: string, x: any, y: any) => { rep.checks++; if (norm(x) !== norm(y)) { rep.bad++; if (rep.lines.length < 12) rep.lines.push(`${what}\n     solc ${norm(x).slice(0, 420)}\n     ours ${norm(y).slice(0, 420)}`) } }
  same('abi', a.abi, b.abi)
  // one clock for both sides: the wall clock can tick between them
  const blockEnv = { timestamp: 1_900_000_000n }
  const sides = await Promise.all([a, b].map(async (art, side) => {
    const initialBalances = Object.fromEntries([me.address, ...Array.from({ length: 6 }, (_, i) => who(i))].map((x) => [x, 10n ** 24n]))
    const node = await createNode({ chainId: 31337, miningConfig: { type: 'auto' }, initialBalances, blockEnv })
    const req = (method: string, params: any[] = []) => node.request({ method, params }) as Promise<any>
    const deploy = async (code: `0x${string}`, value = 0n) => {
      const wal = V.createWalletClient({ account: me, transport: V.custom({ request: (x: any) => node.request(x) as any }, { retryCount: 0 }) })
      const hash = await wal.sendTransaction({ data: code, value, gas: 25_000_000n, chain: null } as any)
      const rc = await req('eth_getTransactionReceipt', [hash])
      return rc
    }
    // both sides deploy the same libraries in the same order, so that their addresses agree
    const at_: Record<string, string> = {}, link = (code: string) => code.replace(HOLE, (_, k) => at_[k]!) as `0x${string}`
    const order = [...new Set([[a, b, art] as Art[], ...(opt.extra ?? [])].flatMap((x) => [x[0], x[1]] as Art[]).flatMap((x) => needs(x.code, x.libs ?? {})))]
    for (const k of order) { const r = await deploy(link((art.libs ?? {})[k]!)); if (r.status !== '0x1') throw new Error(`library ${k} not deployed`); at_[k] = r.contractAddress.slice(2).toLowerCase() }
    const extra: string[] = []
    let self = ''
    const at = (x: string) => (x === '$t' ? self : x.startsWith('$t:') ? V.getContractAddress({ from: self as any, nonce: BigInt(x.slice(3)) }) : extra[+x.slice(1)])
    const fill = (x: any): any => (typeof x === 'string' && /^\$(\d+|t(:\d+)?)$/.test(x) ? at(x) : Array.isArray(x) ? x.map(fill) : x)
    const input = (art: Art, args: any[]) => { const c = art.abi.find((x: any) => x.type === 'constructor'); return c?.inputs?.length ? V.encodeAbiParameters(c.inputs, fill(args)).slice(2) : '' }
    const run = async (calls: Call[] = []) => {
      const out: any[] = [], wal = V.createWalletClient({ account: me, transport: V.custom({ request: (x: any) => node.request(x) as any }, { retryCount: 0 }) })
      for (const [to, functionName, args] of calls) {
        const data = V.encodeFunctionData({ abi: (opt.extra![to] as Art[])[side]!.abi, functionName, args: fill(args) } as any)
        const rc = await req('eth_getTransactionReceipt', [await wal.sendTransaction({ to: extra[to], data, gas: 25_000_000n, chain: null } as any)])
        // without the events' data: the registry's has a hash of the code
        out.push({ fn: functionName, s: rc.status, l: (rc.logs ?? []).map((l: any) => [l.address, l.topics]) })
      }
      return out
    }
    for (const e of opt.extra ?? []) { const r = await deploy((link((e as Art[])[side]!.code) + input((e as Art[])[side]!, e[2] ?? [])) as any); if (r.status !== '0x1') throw new Error(`contract ${extra.length} to deploy first failed`); extra.push(r.contractAddress) }
    const ready = await run(opt.prepare)
    const rc = await deploy((link(art.code) + input(art, ctor)) as any, opt.value)
    self = rc.contractAddress
    return { linked: order.map((k) => at_[k]!), called: [...ready, ...(rc.status === '0x1' ? await run(opt.via) : [])], node, req, art, rc, addr: rc.contractAddress as `0x${string}`, fill }
  }))
  same('deploy', { s: sides[0]!.rc.status, logs: logs(sides[0]!.rc) }, { s: sides[1]!.rc.status, logs: logs(sides[1]!.rc) })
  sides[0]!.called.forEach((c: any, i: number) => same(`via ${c.fn} ${i}`, c, sides[1]!.called[i]))
  if (process.env.VIA) console.log(sides[0]!.called.map((c: any) => `${c.fn} ${c.s} ${c.l.length} events`).join(', '))
  const wal = sides.map((s) => V.createWalletClient({ account: me, transport: V.custom({ request: (x: any) => s.node.request(x) as any }, { retryCount: 0 }) }))
  if (sides[0]!.rc.status === '0x1' && sides[1]!.rc.status === '0x1') {
    same('the code on chain', 'verified', verified(await sides[1]!.req('eth_getCode', [sides[1]!.addr, 'latest']), b))
    for (const st of steps) {
      const data = sides.map((s) => st.data ?? V.encodeFunctionData({ abi: s.art.abi, functionName: st.fn!, args: s.fill(st.args ?? []) } as any))
      const what = `${st.fn ?? (st as any).name ?? 'raw'} ${st.data ? st.data.slice(0, 330) : norm(st.args ?? []).slice(0, 160)}${st.value ? ` value ${st.value}` : ''}`
      const from = st.from === undefined ? me.address : who(st.from)
      const res = await Promise.all(sides.map(async (s, i) => {
        const tx = { from, to: s.addr, data: data[i], value: V.numberToHex(st.value ?? 0n), gas: '0x1000000' }
        try { return { ok: await s.req('eth_call', [tx, 'latest']) } } catch (e: any) { return { revert: revertData(e) } }
      }))
      same(what, res[0], res[1])
      if ('ok' in res[0]!) rep.ok++; else rep.reverts++
      if (!st.view && 'ok' in res[0]! && 'ok' in res[1]!) {
        const rcs = await Promise.all(sides.map(async (s, i) => {
          const h = await wal[i]!.sendTransaction({ account: st.from === undefined ? me : users[st.from]!, to: s.addr, data: data[i], value: st.value ?? 0n, gas: 16_000_000n, chain: null } as any)
          return s.req('eth_getTransactionReceipt', [h])
        }))
        same(what + ' receipt', { s: rcs[0].status, l: logs(rcs[0]) }, { s: rcs[1].status, l: logs(rcs[1]) })
        rep.gas[0] += Number(rcs[0].gasUsed); rep.gas[1] += Number(rcs[1].gasUsed)
      }
    }
    for (let i = 0; i < (opt.slots ?? 12); i++) same(`slot ${i}`, ...((await Promise.all(sides.map((s) => s.req('eth_getStorageAt', [s.addr, V.numberToHex(i), 'latest'])))) as [any, any]))
    same('balance', ...((await Promise.all(sides.map((s) => s.req('eth_getBalance', [s.addr, 'latest'])))) as [any, any]))
  }
  await Promise.all(sides.map((s) => s.node.dispose?.()))
  return rep
}
export const logs = (rc: any) => (rc.logs ?? []).map((l: any) => [l.address, l.topics, l.data])
export function revertData(e: any): string {
  for (let x = e, i = 0; x && i < 8; x = x.cause, i++) { const d = x.data?.data ?? x.data; if (typeof d === 'string' && d.startsWith('0x')) return d }
  const m = V.stringify(e).match(/"data":"(0x[0-9a-f]*)"/)
  return m ? m[1]! : 'message: ' + String(e.message ?? e).slice(0, 80)
}
/** Differences that are understood (README.md, "Expected differences"): exactly this many, or it is a failure. */
const KNOWN: Record<string, number> = process.env.SETUPS ? (await import(resolve(process.env.SETUPS))).known ?? {} : {}
export const wrong = (name: string, r: Report) => r.bad !== (KNOWN[name] ?? 0)
export const show = (name: string, r: Report) => `${wrong(name, r) ? 'DIFF' : r.bad ? 'known' : 'ok  '} ${name}: ${r.checks} checks, ${r.bad} different (${r.ok} ok, ${r.reverts} reverts); bytes ${r.size[0]} -> ${r.size[1]}; gas ${r.gas[0]} -> ${r.gas[1]}${r.lines.map((l) => '\n   ' + l).join('')}`
