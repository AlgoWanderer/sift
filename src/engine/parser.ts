import {
  BOL,
  caseFold,
  char,
  DIGIT,
  DOT,
  EOL,
  negate,
  normalize,
  SPACE,
  WORD,
  type CharSet,
  type Range,
} from './charset'

/** Regular-expression syntax tree. Only regular operators: no backreferences, no lookaround. */
export type Node =
  | { kind: 'empty' }
  | { kind: 'set'; set: CharSet }
  | { kind: 'cat'; parts: Node[] }
  | { kind: 'alt'; parts: Node[] }
  | { kind: 'star' | 'plus' | 'opt'; child: Node }
  | { kind: 'repeat'; child: Node; min: number; max: number | null }

export class RegexError extends Error {
  readonly pos: number
  constructor(message: string, pos: number) {
    super(message)
    this.name = 'RegexError'
    this.pos = pos
  }
}

export interface ParseOptions {
  ignoreCase?: boolean
}

/** Largest {m,n} bound. Counted repetition copies the sub-automaton, so it has to be capped. */
export const MAX_REPEAT = 100

const UNSUPPORTED: Record<string, string> = {
  b: '\\b (word boundary) needs look-around, which is not a regular operator',
  B: '\\B needs look-around, which is not a regular operator',
  A: 'use ^ for the start of a line',
  z: 'use $ for the end of a line',
  Z: 'use $ for the end of a line',
}

/**
 * Recursive-descent parser for an egrep-style syntax:
 *
 *   alt    := cat ( '|' cat )*
 *   cat    := repeat*
 *   repeat := atom ( '*' | '+' | '?' | '{m}' | '{m,}' | '{m,n}' )*
 *   atom   := char | '.' | '^' | '$' | '[' class ']' | '\' escape | '(' alt ')'
 */
export function parse(source: string, opts: ParseOptions = {}): Node {
  let i = 0
  const fold = opts.ignoreCase ? caseFold : (s: CharSet) => s
  const peek = () => source[i]
  const setNode = (set: CharSet): Node => ({ kind: 'set', set: fold(set) })

  function parseAlt(): Node {
    const parts = [parseCat()]
    while (peek() === '|') {
      i++
      parts.push(parseCat())
    }
    return parts.length === 1 ? parts[0] : { kind: 'alt', parts }
  }

  function parseCat(): Node {
    const parts: Node[] = []
    while (i < source.length && peek() !== '|' && peek() !== ')') parts.push(parseRepeat())
    if (parts.length === 0) return { kind: 'empty' }
    return parts.length === 1 ? parts[0] : { kind: 'cat', parts }
  }

  function parseRepeat(): Node {
    let node = parseAtom()
    for (;;) {
      const c = peek()
      if (c === '*') node = { kind: 'star', child: node }
      else if (c === '+') node = { kind: 'plus', child: node }
      else if (c === '?') node = { kind: 'opt', child: node }
      else if (c === '{') {
        const counted = tryCount()
        if (!counted) break
        node = { kind: 'repeat', child: node, ...counted }
        continue
      } else break
      i++
    }
    return node
  }

  /** Parses {m}, {m,} or {m,n} at i. Returns null (and leaves i alone) if it is not one. */
  function tryCount(): { min: number; max: number | null } | null {
    // Hand-parsed (no RegExp anywhere in the engine): '{' digits [ ',' [digits] ] '}'
    const start = i
    let j = i + 1
    const digits = () => {
      const from = j
      while (j < source.length && source[j] >= '0' && source[j] <= '9') j++
      return source.slice(from, j)
    }
    const a = digits()
    if (a === '') return null
    let b: string | undefined
    if (source[j] === ',') {
      j++
      b = digits()
    }
    if (source[j] !== '}') return null
    const min = Number(a)
    const max = b === undefined ? min : b === '' ? null : Number(b)
    if (max !== null && max < min) throw new RegexError(`{${min},${max}}: the maximum is smaller than the minimum`, start)
    if (min > MAX_REPEAT || (max ?? 0) > MAX_REPEAT)
      throw new RegexError(`Repetition counts above ${MAX_REPEAT} are not allowed`, start)
    i = j + 1
    return { min, max }
  }

  function parseAtom(): Node {
    const pos = i
    const c = source[i++]
    switch (c) {
      case '(': {
        if (source.startsWith('?:', i)) i += 2
        else if (source[i] === '?') throw new RegexError('Look-around and group flags are not regular operators', i)
        const inner = parseAlt()
        if (peek() !== ')') throw new RegexError('Missing closing )', pos)
        i++
        return inner
      }
      case ')':
        throw new RegexError('Unmatched )', pos)
      case '*':
      case '+':
      case '?':
        throw new RegexError(`Nothing for ${c} to repeat`, pos)
      case '.':
        return { kind: 'set', set: DOT }
      case '^':
        return { kind: 'set', set: char(BOL) }
      case '$':
        return { kind: 'set', set: char(EOL) }
      case '[':
        return setNode(parseClass(pos))
      case '\\':
        return setNode(parseEscape(pos))
      default:
        return setNode(char(c.charCodeAt(0)))
    }
  }

  function parseEscape(pos: number): CharSet {
    if (i >= source.length) throw new RegexError('Pattern ends with a lone \\', pos)
    const e = source[i++]
    switch (e) {
      case 'd':
        return DIGIT
      case 'D':
        return negate(DIGIT)
      case 'w':
        return WORD
      case 'W':
        return negate(WORD)
      case 's':
        return SPACE
      case 'S':
        return negate(SPACE)
      case 'n':
        return char(0x0a)
      case 't':
        return char(0x09)
      case 'r':
        return char(0x0d)
    }
    if (UNSUPPORTED[e]) throw new RegexError(UNSUPPORTED[e], pos)
    if (e >= '0' && e <= '9') throw new RegexError('Backreferences like \\1 are not regular, so no automaton can match them', pos)
    if ((e >= 'a' && e <= 'z') || (e >= 'A' && e <= 'Z')) throw new RegexError(`Unknown escape \\${e}`, pos)
    return char(e.charCodeAt(0))
  }

  function classChar(): { set: CharSet; single: number | null } {
    const pos = i
    const c = source[i++]
    if (c === '\\') {
      const set = parseEscape(pos)
      return { set, single: set.length === 1 && set[0][0] === set[0][1] ? set[0][0] : null }
    }
    return { set: char(c.charCodeAt(0)), single: c.charCodeAt(0) }
  }

  function parseClass(open: number): CharSet {
    let negated = false
    if (peek() === '^') {
      negated = true
      i++
    }
    const parts: Range[] = []
    let first = true
    while (i < source.length && (peek() !== ']' || first)) {
      first = false
      const startPos = i
      const lo = classChar()
      if (peek() === '-' && source[i + 1] !== undefined && source[i + 1] !== ']') {
        i++
        const hi = classChar()
        if (lo.single === null || hi.single === null) throw new RegexError('A range needs a single character at each end', startPos)
        if (hi.single < lo.single) throw new RegexError('Range is backwards (start is after end)', startPos)
        parts.push([lo.single, hi.single])
      } else {
        parts.push(...lo.set)
      }
    }
    if (peek() !== ']') throw new RegexError('Missing closing ]', open)
    i++
    // Fold case before negating, so [^a] with ignore-case excludes both a and A.
    const set = fold(normalize(parts))
    return negated ? negate(set) : set
  }

  const tree = parseAlt()
  if (i < source.length) throw new RegexError('Unmatched )', i)
  return tree
}
