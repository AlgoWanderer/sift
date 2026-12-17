import { ALL, type CharSet } from './charset'
import { RegexError, type Node } from './parser'

/**
 * Thompson ε-NFA. Every state has at most one symbol edge (`set[q]` → `next[q]`)
 * plus any number of ε-edges. `tag[q]` is the index of the pattern that state q
 * accepts for, or -1. Several patterns can share one NFA (see `buildNFA`).
 */
export interface NFA {
  size: number
  start: number
  eps: number[][]
  set: (CharSet | null)[]
  next: number[]
  tag: number[]
  /** States that belong to the Σ* search loop, if any (for drawing). */
  loop: number
}

/** Upper bound on NFA size, so a pattern like (a{100}){100} fails fast instead of freezing the tab. */
export const MAX_NFA_STATES = 50_000

interface Frag {
  s: number
  f: number
}

/**
 * Builds one NFA for a list of patterns. With `search: true` the start state loops on
 * every symbol (Σ*), so the automaton finds a match anywhere in the line instead of
 * only at its start: the same trick grep uses.
 */
export function buildNFA(patterns: Node[], { search }: { search: boolean }): NFA {
  const eps: number[][] = []
  const set: (CharSet | null)[] = []
  const next: number[] = []
  const tag: number[] = []

  const state = () => {
    if (eps.length >= MAX_NFA_STATES) throw new RegexError('Pattern is too large (it would need more than 50 000 NFA states)', 0)
    eps.push([])
    set.push(null)
    next.push(-1)
    tag.push(-1)
    return eps.length - 1
  }
  const e = (from: number, to: number) => eps[from].push(to)

  const frag = (n: Node): Frag => {
    switch (n.kind) {
      case 'empty': {
        const s = state()
        const f = state()
        e(s, f)
        return { s, f }
      }
      case 'set': {
        const s = state()
        const f = state()
        set[s] = n.set
        next[s] = f
        return { s, f }
      }
      case 'cat': {
        const first = frag(n.parts[0])
        let f = first.f
        for (const p of n.parts.slice(1)) {
          const x = frag(p)
          e(f, x.s)
          f = x.f
        }
        return { s: first.s, f }
      }
      case 'alt': {
        const s = state()
        const f = state()
        for (const p of n.parts) {
          const x = frag(p)
          e(s, x.s)
          e(x.f, f)
        }
        return { s, f }
      }
      case 'star':
      case 'plus':
      case 'opt': {
        const s = state()
        const c = frag(n.child)
        const f = state()
        e(s, c.s)
        e(c.f, f)
        if (n.kind !== 'plus') e(s, f) // may skip
        if (n.kind !== 'opt') e(c.f, c.s) // may repeat
        return { s, f }
      }
      case 'repeat': {
        // R{m,n} = R…R (m times) then (R(R(…)?)?)? for the optional n−m copies; R{m,} ends in R*.
        const { child, min, max } = n
        const parts: Node[] = Array.from({ length: min }, () => child)
        if (max === null) parts.push({ kind: 'star', child })
        else {
          let tail: Node | null = null
          for (let k = 0; k < max - min; k++) {
            tail = { kind: 'opt', child: tail ? { kind: 'cat', parts: [child, tail] } : child }
          }
          if (tail) parts.push(tail)
        }
        if (parts.length === 0) return frag({ kind: 'empty' })
        return frag(parts.length === 1 ? parts[0] : { kind: 'cat', parts })
      }
    }
  }

  const start = state()
  let loop = -1
  if (search) {
    loop = start
    set[start] = ALL
    next[start] = start
  }
  patterns.forEach((p, idx) => {
    const x = frag(p)
    e(start, x.s)
    tag[x.f] = idx
  })
  return { size: eps.length, start, eps, set, next, tag, loop }
}
