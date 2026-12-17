import { compileOne, spans, type Matcher } from '../engine'

export function download(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export const fmt = (n: number) => n.toLocaleString('en-IN')
export const ms = (t: number) => (t < 10 ? t.toFixed(2) : t < 100 ? t.toFixed(1) : Math.round(t).toString()) + ' ms'

let clock: Matcher | null = null
/**
 * Finds the HH:MM of each line with our own engine (no RegExp), for the timeline.
 * Returns -1 for lines without a time.
 */
export function minuteOfLines(lines: string[]): { minute: Int32Array; labels: string[] } {
  // The non-digit before the hour stops "2026:14:01" from reading as 26:14.
  clock ??= compileOne('(^|[^0-9])[0-2][0-9]:[0-5][0-9]:[0-5][0-9]')
  const minute = new Int32Array(lines.length).fill(-1)
  const labels: string[] = []
  const index = new Map<string, number>()
  lines.forEach((line, i) => {
    const s = spans(clock!, line.slice(0, 80))[0]
    if (!s) return
    const hhmm = line.slice(s.end - 8, s.end - 3)
    let k = index.get(hhmm)
    if (k === undefined) {
      k = labels.length
      index.set(hhmm, k)
      labels.push(hhmm)
    }
    minute[i] = k
  })
  // Sort the buckets by time so the chart reads left to right.
  const order = labels.map((l, i) => [l, i] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const remap = new Int32Array(labels.length)
  order.forEach(([, old], neu) => (remap[old] = neu))
  for (let i = 0; i < minute.length; i++) if (minute[i] >= 0) minute[i] = remap[minute[i]]
  return { minute, labels: order.map(([l]) => l) }
}

export function splitLines(text: string): string[] {
  const lines = text.split(/\r?\n/)
  if (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines
}
