/**
 * The engine never uses JavaScript's RegExp to match. These tests use RegExp only as an
 * independent oracle: for random patterns and random lines, both must agree.
 */
import { describe, expect, it } from 'vitest'
import { compile, compileOne, explore, minimize, parse, redact, RegexError, spans, tagsOf, test as matches } from './index'

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ATOMS = ['a', 'b', 'c', '1', '.', '[ab]', '[^a]', '[0-9]', '\\d', '\\w', '\\s', ' ', '\\.', '[a-c1]']

function randomPattern(rand: () => number, depth: number, anchors: boolean): string {
  const r = rand()
  if (depth === 0 || r < 0.3) return ATOMS[Math.floor(rand() * ATOMS.length)]
  const sub = () => randomPattern(rand, depth - 1, anchors)
  if (r < 0.5) return sub() + sub()
  if (r < 0.62) return `(${sub()}|${sub()})`
  if (r < 0.7) return `(${sub()})*`
  if (r < 0.77) return `(${sub()})+`
  if (r < 0.83) return `(${sub()})?`
  if (r < 0.9) {
    const m = Math.floor(rand() * 3)
    const n = m + Math.floor(rand() * 3)
    return rand() < 0.3 ? `(${sub()}){${m},}` : `(${sub()}){${m},${n}}`
  }
  if (anchors && r < 0.95) return rand() < 0.5 ? `^${sub()}` : `${sub()}$`
  return sub() + sub()
}

const LINE_CHARS = 'abc1 .x9_'
function randomLine(rand: () => number): string {
  const len = Math.floor(rand() * 9)
  let s = ''
  for (let i = 0; i < len; i++) s += LINE_CHARS[Math.floor(rand() * LINE_CHARS.length)]
  return s
}

/** Brute-force leftmost-longest non-empty matches, using RegExp for full-string checks. */
function referenceSpans(pattern: string, line: string) {
  const full = new RegExp(`^(?:${pattern})$`)
  const out: { start: number; end: number }[] = []
  let p = 0
  while (p <= line.length) {
    let best = -1
    for (let e = line.length; e > p; e--)
      if (full.test(line.slice(p, e))) {
        best = e
        break
      }
    if (best > p) {
      out.push({ start: p, end: best })
      p = best
    } else p++
  }
  return out
}

describe('agrees with RegExp (oracle)', () => {
  it('line matching: 600 random patterns × 40 random lines', () => {
    const rand = rng(1)
    let checked = 0
    for (let n = 0; n < 600; n++) {
      const pattern = randomPattern(rand, 4, true)
      const m = compileOne(pattern)
      const js = new RegExp(pattern)
      for (let k = 0; k < 40; k++) {
        const line = randomLine(rand)
        if (matches(m, line) !== js.test(line)) throw new Error(`mismatch: /${pattern}/ on "${line}"`)
        checked++
      }
    }
    expect(checked).toBe(24_000)
  })

  it('case-insensitive matching', () => {
    const rand = rng(2)
    for (let n = 0; n < 200; n++) {
      const pattern = randomPattern(rand, 3, true)
      const m = compileOne(pattern, true)
      const js = new RegExp(pattern, 'i')
      for (let k = 0; k < 20; k++) {
        const line = randomLine(rand).replace(/a/g, 'A')
        if (matches(m, line) !== js.test(line)) throw new Error(`mismatch: /${pattern}/i on "${line}"`)
      }
    }
  })

  it('highlight spans are leftmost-longest: 300 patterns × 20 lines', () => {
    const rand = rng(3)
    for (let n = 0; n < 300; n++) {
      const pattern = randomPattern(rand, 3, false)
      const m = compileOne(pattern)
      for (let k = 0; k < 20; k++) {
        const line = randomLine(rand)
        expect(spans(m, line), `/${pattern}/ on "${line}"`).toEqual(referenceSpans(pattern, line))
      }
    }
  })
})

describe('log patterns', () => {
  const access = '198.51.100.23 - - [17/Dec/2026:14:10:02 +0530] "POST /login HTTP/1.1" 401 182 "-" "python-requests/2.31" 41ms'
  it('IPv4 address', () => {
    const m = compileOne('([0-9]{1,3}\\.){3}[0-9]{1,3}')
    expect(spans(m, access).map((s) => access.slice(s.start, s.end))).toEqual(['198.51.100.23'])
  })
  it('failed login and anchors', () => {
    expect(matches(compileOne('"POST /login[^"]*" 401'), access)).toBe(true)
    expect(matches(compileOne('^198\\.'), access)).toBe(true)
    expect(matches(compileOne('^100\\.'), access)).toBe(false)
    expect(matches(compileOne('ms$'), access)).toBe(true)
  })
  it('redacts e-mail addresses', () => {
    const m = compileOne('[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]+', true)
    expect(redact(m, 'user=Riya.K@example.com ok')).toBe('user=██████████████████ ok')
  })
  it('one pass over many rules reports every rule that fires', () => {
    const m = compile([{ source: '401' }, { source: 'login' }, { source: 'sqlmap' }, { source: 'ms$' }])
    expect(tagsOf(m, access)).toEqual([0, 1, 3])
    expect(tagsOf(m, 'nothing here')).toEqual([])
  })
})

describe('parser errors', () => {
  const cases: [string, number][] = [
    ['(ab', 0],
    ['ab)', 2],
    ['*a', 0],
    ['a|+', 2],
    ['[abc', 0],
    ['[z-a]', 1],
    ['a{5,2}', 1],
    ['(a)\\1', 3],
    ['\\bword', 0],
    ['(?=x)', 1],
    ['a{101}', 1],
    ['abc\\', 3],
  ]
  for (const [src, pos] of cases)
    it(`rejects ${src}`, () => {
      try {
        parse(src)
        throw new Error('parsed')
      } catch (e) {
        expect(e).toBeInstanceOf(RegexError)
        expect((e as RegexError).pos).toBe(pos)
      }
    })
  it('treats { without a count as a literal', () => {
    expect(matches(compileOne('a{b'), 'xa{by')).toBe(true)
  })
})

describe('automata', () => {
  it('lazy DFA builds few states for an exponential pattern', () => {
    // (a|b)*a(a|b){12} needs 2^13 states as a full DFA; one line only touches a few.
    const m = compileOne('(a|b)*a(a|b){12}')
    expect(matches(m, 'b'.repeat(30) + 'a' + 'b'.repeat(12))).toBe(true)
    expect(m.search.built).toBeLessThan(200)
  })
  it('handles the ReDoS pattern in linear time', () => {
    const m = compileOne('(a+)+$')
    const t = performance.now()
    expect(matches(m, 'a'.repeat(50_000) + '!')).toBe(false) // backtracking engines take exponential time to say no
    expect(performance.now() - t).toBeLessThan(500)
  })
  it('minimises the classic (a|b)*abb DFA to 4 states', () => {
    const m = compileOne('(a|b)*abb')
    const { dfa } = explore(m.anchored)
    const min = minimize(dfa!)
    const live = min.dfa.dead.filter((d) => !d).length
    expect(live).toBe(4)
  })
})
