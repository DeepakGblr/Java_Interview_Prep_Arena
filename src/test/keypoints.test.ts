import { describe, expect, it } from 'vitest'
import { checklistScore, keyPointsFor, keywords, mentions } from '../engine/keypoints'

describe('AI-free key-point review', () => {
  it('uses the rubric focus as key points when present', () => {
    expect(keyPointsFor({ rubricFocus: ['**Buckets** and hashing', 'Treeification at 8'], idealAnswer: 'x' })).toEqual(['Buckets and hashing', 'Treeification at 8'])
  })

  it('falls back to the model answer bullets, ignoring code blocks', () => {
    const idealAnswer = 'Intro text.\n\n- Array of buckets indexed by `hash & (n-1)`\n- Collisions chain, then treeify at 8\n\n```java\n- not a bullet\n```\n1. Resize doubles the table'
    expect(keyPointsFor({ idealAnswer })).toEqual(['Array of buckets indexed by hash & (n-1)', 'Collisions chain, then treeify at 8', 'Resize doubles the table'])
  })

  it('falls back to sentences when there are no bullets, and caps at 8 points', () => {
    const idealAnswer = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} explains one more important idea.`).join(' ')
    expect(keyPointsFor({ idealAnswer })).toHaveLength(8)
  })

  it('pre-ticks only points the answer clearly mentions', () => {
    const answer = 'HashMap stores entries in an array of buckets; collisions form a linked list that is treeified when a bucket gets large.'
    expect(mentions(answer, 'Array of buckets indexed by the hash')).toBe(true)
    expect(mentions(answer, 'Collisions chain into a list, then treeify')).toBe(true)
    expect(mentions(answer, 'Resize doubles the table when the load factor is exceeded')).toBe(false)
    expect(mentions('', 'Anything at all')).toBe(false)
  })

  it('folds simple word forms and drops stop words', () => {
    expect(keywords('The collisions are chained')).toEqual(['collision', 'chain'])
  })

  it('scores the confirmed checklist out of 10 in half points', () => {
    expect(checklistScore([true, true, false])).toBe(6.5)
    expect(checklistScore([true, true, true, true])).toBe(10)
    expect(checklistScore([])).toBe(0)
  })
})

describe('self-check grading (evaluation service)', () => {
  const q = {
    id: 'kp-1', topicCode: 'CORE_JAVA.HASHMAP', subjectCode: 'CORE_JAVA', type: 'CONCEPTUAL', level: 'L2', difficulty: 3,
    title: 'How does HashMap work?', body: '…', payload: { kind: 'CONCEPTUAL' }, idealAnswer: 'Model answer',
    rubricFocus: ['Buckets', 'Treeify', 'Resize'], source: 'SEED', verification: 'CURATED', contentHash: 'x', createdAt: 0,
  } as unknown as import('../domain/types').Question
  const base = { answer: 'buckets and treeify', hintsUsed: 0, revealed: false, timeSpentSec: 30, sessionKind: 'PRACTICE' as const, level: 'L2' as const }

  it('scores from the confirmed checklist and lists missed points as gaps', async () => {
    const { evaluate } = await import('../services/evaluation')
    const ev = await evaluate(q, { ...base, selfCheck: { points: ['Buckets', 'Treeify', 'Resize'], covered: [true, true, false] } })
    expect(ev.attempt.score).toBe(6.5)
    expect(ev.attempt.evaluator).toBe('SELF')
    expect(ev.attempt.feedback!.correctPoints).toEqual(['Buckets', 'Treeify'])
    expect(ev.attempt.feedback!.missingConcepts).toEqual(['Resize'])
  })

  it('"Self-check (no AI)" asks for the checklist without calling any AI', async () => {
    const { evaluate } = await import('../services/evaluation')
    const { transport } = await import('../ai/client')
    const realFetch = transport.fetch
    let aiCalls = 0
    transport.fetch = (async () => { aiCalls++; throw new Error('no network in this test') }) as typeof fetch
    try {
      const ev = await evaluate(q, { ...base, forceSelf: true })
      expect(ev.needsSelfScore).toBe(true)
      expect(aiCalls).toBe(0)
    } finally {
      transport.fetch = realFetch
    }
  })
})
