import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Search, Shuffle, Sparkles } from 'lucide-react'
import { db } from '../../db/db'
import { LIBRARY_INFO, LEVELS, type LibrarySource, type Question } from '../../domain/types'
import { SUBJECTS, TOPICS } from '../../data/syllabus'
import { ensureLibraryLoaded } from '../../services/bank'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { generateQuestion } from '../../services/generation'
import { PageHeader } from '../../components/PageHeader'
import { AiRequired, ErrorState, Notice, QuestionBadges } from '../../components/ui'
import { CodingRunner } from './CodingRunner'

export function CodingPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const ai = useAiStatus()
  const problems = useLiveQuery(() => db.questions.where('type').equals('CODING').toArray(), [])
  const solved = useLiveQuery(async () => new Set((await db.attempts.where('type').equals('CODING').toArray()).filter((a) => a.run && a.run.passed === a.run.total).map((a) => a.questionId)), [])
  const [genTopic, setGenTopic] = useState(params.get('topic') ?? 'DSA.ARRAYS_STRINGS')
  const [genDiff, setGenDiff] = useState(3)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const selectedId = params.get('q')
  const selected = selectedId ? (problems?.find((p) => p.id === selectedId) ?? null) : null
  const setSelected = (q: Question | null) => setParams(q ? { q: q.id } : {})

  const generate = async () => {
    setBusy(true); setNotice('')
    const r = await generateQuestion({ type: 'CODING', topicCode: genTopic, level: learner.level, track: learner.track, difficulty: genDiff })
    setBusy(false)
    if (r.ok) { setSelected(r.question); if (r.notes.length) setNotice(r.notes.join(' ')) } else setNotice(r.reason)
  }
  const dsa = SUBJECTS.find((s) => s.code === 'DSA')!

  if (selected) {
    return (
      <>
        <PageHeader title="Coding Playground" actions={<button type="button" className="btn-secondary" onClick={() => setSelected(null)}>All problems</button>} />
        {notice && <div className="mb-4"><Notice tone="warn">{notice}</Notice></div>}
        <CodingRunner key={selected.id} question={selected} level={learner.level} sessionKind="PRACTICE" />
      </>
    )
  }
  return (
    <>
      <PageHeader title="Coding Playground" description="Hundreds of Java problems with real tests: curated DSA problems, the Exercism Java track, and HumanEval/MBPP. Your code compiles and runs in your browser; tests decide pass/fail, no AI or key needed. AI review is optional." />
      <div className="card mb-4 grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="c-topic">Generate a new problem on</label>
          <select id="c-topic" className="input" value={genTopic} onChange={(e) => setGenTopic(e.target.value)}>{dsa.topics.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="c-diff">Difficulty</label>
          <select id="c-diff" className="input" value={genDiff} onChange={(e) => setGenDiff(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{['Easy', 'Easy–medium', 'Medium', 'Medium–hard', 'Hard'][d - 1]}</option>)}</select>
        </div>
        <div className="flex items-end"><button type="button" className="btn-primary w-full" disabled={!ai.connected || busy} onClick={() => void generate()}><Sparkles className="size-4" aria-hidden="true" />{busy ? 'Generating & verifying…' : 'Generate'}</button></div>
      </div>
      {!ai.loading && !ai.connected && <div className="mb-4"><AiRequired what="Generating new problems and AI code review" /></div>}
      {notice && <div className="mb-4"><Notice tone="warn">{notice}</Notice></div>}
      <LibraryBrowser problems={problems ?? []} solved={solved ?? new Set()} onOpen={setSelected} initialTopic={params.get('topic')} />
    </>
  )
}

type SourceFilter = 'all' | 'SEED' | 'AI' | LibrarySource
const PAGE = 30

const sourceOf = (q: Question): SourceFilter => (q.source === 'LIBRARY' ? (q.library ?? 'exercism') : q.source)
const SOURCE_LABEL: Record<SourceFilter, string> = {
  all: 'All sources', SEED: 'Arena DSA (curated)', AI: 'AI-generated',
  exercism: LIBRARY_INFO.exercism.name, humaneval: LIBRARY_INFO.humaneval.name, mbpp: LIBRARY_INFO.mbpp.name,
}

/** Browse, filter and search every coding problem, or pick an unsolved one at random. */
function LibraryBrowser({ problems, solved, onOpen, initialTopic }: { problems: Question[]; solved: Set<string>; onOpen: (q: Question) => void; initialTopic: string | null }) {
  const [libState, setLibState] = useState<{ status: 'loading' | 'ready' | 'error'; error?: string }>({ status: 'loading' })
  const [source, setSource] = useState<SourceFilter>('all')
  const [level, setLevel] = useState('all')
  const [topic, setTopic] = useState(initialTopic ?? 'all')
  const [status, setStatus] = useState<'all' | 'unsolved' | 'solved'>('all')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  const fetchLibrary = () => ensureLibraryLoaded().then(() => setLibState({ status: 'ready' }), (e: unknown) => setLibState({ status: 'error', error: e instanceof Error ? e.message : String(e) }))
  const load = () => { setLibState({ status: 'loading' }); void fetchLibrary() }
  useEffect(() => { void fetchLibrary() }, [])

  const topics = useMemo(() => [...new Set(problems.map((p) => p.topicCode))].sort(), [problems])
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return problems
      .filter((p) => (source === 'all' || sourceOf(p) === source)
        && (level === 'all' || p.level === level)
        && (topic === 'all' || p.topicCode === topic)
        && (status === 'all' || (status === 'solved') === solved.has(p.id))
        && (!q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q)))
      .sort((a, b) => a.level.localeCompare(b.level) || a.difficulty - b.difficulty || a.title.localeCompare(b.title))
  }, [problems, source, level, topic, status, query, solved])
  const counts = useMemo(() => {
    const c = new Map<SourceFilter, number>()
    for (const p of problems) c.set(sourceOf(p), (c.get(sourceOf(p)) ?? 0) + 1)
    return c
  }, [problems])
  const pickRandom = () => {
    const pool = list.filter((p) => !solved.has(p.id))
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (pick) onOpen(pick)
  }
  const reset = (f: () => void) => { f(); setShown(PAGE) }

  return (
    <section aria-label="Problem library" className="space-y-3">
      {libState.status === 'loading' && <p className="text-sm muted" role="status">Loading the practice library…</p>}
      {libState.status === 'error' && <div><ErrorState title="Couldn't load the practice library" message={libState.error ?? ''} /><button type="button" className="mt-2 text-sm underline" onClick={load}>Retry</button></div>}
      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-5">
          <label className="label" htmlFor="lib-q">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
            <input id="lib-q" type="search" className="input pl-8" placeholder="e.g. palindrome, anagram, matrix" value={query} onChange={(e) => reset(() => setQuery(e.target.value))} />
          </div>
        </div>
        <div><label className="label" htmlFor="lib-source">Source</label>
          <select id="lib-source" className="input" value={source} onChange={(e) => reset(() => setSource(e.target.value as SourceFilter))}>
            {(Object.keys(SOURCE_LABEL) as SourceFilter[]).filter((k) => k === 'all' || counts.get(k)).map((k) => <option key={k} value={k}>{SOURCE_LABEL[k]}{k !== 'all' ? ` (${counts.get(k)})` : ''}</option>)}
          </select></div>
        <div><label className="label" htmlFor="lib-level">Level</label>
          <select id="lib-level" className="input" value={level} onChange={(e) => reset(() => setLevel(e.target.value))}>
            <option value="all">All levels</option>{LEVELS.slice(0, 5).map((l) => <option key={l} value={l}>{l}</option>)}
          </select></div>
        <div><label className="label" htmlFor="lib-topic">Topic</label>
          <select id="lib-topic" className="input" value={topic} onChange={(e) => reset(() => setTopic(e.target.value))}>
            <option value="all">All topics</option>{topics.map((t) => <option key={t} value={t}>{TOPICS.find((x) => x.code === t)?.name ?? t}</option>)}
          </select></div>
        <div><label className="label" htmlFor="lib-status">Status</label>
          <select id="lib-status" className="input" value={status} onChange={(e) => reset(() => setStatus(e.target.value as typeof status))}>
            <option value="all">All</option><option value="unsolved">Unsolved</option><option value="solved">Solved</option>
          </select></div>
        <div className="flex items-end"><button type="button" className="btn-secondary w-full" disabled={!list.some((p) => !solved.has(p.id))} onClick={pickRandom}><Shuffle className="size-4" aria-hidden="true" />Pick one for me</button></div>
      </div>
      <p className="text-sm muted" role="status">{list.length} problem{list.length === 1 ? '' : 's'} · {list.filter((p) => solved.has(p.id)).length} solved</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.slice(0, shown).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p)} className="card w-full space-y-2 text-left hover:border-accent-500/50">
              <span className="flex items-center justify-between gap-2"><span className="font-medium">{p.title}</span>{solved.has(p.id) && <span className="badge bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Solved</span>}</span>
              <QuestionBadges q={p} />
              <span className="block text-xs muted">{SOURCE_LABEL[sourceOf(p)]}</span>
            </button>
          </li>
        ))}
      </ul>
      {shown < list.length && <button type="button" className="btn-secondary w-full" onClick={() => setShown((n) => n + PAGE)}>Show more ({list.length - shown} left)</button>}
    </section>
  )
}
