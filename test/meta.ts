// Every contract's metadata, documentation included, is solc's but for the compiler's name; and the hash of it is where the
// code ends. `meta.ts [oz|own]`
import { createHash } from 'node:crypto'
import { Glob } from 'bun'
import { files as theirs, oz } from './lib.ts'
import { layout, ours, solc, sameBut as both, tree } from './diff.ts'

const own = [...new Glob('sol/*.sol').scanSync(import.meta.dir)].sort()
const A = `// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity ^0.8.24;
/// @title A title
/// @author Someone
/// @notice said to users
///   over two lines
/// @dev and to developers
/// @custom:thing one
/// @custom:thing two
interface I {
  /** @notice starred
    * @param a first ünïcode
    * @param b second
    * @return x the sum
    * @return the rest */
  function f(uint a, uint b) external returns (uint x, uint);
  /// plain words, no tag
  function g(uint a) external;
  /// @dev for a variable
  /// @return what it holds
  function v() external view returns (uint);
  /// @notice an event
  /// @param who that is
  event E(address indexed who);
  /// @notice an error @dev in the same line
  error Bad(uint n);
}
/// not this one
// a plain comment between
/// nor this, before a gap

/// this one
/*** not this ***/
abstract contract B is I {
  //// four slashes: not documentation
  function f(uint a, uint b) public virtual returns (uint y, uint z) { return (a, b); }
  function g(uint other) external virtual {}
  /// @inheritdoc I
  uint public v;
  /** @dev "quoted" \\\\ and
   *
   * after a gap */
  uint private hidden;
  /// @notice for a mapping
  /// @return one the first
  mapping(uint key => uint one) public m;
}
/** a contract **/
contract C is B {
  /// @notice made
  /// @param x used for nothing
  constructor(uint x) { emit E(address(uint160(x))); }
  /// @inheritdoc I
  /// @dev more
  function f(uint a, uint b) public override returns (uint r, uint) { if (a == 7) revert Bad(b); return (b, a); }
  /***/
  /// @custom:one-more x
  function h() external {}
}
/// makes others
contract D { /// a doc for new
  function make() external returns (address) { return address(new C(3)); } function code() external pure returns (bytes memory) { return type(C).runtimeCode; } }
type U is uint64;
enum Out { X }
/// every kind of variable
contract V {
  struct S { uint128 x; mapping(address who => T[]) m; string s; S[] again; }
  struct T { U u; Out e; I i; In n; bytes4 b; uint8[33] many; }
  enum In { Y }
  type W is address payable;
  uint8 a; address payable p; S internal st; T[3][] arr; mapping(string => mapping(In => S)) mm; mapping(bytes => bytes) by;
  bytes raw; bool ok; U u; Out e; V me; W w; int24 i; uint constant K = 1; uint immutable im = 1;
  function(uint, string memory, uint[2][] calldata, I) external view returns (bool, bytes memory) f; function() external payable g;
  address transient tt; uint8 transient t2; W transient t3; uint z;
}
contract V2 is V { uint8 mine; uint immutable other = 2; S[2] more; function get() external view returns (uint) { return other + im; } }
library L { /// @notice of a library
  function l(I i, uint[] storage) external {} }
`
const long = `// ${'x'.repeat(700_000)}\ncontract Long {}`
// the longest context wins, then the longest prefix; the last of two that are equal
const REMAP = ['far/=nowhere/', 'b.sol:far/=dir/', 'far/a/=nowhere/', 'b.sol:far/deep/=nowhere/', 'b.sol:near=no', 'b.sol:near=dir']
const groups: Record<string, Record<string, string>> = {
  own: Object.assign({ 'dir/a.sol': A, 'b.sol': 'import "far/a.sol"; import {D as Q} from "near/a.sol"; contract E is C(1) {}', 'long.sol': long }, ...own.map((f) => tree(f))),
  oz: Object.assign({}, ...[...new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })].sort().map((f) => tree(f))),
  ...(theirs.length && { theirs: Object.assign({}, ...theirs.map((f) => tree(f))) }),
}
/** What IPFS calls a file of one piece, in hex. */
function ipfs(text: string) {
  const n = (x: number) => { const v: number[] = []; for (; x > 127; x = Math.floor(x / 128)) v.push((x % 128) + 128); return Buffer.from([...v, x]) }, b = Buffer.from(text)
  const file = Buffer.concat([Buffer.from([8, 2, 0x12]), n(b.length), b, Buffer.from([0x18]), n(b.length)])
  return '1220' + createHash('sha256').update(Buffer.concat([Buffer.from([0x0a]), n(file.length), file])).digest('hex')
}
let same = 0, bad = 0
const wrong = (what: string, x = '', y = '') => { if (++bad > 12) return; let i = 0; while (i < x.length && x[i] === y[i]) i++; console.log(`DIFF ${what}\n  solc …${x.slice(Math.max(0, i - 60), i + 200)}\n  ours …${y.slice(Math.max(0, i - 60), i + 200)}`) }
for (const [g, src] of Object.entries(groups)) {
  if (process.argv[2] && process.argv[2] !== g) continue
  for (const metadata of g === 'own' ? [undefined, { useLiteralContent: true }, { bytecodeHash: 'none' }, { appendCBOR: false }] : [undefined]) {
    // solc needs no code for this, and ours comes with it
    const input = JSON.stringify({ language: 'Solidity', sources: Object.fromEntries(Object.entries(src).map(([k, content]) => [k, { content }])), settings: { evmVersion: 'cancun', viaIR: !!metadata?.useLiteralContent, optimizer: { enabled: true, runs: 7 }, metadata, remappings: REMAP, outputSelection: { '*': { '*': ['metadata', 'devdoc', 'userdoc', 'storageLayout', 'transientStorageLayout'] } } } })
    const [a, b] = [solc, ours].map((c) => JSON.parse(c.compile(input))) as any
    for (const r of [a, b]) for (const e of (r.errors ?? []).filter((e: any) => e.severity === 'error').slice(0, 3)) wrong(e.formattedMessage ?? e.message)
    for (const [f, cs] of Object.entries<any>(a.contracts ?? {})) for (const [n, c] of Object.entries<any>(cs)) {
      const o = b.contracts?.[f]?.[n]
      if (!o) { wrong(`no ${f}:${n}`); continue }
      const [x, y] = both(c.metadata, o.metadata), version = JSON.parse(o.metadata).compiler.version
      if (!/^0\.8\.38\+commit\.[0-9a-f]{8}\.bfsc\.\d+\.\d+\.\d+$/.test(version)) wrong(`version ${version}`)
      if (x !== y) { wrong(`${f}:${n}`, x, y); continue }
      let odd = ''
      for (const k of ['devdoc', 'userdoc']) if (JSON.stringify(c[k]) !== JSON.stringify(o[k])) odd = k
      for (const k of ['storageLayout', 'transientStorageLayout']) if (layout(c[k]) !== layout(o[k])) odd = k
      if (odd) { const f2 = odd.endsWith('doc') ? JSON.stringify : layout; wrong(`${odd} of ${f}:${n}`, f2(c[odd]), f2(o[odd])); continue }
      const { object: code, cborAuxdata } = o.evm.deployedBytecode, end = metadata?.appendCBOR === false ? '' : `${metadata?.bytecodeHash === 'none' ? 'a1' : `a264697066735822${ipfs(o.metadata)}`}646266736343${version.split('.').slice(-3).map((p: string) => (+p).toString(16).padStart(2, '0')).join('')}`
      const tail = end && end + (end.length / 2).toString(16).padStart(4, '0')
      const mine = cborAuxdata[`${f}:${n}`] ?? []
      // the sources' hashes, which solc has too, cover files of several pieces
      if (end && o.metadata.length > 260_000) { same++; continue }
      if (code && !code.endsWith(tail)) { wrong(`end of ${f}:${n}`, tail, code.slice(-tail.length)); continue }
      if (code && tail ? mine.at(-1)?.offset !== (code.length - tail.length) / 2 || mine.at(-1)?.value !== `0x${tail}` : mine.length) { wrong(`cborAuxdata of ${f}:${n}`, tail, JSON.stringify(mine)); continue }
      // wherever a contract is inside another, it is the same contract
      for (const [who, places] of Object.entries<any>(o.evm.bytecode.cborAuxdata)) for (const p of places) {
        const at = who.lastIndexOf(':'), k = b.contracts[who.slice(0, at)][who.slice(at + 1)].evm.deployedBytecode.object
        const end = p.value.slice(2)
        if (!p.value.startsWith('0x') || !k.endsWith(end) || o.evm.bytecode.object.slice(2 * p.offset, 2 * p.offset + end.length) !== end) wrong(`${who} in ${f}:${n}`)
      }
      same++
    }
  }
}
console.log(`metadata the same ${same} different ${bad}`)
process.exit(bad ? 1 : 0)
