/// <reference lib="webworker" />
// Runs JavaScript's built-in (backtracking) RegExp off the main thread,
// so a catastrophic pattern can be stopped by terminating the worker.
self.onmessage = (e: MessageEvent<{ pattern: string; input: string }>) => {
  const re = new RegExp(e.data.pattern)
  const t = performance.now()
  const result = re.test(e.data.input)
  self.postMessage({ ms: performance.now() - t, result })
}
