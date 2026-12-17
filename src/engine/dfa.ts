import { MAX, type CharSet, type Range } from './charset'
import type { NFA } from './nfa'

/**
 * Alphabet compression. A pattern like `[0-9]+ms` only ever asks "is this a digit,
 * an m, an s, or something else?", so the 65 536 possible characters collapse into
 * a handful of classes. Two characters share a class when no edge in the NFA can tell
 * them apart. The DFA then has one column per class instead of one per character.
 * RE2 and ripgrep do the same thing with byte classes.
 */
export interface Classes {
  count: number
  /** classOf[c] for every UTF-16 code unit c. */
  classOf: Uint16Array
  /** The character ranges in each class. */
  ranges: Range[][]
}

export function computeClasses(input: Iterable<CharSet>): Classes {
  // Deduplicate first: big patterns repeat the same set many times.
  const unique = new Map<string, CharSet>()
  for (const set of input) unique.set(set.map((r) => r.join('-')).join(','), set)
  const setList = [...unique.values()]
  const cuts = new Set<number>([0])
  for (const set of setList)
    for (const [lo, hi] of set) {
      cuts.add(lo)
      if (hi < MAX) cuts.add(hi + 1)
    }
  const points = [...cuts].sort((a, b) => a - b)
  const classOf = new Uint16Array(MAX + 1)
  const ranges: Range[][] = []
  // Intervals with the same membership pattern could share a class too; we keep the
  // simple interval split and merge intervals with identical membership afterwards.
  const intervals = points.map((lo, k) => [lo, (points[k + 1] ?? MAX + 1) - 1] as const)
  const signature = new Map<string, number>()
  for (const [lo, hi] of intervals) {
    let sig = ''
    for (const s of setList) sig += containsPoint(s, lo) ? '1' : '0'
    let id = signature.get(sig)
    if (id === undefined) {
      id = ranges.length
      signature.set(sig, id)
      ranges.push([])
    }
    ranges[id].push([lo, hi])
    classOf.fill(id, lo, hi + 1)
  }
  return { count: ranges.length, classOf, ranges }
}

function containsPoint(set: CharSet, c: number) {
  for (const [lo, hi] of set) {
    if (c < lo) return false
    if (c <= hi) return true
  }
  return false
}

export interface DState {
  /** NFA states this DFA state stands for (sorted). */
  members: Int32Array
  /** Pattern indices accepted here (sorted). Empty = not accepting. */
  tags: number[]
  accept: boolean
  dead: boolean
}

/** Cache limit. Past this the cache is flushed and rebuilt, as RE2 does, so memory stays bounded. */
export const DFA_CACHE_LIMIT = 10_000

/**
 * A DFA built lazily by subset construction: a state is only created the first time
 * the input actually reaches it. Matching is then one table lookup per character
 * (linear time, no backtracking), and patterns whose full DFA would be exponential
 * only ever build the few states the input needs.
 */
export class LazyDFA {
  readonly nfa: NFA
  readonly classes: Classes
  states: DState[] = []
  /** trans[s * classes.count + k] = next state, or -1 when not computed yet. */
  private trans: Int32Array = new Int32Array(0)
  private index = new Map<string, number>()
  /** For each NFA state with a symbol edge, which classes it accepts. */
  private accepts: (Uint8Array | null)[]
  private mark: Uint32Array
  private stamp = 0
  start = 0
  flushes = 0
  /** Total states ever created, across flushes. */
  built = 0

  constructor(nfa: NFA, classes: Classes) {
    this.nfa = nfa
    this.classes = classes
    this.mark = new Uint32Array(nfa.size)
    this.accepts = nfa.set.map((set) => {
      if (!set) return null
      const row = new Uint8Array(classes.count)
      for (let k = 0; k < classes.count; k++) row[k] = containsPoint(set, classes.ranges[k][0][0]) ? 1 : 0
      return row
    })
    this.reset()
  }

  private reset() {
    this.states = []
    this.index.clear()
    this.trans = new Int32Array(64 * this.classes.count).fill(-1)
    this.start = this.add(this.closure([this.nfa.start]))
  }

  /** ε-closure: every NFA state reachable through ε-edges alone. */
  closure(seeds: number[]): Int32Array {
    const stamp = ++this.stamp
    const out: number[] = []
    const stack = [...seeds]
    while (stack.length) {
      const q = stack.pop()!
      if (this.mark[q] === stamp) continue
      this.mark[q] = stamp
      out.push(q)
      for (const r of this.nfa.eps[q]) if (this.mark[r] !== stamp) stack.push(r)
    }
    return Int32Array.from(out).sort()
  }

  private add(members: Int32Array): number {
    const key = members.join(',')
    const found = this.index.get(key)
    if (found !== undefined) return found
    const tags = new Set<number>()
    for (const q of members) if (this.nfa.tag[q] >= 0) tags.add(this.nfa.tag[q])
    const id = this.states.length
    this.states.push({
      members,
      tags: [...tags].sort((a, b) => a - b),
      accept: tags.size > 0,
      dead: members.length === 0,
    })
    this.index.set(key, id)
    this.built++
    const need = (id + 1) * this.classes.count
    if (need > this.trans.length) {
      const bigger = new Int32Array(this.trans.length * 2).fill(-1)
      bigger.set(this.trans)
      this.trans = bigger
    }
    return id
  }

  /** move(T, k) then ε-closure: the subset-construction step. */
  private compute(s: number, k: number): number {
    const seeds: number[] = []
    for (const q of this.states[s].members) {
      const row = this.accepts[q]
      if (row && row[k]) seeds.push(this.nfa.next[q])
    }
    return this.add(this.closure(seeds))
  }

  step(s: number, k: number): number {
    const t = this.trans[s * this.classes.count + k]
    if (t >= 0) return t
    if (this.states.length >= DFA_CACHE_LIMIT) {
      const members = this.states[s].members
      this.flushes++
      this.reset()
      s = this.add(members)
    }
    const r = this.compute(s, k)
    this.trans[s * this.classes.count + k] = r
    return r
  }

  /** Whether the transition is already cached (used to draw the "explored" part). */
  known(s: number, k: number): number {
    return this.trans[s * this.classes.count + k]
  }
}
