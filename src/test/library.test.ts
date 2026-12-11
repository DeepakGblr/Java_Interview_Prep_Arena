// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import 'fake-indexeddb/auto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Question } from '../domain/types'
import { codingRun, summariseCodingRun } from '../exec/harness'
import { setExecutor } from '../exec/executor'
import { db } from '../db/db'
import { ensureLibraryLoaded, LIBRARY_FILES, resetLibraryLoader } from '../services/bank'
import { evaluate } from '../services/evaluation'
import { LocalJdkExecutor } from './localJdk'

type Row = Omit<Question, 'source' | 'verification' | 'createdAt' | 'contentHash'>
const read = (file: string) => JSON.parse(readFileSync(resolve('public/library', file), 'utf8')) as Row[]
const exercism = read('exercism.json')
const multiple = read('multipl-e.json')
const all = [...exercism, ...multiple]

describe('practice library data', () => {
  it('has the imported collections with unique ids', () => {
    expect(exercism.length).toBeGreaterThanOrEqual(120)
    expect(multiple.filter((q) => q.library === 'humaneval').length).toBeGreaterThanOrEqual(130)
    expect(multiple.filter((q) => q.library === 'mbpp').length).toBeGreaterThanOrEqual(300)
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length)
  })

  it('every question is a complete, runnable coding question with credit', () => {
    for (const q of all) {
      expect(q.type, q.id).toBe('CODING')
      expect(q.payload.kind, q.id).toBe('CODING')
      if (q.payload.kind !== 'CODING') continue
      expect(q.payload.starterCode.length, q.id).toBeGreaterThan(10)
      expect(q.payload.tests.length, q.id).toBeGreaterThanOrEqual(1)
      expect(q.body, q.id).toMatch(/licence|License|MIT|CC BY/)
      if (q.payload.mode === 'junit') {
        expect(q.payload.testSource && q.payload.testClass && q.payload.fileName, q.id).toBeTruthy()
        expect(q.payload.tests.every((t) => t.method && t.name), q.id).toBe(true)
        expect(q.referenceSolution, q.id).toBeTruthy()
      } else {
        expect(q.payload.methodName, q.id).toMatch(/^\w+$/)
      }
    }
  })

  it('only HumanEval/Exercism problems claim a reference; MBPP problems have none', () => {
    expect(multiple.filter((q) => q.library === 'mbpp').every((q) => !q.idealAnswer)).toBe(true)
    expect(exercism.every((q) => q.idealAnswer?.includes('```java'))).toBe(true)
  })
})

describe('library loader', () => {
  beforeAll(async () => { await db.questions.clear(); await db.kv.clear(); resetLibraryLoader() })

  it('loads every file into IndexedDB once, as LIBRARY questions', async () => {
    let fetches = 0
    const fetchJson = async (f: string) => { fetches++; return read(f) }
    const n = await ensureLibraryLoaded(fetchJson)
    expect(n).toBe(all.length)
    expect(fetches).toBe(LIBRARY_FILES.length)
    expect(await db.questions.where('source').equals('LIBRARY').count()).toBe(all.length)
    const ex = await db.questions.get('ex-two-fer')
    expect(ex?.verification).toBe('RUNTIME')
    resetLibraryLoader()
    await ensureLibraryLoaded(fetchJson)
    expect(fetches).toBe(LIBRARY_FILES.length) // already at this version: no refetch
  })
})

const hasJdk = LocalJdkExecutor.detect()
const jdk = new LocalJdkExecutor()
// a deterministic spread of exercises (every ~12th) keeps this fast; the importer verifies all of them
const sample = exercism.filter((_, i) => i % 12 === 0)

describe.skipIf(!hasJdk)('library questions run through the app harness on a real JDK', () => {
  for (const q of sample) {
    it(`${q.id}: reference passes every test, starter does not`, async () => {
      if (q.payload.kind !== 'CODING') return
      const ref = await jdk.run(codingRun(q.payload, q.referenceSolution!, 30_000))
      expect(ref.status, ref.compileOutput + ref.stdout).toBe('OK')
      const s = summariseCodingRun(q.payload, ref)
      expect(s.cases.filter((c) => c.status !== 'PASS'), JSON.stringify(s.cases.slice(0, 3))).toEqual([])
      expect(s.cases[0]?.name).toBeTruthy()
      const starter = await jdk.run(codingRun(q.payload, q.payload.starterCode, 30_000))
      expect(starter.status, starter.compileOutput).not.toBe('COMPILE_ERROR')
      expect(summariseCodingRun(q.payload, starter).passed).toBeLessThan(s.total)
    }, 60_000)
  }

  for (const q of multiple.filter((_, i) => i % 60 === 0)) {
    it(`${q.id}: starter compiles with every test`, async () => {
      if (q.payload.kind !== 'CODING') return
      const r = await jdk.run(codingRun(q.payload, q.payload.starterCode, 30_000))
      expect(r.status, r.compileOutput).not.toBe('COMPILE_ERROR')
      expect(summariseCodingRun(q.payload, r).passed).toBe(0)
    }, 60_000)
  }

  describe('grading without AI', () => {
    beforeAll(() => setExecutor(jdk))
    afterAll(() => setExecutor(null))

    it('an Exercism exercise is scored from its own tests, with no AI connected', async () => {
      const q = { ...exercism.find((x) => x.id === 'ex-two-fer')!, source: 'LIBRARY', verification: 'RUNTIME', createdAt: 0, contentHash: 'x' } as Question
      if (q.payload.kind !== 'CODING') throw new Error('expected coding')
      const base = { hintsUsed: 0, revealed: false, timeSpentSec: 60, sessionKind: 'PRACTICE' as const, level: 'L1' as const }
      const good = await evaluate(q, { ...base, files: [{ path: q.payload.fileName!, content: q.referenceSolution! }] })
      expect(good.attempt.score).toBe(10)
      expect(good.attempt.evaluator).toBe('RUNTIME')
      expect(good.notes.join(' ')).toMatch(/All tests passed/)
      const bad = await evaluate(q, { ...base, files: [{ path: q.payload.fileName!, content: q.payload.starterCode }] })
      expect(bad.attempt.score).toBeLessThan(6)
      expect(bad.attempt.run?.cases.some((c) => c.status !== 'PASS' && c.actual)).toBe(true)
    }, 60_000)
  })
})
