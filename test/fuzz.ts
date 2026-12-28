// Random calls to every function of an ABI. The same seed gives the same calls. Arguments lean towards edges and small numbers.
import { V, user, type Step } from './diff.ts'
export function rng(seed: string) {
  let s = BigInt(V.keccak256(V.toHex(seed)))
  const next = () => (s = BigInt(V.keccak256(V.toHex(s, { size: 32 }))))
  const below = (n: number) => Number(next() % BigInt(n))
  const pick = <T,>(xs: T[]): T => xs[below(xs.length)]!
  const int = (bits: number, signed: boolean): bigint => {
    const max = (1n << BigInt(signed ? bits - 1 : bits)) - 1n, min = signed ? -max - 1n : 0n
    const v = pick<() => bigint>([() => BigInt(below(6)), () => BigInt(below(40)), () => BigInt(below(1000)), () => max - BigInt(below(3)), () => min + BigInt(below(3)), () => next() & max, () => (next() & max) >> BigInt(below(bits)), () => (signed ? -BigInt(below(9)) : 7n), () => 10n ** 18n])()
    return v > max ? max : v < min ? min : v
  }
  const value = (t: any): any => {
    const m = /^(.*)\[(\d*)\]$/.exec(t.type)
    if (m) return Array.from({ length: m[2] ? +m[2] : pick([0, 1, 2, 3, 4, 7]) }, () => value({ ...t, type: m[1] }))
    if (t.type === 'tuple') return t.components.every((c: any) => c.name) ? Object.fromEntries(t.components.map((c: any) => [c.name, value(c)])) : t.components.map(value)
    if (t.type === 'bool') return below(2) === 1
    if (t.type === 'address') return pick([user(0), user(1), user(2), user(0), '0x0000000000000000000000000000000000000000', '0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a'])
    if (t.type === 'string') return pick(['', 'a', 'hello', 'x'.repeat(31), 'y'.repeat(32), 'z'.repeat(33), 'long '.repeat(20)])
    if (t.type === 'bytes') { const n = pick([0, 1, 4, 5, 31, 32, 33, 64, 70]); return n ? V.slice(V.concat([V.toHex(next(), { size: 32 }), V.toHex(next(), { size: 32 }), V.toHex(next(), { size: 32 })]), 0, n) : '0x' }
    if (t.type.startsWith('bytes')) { const n = +t.type.slice(5); return below(4) ? V.slice(V.toHex(next(), { size: 32 }), 0, n) : ('0x' + '00'.repeat(n)) }
    const signed = t.type.startsWith('int'), bits = +t.type.replace(/\D/g, '') || 256
    const v = t.internalType?.startsWith('enum') ? BigInt(below(5)) : int(bits, signed)
    return bits <= 48 ? Number(v) : v
  }
  return { below, pick, value, next }
}
/** `n` calls of each function, shuffled, plus calls with broken calldata. */
export function fuzz(abi: any[], n: number, seed = 'x', skip: string[] = []): Step[] {
  const r = rng(seed), out: Step[] = []
  const fns = abi.filter((f) => f.type === 'function' && !skip.includes(f.name))
  for (const f of fns) for (let i = 0; i < (f.inputs.length ? n : Math.min(n, 3)); i++) {
    const data = V.encodeFunctionData({ abi: [f], functionName: f.name, args: f.inputs.map(r.value) } as any)
    const st: Step = { fn: undefined, data, from: r.below(3) ? undefined : r.below(3), value: f.stateMutability === 'payable' && r.below(2) ? BigInt(r.below(1000)) : r.below(40) ? 0n : 1n, view: f.stateMutability === 'pure' || f.stateMutability === 'view' }
    Object.assign(st, { name: f.name })
    // broken input: cut short, or a random word overwritten
    if (f.inputs.length && !r.below(5)) st.data = data.slice(0, 10 + 2 * r.below((data.length - 10) / 2)) as any
    else if (f.inputs.length && !r.below(6)) { const w = r.below((data.length - 10) / 64); st.data = (data.slice(0, 10 + 64 * w) + V.toHex(r.value({ type: 'uint256' }), { size: 32 }).slice(2) + data.slice(10 + 64 * (w + 1))) as any }
    out.push(st)
  }
  for (const d of ['0x', '0x01', '0x01020304', '0xffffffffff'] as const) out.push({ data: d }, { data: d, value: 5n })
  for (let i = out.length - 1; i > 0; i--) { const j = r.below(i + 1); [out[i], out[j]] = [out[j]!, out[i]!] }
  return out
}
