import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { VERSION as version } from '../src/version'

const dir = mkdtempSync(join(tmpdir(), 'bfsc-cli-'))
afterAll(() => rmSync(dir, { recursive: true }))
const put = (files: Record<string, string>) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text) } }
// the npm package's command and the native one (`make native`) do the same. Without a native build here, only the first is tested
const native = process.env.NATIVE ?? join(import.meta.dir, `../dist/native/${process.platform}-${process.arch}/bfsc`)
const kinds: [string, string[]][] = [['npm', [process.execPath, '--no-env-file', join(import.meta.dir, '../src/cli.ts')]], ...(existsSync(native) || process.env.NATIVE || process.env.NATIVE_REQUIRED ? [['native', [native]] as [string, string[]]] : [])]
let cmd: string[] = []
const bfsc = (args: string[], { stdin = '', cwd = dir } = {}) => {
  const p = Bun.spawnSync([...cmd, ...args], { cwd, stdin: Buffer.from(stdin) })
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() }
}
put({
  'src/Main.sol': 'import "./lib/Up.sol"; import { Dep } from "@dep/Dep.sol"; import "mapped/M.sol";\ncontract Main is Up, Dep, M { /* import "no.sol"; */ function f() external pure returns (uint) { return 7; } }',
  'src/lib/Up.sol': 'import "../Top.sol"; contract Up is Top {}', 'src/Top.sol': 'contract Top { uint public top; }',
  'node_modules/@dep/Dep.sol': 'import "./In.sol"; contract Dep is In {}', 'node_modules/@dep/In.sol': 'contract In { uint public inner; }',
  'vendor/M.sol': 'contract M { uint public m; }',
  'Bad.sol': '// héllo\ncontract Bad {\n  function f() public pure returns (uint) { return "x"; }\n}', 'Lost.sol': 'import "./gone.sol";',
  'Limit.sol': 'contract L { function() internal f; function g() external { f(); } }',
})
const map = ['-r', 'mapped/=vendor/']

test.skipIf(kinds.length < 2)('native and wasm give the same answer for all of OpenZeppelin', () => {
  const oz = join(import.meta.dir, '../node_modules'), sources = Object.fromEntries([...new Bun.Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz })].sort().map((f) => [f, { content: readFileSync(join(oz, f), 'utf8') }]))
  const input = JSON.stringify({ language: 'Solidity', sources, settings: { outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } })
  const [a, b] = kinds.map(([, c]) => Bun.spawnSync([...c, '--standard-json'], { stdin: Buffer.from(input) }).stdout.toString())
  expect(Object.keys(JSON.parse(a!).contracts).length).toBeGreaterThan(200)
  expect(a === b).toBe(true)
}, 30_000)

for (const [kind, c] of kinds) describe(kind, () => {
beforeAll(() => { cmd = c })
test('a file and all it imports: beside it, in node_modules, remapped', () => {
  const r = bfsc(['src/Main.sol', ...map])
  expect(r.err).toBe('')
  expect(r.out).toMatch(/^Main  \d+ bytes  src\/Main\.sol\n$/)
  expect(JSON.parse(bfsc(['src/Main.sol', ...map, '--abi']).out).map((e: any) => e.name).sort()).toEqual(['f', 'inner', 'm', 'top'])
  // from another folder: the same but for the metadata's hash, which covers the files' names
  const [here, there] = [bfsc(['src/Main.sol', ...map, '--bin']), bfsc(['../src/Main.sol', '-r', 'mapped/=../vendor/', '--bin'], { cwd: join(dir, 'vendor') })].map((r) => r.out.trim())
  expect(there!.slice(0, -106)).toBe(here!.slice(0, -106)); expect(there!.length).toBe(here!.length)
})
test('one thing for one contract is just that; more has headings; -o writes files', () => {
  const bin = bfsc(['src/Top.sol', '--bin']).out
  expect(bin).toMatch(/^[0-9a-f]+\n$/)
  expect(bfsc(['src/Main.sol', ...map, '-c', 'Top', '--bin']).out).toBe(bin)
  expect(bfsc(['src/Top.sol', '--bin', '--abi']).out).toContain('======= src/Top.sol:Top =======\n[')
  expect(bfsc(['src/Top.sol', '-o', 'out/deep']).code).toBe(0)
  expect(readFileSync(join(dir, 'out/deep/Top.bin'), 'utf8') + '\n').toBe(bin)
})
test('mistakes: where they are, on stderr, exit 1', () => {
  const bad = bfsc(['Bad.sol', '--bin'])
  expect(bad).toMatchObject({ code: 1, out: '' })
  expect(bad.err).toStartWith('Bad.sol:3: TypeError: ')
  expect(bfsc(['Limit.sol']).err).toContain('solc may compile it')
  expect(bfsc(['Lost.sol'])).toMatchObject({ code: 1, err: expect.stringContaining('imports "./gone.sol"') })
  expect(bfsc(['src/Main.sol'])).toMatchObject({ code: 1, err: expect.stringContaining('--remap') })
  expect(bfsc(['src/Top.sol', '-c', 'Nope']).code).toBe(1)
  expect(bfsc([]).code).toBe(2)
  expect(bfsc(['--wat']).code).toBe(2)
})
test('--standard-json, stdin to stdout, however long', () => {
  const content = `contract C { ${Array.from({ length: 400 }, (_, i) => `function f${i}(uint a) external pure returns (uint) { return a / ${i + 1}; }`).join(' ')} }`
  const r = bfsc(['--standard-json'], { stdin: JSON.stringify({ language: 'Solidity', sources: { 'C.sol': { content } }, settings: { outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }) })
  expect(JSON.parse(r.out).contracts['C.sol'].C.abi.length).toBe(400)
})
test('--version names the package\'s version and the build, as the metadata does', () => {
  const r = JSON.parse(bfsc(['--standard-json'], { stdin: JSON.stringify({ language: 'Solidity', sources: { a: { content: 'contract A {}' } }, settings: { outputSelection: { '*': { '*': ['metadata'] } } } }) }).out)
  const [, build, v] = /^0\.8\.38\+commit\.([0-9a-f]{8})\.bfsc\.(.*)$/.exec(JSON.parse(r.contracts.a.A.metadata).compiler.version)!
  expect(v).toBe(version)
  expect(bfsc(['--version']).out).toBe(`bfsc ${version}+commit.${build}\n`)
})
test('comments and strings that look like imports are not', () => {
  put({ 'Odd.sol': '// import "./gone.sol";\ncontract Odd { string s = "import"; string t = "./gone.sol"; string u = "/* "; }\nimport {Top as T} from "./src/Top.sol";' })
  expect(bfsc(['Odd.sol'])).toMatchObject({ code: 0, err: '' })
})
})
