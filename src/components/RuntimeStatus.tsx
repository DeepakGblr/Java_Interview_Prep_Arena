import { Cpu, Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { ensureRuntime, modeLabel, useRuntime } from '../hooks/useRuntime'

export function RuntimeStatus() {
  const rt = useRuntime()
  const last = rt.stages.at(-1)
  const label = {
    idle: 'Java runtime not loaded',
    loading: `Loading the Java runtime… ${last ? `(${last.name}${last.ok ? ' ✓' : ''})` : '(first time can take a minute)'}`,
    ready: `${modeLabel(rt.mode)} ready (runs in your browser)`,
    unavailable: 'Java runtime unavailable — AI will grade without executing',
  }[rt.status]
  return (
    <div className="space-y-1 text-xs" role="status">
      <div className="flex flex-wrap items-center gap-2">
        {rt.status === 'loading' ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Cpu className={`size-3.5 ${rt.status === 'ready' ? 'text-emerald-500' : 'text-zinc-400'}`} aria-hidden="true" />}
        <span className="muted">{label}</span>
        {rt.status === 'idle' && <button type="button" className="underline" onClick={() => void ensureRuntime()}>Load now</button>}
        {rt.status === 'unavailable' && <button type="button" className="underline" onClick={() => void ensureRuntime(true)}>Retry</button>}
        {rt.status === 'unavailable' && <Link to="/settings#java-runtime" className="underline">Details</Link>}
      </div>
      {rt.status === 'unavailable' && rt.reason && <p className="muted break-words">Why: {rt.reason}</p>}
    </div>
  )
}

/** Stage-by-stage log of every start-up attempt (Settings → Java runtime). */
export function RuntimeDiagnostics() {
  const rt = useRuntime()
  if (!rt.stages.length) return <p className="text-xs muted">No start-up attempts yet. Click “Run check”.</p>
  return (
    <ol className="space-y-1 font-mono text-xs" aria-label="Java runtime start-up stages">
      {rt.stages.map((s, i) => (
        <li key={i} className={s.ok ? '' : 'text-red-600 dark:text-red-400'}>
          {s.ok ? '✓' : '✗'} {modeLabel(s.mode).split(' (')[0]} · {s.name} · {(s.ms / 1000).toFixed(1)} s{s.detail ? ` — ${s.detail}` : ''}
        </li>
      ))}
    </ol>
  )
}
