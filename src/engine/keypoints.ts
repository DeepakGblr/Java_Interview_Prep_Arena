import type { Question } from '../domain/types'

/**
 * AI-free review: the points a good answer should cover, and a transparent keyword check that pre-ticks the
 * ones an answer clearly mentions. The learner confirms or corrects every tick, so nothing is graded by guesswork.
 */

const STOP = new Set(('a an and are as at be but by can do does for from has have how if in into is it its not of on or so ' +
  'such than that the their then there these they this to use used uses using via was what when which while who why will with ' +
  'you your also each more most other over same some only very just like vs e.g i.e etc').split(' '))

const clean = (s: string) => s
  .replace(/\*\*|__|`/g, '')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/\s+/g, ' ')
  .trim()

/** Up to 8 key points: the question's rubric focus, else the model answer's bullet points, else its sentences. */
export function keyPointsFor(q: Pick<Question, 'rubricFocus' | 'idealAnswer'>): string[] {
  const rubric = (q.rubricFocus ?? []).map(clean).filter(Boolean)
  if (rubric.length >= 2) return rubric.slice(0, 8)
  const ideal = q.idealAnswer ?? ''
  const withoutCode = ideal.replace(/```[\s\S]*?```/g, '')
  const bullets = [...withoutCode.matchAll(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/gm)].map((m) => clean(m[1]!)).filter((b) => b.length > 8)
  const points = bullets.length >= 2 ? bullets : withoutCode
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map(clean)
    .filter((s) => s.length > 20 && !/^#/.test(s))
  return points.slice(0, 8).map((p) => (p.length > 160 ? `${p.slice(0, 157)}…` : p))
}

/** Significant words of a phrase (lower-case, no stop words, crude plural/suffix folding). */
export function keywords(text: string): string[] {
  const words = text.toLowerCase().replace(/[^a-z0-9+#@._-]+/g, ' ').split(' ')
    .map((w) => w.replace(/^[._-]+|[._-]+$/g, ''))
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem)
  return [...new Set(words)]
}

function stem(w: string) {
  return w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/(ation|ations)$/, 'ate')
}

/**
 * True when the answer clearly mentions the point: at least half of the point's keywords (minimum two,
 * or its only keyword) appear in the answer. Deliberately conservative; the learner reviews every tick.
 */
export function mentions(answer: string, point: string): boolean {
  const kws = keywords(point)
  if (!kws.length) return false
  const have = new Set(keywords(answer))
  const hits = kws.filter((k) => have.has(k)).length
  return kws.length === 1 ? hits === 1 : hits >= Math.max(2, Math.ceil(kws.length / 2))
}

/** Score out of 10 from the confirmed checklist, rounded to the nearest half point. */
export function checklistScore(covered: boolean[]): number {
  if (!covered.length) return 0
  return Math.round((covered.filter(Boolean).length / covered.length) * 20) / 2
}
