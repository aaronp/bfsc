// Compiles in the background: a slow or crashing compile never freezes the page.
import { imports } from '../src/imports'
import { load } from '../src/index'

export type Ask = { id: number; source: string }
/** `ms`: the compile alone. `input`: what was compiled, for the comparison with solc. */
export type Answer = { id: number; ms: number; input: string; output: string; version: string }
export const FILE = 'Contract.sol'

const bytes = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r }
const compiler = bytes('bfsc.wasm').then((r) => r.arrayBuffer()).then(load)
let oz: Promise<Record<string, string>> | undefined

/** The source and what it imports from OpenZeppelin, which is fetched only then. What isn't found is the compiler's to report. */
async function sources(source: string) {
  const out: Record<string, { content: string }> = {}, todo: [string, string][] = [[FILE, source]]
  while (todo.length) {
    const [name, content] = todo.pop()!
    out[name] = { content }
    for (const to of imports(content)) {
      const path = /^\.\.?\//.test(to) ? new URL(to, `file:///${name}`).pathname.slice(1) : to
      if (out[path] || !path.startsWith('@openzeppelin/')) continue
      const text = (await (oz ??= bytes('openzeppelin.json').then((r) => r.json())))[path]
      if (text !== undefined) todo.push([path, text])
    }
  }
  return out
}
let last = 0
self.onmessage = async ({ data: { id, source } }: MessageEvent<Ask>) => {
  last = id
  try {
    const c = await compiler, src = await sources(source)
    if (id !== last) return // typed on since
    // the settings are for solc, in the comparison: its best code, and code alone, without the metadata's hash
    const input = JSON.stringify({ language: 'Solidity', sources: src, settings: { optimizer: { enabled: true, runs: 200 }, metadata: { appendCBOR: false }, outputSelection: { [FILE]: { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } })
    const t = performance.now(), output = c.compile(input)
    self.postMessage({ id, ms: performance.now() - t, input, output, version: c.version() } satisfies Answer)
  } catch (e) {
    const message = `The compiler crashed: ${(e as Error).message}. Please report this source.`
    self.postMessage({ id, ms: 0, input: '', output: JSON.stringify({ errors: [{ severity: 'error', type: 'Crash', message }] }), version: '' } satisfies Answer)
  }
}
