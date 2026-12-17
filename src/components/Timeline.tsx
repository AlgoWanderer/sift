import { useState } from 'react'
import { fmt } from '../lib/util'

interface Props {
  labels: string[]
  counts: number[]
  noun?: string
  color?: string
}

const W = 800
const H = 150
const PAD = { l: 34, r: 8, t: 10, b: 22 }

function niceMax(v: number) {
  if (v <= 4) return 4
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

/** Matching lines per minute. One series, so no legend; hover any column for its value. */
export function Timeline({ labels, counts, noun = 'matching lines', color = 'var(--green)' }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  if (labels.length === 0) return <p className="muted small">No timestamps found in this log, so there is no timeline.</p>
  const max = niceMax(Math.max(...counts, 1))
  const n = labels.length
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const col = iw / n
  const bw = Math.max(1, col - 2)
  const y = (v: number) => PAD.t + ih - (v / max) * ih
  const ticks = [0, max / 2, max]
  const every = n > 40 ? 10 : n > 20 ? 5 : 1

  return (
    <div className="chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${noun} per minute`}>
        <g className="grid">
          {ticks.map((t) => (
            <line key={t} x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          ))}
        </g>
        <g className="axis">
          {ticks.map((t) => (
            <text key={t} x={PAD.l - 6} y={y(t) + 3} textAnchor="end">
              {fmt(Math.round(t))}
            </text>
          ))}
          {labels.map((l, i) =>
            i % every === 0 ? (
              <text key={l} x={PAD.l + i * col + col / 2} y={H - 6} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
        </g>
        {counts.map((c, i) => {
          if (c === 0) return null
          const x = PAD.l + i * col + (col - bw) / 2
          const top = y(c)
          const h = PAD.t + ih - top
          const r = Math.min(4, bw / 2, h)
          // Rounded at the data end only; square on the baseline.
          const d = `M${x},${PAD.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${PAD.t + ih} Z`
          return <path key={i} d={d} fill={color} opacity={hover === null || hover === i ? 1 : 0.45} />
        })}
        {labels.map((l, i) => (
          <rect
            key={l}
            x={PAD.l + i * col}
            y={PAD.t}
            width={col}
            height={ih}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
      </svg>
      {hover !== null && (
        <div
          className="tooltip"
          style={{ left: `${((PAD.l + hover * col + col / 2) / W) * 100}%`, top: `${(y(counts[hover]) / H) * 100}%` }}
        >
          <b>{labels[hover]}</b> · {fmt(counts[hover])} {noun}
        </div>
      )}
    </div>
  )
}
