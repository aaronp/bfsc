// Compiles every Solidity file in OpenZeppelin and $CONTRACTS, and groups what is refused.
import { join } from 'node:path'
import { Glob } from 'bun'
import { ours, tree, std } from './diff.ts'
import { files as theirs, oz } from './lib.ts'
const only = process.argv[2]
const files = [...theirs]
for (const f of new Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz, followSymlinks: true })) files.push(f)
let ok = 0, contracts = 0, ms = 0
const why = new Map<string, string[]>()
for (const f of files.sort()) {
  if (only && !f.includes(only)) continue
  let msgs: string[] = []
  try {
    const src = tree(f), input = std(src, { [f]: ['*'] })
    const t = performance.now()
    const r = JSON.parse(ours.compile(input)); ms += performance.now() - t
    msgs = (r.errors ?? []).filter((e: any) => e.severity === 'error').map((e: any) => `${e.message}  @ ${e.sourceLocation?.file?.split('/').pop()}:${src[e.sourceLocation?.file]?.slice(0, e.sourceLocation.start).split('\n').length}`)
    contracts += Object.values(r.contracts?.[f] ?? {}).length
  } catch (e) { msgs = ['TRAP ' + String(e).slice(0, 60)] }
  if (!msgs.length) ok++
  for (const m of new Set(msgs)) why.set(m, [...(why.get(m) ?? []), f.split('/').pop()!])
}
for (const [m, fs] of [...why].sort((a, b) => b[1].length - a[1].length).slice(0, 60)) console.log(String(fs.length).padStart(4), m.slice(0, 230), ' <-', fs.slice(0, 3).join(' '))
console.log(`${ok} files compile, ${contracts} contracts, ${ms.toFixed(0)} ms`)
process.exit(0)
