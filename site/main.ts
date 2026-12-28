import { solidity } from '@replit/codemirror-lang-solidity'
import { setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { syntaxHighlighting } from '@codemirror/language'
import { classHighlighter } from '@lezer/highlight'
import { basicSetup, EditorView } from 'codemirror'
import type { Answer } from './worker'

declare const EXAMPLES: [title: string, source: string][]
const FILE = 'Contract.sol', ISSUES = 'https://github.com/aaronp/bfsc/issues/new'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
type Contract = { name: string; abi: string; bin: string; run: string }
let answer: Answer | undefined, contracts: Contract[] = [], errors: any[] = [], kind: 'abi' | 'bin' | 'run' = 'abi', compared = ''

// ---- the link: the source, compressed, after the #, which browsers don't send
const squeeze = async (data: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(by as any)).arrayBuffer())
const pack = async (s: string) => btoa(Array.from(await squeeze(new TextEncoder().encode(s), new CompressionStream('deflate-raw')), (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const unpack = async (s: string) => new TextDecoder().decode(await squeeze(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')))
const shared = async () => { const s = location.hash.match(/^#s=(.+)/)?.[1]; try { return s && await unpack(s) } catch { return undefined } }

// ---- compiling
let worker: Worker, id = 0, slow: ReturnType<typeof setTimeout> | undefined
function start() {
  worker = new Worker('worker.js', { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Answer>) => { if (data.id === id) { clearTimeout(slow); show(data) } }
  worker.onerror = () => { clearTimeout(slow); status('The compiler didn’t load. Reload the page to try again.', 'bad') }
}
const source = () => view.state.doc.toString()
function compile() {
  worker.postMessage({ id: ++id, source: source() })
  clearTimeout(slow)
  slow = setTimeout(() => { worker.terminate(); start(); status('That took over 30 seconds, so it was stopped. Please report this source.', 'bad') }, 30_000)
}
let typing: ReturnType<typeof setTimeout>
const view = new EditorView({
  parent: $('editor'),
  extensions: [
    basicSetup, solidity, syntaxHighlighting(classHighlighter), EditorView.contentAttributes.of({ 'aria-label': 'Solidity source' }),
    EditorView.updateListener.of((u) => { if (u.docChanged) { id++; busy(true); clearTimeout(typing); typing = setTimeout(compile, 150) } }),
  ],
})
const put = (text: string) => { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); clearTimeout(typing); compile() }

// ---- showing
const busy = (b: boolean) => $('result').setAttribute('aria-busy', String(b))
const status = (text: string, tone = '') => { $('status').textContent = text; $('status').className = tone; busy(false) }
const code = (hex: string) => (hex ? `0x${hex}` : '')
const size = (hex: string) => (hex ? `${(hex.length / 2).toLocaleString('en')} bytes` : 'no code of its own')
const parse = (output: string) => {
  const o = JSON.parse(output)
  return {
    errors: (o.errors ?? []).filter((e: any) => e.severity === 'error') as any[],
    contracts: Object.entries<any>(o.contracts?.[FILE] ?? {}).map(([name, c]): Contract => ({ name, abi: JSON.stringify(c.abi, null, 2), bin: c.evm.bytecode.object, run: c.evm.deployedBytecode.object })),
  }
}
/** Where a byte of the source is in the editor. */
const place = (byte: number) => Math.min(view.state.doc.length, new TextDecoder().decode(new TextEncoder().encode(source()).subarray(0, Math.max(0, byte))).length)
function show(a: Answer) {
  answer = a; compared = ''; $('compared').textContent = 'Comparing downloads solc, about 8 MB, the first time.'; $('compared').className = ''
  ;({ errors, contracts } = parse(a.output))
  const marks: Diagnostic[] = []
  $('errors').replaceChildren(...errors.map((e) => {
    const at = e.sourceLocation, here = at?.file === FILE && at.start >= 0, li = document.createElement('li'), b = document.createElement('button')
    const from = here ? place(at.start) : 0, word = here ? source().slice(from).match(/^[\w$]+/)?.[0].length ?? 1 : 0
    if (here) marks.push({ from, to: Math.min(view.state.doc.length, Math.max(place(at.end), from + word)), severity: 'error', message: e.message })
    b.type = 'button'
    b.textContent = `${here ? `Line ${view.state.doc.lineAt(from).number}: ` : at?.file ? `${at.file}: ` : ''}${e.message}${e.type === 'Unsupported' ? '\nThis is a limit of bfsc, not necessarily a mistake: solc may compile it.' : ''}`
    if (here) b.onclick = () => { view.dispatch({ selection: { anchor: from }, scrollIntoView: true }); view.focus() }
    li.append(b); return li
  }))
  view.dispatch(setDiagnostics(view.state, marks))
  if (errors.length) status(`${errors.length} ${errors.length > 1 ? 'errors' : 'error'}`, 'bad')
  else status(`Compiled in ${a.ms < 10 ? a.ms.toFixed(1) : Math.round(a.ms)} ms`, 'good')
  const pick = $<HTMLSelectElement>('contract'), was = contracts.find((c) => c.name === pick.value)?.name ?? contracts.at(-1)?.name
  pick.replaceChildren(...contracts.map((c) => new Option(`${c.name}: ${size(c.run)}`, c.name, c.name === was, c.name === was)))
  $('output').hidden = !contracts.length
  text()
}
function text() {
  const c = contracts.find((x) => x.name === $<HTMLSelectElement>('contract').value)
  $('text').textContent = !c ? '' : kind === 'abi' ? c.abi : code(c[kind]) || 'An abstract contract or an interface has no code.'
  for (const b of $('kinds').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.kind === kind))
}
$('contract').onchange = text
$('kinds').onclick = (e) => { const k = (e.target as HTMLElement).dataset.kind; if (k) { kind = k as typeof kind; text() } }
/** Copies, and says so on the button. */
async function copy(button: HTMLElement, what: string) {
  const was = button.textContent
  try { await navigator.clipboard.writeText(what); button.textContent = 'Copied' } catch { button.textContent = 'Couldn’t copy' }
  setTimeout(() => { button.textContent = was }, 1500)
}
$('copy').onclick = () => { if ($('copy').textContent === 'Copy') copy($('copy'), $('text').textContent!) }
$('share').onclick = async () => { history.replaceState(null, '', `#s=${await pack(source())}`); if ($('share').textContent === 'Share') copy($('share'), location.href) }

// ---- comparing
let solc: Worker | undefined
function withSolc(input: string) {
  return new Promise<{ output: string; ms: number }>((ok, no) => {
    const w = (solc ??= new Worker('solc-worker.js'))
    w.onmessage = (e) => ok(e.data)
    w.onerror = () => { solc = undefined; w.terminate(); no(new Error('solc didn’t load')) }
    w.postMessage(input)
  })
}
$('compare').onclick = async () => {
  const a = answer, button = $<HTMLButtonElement>('compare'), say = $('compared')
  if (!a?.input) return
  button.disabled = true; say.className = ''; say.textContent = solc ? 'solc is compiling…' : 'Downloading solc…'
  try {
    const r = await withSolc(a.input)
    if (a !== answer) return // typed on since
    const theirs = parse(r.output), [m, s] = [errors.length > 0, theirs.errors.length > 0], first = theirs.errors[0]?.message
    const wrong = contracts.filter((c) => theirs.contracts.find((t) => t.name === c.name)?.abi !== c.abi).map((c) => c.name)
    const total = (cs: Contract[]) => cs.reduce((n, c) => n + c.run.length / 2, 0), n = (x: number) => x.toLocaleString('en')
    const less = (x: number, y: number) => { const p = Math.round((1 - x / y) * 100); return p ? `${Math.abs(p)}% ${p > 0 ? 'less' : 'more'}` : 'the same' }
    const times = `bfsc ${a.ms.toFixed(1)} ms, solc ${r.ms.toFixed(1)} ms`, [ours, solcs] = [total(contracts), total(theirs.contracts)]
    const [verdict, good] = m && s ? ['Both refuse it.', true]
      : m ? [errors.some((e) => e.type === 'Unsupported') ? 'solc compiles this. It’s something bfsc can’t do yet.' : 'solc compiles this, and bfsc refuses it.', false]
      : s ? ['solc refuses this, and bfsc compiles it.', false]
      : wrong.length ? [`The ABIs differ: ${wrong.join(', ')}.`, false] : ['Both compile it, with the same ABIs.', true]
    compared = `${verdict}${s ? `\nsolc says: ${first}` : ''}\nTime: ${m || s ? '' : `${less(a.ms, r.ms)}. `}${times}.${m || s || !solcs ? '' : `\nCode: ${less(ours, solcs)}. bfsc ${n(ours)} bytes, solc ${n(solcs)}, with its optimizer.`}`
    const big = document.createElement('strong')
    if (!m && !s) big.textContent = `${less(a.ms, r.ms)} time than solc`.replace('the same time than', 'the same time as')
    say.replaceChildren(big, `${big.textContent ? '\n' : ''}${compared}` + (good ? '\nThis doesn’t check that the code behaves the same.' : '\nPlease report it.')); say.className = good ? 'good' : 'bad'
  } catch (e) { say.textContent = `${(e as Error).message}. Try again.`; say.className = 'bad' }
  finally { button.disabled = false }
}
$('report').onclick = async () => {
  const link = (src: string) => `${ISSUES}?${new URLSearchParams({ template: 'bug.yml', source: src, solc: compared, version: answer?.version ?? '' })}`
  let url = link(source())
  // GitHub refuses a longer one
  if (url.length > 7500) { url = link('(paste it here: it is on your clipboard)'); try { await navigator.clipboard.writeText(source()) } catch { url = link('') } }
  window.open(url, '_blank', 'noopener')
}

// ---- starting
const examples = $<HTMLSelectElement>('examples')
examples.append(new Option('Examples', ''), ...EXAMPLES.map(([title], i) => new Option(title, String(i))))
examples.onchange = () => { if (examples.value) { put(EXAMPLES[+examples.value]![1]); examples.value = '' } }
window.onhashchange = async () => { const s = await shared(); if (s !== undefined && s !== source()) put(s) }
start()
put((await shared()) ?? EXAMPLES[0]![1])
