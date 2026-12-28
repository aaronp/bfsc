import { WASM } from './built'
import { VERSION } from './version'

/** solc-js's shape: standard JSON in and out. */
export type Compiler = { compile(input: string): string; version(): string }

/** This build's name: it changes with the wasm. */
export const version = `bfsc ${VERSION}+${WASM.slice(0, 12)}`

/**
 * The compiler in `wasm` (`@pritzlaff/bfsc/bfsc.wasm`'s bytes, or a compiled module). It takes solc 0.8.38's standard
 * JSON and answers in its shape. `compile` throws if the compiler itself crashes; the next call starts afresh.
 */
export function load(wasm: BufferSource | WebAssembly.Module): Compiler {
  const module = wasm instanceof WebAssembly.Module ? wasm : new WebAssembly.Module(wasm)
  const open = () => {
    const e = new WebAssembly.Instance(module, {}).exports as any
    e.__wasm_call_ctors?.()
    return e
  }
  let e = open()
  return {
    version: () => version,
    compile(input) {
      const src = new TextEncoder().encode(input)
      try {
        const p = e.blood_alloc(src.length, 16) >>> 0
        new Uint8Array(e.memory.buffer).set(src, p)
        for (let cap = 1 << 18; ; ) {
          const o = e.blood_alloc(cap, 16) >>> 0
          const n = Number(e.bfsc_compile(p, src.length, o, cap))
          const text = n <= cap ? new TextDecoder().decode(new Uint8Array(e.memory.buffer, o, n)) : ''
          e.blood_free(o, cap)
          if (n <= cap) { e.blood_free(p, src.length); return text }
          cap = n
        }
      } catch (err) {
        e = open() // a trap leaves the instance unusable
        throw err
      }
    },
  }
}
