import type { JavaExecutor, JavaRunRequest, JavaRunResult } from './types'

/**
 * Runs Java in the browser with CheerpJ 5, inside a hidden same-origin iframe (public/runner.html).
 * CheerpJ's runtimes ship without a compiler, so the runner loads one from this site. It tries, in order:
 * Java 21 + Eclipse compiler, Java 17 + Eclipse compiler, then Java 8 + javac (JavaFiddle's setup), and
 * remembers the first that works on this device. Every stage is recorded for the diagnostics panel.
 * The iframe is destroyed on timeout, which is the only reliable way to stop an infinite loop.
 */
const INIT_TIMEOUT_MS = 150_000
export type JavaMode = 'ecj21' | 'ecj17' | 'javac8'
export const JAVA_MODES: JavaMode[] = ['ecj21', 'ecj17', 'javac8']
export const MODE_LABEL: Record<JavaMode, string> = {
  ecj21: 'Java 21',
  ecj17: 'Java 17 (records, text blocks; no pattern switch)',
  javac8: 'Java 8 compatibility mode (no var, records or switch expressions)',
}
const MODE_KEY = 'arena.javaMode'

export interface RuntimeStage { mode: JavaMode; name: string; ok: boolean; ms: number; detail: string }

type RunnerMessage =
  | { type: 'ready'; mode: JavaMode }
  | { type: 'stage'; mode: JavaMode; name: string; ok: boolean; ms: number; detail: string }
  | { type: 'unavailable'; mode?: JavaMode; stage?: string; fatal?: boolean; reason: string }
  | { type: 'result'; id: number; result: JavaRunResult }

export class CheerpJExecutor implements JavaExecutor {
  private iframe: HTMLIFrameElement | null = null
  private ready: Promise<boolean> | null = null
  private lastError = ''
  private seq = 0
  private pending = new Map<number, (r: JavaRunResult) => void>()
  /** Mode that booted successfully, or null. */
  mode: JavaMode | null = null
  /** Every stage of every attempt since the last reset, for Settings → Java runtime. */
  stages: RuntimeStage[] = []
  private listeners = new Set<() => void>()

  constructor(private readonly runnerUrl = `${import.meta.env.BASE_URL}runner.html`) {}

  get name() { return `CheerpJ (${this.mode ? MODE_LABEL[this.mode] : 'Java'}, in your browser)` }
  get unavailableReason() { return this.lastError }
  onChange(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l) } }
  private emit() { this.listeners.forEach((l) => l()) }

  available(): Promise<boolean> {
    if (!this.ready) this.ready = this.bootAll()
    return this.ready
  }

  private async bootAll(): Promise<boolean> {
    let remembered: JavaMode | null = null
    try { remembered = localStorage.getItem(MODE_KEY) as JavaMode | null } catch { /* storage blocked */ }
    const order = remembered && JAVA_MODES.includes(remembered) ? [remembered, ...JAVA_MODES.filter((m) => m !== remembered)] : JAVA_MODES
    const reasons: string[] = []
    for (const mode of order) {
      const r = await this.boot(mode)
      if (r.ok) {
        this.mode = mode
        try { localStorage.setItem(MODE_KEY, mode) } catch { /* ignore */ }
        this.emit()
        return true
      }
      reasons.push(`${MODE_LABEL[mode].split(' (')[0]}: ${r.reason}`)
      if (r.fatal) break // e.g. CheerpJ itself could not be downloaded: other modes would fail the same way
    }
    try { localStorage.removeItem(MODE_KEY) } catch { /* ignore */ }
    this.lastError = reasons.length === 1 ? reasons[0]!.replace(/^[^:]+: /, '') : reasons.join(' | ')
    this.emit()
    return false
  }

  private boot(mode: JavaMode): Promise<{ ok: boolean; reason: string; fatal: boolean }> {
    return new Promise((resolve) => {
      const iframe = document.createElement('iframe')
      iframe.title = 'Java runtime'
      iframe.setAttribute('aria-hidden', 'true')
      iframe.tabIndex = -1
      Object.assign(iframe.style, { position: 'fixed', width: '1px', height: '1px', left: '-10px', top: '-10px', opacity: '0', border: '0' })
      iframe.src = `${this.runnerUrl}?mode=${mode}`
      const timer = setTimeout(() => {
        this.stages.push({ mode, name: 'timeout', ok: false, ms: INIT_TIMEOUT_MS, detail: '' })
        done(false, 'did not finish starting within 150 s (slow connection, or the page was in the background)', false)
      }, INIT_TIMEOUT_MS)
      const onMessage = (e: MessageEvent<RunnerMessage>) => {
        if (e.source !== iframe.contentWindow) return
        const m = e.data
        if (m.type === 'stage') { this.stages.push({ mode, name: m.name, ok: m.ok, ms: m.ms, detail: m.detail }); this.emit() }
        else if (m.type === 'ready') done(true, '', false)
        else if (m.type === 'unavailable') done(false, m.reason, !!m.fatal)
        else if (m.type === 'result') { this.pending.get(m.id)?.(m.result); this.pending.delete(m.id) }
      }
      const done = (ok: boolean, reason: string, fatal: boolean) => {
        clearTimeout(timer)
        if (!ok) {
          window.removeEventListener('message', onMessage)
          iframe.remove()
        } else this.iframe = iframe
        resolve({ ok, reason, fatal })
      }
      window.addEventListener('message', onMessage)
      document.body.appendChild(iframe)
    })
  }

  /** Forget the runtime so the next run boots a fresh one (Retry, or after a timeout). */
  reset(clearDiagnostics = true) {
    this.iframe?.remove()
    this.iframe = null
    this.ready = null
    this.mode = null
    if (clearDiagnostics) this.stages = []
    for (const resolve of this.pending.values()) resolve(unavailable('Runtime restarted'))
    this.pending.clear()
    this.emit()
  }

  async run(req: JavaRunRequest): Promise<JavaRunResult> {
    if (!(await this.available()) || !this.iframe?.contentWindow) return unavailable(this.lastError || 'Java runtime unavailable')
    const id = ++this.seq
    const started = performance.now()
    return new Promise<JavaRunResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        this.reset(false) // kill the runaway program; next run boots a fresh runtime (same mode first)
        resolve({ status: 'TIMEOUT', compileOutput: '', stdout: '', exitCode: null, durationMs: performance.now() - started, detail: `Stopped after ${req.timeoutMs} ms` })
      }, req.timeoutMs + 15_000) // + compile time allowance
      this.pending.set(id, (r) => { clearTimeout(timer); resolve(r) })
      this.iframe!.contentWindow!.postMessage({ type: 'run', id, files: req.files, mainClass: req.mainClass, timeoutMs: req.timeoutMs, libs: req.libs ?? [] }, location.origin)
    })
  }
}

const unavailable = (detail: string): JavaRunResult => ({ status: 'UNAVAILABLE', compileOutput: '', stdout: '', exitCode: null, durationMs: 0, detail })
