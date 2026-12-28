import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { load } from '../src/index'
import * as built from '../src/built'
import { hashes } from '../scripts/record'

const bfsc = load(readFileSync(join(import.meta.dir, '../bfsc.wasm')))
const compile = (content: string) => JSON.parse(bfsc.compile(JSON.stringify({ language: 'Solidity', sources: { 'C.sol': { content } }, settings: { outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })))

test('bfsc.wasm was built from the sources in app/ (else: make build)', () => {
  expect(hashes()).toEqual({ SOURCE: built.SOURCE, WASM: built.WASM })
})
test("a contract compiles to solc's output shape", () => {
  const c = compile('contract C { uint public x; function set(uint v) external { x = v; } }').contracts['C.sol'].C
  expect(c.abi.map((e: any) => e.name).sort()).toEqual(['set', 'x'])
  expect(c.evm.bytecode.object).toMatch(/^([0-9a-f]{2})+$/)
})
test('a mistake is an error, and what it cannot do says so', () => {
  expect(compile('contract C { uint x; function f() public pure returns (uint) { return x; } }').errors[0]).toMatchObject({ severity: 'error', type: 'TypeError' })
  expect(compile('contract C { function f(int a, uint b) public pure returns (int) { return a ** b; } }').errors[0]).toMatchObject({ severity: 'error', type: 'Unsupported' })
})
test('calls to a deployed library leave places for its address, filled in from settings.libraries', () => {
  const at = `0x${'aB'.repeat(20)}`, out = { '*': { '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode'] } }
  const content = 'library L { function f(uint a) external pure returns (uint) { return a; } } contract C { uint public x = L.f(1); function g() external { x = L.f(2) + L.f(x); } }'
  const run = (libraries?: object) => JSON.parse(bfsc.compile(JSON.stringify({ language: 'Solidity', sources: { 'd/x.sol': { content } }, settings: { outputSelection: out, libraries } })))
  const { evm } = run().contracts['d/x.sol'].C, linked = run({ 'd/x.sol': { L: at } }).contracts['d/x.sol'].C.evm
  for (const part of ['bytecode', 'deployedBytecode']) {
    const { object, linkReferences } = evm[part], places = linkReferences['d/x.sol'].L
    expect(places).toHaveLength(part === 'bytecode' ? 3 : 2) // the creation code holds the runtime code too
    // solc's name for "d/x.sol:L"
    for (const p of places) { expect(p.length).toBe(20); expect(object.slice(2 * p.start, 2 * p.start + 40)).toBe('__$4c86d3441f4d4c506b09d427941d3fd2b3$__') }
    expect(object.split('__$')).toHaveLength(places.length + 1)
    expect(linked[part]).toEqual({ linkReferences: {}, object: object.replace(/__\$\w+\$__/g, at.slice(2).toLowerCase()) })
  }
  expect(run({ 'd/x.sol': { L: '0x12' } }).errors[0].severity).toBe('error')
})
