import { useSyncExternalStore } from 'react'
import { getExecutor } from '../exec/executor'
import { CheerpJExecutor, MODE_LABEL, type JavaMode, type RuntimeStage } from '../exec/cheerpj'

type Status = 'idle' | 'loading' | 'ready' | 'unavailable'
interface RuntimeState { status: Status; reason: string; mode: JavaMode | null; stages: RuntimeStage[] }
let state: RuntimeState = { status: 'idle', reason: '', mode: null, stages: [] }
const listeners = new Set<() => void>()
const set = (s: Partial<RuntimeState>) => { state = { ...state, ...s }; listeners.forEach((l) => l()) }
let subscribed = false

function cheerpj() {
  const exec = getExecutor()
  if (!(exec instanceof CheerpJExecutor)) return null
  if (!subscribed) {
    subscribed = true
    exec.onChange(() => set({ stages: [...exec.stages], mode: exec.mode }))
  }
  return exec
}

/** Boots the in-browser Java runtime on demand and shares its status app-wide. */
export function ensureRuntime(force = false): Promise<boolean> {
  const exec = getExecutor()
  const cj = cheerpj()
  if (force && cj) cj.reset()
  if (state.status === 'loading' && !force) return exec.available()
  if (state.status === 'ready' && !force) return Promise.resolve(true)
  set({ status: 'loading', reason: '' })
  return exec.available().then((ok) => {
    set(ok ? { status: 'ready', reason: '', mode: cj?.mode ?? null } : { status: 'unavailable', reason: cj ? cj.unavailableReason : 'Runtime unavailable' })
    return ok
  })
}

export const modeLabel = (mode: JavaMode | null) => (mode ? MODE_LABEL[mode] : 'Java')

export function useRuntime() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}
