# Sift: Architecture

Single-page app, no backend. The rule: **the automata engine is separate from the UI.** `src/engine` is plain TypeScript with no React or DOM, so it is testable on its own and readable as theory.

```
src/
  engine/            pure TypeScript, no RegExp anywhere
    charset.ts       character sets as sorted ranges; BOL/EOL sentinels
    parser.ts        recursive-descent parser → syntax tree (Node)
    nfa.ts           Thompson ε-NFA, optional Σ* search loop, tagged accepts
    dfa.ts           character classes + LazyDFA (on-demand subset construction)
    matcher.ts       compile(), test(), tagsOf(), spans(), redact()
    automaton.ts     eager exploration + Moore minimisation (for drawing)
  lib/scan.ts        timed scans over all lines (search, alerts)
  lib/util.ts        timeline bucketing (uses our own engine), downloads
  data/samples.ts    seeded generator for the sample logs, presets, rules
  viz/               DOT generation + Graphviz (WebAssembly) rendering
  tabs/              one React component per tab
  redos.worker.ts    runs the built-in RegExp in a worker, for the ReDoS race only
```

## Pipeline

```
pattern ──parse──▶ Node ──Thompson──▶ ε-NFA ──classes──▶ LazyDFA ──▶ scan each line
                                  (with Σ* loop)            builds states on demand
```

## Key design decisions

**Anchors are symbols.** Each line is fed as `BOL c₁ … cₙ EOL`, with BOL and EOL as two private-use code points. `^` and `$` are then ordinary one-symbol edges, so no special matching code is needed and the automaton stays a plain DFA.

**Character classes (alphabet compression).** UTF-16 has 65 536 symbols, far too many for DFA table columns. The interval 0–65535 is cut at every boundary of every set in the NFA, and intervals that belong to exactly the same sets are merged into one class. `"POST /login[^"]*" 401` needs 17 classes. Each character is mapped to its class through a 65 536-entry lookup table.

**Lazy DFA.** A full subset construction can need 2ⁿ states (e.g. `(a|b)*a(a|b){12}` needs 8 192). Sift builds a DFA state only when the input reaches it, and caches transitions in a flat `Int32Array`. If the cache passes 10 000 states it is flushed and rebuilt, so memory stays bounded. This is the approach of RE2 and Rust's regex crate.

**Two automata per pattern.** The *search* DFA (`Σ*R`) answers "does this line contain a match?" with early exit. The *anchored* DFA (`R`) finds where each highlighted match starts and ends (leftmost-longest, POSIX semantics).

**Multi-pattern alerts.** `buildNFA([R₁…Rₙ])` gives each pattern's accepting state a tag. A DFA state's tags are the union of its members' tags, so one pass collects every rule that fires.

**Fold case before negating.** With ignore-case, `[^a]` must exclude both `a` and `A`, so letters are folded inside the class before the complement is taken.

**No RegExp in the engine.** The only uses of the built-in `RegExp` are the ReDoS comparison (in a Web Worker that can be terminated) and the test oracle.

## Tech stack

| Concern | Choice | Why |
|---|---|---|
| Build | Vite | instant dev server, static output for free hosting |
| UI | React 19 + TypeScript | typed boundary between engine and UI |
| Styling | Hand-written CSS (+ Tailwind available) | custom "greenbar printer paper" look |
| Graphs | Graphviz via `@viz-js/viz`, lazy-loaded | standard automata layout |
| Tests | Vitest | same TS config as the app |
