import { normalize, type CharSet } from './charset'
import type { LazyDFA } from './dfa'

/** A small, complete DFA pulled out of a LazyDFA, for drawing and for minimisation. */
export interface FullDFA {
  /** Number of states. State 0 is the start. */
  size: number
  accept: boolean[]
  dead: boolean[]
  /** NFA members of each state (for labels). */
  members: number[][]
  /** trans[s][k] = target for class k. */
  trans: number[][]
  classCount: number
}

export interface Explored {
  dfa: FullDFA | null
  /** True when the DFA has more states than the limit. */
  truncated: boolean
  /** States found before giving up. */
  reached: number
}

/** Breadth-first: build every reachable state (eager subset construction), up to `limit` states. */
export function explore(lazy: LazyDFA, limit = 80): Explored {
  const k = lazy.classes.count
  const order = [lazy.start]
  const id = new Map<number, number>([[lazy.start, 0]])
  const trans: number[][] = []
  for (let i = 0; i < order.length; i++) {
    const row: number[] = []
    for (let c = 0; c < k; c++) {
      const t = lazy.step(order[i], c)
      let tid = id.get(t)
      if (tid === undefined) {
        if (order.length >= limit) return { dfa: null, truncated: true, reached: order.length }
        tid = order.length
        id.set(t, tid)
        order.push(t)
      }
      row.push(tid)
    }
    trans.push(row)
  }
  return {
    dfa: {
      size: order.length,
      accept: order.map((s) => lazy.states[s].accept),
      dead: order.map((s) => lazy.states[s].dead),
      members: order.map((s) => [...lazy.states[s].members]),
      trans,
      classCount: k,
    },
    truncated: false,
    reached: order.length,
  }
}

export interface Minimized {
  dfa: FullDFA
  /** Partitions after each refinement round: Π₀, Π₁, …, Πₖ (block index per original state). */
  rounds: number[][]
  /** For each minimal state, the original states merged into it. */
  groups: number[][]
}

/** Moore's algorithm: split states by acceptance, then by where their transitions go, until stable. */
export function minimize(d: FullDFA): Minimized {
  let block: number[] = d.accept.map((a) => (a ? 1 : 0))
  const rounds = [renumber(block)]
  for (;;) {
    const sig = new Map<string, number>()
    const next = d.trans.map((row, s) => {
      const key = `${block[s]}|${row.map((t) => block[t]).join(',')}`
      let b = sig.get(key)
      if (b === undefined) {
        b = sig.size
        sig.set(key, b)
      }
      return b
    })
    const renum = renumber(next)
    const before = new Set(block).size
    block = renum
    if (new Set(block).size === before) break
    rounds.push(block)
  }
  // Put trap (dead) blocks last, so the live states are lettered A, B, C… without gaps.
  const count = new Set(block).size
  const trapBlock = new Array<boolean>(count).fill(false)
  block.forEach((b, s) => {
    if (!d.accept[s] && d.trans[s].every((t) => block[t] === b)) trapBlock[b] = true
  })
  const order = [...Array(count).keys()].sort((a, b) => Number(trapBlock[a]) - Number(trapBlock[b]) || a - b)
  const rank = new Array<number>(count)
  order.forEach((b, i) => (rank[b] = i))
  block = block.map((b) => rank[b])
  const groups: number[][] = Array.from({ length: count }, () => [])
  block.forEach((b, s) => groups[b].push(s))
  const rep = groups.map((g) => g[0])
  return {
    rounds,
    groups,
    dfa: {
      size: count,
      accept: rep.map((s) => d.accept[s]),
      dead: rep.map((s) => d.dead[s] || isTrap(d, groups[block[s]], block)),
      members: groups,
      trans: rep.map((s) => d.trans[s].map((t) => block[t])),
      classCount: d.classCount,
    },
  }
}

/** Renumbers blocks in order of first appearance, so the start state's block is 0. */
function renumber(block: number[]): number[] {
  const map = new Map<number, number>()
  return block.map((b) => {
    if (!map.has(b)) map.set(b, map.size)
    return map.get(b)!
  })
}

/** A non-accepting block whose every edge leads back into itself. */
function isTrap(d: FullDFA, group: number[], block: number[]): boolean {
  const s = group[0]
  return !d.accept[s] && d.trans[s].every((t) => block[t] === block[s])
}

/** Edges grouped by (from, to), with the union of the class ranges as the label set. */
export function edges(d: FullDFA, classRanges: readonly (readonly (readonly [number, number])[])[]) {
  const out: { from: number; to: number; set: CharSet }[] = []
  d.trans.forEach((row, from) => {
    const byTarget = new Map<number, [number, number][]>()
    row.forEach((to, k) => {
      const list = byTarget.get(to) ?? []
      list.push(...classRanges[k].map((r) => [r[0], r[1]] as [number, number]))
      byTarget.set(to, list)
    })
    for (const [to, ranges] of byTarget) out.push({ from, to, set: normalize(ranges) })
  })
  return out
}
