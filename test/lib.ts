// Where things are, and the compiler under test.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { load as open } from '../src/index.ts'

export const root = join(import.meta.dir, '..')
export const oz = join(root, 'node_modules')
/** CONTRACTS=<folder>: another project, whose .sol files are compared as well. SETUPS=<file.ts>: what its constructors need (setup.ts). */
export const theirs = process.env.CONTRACTS && resolve(process.env.CONTRACTS)
const skip = /(^|\/)(node_modules|out|cache|artifacts)\//
export const files = theirs ? [...new Bun.Glob('**/*.sol').scanSync({ cwd: theirs })].filter((f) => !skip.test(f)).sort() : []
/** WASM=<file>: another build. */
export const load = () => open(readFileSync(process.env.WASM ?? join(root, 'bfsc.wasm')))
