#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { imports } from './imports'
import { BUILD } from './built'
import { load } from './index'
import { VERSION } from './version'

const USAGE = `usage: bfsc <file.sol…> [options]

  --abi, --bin, --bin-runtime   print these, as solc does (default: each contract's name and size)
  -o, --out <dir>               write <Contract>.abi and <Contract>.bin there instead
  -c, --contract <name>         only this contract
  -r, --remap <prefix=path>     where imports that start with prefix are; repeatable
  --standard-json               solc's standard JSON, stdin to stdout
  --version

Imports are found beside the file, in the working directory, or in node_modules.
Experimental and unaudited: use solc for anything that holds value.`

const die = (message: string, code = 1): never => { console.error(message); process.exit(code) }
const posixPath = (p: string) => p.split(sep).join('/')

/** Every file `entries` need, by the name the compiler knows it by. */
function sources(entries: string[], remaps: [string, string][]): Record<string, { content: string }> {
  const out: Record<string, { content: string }> = {}
  const find = (name: string, from: string): string | undefined => {
    const near: string[] = [resolve(name)]
    for (let d = from; ; d = dirname(d)) { near.push(join(d, 'node_modules', name)); if (d === dirname(d)) break }
    return near.find((p) => existsSync(p))
  }
  const visit = (name: string, path: string) => {
    if (out[name]) return
    const content = readFileSync(path, 'utf8')
    out[name] = { content }
    for (const to of imports(content)) {
      if (/^\.\.?\//.test(to)) { // beside this file, whatever name it goes by
        const next = join(dirname(path), to)
        if (!existsSync(next)) die(`bfsc: ${name} imports "${to}", and there is no ${next}`)
        visit(posix.join(posix.dirname(name), to), next)
        continue
      }
      const map = remaps.filter(([p]) => to.startsWith(p)).sort((a, b) => b[0].length - a[0].length)[0]
      const next = map ? resolve(map[1] + to.slice(map[0].length)) : find(to, dirname(resolve(path)))
      if (!next || !existsSync(next)) die(`bfsc: ${name} imports "${to}", which is not in ${map ? map[1] : 'the working directory or node_modules'} (see --remap)`)
      visit(to, next!)
    }
  }
  for (const e of entries) {
    if (!existsSync(e)) die(`bfsc: no file ${e}`)
    visit(posixPath(relative('.', e)), resolve(e))
  }
  return out
}

const read = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        abi: { type: 'boolean' }, bin: { type: 'boolean' }, 'bin-runtime': { type: 'boolean' }, 'standard-json': { type: 'boolean' },
        out: { type: 'string', short: 'o' }, contract: { type: 'string', short: 'c' }, remap: { type: 'string', short: 'r', multiple: true },
        version: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
      },
    })
  } catch (e) { return die(`bfsc: ${(e as Error).message}\n\n${USAGE}`, 2) }
}
const { values: o, positionals: files } = read()

if (o.help) console.log(USAGE)
else if (o.version) console.log(`bfsc ${VERSION}+commit.${BUILD}`) // Sourcify checks that a binary is the build it asked for
else {
  const bfsc = load(readFileSync(new URL('../bfsc.wasm', import.meta.url)))
  const compile = (input: string) => { try { return bfsc.compile(input) } catch (e) { return die(`bfsc: the compiler crashed (${(e as Error).message}). Please report the source that did it.`) } }
  if (o['standard-json']) process.stdout.write(compile(readFileSync(0, 'utf8')))
  else {
    if (!files.length) die(USAGE, 2)
    const remaps = (o.remap ?? []).map((r): [string, string] => { const i = r.indexOf('='); return i > 0 ? [r.slice(0, i), r.slice(i + 1)] : die(`bfsc: --remap takes prefix=path, not ${r}`, 2) })
    const src = sources(files, remaps), want = ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object']
    const result = JSON.parse(compile(JSON.stringify({ language: 'Solidity', sources: src, settings: { outputSelection: { '*': { '*': want } } } })))
    const errors = (result.errors ?? []).filter((e: any) => e.severity === 'error')
    for (const e of errors) {
      const at = e.sourceLocation, text = src[at?.file]?.content
      // the location is in bytes
      const line = text === undefined ? '' : `:${Buffer.from(text).subarray(0, Math.max(0, at.start)).toString().split('\n').length}`
      console.error(`${at?.file ?? 'bfsc'}${line}: ${e.type}: ${e.message}`)
      if (e.type === 'Unsupported') console.error('  This is a limit of bfsc, not necessarily a mistake: solc may compile it.')
    }
    if (errors.length) process.exit(1)
    const mine = new Set(files.map((f) => posixPath(relative('.', f))))
    // the files given, or anywhere if one contract is named
    const all = Object.entries<any>(result.contracts ?? {}).flatMap(([file, cs]) => Object.entries<any>(cs).map(([name, c]) => ({ file, name, abi: JSON.stringify(c.abi), bin: c.evm.bytecode.object as string, runtime: c.evm.deployedBytecode.object as string })))
    const named = all.filter((c) => (o.contract ? c.name === o.contract : mine.has(c.file)))
    const chosen = o.contract && named.some((c) => mine.has(c.file)) ? named.filter((c) => mine.has(c.file)) : named
    if (!chosen.length) die(o.contract ? `bfsc: no contract ${o.contract}` : 'bfsc: no contracts in these files')
    if (o.out) {
      const twice = chosen.find((c, i) => chosen.findIndex((d) => d.name === c.name) !== i)
      if (twice) die(`bfsc: two contracts are called ${twice.name}: compile their files into separate folders`)
      mkdirSync(o.out, { recursive: true })
      for (const c of chosen) { writeFileSync(join(o.out, `${c.name}.abi`), c.abi); writeFileSync(join(o.out, `${c.name}.bin`), c.bin) }
      console.log(`${chosen.length} contract${chosen.length > 1 ? 's' : ''} in ${o.out}`)
    } else if (o.abi || o.bin || o['bin-runtime']) {
      const parts = (c: (typeof chosen)[number]) => [o.abi && c.abi, o.bin && c.bin, o['bin-runtime'] && c.runtime].filter((x) => x !== false && x !== undefined) as string[]
      // one thing asked for one contract: just that, for a pipe
      if (chosen.length === 1 && parts(chosen[0]!).length === 1) console.log(parts(chosen[0]!)[0])
      else for (const c of chosen) console.log(`======= ${c.file}:${c.name} =======\n${parts(c).join('\n')}`)
    } else for (const c of chosen) console.log(`${c.name}  ${c.runtime ? `${c.runtime.length / 2} bytes` : 'abstract or interface'}  ${c.file}`)
  }
}
