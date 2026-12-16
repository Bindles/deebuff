// DB-06 shared helpers: deterministic fictional workload, statistics and evidence rendering.
// Pure Node built-ins only. No network, no dependencies.

export const CARD = '06'
export const THUMB_COUNT = 18
export const BURST_EVENTS = 60
export const BURST_INTERVAL_MS = 33
export const SETTLE_BURST_MS = 350
export const CLICK_COUNT = 30
export const IDLE_WINDOW_MS = 3000
export const VIEWPORT = Object.freeze({width: 1440, height: 900})

export const WORKLOAD = Object.freeze({
  thumbnails: THUMB_COUNT,
  burstEvents: BURST_EVENTS,
  burstIntervalMs: BURST_INTERVAL_MS,
  settleMs: SETTLE_BURST_MS,
  clicks: CLICK_COUNT,
  viewport: VIEWPORT
})

export function round(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return Math.round(value * 10 ** digits) / 10 ** digits
}

// Small deterministic PRNG so every run uses the identical fictional workload.
function prng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PROJECTS = ['Artex', 'Codefield', 'Iron', 'Fernglass', 'Roveline', 'Tidepool']
const ACTIONS = [
  'Recorded a fictional commit',
  'Saved a fictional local edit',
  'Finished a fictional check',
  'Updated a fictional decision',
  'Sent a fictional report',
  'Observed a fictional checkout'
]

function thumbnailSvg(index, hue, accent) {
  const pad = id => String(id).padStart(2, '0')
  const parts = []
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" width="160" height="100" role="img" aria-label="Fictional thumbnail">')
  parts.push(`<rect width="160" height="100" fill="hsl(${hue} 42% 20%)"/>`)
  parts.push(`<path d="M0 ${64 + (index % 5) * 4} Q 40 ${38 + (index % 7) * 3} 80 ${55 + (index % 3) * 6} T 160 ${34 + (index % 6) * 4} V 100 H 0 Z" fill="hsl(${hue} 46% 34%)"/>`)
  parts.push(`<circle cx="${34 + (index * 13) % 92}" cy="${30 + (index * 7) % 34}" r="${12 + (index % 4) * 3}" fill="hsl(${accent} 62% 58%)" fill-opacity="0.85"/>`)
  parts.push(`<rect x="${18 + (index * 5) % 60}" y="${(index * 11) % 48}" width="44" height="10" rx="5" fill="hsl(${accent} 70% 72%)" fill-opacity="0.6"/>`)
  parts.push(`<text x="8" y="92" font-family="Consolas,monospace" font-size="8" fill="hsl(${hue} 20% 86%)">FICTIONAL ${pad(index + 1)}</text>`)
  parts.push('</svg>')
  return parts.join('')
}

// Deterministic fictional workload: 18 locally generated cached thumbnails and a 60-event burst.
export function generateWorkload() {
  const rand = prng(20261216)
  const thumbnails = []
  for (let i = 0; i < THUMB_COUNT; i++) {
    const hue = Math.floor(rand() * 360)
    const accent = (hue + 140 + Math.floor(rand() * 60)) % 360
    const id = 't-' + String(i).padStart(2, '0')
    thumbnails.push(Object.freeze({
      id,
      title: PROJECTS[i % PROJECTS.length] + ' · tile ' + String(i + 1).padStart(2, '0'),
      kind: i % 2 === 0 ? 'change' : 'check',
      url: '/thumbs/' + id + '.svg',
      svg: thumbnailSvg(i, hue, accent)
    }))
  }
  const events = []
  for (let i = 0; i < BURST_EVENTS; i++) {
    const project = PROJECTS[(i * 3 + 1) % PROJECTS.length]
    const action = ACTIONS[i % ACTIONS.length]
    events.push(Object.freeze({
      id: 'ev-' + String(i + 1).padStart(2, '0'),
      seq: i + 1,
      project,
      kind: ['commit', 'edit', 'check', 'decision', 'report', 'checkout'][i % 6],
      label: '#' + String(i + 1).padStart(2, '0') + ' · ' + project + ' · ' + action
    }))
  }
  return {thumbnails, events}
}

function assertSamples(values) {
  if (!Array.isArray(values) || values.length === 0 || values.some(v => typeof v !== 'number' || !Number.isFinite(v))) {
    throw new TypeError('Expected a non-empty array of finite numbers')
  }
}

// Nearest-rank percentile on a copy (no mutation). p is in (0, 100].
export function percentile(values, p) {
  assertSamples(values)
  if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0 || p > 100) throw new RangeError('p must be in (0, 100]')
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)))
  return sorted[rank - 1]
}

export function summarizeLatency(values) {
  assertSamples(values)
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  return {
    n: values.length,
    min: Math.min(...values),
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max: Math.max(...values),
    mean
  }
}

// Frame-interval method: expected frame time is the median interval of the window.
// A frame is "dropped" when its interval is longer than factor x that median.
export function droppedFrameStats(intervals, factor = 1.5) {
  assertSamples(intervals)
  if (intervals.some(v => v <= 0)) throw new RangeError('Frame intervals must be positive')
  if (typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 1) throw new RangeError('factor must be greater than 1')
  const expected = percentile(intervals, 50)
  const sorted = [...intervals].sort((a, b) => a - b)
  const dropped = intervals.filter(v => v > expected * factor)
  const mean = intervals.reduce((sum, v) => sum + v, 0) / intervals.length
  return {
    frames: intervals.length,
    expectedFrameMs: expected,
    thresholdFactor: factor,
    droppedFrames: dropped.length,
    droppedPercent: (dropped.length / intervals.length) * 100,
    medianFrameMs: expected,
    p95FrameMs: percentile(intervals, 95),
    maxFrameMs: sorted[sorted.length - 1],
    fpsMean: 1000 / mean
  }
}

// Wall-clock cold start: browser launch (epoch ms) to first contentful paint (timeOrigin + entry startTime).
export function coldStartFromPaint(launchEpochMs, timeOriginMs, firstContentfulPaintMs) {
  for (const v of [launchEpochMs, timeOriginMs, firstContentfulPaintMs]) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError('Expected finite timestamps')
  }
  return (timeOriginMs + firstContentfulPaintMs) - launchEpochMs
}

export function fmt(value, digits = 1, unit = '') {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'missing'
  return Number(value).toFixed(digits) + unit
}

export function fmtBytes(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'missing'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let n = Number(value)
  let i = 0
  while (Math.abs(n) >= 1024 && i < units.length - 1) { n /= 1024; i++ }
  return (i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + units[i]
}

export function renderEvidence(result) {
  const w = result.web.metrics
  const g = result.gpui
  const gpuMissing = 'missing'
  const lines = []
  lines.push('# DB-06 · UI performance evidence', '')
  lines.push('Fictional synthetic workload. Measured on one Windows PC in one headless-browser session. This is not a device test or a human timing test.', '')
  lines.push('## Hardware and software', '', '| Item | Value |', '| --- | --- |')
  lines.push('| CPU | ' + result.hardware.cpuModel + ' (' + result.hardware.logicalProcessors + ' logical processors) |')
  lines.push('| Total RAM | ' + result.hardware.totalMemoryGiB + ' GiB |')
  lines.push('| OS | ' + result.hardware.platform + ' ' + result.hardware.release + ' ' + result.hardware.architecture + (result.hardware.osVersion ? ' · ' + result.hardware.osVersion : '') + ' |')
  lines.push('| Node | ' + result.node + ' |')
  lines.push('| Edge | ' + result.edge.product + ' |')
  lines.push('| Viewport | ' + result.workload.viewport.width + 'x' + result.workload.viewport.height + ' |', '')
  lines.push('## Results', '', '| Metric | Lightweight web view | GPUI desktop slice | Method |', '| --- | --- | --- | --- |')
  lines.push('| Cold start (launch → first contentful paint) | ' + fmt(w.coldStartMs, 1, ' ms') + ' (app ready at ' + fmt(w.launchToAppReadyMs, 1, ' ms') + ') | ' + gpuMissing + ' | Epoch clock from Edge process spawn to paint entry `' + (w.fcpEntry || 'first-contentful-paint') + '`; app ready is 18 decoded thumbnails plus one frame |')
  lines.push('| p95 click-to-paint (' + w.clickToPaintMs.n + ' scripted clicks) | ' + fmt(w.clickToPaintMs.p95, 2, ' ms') + ' (p50 ' + fmt(w.clickToPaintMs.p50, 2, ' ms') + ', max ' + fmt(w.clickToPaintMs.max, 2, ' ms') + ') | ' + gpuMissing + ' | Trusted CDP mouse clicks on tiles and filters; click event start to the second requestAnimationFrame callback after the DOM update |')
  lines.push('| Idle CPU (' + fmt(w.idleCpu.windowMs / 1000, 1, ' s') + ' window) | ' + fmt(w.idleCpu.percentOfOneCore, 2, '%') + ' of one core (' + fmt(w.idleCpu.cpuSeconds, 3, ' s') + ' CPU across ' + w.idleCpu.processCount + ' processes) | ' + gpuMissing + ' | CDP SystemInfo.getProcessInfo cpuTime delta for the headless Edge process group after settle |')
  lines.push('| RAM | ' + fmtBytes(w.memory.jsHeapUsedBytes) + ' page JS heap; ' + fmtBytes(w.memory.browserWorkingSetBytes) + ' Edge working set | ' + gpuMissing + ' | CDP Performance.getMetrics JSHeapUsedSize after idle; OS working-set sum for Edge processes tagged with the temporary profile |')
  lines.push('| Dropped frames (60-event burst, ' + fmt(w.burst.durationMs, 0, ' ms') + ') | ' + w.burst.droppedFrames + ' of ' + w.burst.frames + ' frames (' + fmt(w.burst.droppedPercent, 1, '%') + '; median frame ' + fmt(w.burst.medianFrameMs, 2, ' ms') + ', p95 ' + fmt(w.burst.p95FrameMs, 2, ' ms') + ', mean ' + fmt(w.burst.fpsMean, 1, ' fps') + ') | ' + gpuMissing + ' | requestAnimationFrame interval sampling during the burst; a frame is dropped when its interval exceeds ' + w.burst.thresholdFactor + '× the median frame interval. Events delivered: ' + w.burst.eventsDelivered + '/' + result.workload.burstEvents + ' |', '')
  lines.push('## Missing measurements', '')
  lines.push('- GPUI desktop slice: **' + g.status + '**. ' + g.reason)
  for (const probe of g.probes) {
    const detail = probe.ok ? (probe.stdout || '').split('\n')[0] : ('exit ' + probe.exitCode + (probe.stderr ? ': ' + probe.stderr.split(' | ')[0] : probe.error ? ': ' + probe.error : ''))
    lines.push('- Probe `' + probe.command + '` → ' + (probe.ok ? 'ok, ' : 'failed, ') + detail)
  }
  if (g.cache) lines.push('- Local cargo cache (names only): gpui crates: ' + (g.cache.cache.filter(n => /^gpui-/.test(n)).join(', ') || 'none') + '.')
  lines.push('- No GPUI numbers are reported because no GPUI binary was built or run. Every GPUI cell is missing, not zero.', '')
  lines.push('## Recommendation', '', '**' + result.recommendation.choice + '.** ' + result.recommendation.reason, '')
  lines.push('## Limits', '', '- Synthetic headless run on this PC only; one session, one pass. Not a phone, gaming or real-project measurement.', '- One pass only: cold start, idle CPU, working set and frame timing vary between runs (a first run in this session gave about 930 ms cold start and 1.5% idle CPU).', '- Cold start includes Edge process startup on a warm filesystem; headless rendering may differ from a visible window. FCP is the browser paint-timing entry, reported separately from app-ready time.', '- Web view means this vanilla HTML/CSS/JS page in Edge, not the product prototype. GPUI was not compiled or run.', '- Rerun with `node experiments/ui/run.mjs`; raw values are in `experiments/ui/results.json`.', '')
  return lines.join('\n')
}
