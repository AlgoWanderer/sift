import type { Span } from '../engine'

/** A log line with its matches wrapped in <mark>. */
export function Highlight({ text, spans }: { text: string; spans: Span[] }) {
  if (spans.length === 0) return <>{text}</>
  const parts: React.ReactNode[] = []
  let at = 0
  spans.forEach((s, i) => {
    if (s.start > at) parts.push(text.slice(at, s.start))
    parts.push(
      <mark className="hi" key={i}>
        {text.slice(s.start, s.end)}
      </mark>,
    )
    at = s.end
  })
  if (at < text.length) parts.push(text.slice(at))
  return <>{parts}</>
}
