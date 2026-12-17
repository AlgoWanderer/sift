import { useMemo, useState } from 'react'
import { compileOne, describe, explore, minimize, normalize, RegexError } from '../engine'
import { Graph } from '../viz/Graph'
import { dfaToDot, letter, nfaToDot } from '../viz/dot'
import { fmt } from '../lib/util'

interface Props {
  pattern: string
  ignoreCase: boolean
  goToSearch: () => void
}

const NFA_DRAW_LIMIT = 70
const DFA_DRAW_LIMIT = 60

/** Shows the machine behind the current search pattern, stage by stage. */
export function AutomatonTab({ pattern, ignoreCase, goToSearch }: Props) {
  const [searchMode, setSearchMode] = useState(false)
  const [showDead, setShowDead] = useState(false)

  const built = useMemo(() => {
    try {
      const m = compileOne(pattern, ignoreCase)
      const nfa = searchMode ? m.searchNFA : m.anchoredNFA
      const lazy = searchMode ? m.search : m.anchored
      const ex = explore(lazy, DFA_DRAW_LIMIT * 4)
      const min = ex.dfa ? minimize(ex.dfa) : null
      return { m, nfa, ex, min, error: null }
    } catch (e) {
      if (e instanceof RegexError) return { error: e }
      throw e
    }
  }, [pattern, ignoreCase, searchMode])

  if (built.error || !('m' in built) || !built.m) {
    return (
      <section className="card">
        <p>
          The current pattern has an error: <b>{built.error?.message}</b>.{' '}
          <button type="button" className="chip" onClick={goToSearch}>
            Fix it in Search
          </button>
        </p>
      </section>
    )
  }
  const { m, nfa, ex, min } = built
  const classes = m.classes
  const liveMin = min ? min.dfa.dead.filter((d) => !d).length : null

  return (
    <section>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span className="muted small">Pattern from the Search tab</span>
          <div className="mono" style={{ fontSize: 18 }}>
            /{pattern || '(empty)'}/{ignoreCase ? 'i' : ''}
          </div>
        </div>
        <div className="row">
          <button type="button" className="chip" aria-pressed={!searchMode} onClick={() => setSearchMode(false)}>
            Pattern only
          </button>
          <button type="button" className="chip" aria-pressed={searchMode} onClick={() => setSearchMode(true)}>
            Search automaton Σ*(…)
          </button>
          <label className="toggle">
            <input type="checkbox" checked={showDead} onChange={(e) => setShowDead(e.target.checked)} />
            Show dead state
          </label>
        </div>
      </div>
      <p className="small muted" style={{ maxWidth: '82ch' }}>
        {searchMode
          ? 'The search automaton starts with a Σ loop, so a match may begin anywhere in the line. This is the machine that scans every log line.'
          : 'The pattern on its own, anchored at the current position. Sift uses it to find where each highlighted match starts and ends.'}
      </p>

      <div className="pipeline">
        <div className="step">
          <b>Parse</b>
          <span>recursive descent → syntax tree</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>{fmt(nfa.size)} NFA states</b>
          <span>Thompson's construction</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>{classes.count} character classes</b>
          <span>alphabet compression</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>{ex.truncated ? `> ${fmt(ex.reached)}` : fmt(ex.reached)} DFA states</b>
          <span>subset construction{ex.truncated ? ' (stopped early)' : ''}</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>{liveMin === null ? '—' : `${liveMin} live states`}</b>
          <span>{min ? `Moore minimisation, ${min.rounds.length} rounds` : 'too large to minimise here'}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <h3 className="section-title">Thompson ε-NFA</h3>
          {nfa.size <= NFA_DRAW_LIMIT ? (
            <Graph dot={nfaToDot(nfa)} name="nfa" />
          ) : (
            <div className="card muted small">
              {fmt(nfa.size)} states is too many to draw clearly (limit {NFA_DRAW_LIMIT}). Counted repetition like{' '}
              <code>{'{1,3}'}</code> copies the sub-automaton, which is why the NFA grows. Try a shorter pattern.
            </div>
          )}
        </div>
        <div>
          <h3 className="section-title">Minimal DFA (what actually runs)</h3>
          {min && liveMin !== null && min.dfa.size <= DFA_DRAW_LIMIT ? (
            <Graph dot={dfaToDot(min.dfa, classes.ranges, { hideDead: !showDead })} name="min-dfa" />
          ) : (
            <div className="card muted small">
              The full DFA has more than {fmt(ex.reached)} states, so it is not drawn. This is exactly why Sift builds the DFA{' '}
              <b>lazily</b>: while scanning a log it only creates the states that the text actually reaches.
            </div>
          )}
        </div>
      </div>

      <div className="two" style={{ marginTop: 18 }}>
        <div className="card">
          <h3>Character classes (DFA columns)</h3>
          <p className="small muted" style={{ marginTop: 0 }}>
            The DFA table needs one column per class, not one per character. Characters in the same class are never told apart by
            this pattern.
          </p>
          <table className="t">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Characters</th>
              </tr>
            </thead>
            <tbody>
              {classes.ranges.map((r, k) => (
                <tr key={k}>
                  <td className="num">{k}</td>
                  <td className="mono">{describe(normalize(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {min && min.dfa.size <= DFA_DRAW_LIMIT && (
          <div className="card">
            <h3>Minimal DFA transition table</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="t">
                <thead>
                  <tr>
                    <th>State</th>
                    {classes.ranges.map((_, k) => (
                      <th key={k} className="num">
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {min.dfa.trans.map((row, s) =>
                    !showDead && min.dfa.dead[s] ? null : (
                      <tr key={s}>
                        <td className="mono">
                          {s === 0 ? '→' : ''}
                          {min.dfa.accept[s] ? '*' : ''}
                          {letter(s)}
                        </td>
                        {row.map((t, k) => (
                          <td key={k} className="num" style={{ color: min.dfa.dead[t] ? 'var(--faint)' : undefined }}>
                            {min.dfa.dead[t] ? '∅' : letter(t)}
                          </td>
                        ))}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
            <p className="small muted" style={{ marginBottom: 0 }}>
              → start state, * accepting, ∅ dead state (no match possible any more).
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
