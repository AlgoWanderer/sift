export function AboutTab() {
  return (
    <section className="prose">
      <h2>The real-life problem</h2>
      <p>
        Every web server writes a line to a log for each request: who asked, for what, what happened and how long it took. A
        small shop produces thousands of lines an hour, and a big site produces millions. When something goes wrong (the site is
        slow, customers can’t pay, someone is attacking the login page), engineers have to find the few lines that matter. They
        do it with <b>regular expressions</b>: <code>grep</code> on a server, or search in tools like Splunk, Elasticsearch and
        Grafana Loki.
      </p>
      <p>The bundled sample log hides one such incident. Sift is built to investigate it:</p>
      <table className="t">
        <thead>
          <tr>
            <th>Who</th>
            <th>Question</th>
            <th>Where in Sift</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>On-call engineer (SRE)</td>
            <td>When did the 502/504 errors start, and which service timed out?</td>
            <td>Search + timeline</td>
          </tr>
          <tr>
            <td>Security analyst (SOC)</td>
            <td>Is someone brute-forcing logins or probing for SQL injection? Did they get in?</td>
            <td>Alerts, Top matches</td>
          </tr>
          <tr>
            <td>Compliance / privacy</td>
            <td>Are e-mails or card numbers being written to logs (DPDP Act, GDPR, PCI DSS)?</td>
            <td>Search → Download redacted log</td>
          </tr>
          <tr>
            <td>Backend developer</td>
            <td>Is my validation regex safe from ReDoS?</td>
            <td>ReDoS race</td>
          </tr>
        </tbody>
      </table>

      <h2>How a pattern becomes a log scanner</h2>
      <div className="pipeline">
        <div className="step">
          <b>1. Parse</b>
          <span>Recursive descent turns the text into a syntax tree, following operator precedence.</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>2. Thompson ε-NFA</b>
          <span>Each tree node becomes a small NFA with one entry and one exit, glued with ε-moves.</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>3. Σ* prefix</b>
          <span>A loop on every symbol lets a match start anywhere in the line, as in grep.</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>4. Lazy DFA</b>
          <span>Subset construction, but each state is built only when the text first reaches it.</span>
        </div>
        <span className="arrow">→</span>
        <div className="step">
          <b>5. Scan</b>
          <span>One table lookup per character. Linear time, never backtracks.</span>
        </div>
      </div>

      <h2>Theory of Computation, used for real</h2>
      <table className="t">
        <thead>
          <tr>
            <th>Concept</th>
            <th>How Sift uses it</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Regular expressions</td>
            <td>The search language: union, concatenation, Kleene star, plus <code>+ ? {'{m,n}'}</code> and character classes, which are all shorthand for these three operators.</td>
          </tr>
          <tr>
            <td>Kleene’s theorem</td>
            <td>Guarantees that every pattern can be turned into a finite automaton, which is what makes linear-time matching possible.</td>
          </tr>
          <tr>
            <td>Thompson’s construction</td>
            <td>Builds the ε-NFA in time and size linear in the pattern.</td>
          </tr>
          <tr>
            <td>ε-closure and move</td>
            <td>Each step of the lazy DFA computes ε-closure(move(T, a)) for the current state set T.</td>
          </tr>
          <tr>
            <td>Subset construction</td>
            <td>Turns the NFA into a DFA. It is done lazily because a full DFA can need 2ⁿ states.</td>
          </tr>
          <tr>
            <td>Alphabet Σ</td>
            <td>Compressed into character classes, so the DFA table has a handful of columns instead of 65 536.</td>
          </tr>
          <tr>
            <td>Closure under union</td>
            <td>Many alert rules become one automaton for R₁|R₂|…|Rₙ, with tagged accepting states.</td>
          </tr>
          <tr>
            <td>DFA minimisation</td>
            <td>Moore’s partition refinement shows the smallest machine for a pattern (Automaton tab).</td>
          </tr>
          <tr>
            <td>Anchors ^ and $</td>
            <td>Treated as two extra input symbols at the start and end of each line, so they are ordinary transitions.</td>
          </tr>
          <tr>
            <td>Limits of regular languages</td>
            <td>Backreferences like <code>(a+)\1</code> and look-around describe non-regular languages, so Sift rejects them with an explanation.</td>
          </tr>
        </tbody>
      </table>

      <h2>Why not just use JavaScript’s RegExp?</h2>
      <p>
        JavaScript’s RegExp backtracks, so a bad pattern can take exponential time (see the ReDoS tab). Sift never calls RegExp to
        search. The only place RegExp runs is the ReDoS race, as the thing being compared against. The test suite also uses it as
        an independent check: thousands of random patterns and lines must give the same yes/no answer from both engines.
      </p>
    </section>
  )
}
