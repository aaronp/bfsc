// Random valid contracts, compiled by both and called at random. Where `corpus.ts` finds what people write, this finds
// what they might: odd widths, deep mixes of types, side effects inside expressions, state that carries over.
//   ONLY=<n> plays one contract, SHOW=<n> prints more of them, WHYS=1 counts what solc refused
//   gen.ts <seed> [contracts, 60] [calls per function, 6]     prints the source of the first contract that differs
import { libraries, compare, ours, solc, std, type Art } from './diff.ts'
import { fuzz, rng } from './fuzz.ts'

const [seed = '1', count = '60', calls = '6'] = process.argv.slice(2)
type T = string
const UINTS = ['uint8', 'uint16', 'uint32', 'uint64', 'uint96', 'uint128', 'uint248', 'uint256', 'uint256'], INTS = ['int8', 'int16', 'int64', 'int128', 'int256'], FIX = ['bytes1', 'bytes3', 'bytes4', 'bytes20', 'bytes32']
const VALUES = [...UINTS, ...INTS, ...FIX, 'bool', 'address', 'En', 'Num']
const bits = (t: T) => +t.replace(/\D/g, '')
const isU = (t: T) => t.startsWith('uint'), isI = (t: T) => t.startsWith('int'), isF = (t: T) => /^bytes\d/.test(t)
type Var = { n: string; t: T; loc: '' | 'storage' | 'memory' | 'calldata'; fixed?: boolean; tr?: boolean }
type Fn = { n: string; ps: T[]; r: T; pure: boolean; at?: boolean[] }

/** The files of one contract, `g.sol` the one that has it. */
function contract(name: string, r: ReturnType<typeof rng>): Record<string, string> {
  const { below, pick } = r
  let id = 0
  const fresh = (p: string) => `${p}${id++}`
  // ── what the contract has
  const structs: Record<string, [string, T][]> = {}
  const member = () => pick([...VALUES, 'uint256', 'uint8', 'string', 'uint16[]', 'uint256[3]', 'bytes'])
  structs.Sa = Array.from({ length: 2 + below(5) }, (_, i) => [`m${i}`, pick(VALUES)] as [string, T])
  structs.Sb = Array.from({ length: 2 + below(4) }, (_, i) => [`m${i}`, member()] as [string, T]).concat([['in_', 'Sa']])
  const REFS = ['uint256[]', 'uint8[]', 'int64[]', 'bytes3[]', 'address[]', 'bool[4]', 'uint32[5]', 'string', 'bytes', 'Sa', 'Sb', 'Sa[]', 'uint16[2][]', 'uint256[][2]', 'string[]']
  const KEYS = ['uint256', 'address', 'bytes32', 'uint8', 'int16', 'bool', 'En', 'string']
  const state: Var[] = []
  const add = (t: T) => state.push({ n: fresh('s'), t, loc: 'storage' })
  for (let i = 3 + below(6); i--;) add(pick(VALUES))
  for (let i = 2 + below(4); i--;) add(pick(REFS))
  const maps = Array.from({ length: 1 + below(3) }, () => { const k = pick(KEYS), k2 = below(3) ? '' : pick(KEYS), v = pick([...VALUES, ...VALUES, 'Sa', 'uint256[]', 'string']); return { n: fresh('map'), k, k2, v } })
  for (let i = below(4); i--;) state.push({ n: fresh('s'), t: pick([...VALUES, 'uint256']), loc: 'storage', tr: true })
  // types at the top of the file (or in another one), so that a library can use them too
  const top = below(3) > 0, split = top && below(2) > 0, Lib = split && below(2) ? 'Lx' : 'Lib', Kid = split && below(2) ? 'Kx' : 'Kid'
  const fns: Fn[] = [], outer: Fn[] = [], libs: Fn[] = []
  let kid: { ps: T[]; r: T; loud: boolean } | undefined
  const consts: Var[] = Array.from({ length: 2 }, () => ({ n: fresh('K'), t: pick([...VALUES, 'uint256']), loc: '', fixed: true }))
  const immut: Var[] = Array.from({ length: 2 }, () => ({ n: fresh('I'), t: pick(VALUES), loc: '', fixed: true }))
  const elem = (t: T): T | undefined => { const m = /^(.*)\[\d*\]$/.exec(t); return m?.[1] }
  const isRef = (t: T) => !VALUES.includes(t)

  // ── inside a function
  // what a base contract's function can see is less than the whole state
  let seen = state, bare = false
  let vars: Var[] = [], depth = 0, stay = false, loops = 0, unchecked = false
  const reach = (): Var[] => (stay ? [...vars, ...consts] : [...vars, ...consts, ...immut, ...seen])
  /** Places of type `t`: variables, and what is inside them. `write`: only what can be assigned. */
  function place(t: T, write: boolean): string | undefined {
    const out: (() => string)[] = []
    const dig = (n: string, u: T, loc: string, deep: number) => {
      if (u === t) out.push(() => n)
      if (deep > 2) return
      const e = elem(u)
      if (e) {
        const len = /\[(\d+)\]$/.exec(u)?.[1]
        dig(`${n}[${len ? `${idx()} % ${len}` : idx(n)}]`, e, loc, deep + 1)
      }
      if (structs[u]) for (const [m, mt] of structs[u]!) dig(`${n}.${m}`, mt, loc, deep + 1)
      if (u === 'bytes' && t === 'bytes1') out.push(() => `${n}[${idx(n)}]`)
    }
    for (const v of reach()) if (!(write && (v.fixed || v.loc === 'calldata'))) dig(v.n, v.t, v.loc, 0)
    if (!stay && !bare) for (const m of maps) if (depth < 5) { depth++; const a = m.k === 'string' ? `"${pick(['', 'k', 'a key that is longer than thirty-two bytes'])}"` : ex(m.k), b = m.k2 && (m.k2 === 'string' ? '"q"' : ex(m.k2)); depth--; dig(`${m.n}[${a}]${m.k2 && `[${b}]`}`, m.v, 'storage', 0) }
    return out.length ? pick(out)() : undefined
  }
  /** An index that is mostly in range: outside it both must panic. */
  const idx = (of?: string) => (of && below(6) ? `${below(9)} % (${of}.length == 0 ? 1 : ${of}.length)` : `${below(4)}`)
  function lit(t: T): string {
    if (isU(t)) { const b = BigInt(bits(t)), max = (1n << b) - 1n; return String(pick([0n, 1n, 2n, 3n, 7n, 10n, max, max - 1n, max >> 1n, r.next() & max])) }
    if (isI(t)) { const max = (1n << BigInt(bits(t) - 1)) - 1n, v = pick([0n, 1n, -1n, 2n, -3n, max, -max - 1n, 5n]); return v < 0n ? `(${v})` : `${v}` }
    if (isF(t)) { const n = bits(t); return n === 20 ? `bytes20(uint160(${r.next() & 0xffffffn}))` : `${t}(0x${(r.next() | (1n << 255n)).toString(16).slice(0, 2 * n).padStart(2 * n, '0')})` }
    if (t === 'bool') return pick(['true', 'false'])
    if (t === 'address') return pick(['msg.sender', 'address(0)', 'address(this)', `address(uint160(${below(1000)}))`]).replace(/msg.sender|address\(this\)/, (x) => (stay ? 'address(7)' : x))
    if (t === 'En') return `En.${pick(['A', 'B', 'C'])}`
    if (t === 'Num') return `Num.wrap(${below(300)})`
    return 'XX'
  }
  /** A conversion to `t` that solc takes. */
  function cast(t: T): string {
    if (isU(t)) return pick([() => `${t}(${typed(pick(UINTS))})`, () => `${t}(uint256(${typed('int256')}))`, () => (t === 'uint256' ? `uint256(${typed('bytes32')})` : t === 'uint8' ? `uint8(${typed('En')})` : `${t}(uint256(${typed('bytes32')}))`), () => `${t}(uint256(uint160(address(${typed('address')}))))`, () => (t === 'uint256' ? `Num.unwrap(${typed('Num')})` : `${t}(${typed('uint256')})`)])()
    if (isI(t)) return pick([() => `${t}(${typed(pick(INTS))})`, () => `${t}(int256(${typed('uint256')}))`])()
    if (isF(t)) return pick([() => `${t}(${typed(pick(FIX))})`, () => `${t}(bytes32(${typed('uint256')}))`, () => (stay ? lit(t) : `${t}(${bytes()})`)])()
    if (t === 'address') return pick([() => `address(uint160(${typed('uint256')}))`, () => `address(${typed('bytes20')})`])()
    if (t === 'En') return `En(${typed('uint8')}${below(4) ? ' % 3' : ''})`
    if (t === 'Num') return `Num.wrap(${typed('uint256')})`
    return lit(t)
  }
  /** Some bytes in memory. */
  function bytes(): string {
    const a = () => { const t = pick([...VALUES, 'string', 'bytes', 'uint256[]', 'uint8[]', 'bytes3[]', 'Sa']); return isRef(t) ? place(t, false) ?? typed('uint256') : typed(t) }
    const p = () => { const t = pick([...VALUES.filter((v) => v !== 'Num'), 'string', 'bytes', 'uint8[]', 'uint256[]']); return isRef(t) ? place(t, false) ?? typed('uint16') : isU(t) || isI(t) || isF(t) ? `${t}(${typed(t)})` : typed(t) }
    return pick([() => `abi.encode(${a()}, ${a()})`, () => `abi.encodePacked(${p()}, ${p()}, ${p()})`, () => `abi.encodeWithSelector(${typed('bytes4')}, ${a()})`, () => `bytes.concat(${typed('bytes3')}, ${place('bytes', false) ?? typed('bytes1')})`, () => `bytes(${place('string', false) ?? 'string("lit")'})`])()
  }
  /** An expression of value type `t`. */
  function ex(t: T): string {
    if (depth > 3) return below(3) ? place0(t) : lit(t)
    depth++
    try {
      const e = (u: T) => ex(u), opts: (() => string)[] = [() => lit(t), () => place0(t), () => place0(t), () => place(t, false) ?? lit(t), () => cast(t), () => `(${e('bool')} ? ${typed(t)} : ${typed(t)})`]
      for (const f of fns) if (f.r === t && (f.pure || !stay)) opts.push(() => call(f), () => call(f))
      opts.push(() => `abi.decode(abi.encode(${typed(t)}), (${t}))`)
      if (below(3) === 0) opts.push(() => `abi.decode(${bytes()}, (${t}))`)
      if (!stay && !bare) for (const f of outer) if (f.r === t) opts.push(() => `this.${call(f)}`)
      if (!bare) for (const f of libs) if (f.r === t && (f.pure || !stay)) opts.push(() => libcall(f), () => libcall(f))
      if (kid && kid.r === t && !stay && !bare) opts.push(() => `new ${Kid}(${kid!.ps.map(arg).join(', ')}).peek(${e('uint256')})`)
      if (t === 'uint256') { opts.push(() => `(${e('bool')} ? twin0 : twin1)(${e(t)})`); if (!stay && !bare) opts.push(() => `hook(${e(t)})`) }
      if (isU(t) || isI(t)) {
        for (let i = 0; i < 4; i++) opts.push(() => { const op = pick(['+', '-', '*', '/', '%', '&', '|', '^']), y = e(t); return `(${typed(t)} ${op} ${/[%/]/.test(op) && !/\b[asvrpim]\w*\d/.test(y) ? `(${t}(${y}) | 1)` : y})` })
        opts.push(() => `(${typed(t)} ${pick(['<<', '>>'])} ${below(3) ? below(bits(t) + 3) : e('uint8')})`, () => `(~${typed(t)})`)
        opts.push(() => `(${typed(t)} ** ${below(5)})`, () => `(${typed(t)} ** ${e('uint8')})`)
        if (isI(t)) opts.push(() => `(-${typed(t)})`)
        if (!stay) opts.push(() => { const p = place(t, true); return p ? pick([`${p}++`, `++${p}`, `${p}--`, `(${p} = ${e(t)})`, `(${p} += ${e(t)})`]) : lit(t) })
        if (t === 'uint256') opts.push(() => `uint256(keccak256(${bytes()}))`, () => `${pick(['addmod', 'mulmod'])}(${e(t)}, ${e(t)}, ${e(t)})`, () => { const a = reach().filter((v) => /\[\]$|^bytes$/.test(v.t)); return a.length ? `${pick(a).n}.length` : '4' }, () => (stay ? '9' : pick(['block.number', 'address(this).balance', 'type(uint64).max'])))
      }
      if (isF(t)) opts.push(() => `(${typed(t)} ${pick(['&', '|', '^'])} ${typed(t)})`, () => `(~${typed(t)})`, () => `(${typed(t)} ${pick(['<<', '>>'])} ${below(260)})`)
      if (t === 'bytes32' && !stay && !bare) opts.push(clash, clash, clash, clash)
      if (t === 'bytes32') opts.push(() => `keccak256(${bytes()})`, () => `sha256(${bytes()})`.replace(/^sha256/, stay ? 'keccak256' : 'sha256'))
      if (t === 'bytes1') opts.push(() => `${typed('bytes32')}[${below(32)}]`)
      if (t === 'Num') opts.push(() => `(${e('Num')} ${pick(['+', '^'])} ${e('Num')})`)
      if (t === 'bool') for (let i = 0; i < 3; i++) opts.push(() => { const u = pick([...UINTS, ...INTS, ...FIX, 'En', 'address']); return `(${typed(u)} ${pick(['<', '>', '<=', '>=', '==', '!='])} ${typed(u)})` }, () => `(${e('bool')} ${pick(['&&', '||', '==', '!='])} ${e('bool')})`, () => `(!${e('bool')})`)
      return pick(opts)()
    } finally { depth-- }
  }
  const place0 = (t: T) => { const vs = reach().filter((v) => v.t === t); return vs.length ? pick(vs).n : lit(t) }
  /** The same, surely of type `t` and not a bare number. */
  const typed = (t: T) => { const e = ex(t); return isU(t) || isI(t) ? `${t}(${e})` : e }
  const arg = (t: T): string => (isRef(t) ? mem(t) : ex(t))
  const call = (f: Fn) => `${f.n}(${f.ps.map((t, i) => (f.at?.[i] ? pick(state.filter((s) => s.t === t)).n : arg(t))).join(', ')})`
  // ── one argument changing what its neighbour reads: `bump` touches all it can, `take` gets a copy of a stored value
  const kept = state.filter((s) => isRef(s.t)), nums = state.filter((s) => s.t === 'uint256' && !s.tr)
  const bump = () => { depth++; const e = `bump(${ex('uint256')})`; depth--; return e }
  const clash = (): string => {
    const i = below(kept.length), s = kept[i]!.n, n = nums.length ? pick(nums).n : 'block.number'
    return pick([() => `take${i}(${s}, ${bump()})`, () => `take${i}(${s}, ${bump()})`, () => `keccak256(abi.encode(${s}, ${bump()}, ${n}))`, () => `bytes32((${n} % 2 == 0 ? twin0 : twin1)(${bump()}))`,
      ...(top ? [() => `bytes32(${n}.blend(${bump()}))`, () => `${s}.weigh${i}(${bump()})`, () => `bytes32(${n}.blend(${bump()}).blend(${n}))`] : [() => `bytes32(${n} - ${bump()} % 2)`])])()
  }
  // bfsc leaves an indexed struct or nested array to solc
  const plain = kept.map((s, i) => ({ s, i })).filter(({ s }) => !structs[s.t] && (!elem(s.t) || !isRef(elem(s.t)!)))
  const mark = () => { if (!plain.length) return `emit Mark(${clash()});`; const { s, i } = pick(plain); return `emit Seen${i}(${s.n}, ${bump()});` }
  const change = (v: Var): string => {
    const e = elem(v.t)
    if (v.t === 'string' || v.t === 'bytes') return `${v.n} = ${v.t}(${pick(['"changed"', '"changed to something longer than one word of memory"'])});`
    if (structs[v.t]) return structs[v.t]!.filter(([, t]) => !isRef(t)).slice(0, 2).map(([m, t]) => `${v.n}.${m} = ${lit(t)};`).join(' ')
    if (!v.t.endsWith('[]')) return isRef(e!) ? '' : `${v.n}[k % 2] = ${lit(e!)};`
    return `${v.n}.push();${isRef(e!) ? '' : ` ${v.n}[k % ${v.n}.length] = ${lit(e!)};`}`
  }
  const libcall = (f: Fn) => {
    const [self, ...rest] = f.ps.map((t, i) => (f.at?.[i] ? pick(state.filter((s) => s.t === t)).n : isRef(t) ? mem(t) : typed(t)))
    // a literal has no members, and an array literal another type
    return below(3) && /^[\w]+$/.test(self!) && !/^(true|false|XX)$/.test(self!) ? `${self}.${f.n}(${rest.join(', ')})` : `${Lib}.${f.n}(${[self, ...rest].join(', ')})`
  }
  // ── assembly: what it reads is cleaned first (Solidity promises nothing there), what it writes may be junk
  const WIDE = ['uint256', 'int256', 'bytes32', 'Num']
  const ones = (n: number) => `0x${((1n << BigInt(n)) - 1n).toString(16)}`
  const tidy = (t: T, x: string) => WIDE.includes(t) ? x : isU(t) ? `and(${x}, ${ones(bits(t))})` : t === 'address' ? `and(${x}, ${ones(160)})` : t === 'bool' ? `iszero(iszero(${x}))` : isI(t) ? `signextend(${bits(t) / 8 - 1}, ${x})` : isF(t) ? `and(${x}, not(${ones(256 - 8 * bits(t))}))` : `mod(${x}, 3)`
  function yul(d: number): string {
    const y = () => yul(d - 1), opts: (() => string)[] = [() => String(pick([0, 1, 2, 31, 32, 255, 256])), () => pick(['not(0)', '0xff00', 'shl(255, 1)', 'calldatasize()', `calldataload(${below(70)})`, 'mload(0)'])]
    for (const v of vars) {
      if (!v.loc) opts.push(() => tidy(v.t, v.n))
      if (v.loc === 'memory' && /\[\]$|^bytes$|^string$/.test(v.t)) opts.push(() => `mload(${v.n})`)
      if (v.loc === 'calldata' && /\[\]$|^bytes$|^string$/.test(v.t)) opts.push(() => `${v.n}.length`, () => `calldataload(${v.n}.offset)`)
      if (v.loc === 'storage') opts.push(() => `sload(${v.n}.slot)`)
    }
    if (!stay) for (const s of seen) opts.push(() => `${s.tr ? 'tload' : 'sload'}(${s.n}.slot)`, () => `${s.n}.${pick(['offset', 'slot'])}`)
    if (d > 0) for (let i = 0; i < 4; i++) opts.push(
      () => `${pick(['add', 'mul', 'sub', 'div', 'sdiv', 'mod', 'smod', 'exp', 'lt', 'gt', 'slt', 'sgt', 'eq', 'and', 'or', 'xor', 'byte', 'shl', 'shr', 'sar', 'signextend'])}(${y()}, ${y()})`,
      () => `${pick(['not', 'iszero', 'flip', 'flip'])}(${y()})`, () => `${pick(['addmod', 'mulmod', 'three'])}(${y()}, ${y()}, ${y()})`)
    return pick(opts)()
  }
  function asm(): string {
    const one = (room: number): string => {
      const opts: (() => string)[] = [() => `mstore(${pick([0, 32])}, ${yul(2)})`, () => `mstore(add(mload(64), ${32 * below(5)}), ${yul(1)})`, () => `{ let p := mload(64) mstore(p, ${yul(1)}) mstore(64, add(p, ${pick([32, 64, 37])})) mstore(0, keccak256(p, ${below(33)})) }`]
      for (const v of vars) {
        if (!v.loc && !v.fixed && v.t !== 'En') for (let i = 0; i < 3; i++) opts.push(() => `${v.n} := ${below(4) ? tidy(v.t, yul(3)) : yul(2)}`)
        if (v.loc === 'memory' && /^u?int\d+\[|^bytes\d+\[|^address\[/.test(v.t) && !/\]\[/.test(v.t)) opts.push(() => (v.t.endsWith('[]') ? `if mload(${v.n}) { mstore(add(${v.n}, 32), ${yul(2)}) }` : `mstore(add(${v.n}, 32), ${yul(2)})`))
        if (v.loc === 'memory' && v.t === 'bytes') opts.push(() => `if mload(${v.n}) { mstore8(add(${v.n}, 32), ${yul(2)}) }`)
      }
      if (!stay) for (const s of seen) if (WIDE.includes(s.t)) opts.push(() => `${s.tr ? 'tstore' : 'sstore'}(${s.n}.slot, ${yul(2)})`)
      if (room) opts.push(() => `if ${yul(2)} { ${one(0)} ${one(0)} }`, () => `switch ${yul(2)} case 0 { ${one(0)} } case ${1 + below(3)} { ${one(0)} } default { ${one(0)} }`, () => { const i = fresh('y'); return `for { let ${i} := 0 } lt(${i}, ${1 + below(4)}) { ${i} := add(${i}, 1) } { ${one(0)} ${below(2) ? `if ${yul(1)} { ${pick(['break', 'continue'])} }` : ''} }` })
      return pick(opts)()
    }
    const mark = fresh('')
    return `assembly { function flip(a) -> z { z := mload(0) mstore(0, a) } function three(a, b, c) -> z { if gt(a, b) { z := c leave } z := sub(b, a) } mstore(0, ${below(300)}) mstore(32, 5) ${Array.from({ length: 1 + below(3) }, () => one(1)).join(' ')} }`.replaceAll('flip(', `flip${mark}(`).replaceAll('three(', `three${mark}(`)
  }
  /** A fresh or existing value of reference type `t`. */
  function mem(t: T): string {
    const p = below(3) ? place(t, false) : undefined
    if (p) return p
    if (!below(6)) { const q = place(t, false); if (q) return below(3) ? `abi.decode(abi.encode(${q}), (${t}))` : `(${ex('bool')} ? ${q} : ${q})` }
    if (t === 'string') return pick(['string("")', 'string("short")', 'string("a string of more than thirty-two bytes, so two words")', `string(${bytes()})`])
    if (t === 'bytes') return bytes()
    if (structs[t]) return `${t}(${structs[t]!.map(([, u]) => arg(u)).join(', ')})`
    const e = elem(t)!, n = /\[(\d+)\]$/.exec(t)?.[1]
    if (!n) return `new ${t}(${below(4)})`
    depth++
    const xs = Array.from({ length: +n }, () => (isRef(e) ? mem(e) : typed(e))); depth--
    return isRef(e) && (e.endsWith(']') || e === 'string') ? zero(t) : `[${xs.join(', ')}]`
  }
  const zero = (t: T) => { zeros.add(t); return `zero${[...zeros].indexOf(t)}()` }
  const zeros = new Set<T>()

  function stmt(room: number): string {
    const opts: (() => string)[] = []
    const local = () => {
      const t = below(3) ? pick(VALUES) : pick(REFS)
      if (!isRef(t)) { const s = `${t} ${'%'} = ${ex(t)};`, n = fresh('v'); vars.push({ n, t, loc: '' }); return s.replace('%', n) }
      if (!stay && !below(3)) { const p = place(t, true); if (p && seen.some((s) => p.startsWith(s.n))) { const n = fresh('p'); vars.push({ n, t, loc: 'storage', fixed: true }); return `${t} storage ${n} = ${p};` } }
      const v = mem(t), n = fresh('v'); vars.push({ n, t, loc: 'memory' }); return `${t} memory ${n} = ${v};`
    }
    const set = () => {
      const t = below(4) ? pick(VALUES) : pick(REFS), p = place(t, true)
      if (!p) return local()
      if (vars.some((v) => v.n === p && v.loc === 'storage')) return local()
      if (isRef(t)) return `${p} = ${mem(t)};`
      if ((isU(t) || isI(t)) && below(2)) return `${p} ${pick(['+=', '-=', '*=', '|=', '&=', '^='])} ${ex(t)};`
      return below(8) || t === 'Num' ? `${p} = ${ex(t)};` : `delete ${p};`
    }
    if (vars.length < 7) opts.push(local, local)
    if (!below(3)) opts.push(asm, asm)
    opts.push(set, set, set)
    if (!stay && !bare) {
      opts.push(mark, () => `emit Mark(${clash()});`)
      if (vars.length < 7) opts.push(() => { const e = clash(), n = fresh('v'); vars.push({ n, t: 'bytes32', loc: '' }); return `bytes32 ${n} = ${e};` })
    }
    if (room > 0) {
      opts.push(() => `if (${ex('bool')}) ${block(room - 1)}${below(2) ? ` else ${block(room - 1)}` : ''}`)
      if (loops < 2) opts.push(() => {
        loops++; const i = fresh('i'); vars.push({ n: i, t: 'uint256', loc: '', fixed: true })
        const b = block(room - 1, below(3) ? '' : `if (${ex('bool')}) ${pick(['continue', 'break'])}; `); loops--; vars = vars.filter((v) => v.n !== i)
        const top = 1 + below(4)
        return pick([`for (uint256 ${i} = 0; ${i} < ${top}; ${i}++) ${b}`, `{ uint256 ${i} = ${top}; while (${i}-- > 0) ${b} }`, `{ uint256 ${i}; do ${b} while (++${i} < ${top}); }`])
      })
      if (!unchecked) opts.push(() => { unchecked = true; const b = block(room - 1); unchecked = false; return `unchecked ${b}` })
    }
    if (!stay) {
      opts.push(() => { const a = [...seen, ...vars.filter((v) => v.loc === 'storage')].filter((v) => /\[\]$/.test(v.t)); if (!a.length) return set(); const v = pick(a), e = elem(v.t)!; return below(3) ? `${v.n}.push(${arg(e)});` : below(2) ? `${v.n}.push();` : `if (${v.n}.length > 0) ${v.n}.pop();` })
      if (!bare && room > 0) for (const f of outer) opts.push(() => {
        const at = isRef(f.r) ? ' memory' : '', go = `this.${call(f)}`, was = vars.slice(), n = fresh('t')
        if (!below(3)) return `{ (bool ok, bytes memory ret) = address(this).call(abi.encodeCall(this.${f.n}, (${f.ps.map(arg).join(', ')}))); if (!ok || ret.length > 40) ${block(0)} }`
        vars.push({ n, t: f.r, loc: at ? 'memory' : '' })
        const good = block(room - 1); vars = was
        return `try ${go} returns (${f.r}${at} ${n}) ${good} ${below(2) ? `catch Error(string memory) ${block(0)} ` : ''}${below(2) ? `catch Panic(uint256) ${block(0)} ` : ''}catch${below(2) ? ' (bytes memory)' : ''} ${block(0)}`
      })
      if (kid && !bare && room > 0) opts.push(() => {
        const n = fresh('k'), any = pick(['', '', '{value: 1}', `{salt: ${typed('bytes32')}, value: ${below(3)}}`]), o = kid!.loud && any.includes('salt') ? '' : any, make = `new ${Kid}${o}(${kid!.ps.map(arg).join(', ')})`, p = place(kid!.r, true)
        // a salted one's address follows from its code, which differs, and its events would show that
        const use = o.includes('salt') ? '' : `${p ? `${p} = ` : ''}${n}.peek(${ex('uint256')});`
        return below(2) ? `{ ${Kid} ${n} = ${make}; ${use} }` : `try ${make} returns (${Kid} ${n}) { ${use} } catch${below(2) ? ' (bytes memory)' : ''} ${block(0)}`
      })
      if (!bare) for (const f of libs) opts.push(() => `${libcall(f)};`)
      if (!bare) opts.push(() => { const p = place(pairs[0], true), q = place(pairs[1], true); return p && q ? `(${p}, ${q}) = pair(${ex('uint256')});` : 'pair(3);' })
      opts.push(() => { const s = seen.filter((v) => v.t === 'bytes'); return s.length ? `${pick(s).n}.push(${typed('bytes1')});` : set() })
      opts.push(() => `emit Ev(${ex('uint8')}, ${ex('address')}, ${mem('string')}, ${ex('int64')});`, () => `emit Ew(${mem('Sa')}, ${mem('uint8[]')});`)
      opts.push(() => { const [a, b] = [pick(VALUES), pick(VALUES)], p = place(a, true), q = place(b, true); return p && q ? `(${p}, ${q}) = (${ex(a)}, ${ex(b)});` : set() })
    }
    opts.push(() => `if (${ex('bool')}) revert Er(${ex('uint16')}, ${mem('bytes')});`, () => `require(${ex('bool')} || ${ex('bool')}, "no");`)
    for (const f of fns) if ((f.pure || !stay) && !below(3)) opts.push(() => `${call(f)};`)
    return pick(opts)()
  }
  function block(room: number, first = ''): string {
    const was = vars.slice(), n = 1 + below(3)
    const body = Array.from({ length: n }, () => stmt(room)).join(' ')
    vars = was
    return `{ ${first}${body} }`
  }
  const lines: string[] = [], inLib: string[] = [], pairs = [pick(VALUES), pick(VALUES)] as [T, T]
  function fn(external: boolean, lib = false) {
    const pure = !below(4), ps = Array.from({ length: below(4) }, () => (below(3) ? pick(VALUES) : pick(REFS))), ret = external && !below(3) ? pick(REFS) : pick(VALUES), n = fresh(external ? 'x' : 'f')
    if (lib && (!ps.length || below(2))) ps[0] = pick(state.filter((s) => isRef(s.t))).t
    stay = pure; depth = 0; vars = []
    const pay = external && !pure && !below(4)
    const at = ps.map((t) => !external && !pure && isRef(t) && below(lib ? 4 : 2) > 0 && state.some((s) => s.t === t))
    const sig = ps.map((t, i) => { const loc = isRef(t) ? at[i] ? 'storage' : (external ? pick(['memory', 'calldata'] as const) : 'memory') : '', v = fresh('a'); vars.push({ n: v, t, loc, fixed: loc === 'storage' }); return `${t}${loc && ' ' + loc} ${v}` }).join(', ')
    const named = below(2) ? fresh('r') : ''
    if (named) vars.push({ n: named, t: ret, loc: isRef(ret) ? 'memory' : '' })
    const body = Array.from({ length: 1 + below(5) }, () => stmt(2)).join('\n      ')
    const end = named && below(2) ? '' : `return ${isRef(ret) ? mem(ret) : ex(ret)};`
    const mod = !lib && !pure && !below(4) ? ` ${pick(['twice', `gate(${ex0('uint8')})`])}` : ''
    ;(lib ? inLib : lines).push(`  function ${n}(${sig}) ${external ? 'external' : lib ? pick(['internal', 'internal', 'public', 'external']) : `internal${below(3) ? '' : ' virtual'}`}${pure ? ' pure' : pay ? ' payable' : ''}${mod} returns (${ret}${isRef(ret) ? ' memory' : ''}${named && ' ' + named}) {\n      ${body}\n      ${end}\n  }`)
    if (lib) libs.push({ n, ps, r: ret, pure, at }); else if (!external) fns.push({ n, ps, r: ret, pure, at }); else if (!pay) outer.push({ n, ps, r: ret, pure })
  }
  const ex0 = (t: T) => lit(t)
  // a diamond: each contract has some of the state, and its own link in the chain of `super`
  const KIN = ['Base', 'Left', 'Right', 'G'], home = state.map(() => pick(KIN)), order = below(2) ? ['Left', 'Right'] : ['Right', 'Left']
  const hooks = KIN.map((k) => {
    seen = state.filter((_, i) => home[i] === k || home[i] === 'Base'); bare = true; stay = false; depth = 0; vars = [{ n: 'h', t: 'uint256', loc: '' }]
    const at = k === 'Base' ? ' virtual' : k === 'G' ? ` override(${order.join(', ')})` : ' virtual override'
    const all = fns.splice(0), was = immut.splice(0), con = consts.splice(0)
    const body = [stmt(1), k === 'Base' ? `return ${ex('uint256')};` : `return ${pick(['super', 'super', 'super', 'Base'])}.hook(${ex('uint256')}) ^ h;`].join(' ')
    fns.push(...all); immut.push(...was); consts.push(...con)
    return `  function hook(uint256 h) internal${at} returns (uint256) { ${body} }`
  })
  // a library, which sees only its arguments, and a contract this one creates
  const hidden = immut.splice(0), con = consts.splice(0)
  bare = true; seen = []
  if (top) for (let i = 1 + below(3); i--;) fn(false, true)
  const own = Array.from({ length: 2 }, () => ({ n: fresh('s'), t: pick([...VALUES, 'string', 'uint256[]']), loc: 'storage' }) as Var)
  seen = [...own, ...state.filter((_, i) => home[i] === 'Base')]; stay = false; depth = 0
  const kp = own.map((v) => v.t), kr = pick(VALUES), kv = own.map((v, i) => ({ n: `c${i}`, t: v.t, loc: isRef(v.t) ? 'memory' : '' }) as Var)
  vars = kv.slice(); const kb = stmt(1); depth = 0
  vars = [{ n: 'h', t: 'uint256', loc: '' }]; const kq = `${stmt(1)} return ${ex(kr)};`
  const born = `contract Kid is Base {\n${own.map((v) => `  ${v.t} internal ${v.n};`).join('\n')}\n  constructor(${kv.map((v) => `${v.t}${isRef(v.t) ? ' memory' : ''} ${v.n}`).join(', ')}) payable { ${own.map((v, i) => `${v.n} = c${i};`).join(' ')} ${kb} }\n  function peek(uint256 h) external returns (${kr}) { ${kq} }\n}`
  kid = { ps: kp, r: kr, loud: kb.includes('emit ') }
  immut.push(...hidden); consts.push(...con)
  seen = state; bare = false
  for (let i = 2 + below(4); i--;) fn(false)
  { stay = false; depth = 0; vars = [{ n: 'q', t: 'uint256', loc: '' }]; lines.push(`  function pair(uint256 q) internal returns (${pairs[0]} l, ${pairs[1]} r) { ${stmt(1)} return (${ex(pairs[0])}, ${ex(pairs[1])}); }`) }
  for (let i = 3 + below(4); i--;) fn(true)
  kept.forEach((s, i) => {
    const body = (a: string) => `(${s.t} memory a, uint256 b) internal ${a} returns (bytes32) { return keccak256(abi.encode(a, b)); }`
    if (plain.some((p) => p.i === i)) lines.push(`  event Seen${i}(${s.t} indexed a, uint256 b);`)
    lines.push(`  function take${i}${body('pure')}`); if (top) inLib.push(`  function weigh${i}${body('pure')}`)
  })
  stay = false; vars = []; depth = 3
  lines.push(`  function probe() external { ${Array.from({ length: 6 }, () => (below(3) ? `emit Mark(${clash()});` : mark())).join(' ')} }`)
  if (top) inLib.push('  function blend(uint256 a, uint256 b) internal pure returns (uint256) { unchecked { return a * 3 + b; } }')
  lines.push('  event Mark(bytes32 a);', `  function bump(uint256 k) internal returns (uint256) { unchecked { ${nums.map((v) => `${v.n} = ${v.n} * 5 + 1;`).join(' ')} ${kept.map(change).join(' ')} return k + 1; } }`)
  const decl = (k: string) => state.filter((_, i) => home[i] === k).map((v) => `  ${v.t} ${v.tr ? 'transient ' : ''}internal ${v.n};`).join('\n')
  // everything that is stored can be read back, so nothing wrong stays hidden
  const look = state.map((v) => `  function get_${v.n}() external view returns (${v.t}${isRef(v.t) ? ' memory' : ''}) { return ${v.n}; }`)
  const tab = top ? '' : '  '
  const head = Object.entries(structs).map(([s, ms]) => `${tab}struct ${s} { ${ms.map(([m, t]) => `${t} ${m};`).join(' ')} }`)
  const mp = maps.map((m) => `  mapping(${m.k} => ${m.k2 ? `mapping(${m.k2} => ${m.v})` : m.v}) public ${m.n};`)
  const zs = [...zeros].map((t, i) => `${tab}function zero${i}() ${top ? '' : 'internal '}pure returns (${t} memory z) {}`)
  stay = true; depth = 3; vars = []
  const fixed = [...consts.splice(0).map((v) => `  ${v.t} constant ${v.n} = ${lit(v.t)};`), ...immut.map((v) => `  ${v.t} immutable ${v.n};`)].join('\n')
  const build = `  constructor() payable { ${immut.map((v) => `${v.n} = ${lit(v.t)};`).join(' ')} }`
  const vis = top ? '' : 'internal '
  const types = `${tab}event Ev(uint8 indexed a, address b, string indexed c, int64 d);
${tab}event Ew(Sa a, uint8[] indexed b);
${tab}error Er(uint16 a, bytes b);
${head.join('\n')}
${zs.join('\n')}
${tab}function twin0(uint256 x) ${vis}pure returns (uint256) { return x / 2 + 1; }
${tab}function twin1(uint256 x) ${vis}pure returns (uint256) { return x ^ 77; }`
  const base = `abstract contract Base {
${top ? '' : types}
${decl('Base')}
${hooks[0]}
}`
  const lib = top ? `library Lib {\n${inLib.join('\n')}\n}` : ''
  const main = `abstract contract Left is Base {
${decl('Left')}
${hooks[1]}
}
abstract contract Right is Base {
${decl('Right')}
${hooks[2]}
}
contract ${name} is ${order.join(', ')} {
${top ? `  using ${Lib} for *;` : ''}
${decl('G')}
${fixed}
${build}
${hooks[3]}
${mp.join('\n')}
  modifier twice() { _; ${state.find((s) => s.t === 'uint256') ? `unchecked { ${state.find((s) => s.t === 'uint256')!.n} += 3; }` : ''} _; }
  modifier gate(uint8 k) { require(k != 1, "gate"); _; }
${[...lines, ...look].join('\n')}
}`
  if (!split) return { 'g.sol': [HEAD, top ? types : '', base, lib, born, main].join('\n') }
  const as = (n: string, m: string) => (n === m ? n : `${n} as ${m}`)
  return {
    'g.sol': `${LINE}import "./dir/types.sol";\nimport { ${as('Lib', Lib)} } from "./dir/lib.sol";\nimport { Base, ${as('Kid', Kid)} } from "dir/kid.sol";\n${main}`,
    'dir/types.sol': `${HEAD}${types}`,
    'dir/lib.sol': `${LINE}import "./types.sol";\n${lib}`,
    'dir/kid.sol': `${LINE}import "../dir/types.sol";\n${base}\n${born}`,
  }
}

const LINE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
`
const HEAD = `${LINE}enum En { A, B, C }
type Num is uint256; using { plus as +, mix as ^ } for Num global;
function plus(Num a, Num b) pure returns (Num) { unchecked { return Num.wrap(Num.unwrap(a) * 3 + Num.unwrap(b)); } }
function mix(Num a, Num b) pure returns (Num) { return Num.wrap(Num.unwrap(a) ^ (Num.unwrap(b) >> 1)); }
`
const n = { made: 0, taken: 0, checks: 0, ok: 0, reverts: 0, wrong: 0, panics: 0, refused: 0, unsupported: 0, dead: 0 }, why = new Map<string, number>()
const count1 = (k: string) => why.set(k, (why.get(k) ?? 0) + 1)
let shown = 0
const blame = (what: string, src: string) => { if (shown++ < +(process.env.SHOW ?? 1)) console.log(`${what}\n${src}`); else console.log(what.split('\n')[0]) }
for (let i = 0; i < +count; i++) {
  if (process.env.ONLY && i !== +process.env.ONLY) continue
  const files = contract('G', rng(`gen ${seed} ${i}`)), src = Object.entries(files).map(([f, x]) => `// ==== ${f}\n${x}`).join('\n')
  n.made++
  const took: number[] = []
  const [a, b] = [solc, ours].map((s) => { const t = performance.now(); try { return JSON.parse(s.compile(std(files))) } catch (e) { return { errors: [{ severity: 'error', type: 'TRAP', message: 'TRAP ' + e }] } } finally { took.push(Math.round(performance.now() - t)) } })
  if (process.env.TIME) console.log(`time ${i} solc ${took[0]} ours ${took[1]} source ${src.length}`)
  const [x, y] = [a, b].map((o) => o.errors?.find((e: any) => e.severity === 'error'))
  if (x) { count1(`${x.errorCode} ${x.message.slice(0, 110)}`); if (process.env.WHY && x.message.includes(process.env.WHY)) { console.log(x.formattedMessage); process.exit(1) } if (y?.type === 'TRAP') { n.wrong++; blame(`TRAP on what solc refuses, contract ${i}`, src) } continue }
  n.taken++
  if (y) { if (y.type === 'Unsupported') { n.unsupported++; count1('unsupported: ' + y.message.slice(0, 110)) } else { n.refused++; blame(`REFUSED contract ${i}: ${y.message} @ ${(files[y.sourceLocation?.file ?? 'g.sol'] ?? '').slice(y.sourceLocation?.start ?? 0).slice(0, 160)}`, '') } continue }
  const art = (o: any): Art => { const c = o.contracts['g.sol'].G; return { abi: c.abi, code: `0x${c.evm.bytecode.object}`, run: c.evm.deployedBytecode.object, libs: libraries(o.contracts) } }
  const [p, q] = [art(a), art(b)]
  if (p.run.length / 2 > 24576 || q.run.length / 2 > 24576) { n.dead++; continue }
  // twice through the functions, so that later calls meet the state earlier ones left
  const rep = await compare(p, q, [], [...fuzz(p.abi, +calls, `${seed} ${i} a`), ...fuzz(p.abi, +calls, `${seed} ${i} b`)], { slots: 30 })
  n.checks += rep.checks; n.ok += rep.ok; n.reverts += rep.reverts
  // both panic, with another code: two things in one expression fail, and which is noticed first differs. Both revert
  if (rep.bad && rep.bad === rep.lines.length && rep.lines.every((l) => /solc \{"revert":"0x4e487b71\w+"\}\n +ours \{"revert":"0x4e487b71/.test(l))) n.panics++
  else if (rep.bad) { n.wrong++; blame(`DIFF contract ${i}: ${rep.bad} of ${rep.checks}\n${rep.lines.slice(0, 3).join('\n')}`, src) }
}
if (process.env.WHYS) for (const [k, v] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(String(v).padStart(5), k)
console.log(`gen ${seed}: ${n.made} contracts, ${n.taken} valid, ${n.wrong} wrong, ${n.panics} with another panic code, ${n.refused} refused, ${n.unsupported} unsupported, ${n.dead} too large; ${n.checks} checks, ${n.ok} ok, ${n.reverts} reverts`)
process.exit(n.wrong + n.refused ? 1 : 0)
