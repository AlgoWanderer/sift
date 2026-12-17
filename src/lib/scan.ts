import { compileOne, spans, stats, tagsOf, test, type Matcher } from '../engine'
import type { Rule } from '../data/samples'

const TOP_SCAN = 20_000

/** Runs one search over every line: matching lines, per-minute counts and the most common matched strings. */
export function runSearch(m: Matcher, lines: string[], minutes: { minute: Int32Array; labels: string[] }, invert: boolean) {
  const t0 = performance.now()
  const hits: number[] = []
  for (let i = 0; i < lines.length; i++) if (test(m, lines[i]) !== invert) hits.push(i)
  const scanMs = performance.now() - t0

  const perMinute = new Array<number>(minutes.labels.length).fill(0)
  for (const i of hits) if (minutes.minute[i] >= 0) perMinute[minutes.minute[i]]++

  const counts = new Map<string, number>()
  let occurrences = 0
  if (!invert)
    for (const i of hits.slice(0, TOP_SCAN))
      for (const s of spans(m, lines[i])) {
        const text = lines[i].slice(s.start, s.end)
        counts.set(text, (counts.get(text) ?? 0) + 1)
        occurrences++
      }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  return { hits, scanMs, perMinute, top, occurrences, distinct: counts.size, st: stats(m) }
}

/**
 * Scans every line once with the combined automaton of all active rules, then (for comparison)
 * once per rule with separate automata.
 */
export function runAlerts(matcher: Matcher, active: number[], rules: Rule[], lines: string[]) {
  const t0 = performance.now()
  const flagged: { line: number; rules: number[] }[] = []
  const counts = new Array<number>(rules.length).fill(0)
  for (let i = 0; i < lines.length; i++) {
    const tags = tagsOf(matcher, lines[i])
    if (tags.length) {
      const ruleIdx = tags.map((t) => active[t])
      for (const r of ruleIdx) counts[r]++
      flagged.push({ line: i, rules: ruleIdx })
    }
  }
  const oneMs = performance.now() - t0
  const states = matcher.search.built

  const t1 = performance.now()
  let separateStates = 0
  for (const i of active) {
    const m = compileOne(rules[i].pattern, rules[i].ignoreCase)
    for (const line of lines) test(m, line)
    separateStates += m.search.built
  }
  const manyMs = performance.now() - t1
  return { flagged, counts, oneMs, manyMs, states, separateStates, passes: active.length }
}
