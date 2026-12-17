import { BOL, EOL, type CharSet } from './charset'
import { computeClasses, LazyDFA, type Classes } from './dfa'
import { buildNFA, type NFA } from './nfa'
import { parse, RegexError, type Node } from './parser'

export interface PatternSpec {
  source: string
  ignoreCase?: boolean
}

/**
 * Everything compiled from one or more patterns.
 * - `search`: Σ*(R₁|R₂|…) with tagged accept states. Answers "which patterns occur in this line?" in one pass.
 * - `anchored`: R₁|R₂|… without the Σ* loop. Used to find where a match starts and ends.
 */
export interface Matcher {
  patterns: PatternSpec[]
  trees: Node[]
  classes: Classes
  searchNFA: NFA
  anchoredNFA: NFA
  search: LazyDFA
  anchored: LazyDFA
}

export class PatternError extends RegexError {
  readonly index: number
  constructor(e: RegexError, index: number) {
    super(e.message, e.pos)
    this.index = index
  }
}

export function compile(patterns: PatternSpec[]): Matcher {
  const trees = patterns.map((p, idx) => {
    try {
      return parse(p.source, { ignoreCase: p.ignoreCase })
    } catch (e) {
      if (e instanceof RegexError) throw new PatternError(e, idx)
      throw e
    }
  })
  const searchNFA = buildNFA(trees, { search: true })
  const anchoredNFA = buildNFA(trees, { search: false })
  // The search NFA has every set the anchored one has, plus Σ, so its classes work for both.
  const classes = computeClasses(searchNFA.set.filter((s): s is CharSet => s !== null))
  return {
    patterns,
    trees,
    classes,
    searchNFA,
    anchoredNFA,
    search: new LazyDFA(searchNFA, classes),
    anchored: new LazyDFA(anchoredNFA, classes),
  }
}

export const compileOne = (source: string, ignoreCase = false) => compile([{ source, ignoreCase }])

/** Does any pattern occur somewhere in the line? Stops at the first accepting state. */
export function test(m: Matcher, line: string): boolean {
  const { search, classes } = m
  const cls = classes.classOf
  let s = search.step(search.start, cls[BOL])
  if (search.states[s].accept) return true
  for (let i = 0; i < line.length; i++) {
    s = search.step(s, cls[line.charCodeAt(i)])
    if (search.states[s].accept) return true
  }
  s = search.step(s, cls[EOL])
  return search.states[s].accept
}

/** Which patterns occur in the line, in one left-to-right pass. Returns a sorted list of pattern indices. */
export function tagsOf(m: Matcher, line: string): number[] {
  const { search, classes } = m
  const cls = classes.classOf
  const found = new Set<number>()
  const total = m.patterns.length
  const collect = (s: number) => {
    for (const t of search.states[s].tags) found.add(t)
    return found.size === total
  }
  let s = search.start
  if (collect(s)) return [...found].sort((a, b) => a - b)
  s = search.step(s, cls[BOL])
  if (!collect(s)) {
    let i = 0
    for (; i < line.length; i++) {
      s = search.step(s, cls[line.charCodeAt(i)])
      if (collect(s)) break
    }
    if (i === line.length) collect(search.step(s, cls[EOL]))
  }
  return [...found].sort((a, b) => a - b)
}

export interface Span {
  start: number
  end: number
}

/** Lines longer than this only get their first part highlighted; matching still covers the whole line. */
export const SPAN_SCAN_LIMIT = 5000

/**
 * Non-overlapping leftmost-longest matches, as [start, end) character offsets.
 * POSIX/egrep semantics: from each start position, run the anchored DFA as far as it
 * can go and keep the last accepting position.
 */
export function spans(m: Matcher, line: string): Span[] {
  const { anchored, classes } = m
  const cls = classes.classOf
  const L = Math.min(line.length, SPAN_SCAN_LIMIT)
  // Input symbol k: 0 = BOL, 1..L = characters, L+1 = EOL.
  const symbol = (k: number) => (k === 0 ? BOL : k === L + 1 ? (L < line.length ? -1 : EOL) : line.charCodeAt(k - 1))
  const out: Span[] = []
  let p = 0
  while (p <= L + 1) {
    let s = anchored.start
    let last = anchored.states[s].accept ? p : -1
    for (let q = p; q <= L + 1; q++) {
      const c = symbol(q)
      if (c < 0) break
      s = anchored.step(s, cls[c])
      if (anchored.states[s].dead) break
      if (anchored.states[s].accept) last = q + 1
    }
    // Map symbol positions back to characters (the sentinels have no width).
    const cs = Math.max(p, 1) - 1
    const ce = Math.min(last, L + 1) - 1
    if (last > p && ce > cs) {
      out.push({ start: cs, end: ce })
      p = last
    } else if (last > p) {
      p = last // matched only a sentinel, like ^ alone
    } else p++
  }
  return out
}

/** Replaces every match with █ characters of the same length. */
export function redact(m: Matcher, line: string, mark = '█'): string {
  const found = spans(m, line)
  if (found.length === 0) return line
  let out = ''
  let at = 0
  for (const { start, end } of found) {
    out += line.slice(at, start) + mark.repeat(end - start)
    at = end
  }
  return out + line.slice(at)
}

export interface Stats {
  dfaStates: number
  flushes: number
  classes: number
  nfaStates: number
}

export function stats(m: Matcher): Stats {
  return {
    dfaStates: m.search.built + m.anchored.built,
    flushes: m.search.flushes + m.anchored.flushes,
    classes: m.classes.count,
    nfaStates: m.searchNFA.size,
  }
}
