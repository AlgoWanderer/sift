import type { Viz } from '@viz-js/viz'
import { useEffect, useRef, useState } from 'react'

let vizPromise: Promise<Viz> | null = null
/** Graphviz is ~1.5 MB of WebAssembly; load it once, on first use. */
const getViz = () => (vizPromise ??= import('@viz-js/viz').then((m) => m.instance()))

interface Props {
  dot: string
  /** Used for the downloaded file name. */
  name: string
  minHeight?: number
}

/** Renders DOT text to an inline SVG, with fit/actual-size toggle and SVG download. */
export function Graph({ dot, name, minHeight = 220 }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [fit, setFit] = useState(true)

  useEffect(() => {
    let cancelled = false
    getViz()
      .then((viz) => {
        if (cancelled || !host.current) return
        const svg = viz.renderSVGElement(dot)
        svg.querySelectorAll('title').forEach((t) => t.remove())
        host.current.replaceChildren(svg)
        setError(null)
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(String(e))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [dot])

  const download = () => {
    const svg = host.current?.querySelector('svg')
    if (!svg) return
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    const blob = new Blob([clone.outerHTML], { type: 'image/svg+xml' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${name}.svg`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <figure className="graph">
      <div className="graph-tools">
        <button type="button" className="chip" onClick={() => setFit((f) => !f)}>
          {fit ? 'Actual size' : 'Fit width'}
        </button>
        <button type="button" className="chip" onClick={download}>
          Download SVG
        </button>
      </div>
      {loading && <div className="graph-msg">Loading Graphviz…</div>}
      {error && <div className="graph-msg error">Could not draw this graph: {error}</div>}
      <div ref={host} className={fit ? 'graph-canvas fit' : 'graph-canvas'} style={{ minHeight }} />
    </figure>
  )
}
