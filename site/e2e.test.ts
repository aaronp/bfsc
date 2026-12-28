// The playground as someone uses it, in a browser: Chrome here, Playwright's Chromium in CI.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { chromium, type Browser, type Page } from 'playwright-core'
import { serve } from './build'

let browser: Browser, page: Page, server: ReturnType<typeof serve>, url: string
const problems: string[] = [], asked: string[] = []
beforeAll(async () => {
  server = serve(0); url = server.url.href
  browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' })
  page = await (await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })).newPage()
  page.on('pageerror', (e) => problems.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('request', (r) => asked.push(r.url()))
  await page.goto(url)
}, 30_000)
afterAll(async () => { await browser?.close(); server?.stop(true) })
const status = (text: string | RegExp) => page.locator('#status').filter({ hasText: text }).waitFor({ timeout: 15_000 })
const settled = () => page.locator('#result[aria-busy=false]').waitFor({ timeout: 15_000 })
const shown = () => page.locator('#text').innerText()
const type = async (text: string) => { await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(text); await settled() }
const example = async (title: string) => { await page.locator('#examples').selectOption({ label: title }); await settled() }

test('it compiles the first example, and what is typed', async () => {
  await status(/Compiled in/)
  expect(JSON.parse(await shown()).map((e: any) => e.name)).toContain('add')
  await type('contract Mine { function hello() external {} }')
  await page.locator('#contract option', { hasText: 'Mine' }).waitFor({ state: 'attached' })
  expect(await shown()).toContain('"hello"')
  await page.getByRole('button', { name: 'Runtime' }).click()
  expect(await shown()).toMatch(/^0x[0-9a-f]+$/)
  await page.getByRole('button', { name: 'Copy' }).click()
  await page.getByRole('button', { name: 'Copied' }).waitFor()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await shown())
  await page.getByRole('button', { name: 'ABI' }).click()
  // only what was needed so far
  expect(asked.filter((u) => /soljson|openzeppelin/.test(u))).toEqual([])
}, 30_000)
test('a mistake is underlined and listed, after characters of several bytes too', async () => {
  await type('// héllo ✓\ncontract A {\n  function f() public pure returns (uint) { return x; }\n}')
  await status(/1 error/)
  expect(await page.locator('#errors').innerText()).toStartWith('Line 3: ')
  expect(await page.locator('.cm-lintRange-error').innerText()).toBe('x')
  expect(await page.locator('#output').isVisible()).toBe(false)
}, 30_000)
test('every example compiles, OpenZeppelin included, but for the mistake', async () => {
  for (const title of (await page.locator('#examples option').allInnerTexts()).slice(1)) {
    await example(title)
    await status(title.includes('mistake') ? /1 error/ : /Compiled in/)
    if (title.startsWith('ERC-20')) { await page.locator('#contract option', { hasText: 'Token' }).waitFor({ state: 'attached' }); expect(await shown()).toContain('"permit"') }
  }
  await type('import "@openzeppelin/contracts/Nope.sol"; contract A {}')
  await status(/1 error/)
}, 60_000)
test('a shared link brings the source back', async () => {
  await type('contract Shared { string s = "ünïcode"; }')
  await page.locator('#contract option', { hasText: 'Shared' }).waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'Share' }).click()
  await page.locator('#share', { hasText: 'Copied' }).waitFor()
  const link = await page.evaluate(() => navigator.clipboard.readText()), other = await page.context().newPage()
  await other.goto(link)
  await other.locator('#contract option', { hasText: 'Shared' }).waitFor({ state: 'attached' })
  expect(await other.locator('.cm-content').innerText()).toContain('ünïcode')
  await other.goto(`${url}#s=junk`); await other.reload()
  await other.locator('#status').filter({ hasText: 'Compiled in' }).waitFor()
  await other.close()
}, 30_000)
test('it compares with solc, and prefills a report', async () => {
  const compare = async (text: RegExp) => { await page.getByRole('button', { name: 'Compare with solc' }).click(); await page.locator('#compared').filter({ hasText: text }).waitFor({ timeout: 30_000 }) }
  await example('ERC-20 token (OpenZeppelin)'); await page.locator('#contract option', { hasText: 'Token' }).waitFor({ state: 'attached' })
  await compare(/\d% less time than solc.*Both compile it, with the same ABIs.*with its optimizer/s)
  await type('contract A { function f() public { x = 1; } }'); await status(/1 error/)
  await compare(/Both refuse it/)
  await type('contract L { function f(int a, uint b) public pure returns (int) { return a ** b; } }'); await status(/1 error/)
  await compare(/can’t do yet/)
  await page.context().route('https://github.com/**', (r) => r.fulfill({ body: 'issue' }))
  const [issue] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Report a problem' }).click()])
  await issue.waitForURL(/issues\/new/)
  const q = new URL(issue.url()).searchParams
  expect(q.get('source')).toContain('a ** b'); expect(q.get('version')).toStartWith('bfsc 0.'); expect(q.get('solc')).toContain('can’t do yet')
  await issue.close()
}, 90_000)
test('it fits a phone, asks no other site for anything, and nothing went wrong', async () => {
  await page.setViewportSize({ width: 360, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(asked.filter((u) => !u.startsWith(url) && !u.startsWith('data:'))).toEqual([])
  expect(problems).toEqual([])
})
