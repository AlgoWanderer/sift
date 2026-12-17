import { describe, type CharSet } from '../engine/charset'
import { edges, type FullDFA } from '../engine/automaton'
import type { NFA } from '../engine/nfa'

const INK = '#1d2321'
const MUTED = '#7b8580'
const ACCENT = '#1f6f4a'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')

const header = (extra = '') => `digraph G {
  rankdir=LR; bgcolor="transparent"; pad=0.2; nodesep=0.35; ranksep=0.45;
  node [shape=circle fontname="JetBrains Mono" fontsize=11 color="${INK}" fontcolor="${INK}" width=0.42 fixedsize=true penwidth=1.2];
  edge [fontname="JetBrains Mono" fontsize=10 color="${INK}" fontcolor="${INK}" arrowsize=0.6 penwidth=1];
  __start [shape=point width=0.01 style=invis];
  ${extra}`

/** Thompson ε-NFA. ε-edges are dashed. */
export function nfaToDot(nfa: NFA): string {
  const lines = [header()]
  for (let q = 0; q < nfa.size; q++) {
    const accept = nfa.tag[q] >= 0
    lines.push(`  ${q} [label="${q}"${accept ? ` shape=doublecircle color="${ACCENT}" fontcolor="${ACCENT}"` : ''}];`)
  }
  lines.push(`  __start -> ${nfa.start};`)
  for (let q = 0; q < nfa.size; q++) {
    const set = nfa.set[q]
    if (set) lines.push(`  ${q} -> ${nfa.next[q]} [label="${esc(describe(set))}"];`)
    for (const r of nfa.eps[q]) lines.push(`  ${q} -> ${r} [label="ε" style=dashed color="${MUTED}" fontcolor="${MUTED}"];`)
  }
  lines.push('}')
  return lines.join('\n')
}

export const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `S${i}`)

/** DFA with edges merged per (from, to) and labelled by character set. */
export function dfaToDot(d: FullDFA, classRanges: readonly (readonly (readonly [number, number])[])[], { hideDead = true } = {}): string {
  const lines = [header()]
  for (let s = 0; s < d.size; s++) {
    if (hideDead && d.dead[s]) continue
    lines.push(`  ${s} [label="${letter(s)}"${d.accept[s] ? ` shape=doublecircle color="${ACCENT}" fontcolor="${ACCENT}"` : ''}${d.dead[s] ? ` style=dashed color="${MUTED}" fontcolor="${MUTED}"` : ''}];`)
  }
  lines.push('  __start -> 0;')
  for (const e of edges(d, classRanges)) {
    if (hideDead && (d.dead[e.from] || d.dead[e.to])) continue
    lines.push(`  ${e.from} -> ${e.to} [label="${esc(describe(e.set as CharSet))}"];`)
  }
  lines.push('}')
  return lines.join('\n')
}
