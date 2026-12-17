import { useMemo, useRef, useState } from 'react'
import { compileOne, RegexError, type Matcher } from './engine'
import { DEFAULT_RULES, SAMPLES, type Rule } from './data/samples'
import { minuteOfLines, splitLines, fmt } from './lib/util'
import { AboutTab } from './tabs/AboutTab'
import { AlertsTab } from './tabs/AlertsTab'
import { AutomatonTab } from './tabs/AutomatonTab'
import { RedosTab } from './tabs/RedosTab'
import { SearchTab, type SearchState } from './tabs/SearchTab'

const TABS = [
  { id: 'search', label: 'Search' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'automaton', label: 'Automaton' },
  { id: 'redos', label: 'ReDoS race' },
  { id: 'about', label: 'How it works' },
] as const
type TabId = (typeof TABS)[number]['id']

interface Source {
  id: string
  name: string
  text: string
}

const MAX_FILE = 50 * 1024 * 1024

export default function App() {
  const [tab, setTabState] = useState<TabId>(() => {
    const h = window.location.hash.slice(1)
    return TABS.some((t) => t.id === h) ? (h as TabId) : 'search'
  })
  const setTab = (t: TabId) => {
    setTabState(t)
    history.replaceState(null, '', `#${t}`)
  }
  const [source, setSource] = useState<Source>(SAMPLES[0])
  const [pasting, setPasting] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [search, setSearch] = useState<SearchState>({ pattern: '"POST /login[^"]*" 401', ignoreCase: false, invert: false })
  const [rules, setRules] = useState<Rule[]>(DEFAULT_RULES)
  const fileInput = useRef<HTMLInputElement>(null)

  const lines = useMemo(() => splitLines(source.text), [source])
  const minutes = useMemo(() => minuteOfLines(lines), [lines])

  // Keep the last valid automaton while the user is halfway through typing a pattern.
  const [lastGood, setLastGood] = useState<Matcher | null>(null)
  const compiled = useMemo(() => {
    try {
      const m = compileOne(search.pattern, search.ignoreCase)
      return { matcher: m, error: null }
    } catch (e) {
      if (e instanceof RegexError) return { matcher: null, error: e }
      throw e
    }
  }, [search.pattern, search.ignoreCase])
  if (compiled.matcher && compiled.matcher !== lastGood) setLastGood(compiled.matcher)

  const chooseSource = (id: string) => {
    setFileError(null)
    if (id === 'upload') {
      fileInput.current?.click()
      return
    }
    if (id === 'paste') {
      setPasting(true)
      return
    }
    const s = SAMPLES.find((x) => x.id === id)
    if (s) {
      setPasting(false)
      setSource(s)
    }
  }

  const onFile = async (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_FILE) {
      setFileError(`${f.name} is ${(f.size / 1048576).toFixed(0)} MB; the limit is 50 MB.`)
      return
    }
    setSource({ id: 'custom', name: f.name, text: await f.text() })
    setPasting(false)
  }

  return (
    <div className="shell">
      <header className="masthead">
        <h1 className="wordmark">
          sift<span className="slash">/</span>
        </h1>
        <p className="tagline">Search, alert on and redact server logs with finite automata. Everything runs in your browser.</p>
        <div className="source">
          <label htmlFor="src">Log</label>
          <select id="src" className="select" value={pasting ? 'paste' : source.id} onChange={(e) => chooseSource(e.target.value)}>
            {SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            {source.id === 'custom' && <option value="custom">{source.name}</option>}
            <option value="upload">Open a file…</option>
            <option value="paste">Paste text…</option>
          </select>
          <span className="small muted">{fmt(lines.length)} lines</span>
          <input
            ref={fileInput}
            type="file"
            accept=".log,.txt,.csv,.json,text/*"
            hidden
            onChange={(e) => {
              void onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </header>
      {fileError && (
        <p className="error-text" role="alert">
          {fileError}
        </p>
      )}

      {pasting && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Paste log lines</h3>
          <textarea
            className="textarea mono"
            rows={8}
            style={{ width: '100%' }}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste any text. Each line is searched separately."
            spellCheck={false}
          />
          <div className="row" style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn primary"
              disabled={!pasteText.trim()}
              onClick={() => {
                setSource({ id: 'custom', name: 'Pasted text', text: pasteText })
                setPasting(false)
              }}
            >
              Use this text
            </button>
            <button type="button" className="btn" onClick={() => setPasting(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <nav className="tabs" role="tablist">
        {TABS.map((t, i) => (
          <button key={t.id} role="tab" type="button" className="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            <span className="num">0{i + 1}</span>
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'search' && (
          <SearchTab
            lines={lines}
            minutes={minutes}
            sourceId={source.id}
            sourceName={source.name}
            search={search}
            setSearch={setSearch}
            matcher={compiled.matcher ?? lastGood}
            error={compiled.error}
          />
        )}
        {tab === 'alerts' && <AlertsTab lines={lines} rules={rules} setRules={setRules} />}
        {tab === 'automaton' && <AutomatonTab pattern={search.pattern} ignoreCase={search.ignoreCase} goToSearch={() => setTab('search')} />}
        {tab === 'redos' && <RedosTab />}
        {tab === 'about' && <AboutTab />}
      </main>

      <footer className="footer">
        Sift · a Theory of Computation project on regular expressions. No RegExp is used to search: every match comes from a
        Thompson NFA and a lazily built DFA. Sample logs are generated, and use reserved documentation IP addresses and test card numbers.
      </footer>
    </div>
  )
}
