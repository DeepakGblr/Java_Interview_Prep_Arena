import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

/**
 * Stand-in for the CheerpJ CDN loader, for end-to-end tests of the REAL public/runner.html.
 * Only CheerpJ itself is replaced: cheerpjRunMain is forwarded to a local JVM, with CheerpJ's virtual
 * paths mapped to disk (/app/ → the built site, /str/ and /files/ → a temp dir). So the runner's mode
 * logic, the served compiler jars (ecj.jar + jdk21-api.jar) and every compiler argument run for real.
 *
 * `versions` lists the Java versions the fake "browser JVM" can start, to exercise the fallback chain.
 * `hideJrt` makes the compiler behave as if the runtime had no JDK module image (forces the API jar).
 */
export async function useFakeCheerpJ(page: Page, opts: { versions?: number[]; hideJrt?: boolean } = {}) {
  const versions = opts.versions ?? [21, 17]
  const site = resolve('dist')
  const work = mkdtempSync(join(tmpdir(), 'fake-cheerpj-'))
  page.on('close', () => rmSync(work, { recursive: true, force: true }))

  await page.unroute('**/runner.html')
  await page.route('https://cjrtnc.leaningtech.com/**', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `
      window.__files = {}
      window.cheerpjInit = async (o) => {
        if (!${JSON.stringify(versions)}.includes(o.version)) throw new Error('fake CheerpJ cannot start Java ' + o.version)
        window.__version = o.version
      }
      window.cheerpjAddStringFile = (p, bytes) => { window.__files[p] = new TextDecoder().decode(bytes) }
      window.cheerpjRunMain = async (main, cp, ...args) => {
        const r = await fetch('https://fake-jvm.invalid/run', { method: 'POST', body: JSON.stringify({ main, cp, args, files: window.__files, version: window.__version }) })
        const { code, out } = await r.json()
        document.getElementById('console').textContent += out
        return code
      }`,
  }))

  await page.route('https://fake-jvm.invalid/run', async (route) => {
    const { main, cp, args, files } = route.request().postDataJSON() as { main: string; cp: string; args: string[]; files: Record<string, string> }
    const map = (p: string) => p
      .replace(/^\/app\//, site + '/')
      .replace(/^\/str\//, join(work, 'str') + '/')
      .replace(/^\/files\//, join(work, 'files') + '/')
    for (const [p, content] of Object.entries(files)) {
      const real = map(p)
      mkdirSync(dirname(real), { recursive: true })
      writeFileSync(real, content)
    }
    const realArgs = args.map(map)
    if (opts.hideJrt && main === 'arena.ArenaCompiler') realArgs.unshift('--arena-platform-force')
    const env = { ...process.env }
    delete env.JAVA_TOOL_OPTIONS
    delete env._JAVA_OPTIONS
    const r = spawnSync('java', ['-Xmx256m', '-cp', cp.split(':').map(map).join(':'), main, ...realArgs], { encoding: 'utf8', timeout: 30_000, env })
    const out = (r.stdout ?? '') + (r.stderr ?? '').split('\n').filter((l) => !l.startsWith('Picked up')).join('\n')
    await route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ code: r.status ?? 1, out }),
    })
  })
}
