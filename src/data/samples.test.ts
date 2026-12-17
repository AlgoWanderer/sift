import { describe, expect, it } from 'vitest'
import { compile, compileOne, tagsOf, test } from '../engine'
import { DEFAULT_RULES, PRESETS, SAMPLES } from './samples'

const lines = (id: string) => SAMPLES.find((s) => s.id === id)!.text.split('\n')

describe('sample logs tell the incident story', () => {
  for (const p of PRESETS)
    it(`preset "${p.name}" finds something`, () => {
      const m = compileOne(p.pattern, p.ignoreCase)
      const source = p.sample === 'any' ? [...lines('access'), ...lines('app')] : lines(p.sample)
      const hits = source.filter((l) => test(m, l)).length
      expect(hits).toBeGreaterThan(0)
      // RegExp as an oracle on real log lines too.
      const js = new RegExp(p.pattern, p.ignoreCase ? 'i' : '')
      expect(hits).toBe(source.filter((l) => js.test(l)).length)
    })

  it('the brute force is 300 failed logins from one IP, then a success', () => {
    const m = compileOne('^198\\.51\\.100\\.23 .*"POST /login HTTP/1\\.1" (401|302)')
    const hits = lines('access').filter((l) => test(m, l))
    expect(hits.filter((l) => l.includes('" 401 ')).length).toBe(300)
    expect(hits.filter((l) => l.includes('" 302 ')).length).toBe(1)
  })

  it('one combined pass gives the same answer as one pass per rule', () => {
    const access = lines('access')
    const combined = compile(DEFAULT_RULES.map((r) => ({ source: r.pattern, ignoreCase: r.ignoreCase })))
    const single = DEFAULT_RULES.map((r) => compileOne(r.pattern, r.ignoreCase))
    for (const line of access) {
      const expected = single.flatMap((m, i) => (test(m, line) ? [i] : []))
      expect(tagsOf(combined, line)).toEqual(expected)
    }
  })
})
