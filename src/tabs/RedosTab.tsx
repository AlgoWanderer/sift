import { useRef, useState } from 'react'
import { compileOne, test } from '../engine'
import { fmt, ms } from '../lib/util'

interface Scenario {
  id: string
  name: string
  pattern: string
  input: (n: number) => string
  inputLabel: string
  sizes: number[]
  story: string
}

const SCENARIOS: Scenario[] = [
  {
    id: 'nested',
    name: 'Nested quantifier',
    pattern: '(a+)+$',
    input: (n) => 'a'.repeat(n) + '!',
    inputLabel: 'n × "a" then "!"',
    sizes: [10, 12, 14, 16, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28],
    story:
      'The textbook catastrophic pattern. A backtracking engine tries every way of splitting the a’s between the inner and outer +, which is 2ⁿ ways, before it can answer “no match”.',
  },
  {
    id: 'email',
    name: 'E-mail validation',
    pattern: '^([a-z0-9]+\\.?)+@',
    input: (n) => 'a'.repeat(n) + '!',
    inputLabel: 'n × "a" then "!"',
    sizes: [10, 12, 14, 16, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28],
    story:
      'A realistic sign-up form check. Because the dot is optional, it hides the same (a+)+ shape. One long fake “e-mail” in a form can stall the server.',
  },
  {
    id: 'trailing',
    name: 'Trailing spaces (Stack Overflow, 2016)',
    pattern: '\\s+$',
    input: (n) => ' '.repeat(n) + 'x',
    inputLabel: 'n spaces then "x"',
    sizes: [2000, 5000, 10000, 15000, 20000, 25000, 30000, 40000],
    story:
      'On 20 July 2016 Stack Overflow was down for 34 minutes. A post contained about 20 000 spaces, and a regex that trimmed trailing whitespace re-scanned them from every start position: n²/2 steps.',
  },
]

const TIMEOUT = 3000

interface Point {
  n: number
  native: number | null // null = timed out
  ours: number
}

/** Runs one native RegExp test in a worker; resolves null if it takes longer than the timeout. */
function runNative(worker: { current: Worker | null }, pattern: string, input: string): Promise<number | null> {
  return new Promise((resolve) => {
    worker.current ??= new Worker(new URL('../redos.worker.ts', import.meta.url), { type: 'module' })
    const w = worker.current
    const timer = setTimeout(() => {
      w.terminate()
      worker.current = null
      resolve(null)
    }, TIMEOUT)
    w.onmessage = (e: MessageEvent<{ ms: number }>) => {
      clearTimeout(timer)
      resolve(e.data.ms)
    }
    w.postMessage({ pattern, input })
  })
}

export function RedosTab() {
  const [scenarioId, setScenarioId] = useState('nested')
  const [points, setPoints] = useState<Point[]>([])
  const [running, setRunning] = useState(false)
  const worker = useRef<Worker | null>(null)
  const cancel = useRef(false)
  const sc = SCENARIOS.find((s) => s.id === scenarioId)!

  const run = async () => {
    setRunning(true)
    setPoints([])
    cancel.current = false
    const m = compileOne(sc.pattern)
    let gaveUp = false
    for (const n of sc.sizes) {
      if (cancel.current) break
      const input = sc.input(n)
      // Our engine: a fresh automaton each time, so DFA construction is included in the time.
      const t = performance.now()
      const fresh = n === sc.sizes[0] ? m : compileOne(sc.pattern)
      test(fresh, input)
      const ours = performance.now() - t
      const native = gaveUp ? null : await runNative(worker, sc.pattern, input)
      if (native === null) gaveUp = true
      setPoints((p) => [...p, { n, native, ours }])
    }
    setRunning(false)
  }

  const stop = () => {
    cancel.current = true
    worker.current?.terminate()
    worker.current = null
  }

  return (
    <section>
      <div className="prose" style={{ maxWidth: '86ch' }}>
        <p style={{ marginTop: 0 }}>
          Most programming languages (JavaScript, Python, Java, PHP) match regular expressions by <b>backtracking</b>: they try one
          way, and if it fails, go back and try another. For some patterns the number of ways is exponential. An attacker who
          knows the pattern can send one short string that freezes the server. This is called <b>ReDoS</b> (regular-expression
          denial of service).
        </p>
        <p>
          An automaton never goes back. It reads each character once, in one state, so the time is <b>linear</b> in the input,
          whatever the pattern. Google’s RE2, Go, Rust and ripgrep match this way for exactly this reason.
        </p>
      </div>

      <div className="row" style={{ marginTop: 14 }}>
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chip"
            aria-pressed={s.id === scenarioId}
            disabled={running}
            onClick={() => {
              setScenarioId(s.id)
              setPoints([])
            }}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div className="mono" style={{ fontSize: 18 }}>
              /{sc.pattern}/
            </div>
            <div className="small muted">input: {sc.inputLabel}</div>
          </div>
          {running ? (
            <button type="button" className="btn" onClick={stop}>
              Stop
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={run}>
              Run the race
            </button>
          )}
        </div>
        <p className="why">{sc.story}</p>
        <RaceChart points={points} sizes={sc.sizes} />
        {points.length > 0 && (
          <table className="t" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th className="num">n</th>
                <th className="num">JavaScript RegExp (backtracking)</th>
                <th className="num">Sift (automaton)</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.n}>
                  <td className="num">{fmt(p.n)}</td>
                  <td className="num" style={p.native === null ? { color: 'var(--red)', fontWeight: 600 } : undefined}>
                    {p.native === null ? `stopped after ${TIMEOUT / 1000} s` : ms(p.native)}
                  </td>
                  <td className="num">{ms(p.ours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>
          Times are measured in your browser. JavaScript’s RegExp runs in a Web Worker and is stopped after {TIMEOUT / 1000} s;
          after that, larger inputs are not attempted.
        </p>
      </div>
    </section>
  )
}

const W = 1180
const H = 340
const PAD = { l: 64, r: 170, t: 16, b: 40 }
const NATIVE = '#f47230'
const OURS = '#257de0'

function RaceChart({ points, sizes }: { points: Point[]; sizes: number[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const xMin = sizes[0]
  const xMax = sizes[sizes.length - 1]
  const yMax = Math.max(100, ...points.map((p) => p.native ?? TIMEOUT), ...points.map((p) => p.ours))
  const top = yMax > 1000 ? Math.ceil(yMax / 1000) * 1000 : Math.ceil(yMax / 100) * 100
  const x = (n: number) => PAD.l + ((n - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b)
  const yTicks = [0, top / 4, top / 2, (3 * top) / 4, top]
  const nativePts = points.filter((p) => p.native !== null)
  const line = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ')
  const lastNative = nativePts[nativePts.length - 1]
  const lastOurs = points[points.length - 1]
  const timedOut = points.find((p) => p.native === null)
  const hp = hover === null ? null : points[hover]

  return (
    <div className="chart" onMouseLeave={() => setHover(null)}>
      <div className="legend">
        <span>
          <span className="swatch" style={{ background: NATIVE }} /> JavaScript RegExp (backtracking)
        </span>
        <span>
          <span className="swatch" style={{ background: OURS }} /> Sift automaton
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Matching time against input size">
        <g className="grid">
          {yTicks.map((t) => (
            <line key={t} x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          ))}
        </g>
        <g className="axis">
          {yTicks.map((t) => (
            <text key={t} x={PAD.l - 8} y={y(t) + 3} textAnchor="end">
              {t >= 1000 ? `${t / 1000} s` : `${Math.round(t)} ms`}
            </text>
          ))}
          {sizes.map((n, i) =>
            sizes.length <= 8 || i % 2 === 0 ? (
              <text key={n} x={x(n)} y={H - PAD.b + 16} textAnchor="middle">
                {fmt(n)}
              </text>
            ) : null,
          )}
          <text x={(PAD.l + W - PAD.r) / 2} y={H - 2} textAnchor="middle">
            input length n
          </text>
        </g>
        {points.length === 0 && (
          <text x={(PAD.l + W - PAD.r) / 2} y={H / 2} textAnchor="middle" style={{ fill: 'var(--muted)', fontSize: 14 }}>
            Press “Run the race”
          </text>
        )}
        <path d={line(nativePts.map((p) => [x(p.n), y(p.native!)]))} fill="none" stroke={NATIVE} strokeWidth={2} strokeLinejoin="round" />
        <path d={line(points.map((p) => [x(p.n), y(p.ours)]))} fill="none" stroke={OURS} strokeWidth={2} strokeLinejoin="round" />
        {nativePts.map((p) => (
          <circle key={`n${p.n}`} cx={x(p.n)} cy={y(p.native!)} r={4} fill={NATIVE} stroke="#fff" strokeWidth={2} />
        ))}
        {points.map((p) => (
          <circle key={`o${p.n}`} cx={x(p.n)} cy={y(p.ours)} r={4} fill={OURS} stroke="#fff" strokeWidth={2} />
        ))}
        {timedOut && (
          <g>
            <line x1={x(timedOut.n)} x2={x(timedOut.n)} y1={y(top)} y2={y(0)} stroke="var(--red)" strokeDasharray="4 4" />
            <text x={x(timedOut.n) - 6} y={y(top) + 12} textAnchor="end" style={{ fill: 'var(--red)', fontSize: 12, fontWeight: 600 }}>
              RegExp gave up (&gt; {TIMEOUT / 1000} s)
            </text>
          </g>
        )}
        {lastNative && (
          <text x={x(lastNative.n) + 8} y={y(lastNative.native!) + 4} style={{ fill: 'var(--ink)', fontSize: 12 }}>
            RegExp {ms(lastNative.native!)}
          </text>
        )}
        {lastOurs && (
          <text x={x(lastOurs.n) + 8} y={Math.min(y(lastOurs.ours) + 4, H - PAD.b - 4)} style={{ fill: 'var(--ink)', fontSize: 12 }}>
            Sift {ms(lastOurs.ours)}
          </text>
        )}
        {hp && <line x1={x(hp.n)} x2={x(hp.n)} y1={PAD.t} y2={H - PAD.b} stroke="var(--faint)" />}
        {points.map((p, i) => {
          const left = i === 0 ? PAD.l : (x(points[i - 1].n) + x(p.n)) / 2
          const right = i === points.length - 1 ? x(p.n) + 20 : (x(p.n) + x(points[i + 1].n)) / 2
          return <rect key={p.n} x={left} y={PAD.t} width={right - left} height={H - PAD.t - PAD.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        })}
      </svg>
      {hp && (
        <div className="tooltip" style={{ left: `${(x(hp.n) / W) * 100}%`, top: `${(PAD.t / H) * 100}%`, transform: 'translate(-50%, 0)' }}>
          n = {fmt(hp.n)} · RegExp {hp.native === null ? 'timed out' : ms(hp.native)} · Sift {ms(hp.ours)}
        </div>
      )}
    </div>
  )
}
