/**
 * Character sets as sorted, non-overlapping, inclusive ranges of UTF-16 code units.
 *
 * Two private-use code points act as sentinel symbols for line anchors:
 * every line is fed to the automaton as  BOL c₁ c₂ … cₙ EOL,  so `^` and `$`
 * are just ordinary symbols and anchors need no special machinery.
 */
export type Range = readonly [number, number]
export type CharSet = readonly Range[]

export const MAX = 0xffff
export const BOL = 0xe000
export const EOL = 0xe001
const NEWLINE = 0x0a

export function normalize(ranges: Iterable<Range>): CharSet {
  const sorted = [...ranges].filter(([lo, hi]) => lo <= hi).sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  for (const [lo, hi] of sorted) {
    const last = out[out.length - 1]
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi)
    else out.push([lo, hi])
  }
  return out
}

export const char = (c: number): CharSet => [[c, c]]
export const union = (...sets: CharSet[]): CharSet => normalize(sets.flat())

/** Complement within [0, MAX]. */
function complementAll(set: CharSet): CharSet {
  const out: Range[] = []
  let next = 0
  for (const [lo, hi] of set) {
    if (lo > next) out.push([next, lo - 1])
    next = hi + 1
  }
  if (next <= MAX) out.push([next, MAX])
  return out
}

export function subtract(a: CharSet, b: CharSet): CharSet {
  return intersect(a, complementAll(b))
}

export function intersect(a: CharSet, b: CharSet): CharSet {
  const out: Range[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0])
    const hi = Math.min(a[i][1], b[j][1])
    if (lo <= hi) out.push([lo, hi])
    if (a[i][1] < b[j][1]) i++
    else j++
  }
  return out
}

const SENTINELS: CharSet = [[BOL, EOL]]

/** Every symbol, sentinels included. Used for the Σ* search loop. */
export const ALL: CharSet = [[0, MAX]]
/** Every real text character (no sentinels). */
export const TEXT: CharSet = complementAll(SENTINELS)
/** What `.` matches: any text character except newline. */
export const DOT: CharSet = subtract(TEXT, char(NEWLINE))

/** `[^...]`: complement among text characters, so it never matches a line boundary. */
export const negate = (set: CharSet): CharSet => subtract(TEXT, set)

export const DIGIT: CharSet = [[0x30, 0x39]]
export const WORD: CharSet = normalize([
  [0x30, 0x39],
  [0x41, 0x5a],
  [0x5f, 0x5f],
  [0x61, 0x7a],
])
export const SPACE: CharSet = normalize([
  [0x09, 0x0d],
  [0x20, 0x20],
])

/** Adds the other ASCII case of every letter in the set. */
export function caseFold(set: CharSet): CharSet {
  const extra: Range[] = []
  for (const [lo, hi] of set) {
    const up = intersect([[lo, hi]], [[0x41, 0x5a]])
    for (const [a, b] of up) extra.push([a + 32, b + 32])
    const low = intersect([[lo, hi]], [[0x61, 0x7a]])
    for (const [a, b] of low) extra.push([a - 32, b - 32])
  }
  return extra.length ? normalize([...set, ...extra]) : set
}

export function has(set: CharSet, c: number): boolean {
  let lo = 0
  let hi = set.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (c < set[mid][0]) hi = mid - 1
    else if (c > set[mid][1]) lo = mid + 1
    else return true
  }
  return false
}

export const size = (set: CharSet): number => set.reduce((n, [lo, hi]) => n + hi - lo + 1, 0)
export const equals = (a: CharSet, b: CharSet): boolean =>
  a.length === b.length && a.every((r, i) => r[0] === b[i][0] && r[1] === b[i][1])

// ── printing ───────────────────────────────────────────────────────────

const NAMED: Record<number, string> = {
  0x09: '\\t',
  0x0a: '\\n',
  0x0d: '\\r',
  0x20: '␠',
  [BOL]: '^',
  [EOL]: '$',
}

export function showChar(c: number, inClass = false): string {
  if (NAMED[c]) return NAMED[c]
  if (c < 0x20 || (c >= 0x7f && c < 0xa0)) return `\\x${c.toString(16).padStart(2, '0')}`
  if (c > 0x7e) return c === MAX ? '\\uFFFF' : `\\u${c.toString(16).toUpperCase().padStart(4, '0')}`
  const s = String.fromCharCode(c)
  const special = inClass ? '\\]^-' : '\\.[]()*+?{}|^$'
  return special.includes(s) ? `\\${s}` : s
}

function showRanges(set: CharSet): string {
  return set
    .map(([lo, hi]) => {
      if (lo === hi) return showChar(lo, true)
      if (hi === lo + 1) return showChar(lo, true) + showChar(hi, true)
      return `${showChar(lo, true)}-${showChar(hi, true)}`
    })
    .join('')
}

/** A short human label for a set, as used on automaton edges. */
export function describe(set: CharSet): string {
  if (set.length === 0) return '∅'
  if (equals(set, ALL)) return 'Σ'
  if (equals(set, TEXT)) return 'any'
  if (equals(set, DOT)) return '.'
  if (set.length === 1 && set[0][0] === set[0][1]) return showChar(set[0][0])
  const realOnly = intersect(set, TEXT)
  const hasBol = has(set, BOL)
  const hasEol = has(set, EOL)
  const anchors = (hasBol ? '^' : '') + (hasEol ? '$' : '')
  // Big sets read better as "everything except ...".
  if (size(realOnly) > MAX / 2) {
    const missing = subtract(TEXT, realOnly)
    const body = missing.length ? `[^${showRanges(missing)}]` : 'any'
    return anchors ? `${body} ${anchors}` : body
  }
  const body = realOnly.length ? `[${showRanges(realOnly)}]` : ''
  return [body, anchors].filter(Boolean).join(' ')
}
