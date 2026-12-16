import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {
  THUMB_COUNT, BURST_EVENTS, CLICK_COUNT, generateWorkload, percentile, summarizeLatency,
  droppedFrameStats, coldStartFromPaint, fmtBytes, renderEvidence
} from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))

test('workload is deterministic fiction with 18 thumbnails and a 60-event burst', () => {
  const a = generateWorkload()
  const b = generateWorkload()
  assert.deepEqual(a, b)
  assert.equal(a.thumbnails.length, THUMB_COUNT)
  assert.equal(CLICK_COUNT, 30)
  assert.equal(a.thumbnails.filter(t => t.kind === 'change').length, 9)
  assert.equal(a.thumbnails.filter(t => t.kind === 'check').length, 9)
  assert.equal(new Set(a.thumbnails.map(t => t.id)).size, THUMB_COUNT)
  assert.equal(new Set(a.thumbnails.map(t => t.url)).size, THUMB_COUNT)
  for (const t of a.thumbnails) {
    assert.match(t.url, /^\/thumbs\/t-\d{2}\.svg$/)
    assert.ok(t.svg.startsWith('<svg') && t.svg.endsWith('</svg>'))
    const withoutXmlns = t.svg.replace('xmlns="http://www.w3.org/2000/svg"', '')
    assert.ok(!/https?:/i.test(withoutXmlns), 'no external URLs in thumbnails')
    assert.ok(t.svg.includes('FICTIONAL'), 'thumbnail is labelled fictional')
    assert.ok(!/https?:/i.test(t.title))
  }
  assert.equal(a.events.length, BURST_EVENTS)
  assert.equal(new Set(a.events.map(e => e.id)).size, BURST_EVENTS)
  a.events.forEach((e, i) => {
    assert.equal(e.seq, i + 1)
    assert.ok(e.label.startsWith('#' + String(i + 1).padStart(2, '0') + ' · '))
    assert.ok(!/https?:/i.test(e.label))
  })
})

test('view.html is a dependency-free page with the required ids and no external URLs', () => {
  const html = fs.readFileSync(path.join(here, 'view.html'), 'utf8')
  assert.ok(html.includes('__BOOTSTRAP__'))
  assert.ok(!/https?:\/\//i.test(html), 'no external URLs in the view')
  assert.ok(!/<link\b/i.test(html), 'no external stylesheets')
  assert.ok(!/<script[^>]+src=/i.test(html), 'no external scripts')
  for (const id of ['grid', 'filter-all', 'filter-changes', 'filter-checks', 'filter-count', 'burst-counter', 'pulse', 'detail', 'feed', 'bootstrap']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing id ' + id)
  }
  assert.ok(html.includes('tile-'))
  assert.ok(html.includes('__startBurst'))
  assert.ok(html.includes('__latencies'))
})

test('percentile and latency summary use nearest rank without mutating input', () => {
  const values = [30, 1, 29, 2, 28, 3, 27, 4, 26, 5, 25, 6, 24, 7, 23, 8, 22, 9, 21, 10, 20, 11, 19, 12, 18, 13, 17, 14, 16, 15]
  const copy = [...values]
  assert.equal(percentile(values, 50), 15)
  assert.equal(percentile(values, 95), 29)
  assert.equal(percentile([42], 50), 42)
  assert.deepEqual(values, copy)
  const summary = summarizeLatency(values)
  assert.equal(summary.n, 30)
  assert.equal(summary.min, 1)
  assert.equal(summary.max, 30)
  assert.equal(summary.p50, 15)
  assert.equal(summary.p95, 29)
  assert.equal(summary.mean, 15.5)
  assert.throws(() => percentile([], 50), TypeError)
  assert.throws(() => percentile([1, NaN], 50), TypeError)
  assert.throws(() => percentile([1, 2], 0), RangeError)
  assert.throws(() => percentile([1, 2], 101), RangeError)
})

test('dropped-frame math uses the median interval and a 1.5x threshold', () => {
  const stats = droppedFrameStats([16, 17, 16, 40, 16, 17, 16, 17])
  assert.equal(stats.frames, 8)
  assert.equal(stats.expectedFrameMs, 16)
  assert.equal(stats.thresholdFactor, 1.5)
  assert.equal(stats.droppedFrames, 1)
  assert.equal(stats.droppedPercent, 12.5)
  assert.equal(stats.maxFrameMs, 40)
  assert.equal(stats.medianFrameMs, 16)
  assert.equal(stats.p95FrameMs, 40)
  assert.ok(Math.abs(stats.fpsMean - 1000 / 19.375) < 1e-9)
  const steady = droppedFrameStats(Array.from({length: 12}, () => 16.7))
  assert.equal(steady.droppedFrames, 0)
  assert.equal(steady.droppedPercent, 0)
  assert.equal(droppedFrameStats([16, 17, 40], 2).droppedFrames, 1)
  assert.throws(() => droppedFrameStats([]), TypeError)
  assert.throws(() => droppedFrameStats([16, 0]), RangeError)
  assert.throws(() => droppedFrameStats([16, 16], 1), RangeError)
})

test('cold start adds the paint offset to the page time origin', () => {
  assert.equal(coldStartFromPaint(1_700_000_000_000, 1_700_000_001_500, 250), 1750)
  assert.equal(coldStartFromPaint(100, 100, 0), 0)
  assert.throws(() => coldStartFromPaint(NaN, 1, 1), TypeError)
  assert.throws(() => coldStartFromPaint(1, undefined, 1), TypeError)
})

test('byte formatting and evidence table name every required metric and missing GPUI cells', () => {
  assert.equal(fmtBytes(0), '0 B')
  assert.equal(fmtBytes(1536), '1.5 KiB')
  assert.equal(fmtBytes(1024 ** 3), '1.0 GiB')
  assert.equal(fmtBytes(null), 'missing')
  const metrics = {
    coldStartMs: 900, launchToAppReadyMs: 850, fcpEntry: 'first-contentful-paint', fcpMs: 400,
    clickToPaintMs: {n: 30, p50: 20, p95: 35, max: 40},
    idleCpu: {windowMs: 3000, cpuSeconds: 0.05, percentOfOneCore: 1.67, processCount: 6},
    memory: {jsHeapUsedBytes: 5 * 1024 ** 2, browserWorkingSetBytes: 300 * 1024 ** 2, processCount: 6},
    burst: {durationMs: 2300, frames: 140, droppedFrames: 2, droppedPercent: 1.4, medianFrameMs: 16.7, p95FrameMs: 17.1, fpsMean: 59.8, thresholdFactor: 1.5, eventsDelivered: 60}
  }
  const result = {
    hardware: {cpuModel: 'Test CPU', logicalProcessors: 8, totalMemoryBytes: 16 * 1024 ** 3, totalMemoryGiB: 16, platform: 'win32', release: '10.0', architecture: 'x64', osVersion: 'Test OS'},
    node: 'v0.0.0', edge: {product: 'Edg/0'}, workload: {viewport: {width: 1440, height: 900}, burstEvents: 60},
    web: {status: 'measured', metrics}, recommendation: {choice: 'lightweight web view', reason: 'test reason'},
    gpui: {status: 'unavailable', reason: 'test gpui reason', cache: {cache: ['gpui-0.3.0.crate'], src: ['gpui-0.3.0']}, probes: [{command: 'cargo metadata --offline', exitCode: 101, ok: false, stderr: 'error: failed to download test'}]}
  }
  const text = renderEvidence(result)
  for (const label of ['Cold start', 'p95 click-to-paint', 'Idle CPU', 'RAM', 'Dropped frames']) assert.ok(text.includes(label), 'missing metric row ' + label)
  assert.ok(text.includes('missing'))
  assert.ok(text.includes('test gpui reason'))
  assert.ok(text.includes('lightweight web view'))
  assert.ok(text.includes('cargo metadata --offline'))
  assert.ok(!text.includes('NaN'))
  assert.ok(!text.includes('undefined'))
})
