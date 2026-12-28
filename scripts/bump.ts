// `make bump-patch | bump-minor | bump-major`: the next version, everywhere it is written. Prints it. `bump.ts check` fails if they disagree.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const PLACES: [file: string, at: RegExp][] = [['package.json', /("version": ")([^"]+)/], ['src/version.ts', /(VERSION = ')([^']+)/], ['app/version.blood', /(VERSION: str = ")([^"]+)/]]
const path = (f: string) => join(import.meta.dir, '..', f)
const now = PLACES.map(([f, at]) => readFileSync(path(f), 'utf8').match(at)![2]!)
if (new Set(now).size > 1) { console.error(`the versions disagree: ${PLACES.map(([f], i) => `${f} ${now[i]}`).join(', ')}`); process.exit(1) }
const [major, minor, patch] = now[0]!.split('.').map(Number) as [number, number, number], part = process.argv[2]
if (part === 'check') { console.log(now[0]); process.exit(0) }
const next = { major: `${major + 1}.0.0`, minor: `${major}.${minor + 1}.0`, patch: `${major}.${minor}.${patch + 1}` }[part ?? '']
if (!next) { console.error('usage: bump.ts patch | minor | major | check'); process.exit(2) }
// a function, since `$1` before a digit would be read as `$10`
for (const [f, at] of PLACES) writeFileSync(path(f), readFileSync(path(f), 'utf8').replace(at, (_, before) => before + next))
console.log(next)
