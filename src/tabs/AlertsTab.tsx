import { useDeferredValue, useMemo, useState } from 'react'
import { compile, compileOne, RegexError, type Matcher } from '../engine'
import { DEFAULT_RULES, RULE_COLORS, type Rule } from '../data/samples'
import { runAlerts } from '../lib/scan'
import { download, fmt, ms } from '../lib/util'

interface Props {
  lines: string[]
  rules: Rule[]
  setRules: (r: Rule[]) => void
}

const PAGE = 300

export function AlertsTab({ lines, rules, setRules }: Props) {
  const [filter, setFilter] = useState<number | null>(null)
  const [shown, setShown] = useState(PAGE)
  const deferredRules = useDeferredValue(rules)

  // Check each rule on its own first, so one typo does not switch off every alert.
  const compiled = useMemo(() => {
    const errors = new Map<number, RegexError>()
    const active: number[] = []
    deferredRules.forEach((r, i) => {
      if (!r.enabled || r.pattern === '') return
      try {
        compileOne(r.pattern, r.ignoreCase)
        active.push(i)
      } catch (e) {
        if (e instanceof RegexError) errors.set(i, e)
        else throw e
      }
    })
    const matcher: Matcher | null = active.length
      ? compile(active.map((i) => ({ source: deferredRules[i].pattern, ignoreCase: deferredRules[i].ignoreCase })))
      : null
    return { errors, active, matcher }
  }, [deferredRules])

  const scan = useMemo(
    () => (compiled.matcher ? runAlerts(compiled.matcher, compiled.active, deferredRules, lines) : null),
    [compiled, lines, deferredRules],
  )

  const update = (i: number, patch: Partial<Rule>) => setRules(rules.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  const remove = (i: number) => {
    setFilter(null)
    setRules(rules.filter((_, k) => k !== i))
  }
  const add = () => {
    const used = new Set(rules.map((r) => r.color))
    const color = RULE_COLORS.find((c) => !used.has(c)) ?? RULE_COLORS[rules.length % RULE_COLORS.length]
    setRules([...rules, { name: `Rule ${rules.length + 1}`, pattern: '', ignoreCase: false, color, enabled: true }])
  }

  const visible = scan ? (filter === null ? scan.flagged : scan.flagged.filter((f) => f.rules.includes(filter))) : []
  const maxCount = scan ? Math.max(1, ...scan.counts) : 1

  return (
    <section>
      <p className="muted" style={{ marginTop: 0, maxWidth: '80ch' }}>
        An intrusion-detection system has hundreds of signatures and cannot afford to read the log once per signature.
        Sift joins every rule into <b>one</b> automaton: <span className="mono">Σ*(R₁|R₂|…|Rₙ)</span>. Each accepting state
        remembers which rules it belongs to, so a single left-to-right pass reports every rule that fires on a line.
      </p>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
          <h3 style={{ margin: 0 }}>Rules</h3>
          <div className="row">
            <button type="button" className="chip" onClick={() => setRules(DEFAULT_RULES)}>
              Reset
            </button>
            <button type="button" className="btn" onClick={add} disabled={rules.length >= RULE_COLORS.length}>
              + Add rule
            </button>
          </div>
        </div>
        {rules.map((r, i) => {
          const err = compiled.errors.get(i)
          return (
            <div className={r.enabled ? 'rule' : 'rule off'} key={i}>
              <span className="swatch" style={{ background: r.color, width: 14, height: 14 }} aria-hidden />
              <input className="input" value={r.name} onChange={(e) => update(i, { name: e.target.value })} aria-label="Rule name" />
              <input
                className="input mono-in"
                value={r.pattern}
                onChange={(e) => update(i, { pattern: e.target.value })}
                spellCheck={false}
                aria-label={`Pattern for ${r.name}`}
                style={err ? { borderColor: 'var(--red)' } : undefined}
              />
              <label className="toggle" title="Ignore case">
                <input type="checkbox" checked={r.ignoreCase} onChange={(e) => update(i, { ignoreCase: e.target.checked })} />
                Aa
              </label>
              <label className="toggle" title="Rule on or off">
                <input type="checkbox" checked={r.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} />
                On
              </label>
              <button type="button" className="iconbtn" onClick={() => remove(i)} aria-label={`Delete ${r.name}`}>
                ×
              </button>
              {err && (
                <div className="err">
                  At character {err.pos + 1}: {err.message}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {scan && (
        <div className="two" style={{ marginTop: 16 }}>
          <div className="card">
            <h3>Alerts per rule</h3>
            <table className="t">
              <tbody>
                {deferredRules.map((r, i) =>
                  compiled.active.includes(i) ? (
                    <tr
                      key={i}
                      onClick={() => setFilter(filter === i ? null : i)}
                      style={{ cursor: 'pointer', background: filter === i ? '#f0f7ef' : undefined }}
                      title="Click to show only this rule"
                    >
                      <td style={{ width: '38%' }}>
                        <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          <span className="swatch" style={{ background: r.color }} />
                          {r.name}
                        </span>
                      </td>
                      <td>
                        <div style={{ height: 10, width: `${(scan.counts[i] / maxCount) * 100}%`, minWidth: scan.counts[i] ? 3 : 0, background: r.color, borderRadius: '0 4px 4px 0' }} />
                      </td>
                      <td className="num">{fmt(scan.counts[i])}</td>
                    </tr>
                  ) : null,
                )}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3>One combined pass vs one pass per rule</h3>
            <div className="two" style={{ gap: 12 }}>
              <div className="callout green">
                <div className="small muted">1 automaton, 1 pass</div>
                <div className="kpi">{ms(scan.oneMs)}</div>
                <div className="small">{fmt(scan.states)} DFA states built</div>
              </div>
              <div className="callout">
                <div className="small muted">{scan.passes} automata, {scan.passes} passes</div>
                <div className="kpi">{ms(scan.manyMs)}</div>
                <div className="small">{fmt(scan.separateStates)} DFA states built</div>
              </div>
            </div>
            <p className="small muted" style={{ marginBottom: 0 }}>
              The combined automaton reads each character once no matter how many rules there are. Times include building the
              DFA states on first use, so the first run after an edit is slower.
            </p>
          </div>
        </div>
      )}

      {scan && (
        <div className="sheet" style={{ marginTop: 16 }}>
          <div className="sheet-head">
            <b className="grow">
              {fmt(visible.length)} flagged lines
              {filter !== null && ` · ${deferredRules[filter]?.name}`}
            </b>
            {filter !== null && (
              <button type="button" className="chip" onClick={() => setFilter(null)}>
                Show all rules
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={visible.length === 0}
              onClick={() =>
                download('alerts.log', visible.map((f) => `[${f.rules.map((r) => deferredRules[r].name).join(', ')}] ${lines[f.line]}`).join('\n'))
              }
            >
              Download alerts
            </button>
          </div>
          {visible.length === 0 ? (
            <div className="empty">No rule fired.</div>
          ) : (
            <div className="log">
              {visible.slice(0, shown).map((f) => (
                <div className="log-row" key={f.line}>
                  <span className="ln">{f.line + 1}</span>
                  <span className="tx">
                    <span className="tags">
                      {f.rules.map((r) => (
                        <span className="tag" key={r}>
                          <span className="swatch" style={{ background: deferredRules[r].color }} />
                          {deferredRules[r].name}
                        </span>
                      ))}
                    </span>
                    {lines[f.line]}
                  </span>
                </div>
              ))}
            </div>
          )}
          {visible.length > shown && (
            <div className="more">
              <button type="button" className="btn" onClick={() => setShown((s) => s + PAGE * 3)}>
                Show more ({fmt(visible.length - shown)} left)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
