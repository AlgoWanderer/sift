import { useDeferredValue, useMemo, useState } from 'react'
import { redact, spans, type Matcher, type RegexError } from '../engine'
import { Highlight } from '../components/Highlight'
import { PatternInput } from '../components/PatternInput'
import { Timeline } from '../components/Timeline'
import { PRESETS, type Preset } from '../data/samples'
import { runSearch } from '../lib/scan'
import { download, fmt, ms } from '../lib/util'

export interface SearchState {
  pattern: string
  ignoreCase: boolean
  invert: boolean
}

interface Props {
  lines: string[]
  minutes: { minute: Int32Array; labels: string[] }
  sourceId: string
  sourceName: string
  search: SearchState
  setSearch: (s: SearchState) => void
  matcher: Matcher | null
  error: RegexError | null
}

const PAGE = 300

export function SearchTab({ lines, minutes, sourceId, sourceName, search, setSearch, matcher, error }: Props) {
  const [shown, setShown] = useState(PAGE)
  const [presetName, setPresetName] = useState<string | null>(null)
  const deferredMatcher = useDeferredValue(matcher)
  const invert = search.invert

  const result = useMemo(
    () => (deferredMatcher ? runSearch(deferredMatcher, lines, minutes, invert) : null),
    [deferredMatcher, lines, minutes, invert],
  )

  const pick = (p: Preset) => {
    setPresetName(p.name)
    setShown(PAGE)
    setSearch({ pattern: p.pattern, ignoreCase: !!p.ignoreCase, invert: false })
  }
  const preset = PRESETS.find((p) => p.name === presetName && p.pattern === search.pattern)
  const relevant = PRESETS.filter((p) => p.sample === 'any' || p.sample === sourceId || sourceId === 'custom')

  const stale = matcher !== deferredMatcher

  return (
    <section>
      <PatternInput
        value={search.pattern}
        onChange={(pattern) => {
          setShown(PAGE)
          setSearch({ ...search, pattern })
        }}
        error={error}
        placeholder={'type a pattern, e.g.  " 5[0-9][0-9] '}
      >
        <label className="toggle" title="Ignore upper/lower case (grep -i)">
          <input type="checkbox" checked={search.ignoreCase} onChange={(e) => setSearch({ ...search, ignoreCase: e.target.checked })} />
          Ignore case
        </label>
        <label className="toggle" title="Show lines that do NOT match (grep -v)">
          <input type="checkbox" checked={search.invert} onChange={(e) => setSearch({ ...search, invert: e.target.checked })} />
          Invert
        </label>
      </PatternInput>

      <div className="presets" aria-label="Example investigations">
        {relevant.map((p) => (
          <button key={p.name} type="button" className="chip" aria-pressed={preset?.name === p.name} onClick={() => pick(p)}>
            {p.name}
          </button>
        ))}
      </div>
      {preset && <p className="why">{preset.why}</p>}

      {result && (
        <div className="stats" style={{ opacity: stale ? 0.6 : 1 }}>
          <div className="stat">
            <div className="v">{fmt(result.hits.length)}</div>
            <div className="k">{invert ? 'lines not matching' : 'matching lines'}</div>
          </div>
          <div className="stat">
            <div className="v">{fmt(lines.length)}</div>
            <div className="k">lines scanned</div>
          </div>
          <div className="stat">
            <div className="v">{ms(result.scanMs)}</div>
            <div className="k">scan time</div>
          </div>
          <div className="stat" title="DFA states created on demand during this search (lazy subset construction)">
            <div className="v">{fmt(result.st.dfaStates)}</div>
            <div className="k">DFA states built</div>
          </div>
          <div className="stat" title="Characters the pattern cannot tell apart share one column of the DFA table">
            <div className="v">{result.st.classes}</div>
            <div className="k">character classes</div>
          </div>
        </div>
      )}

      {result && (
        <div className="grid-main">
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <h3>{invert ? 'Non-matching' : 'Matching'} lines per minute</h3>
              <Timeline labels={minutes.labels} counts={result.perMinute} />
            </div>

            <div className="sheet" style={{ opacity: stale ? 0.6 : 1 }}>
              <div className="sheet-head">
                <b className="grow">{sourceName}</b>
                <button
                  type="button"
                  className="btn"
                  disabled={result.hits.length === 0}
                  onClick={() => download('matches.log', result.hits.map((i) => lines[i]).join('\n'))}
                >
                  Download lines
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!deferredMatcher || invert || result.occurrences === 0}
                  title="Replace every match in the whole log with █ and download it"
                  onClick={() => download('redacted.log', lines.map((l) => redact(deferredMatcher!, l)).join('\n'))}
                >
                  Download redacted log
                </button>
              </div>
              {result.hits.length === 0 ? (
                <div className="empty">No lines {invert ? 'without' : 'with'} a match.</div>
              ) : (
                <div className="log">
                  {result.hits.slice(0, shown).map((i) => (
                    <div className="log-row" key={i}>
                      <span className="ln">{i + 1}</span>
                      <span className="tx">{invert ? lines[i] : <Highlight text={lines[i]} spans={spans(deferredMatcher!, lines[i])} />}</span>
                    </div>
                  ))}
                </div>
              )}
              {result.hits.length > shown && (
                <div className="more">
                  <button type="button" className="btn" onClick={() => setShown((s) => s + PAGE * 3)}>
                    Show more ({fmt(result.hits.length - shown)} left)
                  </button>
                </div>
              )}
            </div>
          </div>

          <aside className="side">
            <div className="card">
              <h3>Top matches</h3>
              {invert ? (
                <p className="muted small">Not available when inverting.</p>
              ) : result.top.length === 0 ? (
                <p className="muted small">Nothing matched.</p>
              ) : (
                <>
                  <p className="muted small" style={{ marginTop: 0 }}>
                    {fmt(result.occurrences)} matches, {fmt(result.distinct)} distinct
                  </p>
                  <ol className="toplist">
                    {result.top.map(([text, n]) => (
                      <li key={text}>
                        <span className="t" title={text}>
                          {text}
                        </span>
                        <span className="n">{fmt(n)}</span>
                        <span className="bar" style={{ width: `${(n / result.top[0][1]) * 100}%` }} />
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
            <div className="card small">
              <h3>Syntax</h3>
              <table className="t">
                <tbody>
                  {[
                    ['a|b', 'a or b'],
                    ['ab', 'a then b'],
                    ['a* a+ a?', '0+, 1+, 0 or 1'],
                    ['a{2,4}', '2 to 4 times'],
                    ['.', 'any character'],
                    ['[0-9] [^ ]', 'class, negated'],
                    ['\\d \\w \\s', 'digit, word, space'],
                    ['^ $', 'line start, end'],
                  ].map(([s, d]) => (
                    <tr key={s}>
                      <td className="mono">{s}</td>
                      <td>{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
