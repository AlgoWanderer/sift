/**
 * Generated sample logs for a fictional online shop on 17 Dec 2026, 14:00–15:00.
 * Hidden in the normal traffic is an incident to investigate:
 *   14:10–14:14  password brute force on /login from 198.51.100.23, ending in one success
 *   14:22–14:25  SQL-injection probes (sqlmap) from 192.0.2.66
 *   14:27        path-traversal scan (Nikto) from 203.0.113.200
 *   14:31–14:36  payment gateway times out: 502/504 on /checkout and slow requests
 *   all hour     a newsletter form leaks customer e-mails into the URL (and so into the log)
 * IPs are from the documentation ranges (RFC 5737); names and cards are fake test data.
 * A seeded PRNG keeps the output identical on every load.
 */

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

const BROWSERS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
]
const BOTS = [
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
]
const NAMES = ['riya.k', 'arjun.m', 'meera.s', 'kabir.n', 'ananya.r', 'vikram.p', 'sara.d', 'rohan.t', 'isha.b', 'dev.a']
const PAGES = [
  ['GET', '/', 200],
  ['GET', '/products', 200],
  ['GET', '/products/42', 200],
  ['GET', '/products/17', 200],
  ['GET', '/products/108', 200],
  ['GET', '/cart', 200],
  ['POST', '/cart/add', 200],
  ['GET', '/static/app.js', 200],
  ['GET', '/static/style.css', 200],
  ['GET', '/static/logo.png', 304],
  ['GET', '/api/recommendations', 200],
  ['GET', '/search?q=headphones', 200],
  ['GET', '/search?q=usb-c+cable', 200],
  ['GET', '/favicon.ico', 404],
  ['GET', '/account', 302],
] as const

export interface Sample {
  id: string
  name: string
  description: string
  text: string
}

function accessLog(): string {
  const r = rng(2026)
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  const visitors = Array.from({ length: 48 }, (_, i) => `203.0.113.${10 + i * 3}`)
  const entries: { t: number; line: string }[] = []

  const line = (t: number, ip: string, method: string, path: string, status: number, ua: string, ms: number, bytes?: number) => {
    const h = 14 + Math.floor(t / 3600)
    const m = Math.floor((t % 3600) / 60)
    const s = Math.floor(t % 60)
    const size = bytes ?? (status === 304 ? 0 : 200 + Math.floor(r() * 9000))
    const ref = r() < 0.6 ? 'https://shop.example.com/' : '-'
    entries.push({
      t,
      line: `${ip} - - [17/Dec/2026:${pad(h)}:${pad(m)}:${pad(s)} +0530] "${method} ${path} HTTP/1.1" ${status} ${size} "${ref}" "${ua}" ${ms}ms`,
    })
  }

  // Normal traffic, busier in the middle of the hour.
  for (let i = 0; i < 2600; i++) {
    const t = Math.floor(r() * 3600)
    const [method, path, status] = pick(PAGES)
    const slow = t >= 1860 && t < 2160 && path.startsWith('/api')
    line(t, pick(visitors), method, path, status, pick(BROWSERS), slow ? 900 + Math.floor(r() * 600) : 8 + Math.floor(r() * 180))
  }
  // Crawlers.
  for (let i = 0; i < 120; i++) line(Math.floor(r() * 3600), '66.249.66.' + (1 + Math.floor(r() * 9)), 'GET', pick(PAGES)[1], 200, pick(BOTS), 20 + Math.floor(r() * 90))
  // Customers logging in normally.
  for (let i = 0; i < 70; i++) {
    const t = Math.floor(r() * 3600)
    const ok = r() < 0.85
    line(t, pick(visitors), 'POST', '/login', ok ? 302 : 401, pick(BROWSERS), 60 + Math.floor(r() * 80), ok ? 0 : 182)
  }
  // Newsletter form that puts the e-mail in the query string (a PII leak).
  for (let i = 0; i < 40; i++) {
    const who = pick(NAMES) + (r() < 0.5 ? '@example.com' : '@mail.example.org')
    line(Math.floor(r() * 3600), pick(visitors), 'GET', `/newsletter/subscribe?email=${who}`, 200, pick(BROWSERS), 30 + Math.floor(r() * 50))
  }
  // Checkout: fine, then the payment gateway outage 14:31–14:36.
  for (let i = 0; i < 160; i++) {
    const t = Math.floor(r() * 3600)
    const outage = t >= 1860 && t < 2160
    const status = outage ? (r() < 0.55 ? 504 : r() < 0.7 ? 502 : 200) : r() < 0.02 ? 500 : 200
    const ms = status === 504 ? 5000 + Math.floor(r() * 4000) : outage ? 1200 + Math.floor(r() * 3000) : 90 + Math.floor(r() * 300)
    line(t, pick(visitors), 'POST', '/checkout', status, pick(BROWSERS), ms)
  }
  for (let t = 1880; t < 2140; t += 9) line(t, pick(visitors), 'POST', '/checkout', r() < 0.5 ? 504 : 502, pick(BROWSERS), 5000 + Math.floor(r() * 4000))

  // Brute force: 1 attempt every ~0.8 s for 4 minutes, then a success.
  const attacker = '198.51.100.23'
  let bt = 600
  for (let i = 0; i < 300; i++) {
    line(Math.floor(bt), attacker, 'POST', '/login', 401, 'python-requests/2.31.0', 35 + Math.floor(r() * 20), 182)
    bt += 0.8
  }
  line(Math.floor(bt), attacker, 'POST', '/login', 302, 'python-requests/2.31.0', 52, 0)
  line(Math.floor(bt) + 2, attacker, 'GET', '/account', 200, 'python-requests/2.31.0', 70)
  line(Math.floor(bt) + 5, attacker, 'GET', '/account/orders', 200, 'python-requests/2.31.0', 88)
  line(Math.floor(bt) + 9, attacker, 'POST', '/account/address', 200, 'python-requests/2.31.0', 64)

  // SQL injection probes.
  const probes = [
    "/search?q=1%27%20OR%201=1--",
    "/search?q=1%27%20OR%20%271%27=%271",
    '/search?q=1%20UNION%20SELECT%20username,password%20FROM%20users--',
    '/search?q=1%20union%20all%20select%20null,null,null--',
    "/products/42%27%20AND%20SLEEP(5)--",
    '/search?q=1;DROP%20TABLE%20orders--',
    '/products?id=1%20UNION%20SELECT%20card_number%20FROM%20payments',
  ]
  for (let i = 0; i < 46; i++)
    line(1320 + i * 4, '192.0.2.66', 'GET', probes[i % probes.length], r() < 0.8 ? 400 : 500, 'sqlmap/1.8.11#stable (https://sqlmap.org)', 12 + Math.floor(r() * 40))

  // Path traversal scan.
  const traversal = [
    '/static/../../../../etc/passwd',
    '/static/..%2f..%2f..%2fetc%2fpasswd',
    '/download?file=../../../../etc/shadow',
    '/.env',
    '/.git/config',
    '/wp-admin/install.php',
    '/static/%2e%2e%2f%2e%2e%2fwindows/win.ini',
  ]
  for (let i = 0; i < 35; i++)
    line(1620 + i * 2, '203.0.113.200', 'GET', traversal[i % traversal.length], 404, 'Mozilla/5.00 (Nikto/2.5.0) (Evasions:None) (Test:001234)', 4 + Math.floor(r() * 10))

  entries.sort((a, b) => a.t - b.t)
  return entries.map((e) => e.line).join('\n')
}

function appLog(): string {
  const r = rng(17)
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  const out: { t: number; line: string }[] = []
  const at = (t: number, level: string, svc: string, msg: string) => {
    const h = 14 + Math.floor(t / 3600)
    const m = Math.floor((t % 3600) / 60)
    const s = Math.floor(t % 60)
    const ms = Math.floor(r() * 1000)
    out.push({ t, line: `2026-12-17 ${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)} ${level.padEnd(5)} [${svc}] ${msg}` })
  }
  const order = () => `ORD-${50000 + Math.floor(r() * 9999)}`
  const user = () => `${pick(NAMES)}@example.com`

  for (let i = 0; i < 1500; i++) {
    const t = Math.floor(r() * 3600)
    const k = r()
    if (k < 0.25) at(t, 'INFO', 'catalog-svc', `GET /products/${Math.floor(r() * 200)} served in ${5 + Math.floor(r() * 60)}ms (cache=${r() < 0.7 ? 'hit' : 'miss'})`)
    else if (k < 0.4) at(t, 'INFO', 'cart-svc', `cart updated user=${user()} items=${1 + Math.floor(r() * 6)}`)
    else if (k < 0.55) at(t, 'DEBUG', 'auth-svc', `session refreshed sid=${Math.floor(r() * 1e9).toString(16)}`)
    else if (k < 0.7) at(t, 'INFO', 'checkout-svc', `order ${order()} placed total=₹${(299 + Math.floor(r() * 9000)).toLocaleString('en-IN')}`)
    else if (k < 0.8) at(t, 'INFO', 'search-svc', `query "${pick(['headphones', 'usb-c cable', 'kettle', 'backpack', 'phone case'])}" returned ${Math.floor(r() * 80)} results in ${3 + Math.floor(r() * 40)}ms`)
    else if (k < 0.88) at(t, 'WARN', 'catalog-svc', `slow query took ${300 + Math.floor(r() * 500)}ms: SELECT * FROM products WHERE category_id = ?`)
    else if (k < 0.93) at(t, 'INFO', 'mail-svc', `newsletter confirmation sent to ${user()}`)
    else at(t, 'DEBUG', 'payment-svc', `gateway ping ok in ${20 + Math.floor(r() * 60)}ms`)
  }
  // Brute force seen by the auth service.
  for (let i = 0; i < 300; i += 3) at(600 + i * 0.8, 'WARN', 'auth-svc', `login failed for user=meera.s@example.com ip=198.51.100.23 reason=bad_password attempt=${i + 1}`)
  at(841, 'WARN', 'auth-svc', 'account meera.s@example.com locked threshold not configured; login allowed ip=198.51.100.23')
  at(842, 'INFO', 'auth-svc', 'login ok user=meera.s@example.com ip=198.51.100.23')
  // Payment outage with stack traces.
  for (let t = 1860; t < 2160; t += 6) {
    at(t, 'ERROR', 'payment-svc', `PaymentGatewayTimeout: timeout after 5000ms calling https://pay.example.com/v2/charge order=${order()}`)
    if (r() < 0.35) {
      at(t, 'ERROR', 'payment-svc', '    at com.shop.payment.GatewayClient.charge(GatewayClient.java:212)')
      at(t, 'ERROR', 'payment-svc', '    at com.shop.checkout.CheckoutService.pay(CheckoutService.java:118)')
    }
    if (r() < 0.25) at(t, 'WARN', 'checkout-svc', `retrying payment attempt=2 order=${order()}`)
  }
  at(1980, 'FATAL', 'payment-svc', 'circuit breaker OPEN for pay.example.com after 50 consecutive failures')
  at(2165, 'INFO', 'payment-svc', 'circuit breaker CLOSED, gateway healthy again')
  // A debug line that leaks a full card number (test card) — a compliance problem.
  at(2050, 'DEBUG', 'payment-svc', 'retry payload card=4111 1111 1111 1111 exp=12/29 cvv=*** user=kabir.n@example.com')
  at(2210, 'DEBUG', 'payment-svc', 'retry payload card=5555-5555-5555-4444 exp=03/28 cvv=*** user=isha.b@example.com')
  // DB connection problems.
  for (let i = 0; i < 12; i++) at(2900 + i * 20, 'ERROR', 'catalog-svc', `java.sql.SQLTransientConnectionException: pool exhausted (active=50, idle=0, waiting=${10 + i})`)

  out.sort((a, b) => a.t - b.t)
  return out.map((e) => e.line).join('\n')
}

export const SAMPLES: Sample[] = [
  {
    id: 'access',
    name: 'Web server access log',
    description: 'nginx combined format, 1 hour, ≈3 500 requests',
    text: accessLog(),
  },
  {
    id: 'app',
    name: 'Application log',
    description: 'backend services, 1 hour, ≈2 000 lines',
    text: appLog(),
  },
]

export interface Preset {
  name: string
  pattern: string
  ignoreCase?: boolean
  sample: 'access' | 'app' | 'any'
  /** Who does this in real life and why. */
  why: string
}

export const PRESETS: Preset[] = [
  { name: 'Failed logins', pattern: '"POST /login[^"]*" 401', sample: 'access', why: 'Security team: hundreds of 401s from one IP in a few minutes is a password brute-force attack.' },
  { name: 'Server errors (5xx)', pattern: '" 5[0-9][0-9] ', sample: 'access', why: 'On-call engineer: a burst of 502/504 means a backend is down. The timeline shows when it started.' },
  { name: 'Slow requests (≥1 s)', pattern: ' [0-9]{4,}ms$', sample: 'access', why: 'Performance: any request taking four or more digits of milliseconds.' },
  { name: 'SQL injection', pattern: "union(%20|\\+| )+(all(%20|\\+| )+)?select|%27(%20|\\+| )*(or|and)(%20|\\+| )|sleep\\(|drop(%20|\\+| )+table", ignoreCase: true, sample: 'access', why: 'Intrusion detection: attack strings an attacker puts in URLs to break into the database.' },
  { name: 'Path traversal', pattern: '\\.\\./|\\.\\.%2f|%2e%2e%2f|/etc/passwd|/\\.env|/\\.git/', ignoreCase: true, sample: 'access', why: 'Intrusion detection: attempts to read files outside the web root.' },
  { name: 'IP addresses', pattern: '^([0-9]{1,3}\\.){3}[0-9]{1,3}', sample: 'access', why: 'Pull out the client IP of every request. "Top matches" shows who sends the most traffic.' },
  { name: 'E-mails in URLs (PII)', pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]+', ignoreCase: true, sample: 'any', why: 'Privacy (DPDP Act / GDPR): personal data must not sit in logs. Find it, then redact it.' },
  { name: 'Errors and fatals', pattern: '^[0-9-]+ [0-9:.]+ (ERROR|FATAL)', sample: 'app', why: 'On-call engineer: the first thing anyone greps for during an incident.' },
  { name: 'Timeouts', pattern: 'timeout after [0-9]+ms', ignoreCase: true, sample: 'app', why: 'Find which dependency is timing out and for how long.' },
  { name: 'Card numbers (PCI)', pattern: '[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}', sample: 'app', why: 'Compliance (PCI DSS): full card numbers must never be written to logs.' },
  { name: 'Java stack frames', pattern: '^.*at [a-zA-Z0-9_.$]+\\([A-Za-z0-9]+\\.java:[0-9]+\\)', sample: 'app', why: 'Debugging: jump straight to the code lines where exceptions were thrown.' },
]

export interface Rule {
  name: string
  pattern: string
  ignoreCase: boolean
  color: string
  enabled: boolean
}

/** Categorical slots in fixed order (validated for colour-blind separation). */
export const RULE_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']

export const DEFAULT_RULES: Rule[] = [
  { name: 'Brute force', pattern: '"POST /login[^"]*" 401|login failed', ignoreCase: false, color: '#257de0', enabled: true },
  { name: 'SQL injection', pattern: 'union(%20|\\+| )+(all(%20|\\+| )+)?select|%27(%20|\\+| )*(or|and)(%20|\\+| )|sleep\\(|drop(%20|\\+| )+table', ignoreCase: true, color: '#f47230', enabled: true },
  { name: 'Path traversal', pattern: '\\.\\./|\\.\\.%2f|%2e%2e%2f|/etc/(passwd|shadow)|/\\.env|/\\.git/', ignoreCase: true, color: '#00b894', enabled: true },
  { name: 'Attack tool', pattern: 'sqlmap|nikto|nmap|masscan|python-requests', ignoreCase: true, color: '#f2a600', enabled: true },
  { name: 'Server error', pattern: '" 5[0-9][0-9] |ERROR|FATAL', ignoreCase: false, color: '#ee7fac', enabled: true },
  { name: 'Personal data', pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]+|[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}', ignoreCase: true, color: '#008a17', enabled: true },
]
