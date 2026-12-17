# Sift

**Log search with finite automata.** Search, alert on and redact server logs with a regular-expression engine built from scratch: parser → Thompson ε-NFA → lazily built DFA. Everything runs in the browser.

Built for a Theory of Computation assignment: *use regular expressions to solve a real-life problem.*

## The real-life problem

Servers write a log line for every request. When a site breaks or is attacked, engineers search millions of lines with regular expressions (`grep`, Splunk, Elasticsearch, Loki). Sift does that job, and shows the automaton doing it.

The bundled sample log (a fictional shop, 17 Dec 2026, 14:00–15:00) hides an incident:

| Time | What happened | Find it with |
|---|---|---|
| 14:10–14:14 | 300 failed logins from one IP, then a successful one | Search → *Failed logins* |
| 14:22–14:25 | SQL-injection probes from `sqlmap` | Alerts → *SQL injection* |
| 14:27 | Path-traversal scan (`../../etc/passwd`) by Nikto | Alerts → *Path traversal* |
| 14:31–14:36 | Payment gateway times out: 502/504 and slow requests | Search → *Server errors*, timeline |
| all hour | Customer e-mails and card numbers leak into logs | Search → *E-mails* → Download redacted log |

## Features

1. **Search**: grep-style search with highlighting, invert (`-v`), ignore case (`-i`), a matches-per-minute timeline, top matched values, and download of the matching lines or of the whole log with matches redacted (`█`).
2. **Alerts**: many rules compiled into **one** automaton `Σ*(R₁|…|Rₙ)` with tagged accepting states. One pass over the log reports every rule that fires, compared live against one pass per rule.
3. **Automaton**: the Thompson ε-NFA, the character classes, and the minimal DFA (diagram and transition table) for the current pattern.
4. **ReDoS race**: JavaScript's backtracking `RegExp` against Sift's automaton on catastrophic inputs (`(a+)+$`, an e-mail validator, the Stack Overflow 2016 outage pattern). Backtracking time explodes; the automaton stays linear.
5. **How it works**: who uses this in real life, and which TOC concept each part uses.

Open your own `.log` / `.txt` file (up to 50 MB) or paste text. Nothing is uploaded anywhere.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 36 tests, including 24 000+ checks against RegExp as an oracle
npm run build    # static site in dist/
```

## Pattern syntax

| Write | Meaning |
|---|---|
| `a\|b` | a or b |
| `ab` | a then b |
| `a*` `a+` `a?` | zero or more, one or more, optional |
| `a{3}` `a{2,5}` `a{2,}` | counted repetition (max 100) |
| `.` | any character except newline |
| `[abc]` `[a-z]` `[^ ]` | character class, range, negated class |
| `\d` `\w` `\s` (and `\D` `\W` `\S`) | digit, word character, whitespace |
| `^` `$` | start and end of the line |
| `\.` `\*` … | a literal special character |

Backreferences (`\1`), look-around (`(?=…)`) and `\b` are rejected with an explanation: they describe languages that are not regular, so no finite automaton can match them.

## Docs

- [docs/PLAN.md](docs/PLAN.md): problem, objectives, scope, algorithms, testing
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): pipeline, data structures, design decisions
