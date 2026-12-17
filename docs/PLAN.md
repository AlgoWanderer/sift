# Sift: Project Plan

**Course:** Theory of Computation · **Topic:** Regular expressions in real life
**Deliverable:** A web app that solves a real problem (searching and monitoring server logs) using regular expressions, implemented with finite automata.

## 1. Problem statement

Every web application writes logs: one line per request or event. During an outage or an attack, engineers must find the few relevant lines among thousands or millions. The industry tool for this is the regular expression (`grep`, SIEM tools, log platforms). Three real needs come out of it:

1. **Investigate**: find lines matching a pattern, see when they happened, see which values repeat (which IP, which endpoint).
2. **Monitor**: check every line against many security rules at once (intrusion detection).
3. **Protect privacy**: find personal data (e-mails, card numbers) that must not be stored in logs, and redact it (DPDP Act 2023, GDPR, PCI DSS).

A fourth, less visible problem: most languages' regex engines backtrack, and a bad pattern can take exponential time on a crafted input (ReDoS). This has caused real outages (Stack Overflow 2016, Cloudflare 2019).

## 2. Objectives

1. Implement a regex engine from first principles: parser, Thompson's construction, subset construction. No use of the built-in `RegExp` for matching.
2. Search logs line by line with grep semantics (match anywhere in the line), with highlighting, invert and ignore-case.
3. Show a per-minute timeline and the most frequent matched values.
4. Redact all matches and export the cleaned log.
5. Compile many alert rules into one automaton and scan in a single pass.
6. Visualise the ε-NFA, the character classes and the minimal DFA of any pattern.
7. Demonstrate ReDoS: backtracking against automaton matching on the same patterns and inputs.

## 3. Scope

| In scope | Out of scope |
|---|---|
| Union, concatenation, `* + ?`, `{m,n}`, `.`, classes `[..]`, `\d \w \s`, anchors `^ $`, ignore case | Backreferences, look-around, `\b` (not regular) |
| Line-by-line search of text up to 50 MB in the browser | Server, accounts, storing logs |
| Generated sample logs with a planted incident | Real customer data |

## 4. Algorithms

| Step | Algorithm | Cost |
|---|---|---|
| Parse | Recursive descent, one function per precedence level | O(m) for pattern length m |
| Regex → ε-NFA | Thompson's construction | O(m) states |
| Alphabet | Character classes: split 0–65535 at every set boundary, merge equal intervals | O(m log m) |
| ε-NFA → DFA | Subset construction, **lazy**: a state is built when first reached; cache flushed at 10 000 states | O(1) amortised per character once warm |
| Search | Σ* prefix loop; stop at first accepting state | O(n) per line |
| Highlight | Leftmost-longest: run the anchored DFA from each start | O(n²) worst case per line, short in practice |
| Many rules | Union with tagged accepting states | One pass for all rules |
| Minimise (for display) | Moore partition refinement | O(k·s²) |

## 5. Testing

- **Oracle**: 600 random patterns × 40 random lines must give the same yes/no as `RegExp` (24 000 checks), plus ignore-case.
- **Spans**: 300 random patterns × 20 lines must give the same highlights as a brute-force leftmost-longest reference.
- **Real data**: every preset is checked against `RegExp` on the sample logs. The combined alert automaton must equal one automaton per rule on every line.
- **Errors**: 12 malformed or non-regular patterns must fail at the right character.
- **Performance**: `(a+)+$` on 50 000 characters in under 0.5 s. An exponential-size DFA pattern must build fewer than 200 states lazily.
