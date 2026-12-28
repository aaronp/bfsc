// The playground, as static files in dist/site. `--serve` builds again on each request for the page, on http://localhost:5180
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..'), site = import.meta.dir, out = join(root, 'dist/site'), oz = join(root, 'node_modules')
const EXAMPLES = [['Counter', 'counter'], ['ERC-20 token (OpenZeppelin)', 'erc20'], ['NFT (OpenZeppelin)', 'nft'], ['A deployed library', 'library'], ['A mistake to fix', 'mistake']].map(([title, f]) => [title, readFileSync(join(site, `examples/${f}.sol`), 'utf8')])

export async function build() {
  mkdirSync(out, { recursive: true })
  const r = await Bun.build({ entrypoints: [join(site, 'main.ts'), join(site, 'worker.ts')], outdir: out, target: 'browser', minify: true, define: { EXAMPLES: JSON.stringify(EXAMPLES) } })
  if (!r.success) throw new AggregateError(r.logs)
  for (const f of ['index.html', 'style.css', 'solc-worker.js']) cpSync(join(site, f), join(out, f))
  for (const f of ['bfsc.wasm', 'install.sh', 'LICENSE', 'BLOOD-NOTICES.txt']) cpSync(join(root, f), join(out, f))
  cpSync(join(oz, 'solc/soljson.js'), join(out, 'soljson.js'))
  const files = [...new Bun.Glob('@openzeppelin/contracts/**/*.sol').scanSync({ cwd: oz })].sort()
  writeFileSync(join(out, 'openzeppelin.json'), JSON.stringify(Object.fromEntries(files.map((f) => [f, readFileSync(join(oz, f), 'utf8')]))))
}
export const serve = (port: number) => Bun.serve({
  port, hostname: 'localhost',
  async fetch(req) {
    const path = new URL(req.url).pathname
    if (path === '/' && process.argv.includes('--serve')) await build()
    const f = Bun.file(join(out, path === '/' ? 'index.html' : join('/', path)))
    return (await f.exists()) ? new Response(f) : new Response('not found', { status: 404 })
  },
})
if (import.meta.main) {
  await build()
  if (process.argv.includes('--serve')) console.log(`${serve(5180).url}`)
  else console.log(`ok: ${out}`)
}
