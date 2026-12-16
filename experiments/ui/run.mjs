#!/usr/bin/env node
// DB-06 UI performance comparison pilot.
// Measures a lightweight vanilla web view in headless Edge through the DevTools Protocol
// with the same fictional workload as the GPUI desktop slice spec. No packages, no network.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import {spawn, spawnSync} from 'node:child_process'
import {performance} from 'node:perf_hooks'
import {fileURLToPath} from 'node:url'
import {
  CARD, WORKLOAD, IDLE_WINDOW_MS, THUMB_COUNT, VIEWPORT, generateWorkload, summarizeLatency,
  droppedFrameStats, coldStartFromPaint, round, renderEvidence
} from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

class Cdp {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.id = 0
    this.pending = new Map()
  }
  async open() {
    if (typeof WebSocket !== 'function') throw Error('This Node version has no global WebSocket')
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('WebSocket open timeout')), 10000)
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolve() }, {once: true})
      this.ws.addEventListener('error', () => { clearTimeout(timer); reject(Error('WebSocket connection failed')) }, {once: true})
    })
    this.ws.addEventListener('error', () => {})
    this.ws.addEventListener('close', () => {
      for (const {reject, timer} of this.pending.values()) {
        clearTimeout(timer)
        reject(Error('CDP connection closed'))
      }
      this.pending.clear()
    })
    this.ws.addEventListener('message', event => {
      let message
      try { message = JSON.parse(event.data) } catch { return }
      if (!message.id || !this.pending.has(message.id)) return
      const {resolve, reject, timer} = this.pending.get(message.id)
      this.pending.delete(message.id)
      clearTimeout(timer)
      if (message.error) reject(Error(message.error.message || 'CDP error'))
      else resolve(message.result)
    })
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id
    const payload = {id, method, params}
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(Error('CDP timeout: ' + method))
      }, 15000)
      this.pending.set(id, {resolve, reject, timer})
      this.ws.send(JSON.stringify(payload))
    })
  }
  close() {
    try { this.ws?.close() } catch {}
  }
}

function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft/Edge/Application/msedge.exe')
  ].filter(Boolean)
  for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate
  throw Error('Microsoft Edge (msedge.exe) not found')
}

async function waitForDevTools(profileDir, timeoutMs) {
  const file = path.join(profileDir, 'DevToolsActivePort')
  const start = performance.now()
  while (performance.now() - start < timeoutMs) {
    try {
      const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/)
      if (lines.length >= 2 && /^\d+$/.test(lines[0]) && lines[1].startsWith('/')) {
        return {port: Number(lines[0]), browserPath: lines[1]}
      }
    } catch {}
    await sleep(40)
  }
  throw Error('Timed out waiting for Edge DevTools port')
}

function scrubText(text) {
  let out = String(text || '')
  const homes = new Set([os.homedir(), os.homedir().replaceAll('\\', '/')])
  for (const home of homes) if (home) out = out.split(home).join('<home>')
  return out.replace(/\u001b\[[0-9;]*m/g, '')
}

function probeCommand(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: options.timeout ?? 15000,
    windowsHide: true,
    env: {...process.env, ...(options.env || {})}
  })
  const stdout = scrubText((result.stdout || '').trim())
  const allStderr = scrubText((result.stderr || '').trim()).split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const errorIndex = allStderr.findIndex(line => /^error\b/i.test(line))
  const summaryLines = errorIndex >= 0 ? allStderr.slice(errorIndex, errorIndex + 4) : allStderr.slice(0, 4)
  const stderr = summaryLines.join(' | ').slice(0, 500)
  return {
    command: [cmd, ...args].join(' '),
    exitCode: result.status,
    ok: result.status === 0 && !result.error,
    stdout: stdout.split(/\r?\n/).slice(0, 3).join(' | ').slice(0, 300),
    stderr: stderr || null,
    error: result.error ? scrubText(result.error.message) : null
  }
}

function scanCargoCache() {
  const registry = path.join(os.homedir(), '.cargo', 'registry')
  const out = {cache: [], src: []}
  for (const kind of ['cache', 'src']) {
    const found = new Set()
    try {
      for (const entry of fs.readdirSync(path.join(registry, kind), {withFileTypes: true})) {
        if (!entry.isDirectory()) continue
        let names = []
        try { names = fs.readdirSync(path.join(registry, kind, entry.name)) } catch {}
        for (const name of names) if (/^gpui/.test(name)) found.add(name.replace(/\.crate$/, ''))
      }
    } catch {}
    out[kind] = [...found].sort()
  }
  return out
}

// GPUI probe: read-only toolchain and cache checks plus offline dependency resolution.
// No crates are fetched and no GPUI binary is built or run unless the environment proves otherwise.
function probeGpui() {
  const probes = []
  probes.push(probeCommand('rustc', ['--version']))
  probes.push(probeCommand('cargo', ['--version']))
  const cache = scanCargoCache()
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'deebuff-ui-gpui-probe-'))
  let metaProbe
  try {
    fs.mkdirSync(path.join(temp, 'src'))
    fs.writeFileSync(path.join(temp, 'src', 'main.rs'), 'fn main() {}\n')
    fs.writeFileSync(path.join(temp, 'Cargo.toml'),
      '[package]\nname = "deebuff-gpui-probe"\nversion = "0.0.0"\nedition = "2021"\n\n[dependencies]\ngpui = "=0.3.0"\n')
    metaProbe = probeCommand('cargo', ['metadata', '--offline', '--format-version', '1'], {
      cwd: temp, timeout: 60000, env: {CARGO_NET_OFFLINE: 'true', CARGO_TERM_COLOR: 'never'}
    })
  } finally {
    fs.rmSync(temp, {recursive: true, force: true})
  }
  probes.push(metaProbe)
  const resolvable = Boolean(metaProbe.ok)
  const firstError = metaProbe.ok ? null : (metaProbe.stderr || metaProbe.error || 'unknown error').split(' | ')[0]
  const reason = resolvable
    ? 'Offline dependency resolution for gpui 0.3.0 succeeded, but no GPUI desktop binary was built or run in this one-session card, so no GPUI measurements exist.'
    : 'Offline dependency resolution for a new gpui 0.3.0 crate failed with network disabled (' + firstError + '). Cargo stopped before compiling anything, so no GPUI binary was built or run and full compile was not attempted in the one-session time box.'
  return {
    status: 'unavailable',
    reason,
    metrics: {coldStartMs: null, clickToPaintMs: null, idleCpu: null, memory: null, droppedFrames: null},
    cache: {cache: cache.cache.filter(n => /^gpui/.test(n)), src: cache.src.filter(n => /^gpui/.test(n))},
    dependencyResolution: {resolvable, exitCode: metaProbe.exitCode},
    probes,
    spec: 'experiments/ui/gpui-spec/README.md'
  }
}

function workingSetForTag(tag) {
  const safe = tag.replaceAll("'", "''")
  const script = "$p = Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*" + safe + "*' }; " +
    "if ($p) { $sum = ($p | Measure-Object -Property WorkingSetSize -Sum).Sum; [pscustomobject]@{ count = @($p).Count; workingSetBytes = [int64]$sum } | ConvertTo-Json -Compress } " +
    "else { '{\"count\":0,\"workingSetBytes\":null}' }"
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {encoding: 'utf8', timeout: 20000, windowsHide: true})
  if (result.status !== 0 || !result.stdout?.trim()) {
    return {count: null, workingSetBytes: null, error: scrubText((result.stderr || result.error?.message || 'powershell failed')).trim().slice(0, 200)}
  }
  try {
    const parsed = JSON.parse(result.stdout.trim())
    return {
      count: Number(parsed.count),
      workingSetBytes: parsed.workingSetBytes === null || parsed.workingSetBytes === undefined ? null : Number(parsed.workingSetBytes),
      method: 'OS working-set sum for msedge.exe processes whose command line contains the temporary profile tag'
    }
  } catch (error) {
    return {count: null, workingSetBytes: null, error: scrubText(error.message)}
  }
}

function killTaggedEdge(tag) {
  const safe = String(tag).replaceAll("'", "''")
  const script = "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*" + safe + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {encoding: 'utf8', timeout: 15000, windowsHide: true})
}

async function run() {
  const workload = generateWorkload()
  const hardware = {
    cpuModel: os.cpus()[0]?.model?.trim() || 'unknown',
    logicalProcessors: os.cpus().length,
    totalMemoryBytes: os.totalmem(),
    totalMemoryGiB: round(os.totalmem() / 2 ** 30, 2),
    platform: os.platform(),
    release: os.release(),
    architecture: os.arch(),
    osVersion: typeof os.version === 'function' ? os.version() : null
  }

  // Static server: one HTML view plus 18 locally generated SVG thumbnails. Loopback only.
  const template = fs.readFileSync(path.join(here, 'view.html'), 'utf8')
  const bootstrap = {
    thumbnails: workload.thumbnails.map(({id, title, kind, url}) => ({id, title, kind, url})),
    events: workload.events,
    burstIntervalMs: WORKLOAD.burstIntervalMs,
    settleMs: WORKLOAD.settleMs
  }
  const html = template.replace('__BOOTSTRAP__', () => JSON.stringify(bootstrap).replaceAll('<', '\\u003c'))
  const thumbs = new Map(workload.thumbnails.map(t => [t.url, t.svg]))
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'})
      return res.end(req.method === 'HEAD' ? undefined : html)
    }
    if (thumbs.has(pathname)) {
      res.writeHead(200, {'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable'})
      return res.end(req.method === 'HEAD' ? undefined : thumbs.get(pathname))
    }
    res.writeHead(404, {'Content-Type': 'text/plain'})
    res.end('Not found')
  })

  const edge = findEdge()
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deebuff-ui-perf-'))
  const profileTag = path.basename(profileDir)
  let child = null, cdp = null, browserMetricsNote = null

  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = server.address().port
    const pageUrl = 'http://127.0.0.1:' + port + '/'

    const launchTick = performance.now()
    const launchEpoch = performance.timeOrigin + launchTick
    child = spawn(edge, [
      '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profileDir,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
      '--disable-background-networking', '--disable-component-update', '--mute-audio',
      '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1440,900', '--window-position=0,0',
      'about:blank'
    ], {stdio: 'ignore', windowsHide: true})
    let childError = null
    child.on('error', error => { childError = error })

    let devtools
    try {
      devtools = await waitForDevTools(profileDir, 20000)
    } catch (error) {
      throw Error(childError ? 'Edge launch failed: ' + childError.message : error.message)
    }
    cdp = new Cdp('ws://127.0.0.1:' + devtools.port + devtools.browserPath)
    await cdp.open()
    const version = await cdp.send('Browser.getVersion')

    const targets = (await cdp.send('Target.getTargets')).targetInfos
    const pageTarget = targets.find(t => t.type === 'page')
    if (!pageTarget) throw Error('No page target in Edge')
    const {sessionId} = await cdp.send('Target.attachToTarget', {targetId: pageTarget.targetId, flatten: true})
    const page = (method, params = {}) => cdp.send(method, params, sessionId)
    async function evaluate(expression) {
      const response = await page('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})
      if (response.exceptionDetails) throw Error('Page evaluate failed: ' + (response.exceptionDetails.exception?.description || response.exceptionDetails.text))
      return response.result?.value
    }
    async function evaluateJson(expression) {
      const text = await evaluate(expression)
      if (text === undefined || text === null || text === '') return null
      return JSON.parse(text)
    }
    async function waitFor(label, probe, accept, timeoutMs) {
      const start = performance.now()
      let last
      while (performance.now() - start < timeoutMs) {
        last = await probe()
        if (accept(last)) return last
        await sleep(40)
      }
      throw Error('Timed out waiting for ' + label + ' (last value: ' + JSON.stringify(last) + ')')
    }

    await page('Page.enable')
    await page('Runtime.enable')
    await page('Performance.enable')
    await page('Emulation.setDeviceMetricsOverride', {width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false})
    await page('Page.navigate', {url: pageUrl})

    const ready = await waitFor('app ready', () => evaluateJson('window.__ready ? JSON.stringify(window.__ready) : ""'), v => Boolean(v), 20000)
    const timing = await waitFor('paint timing', () => evaluateJson(`JSON.stringify({
      innerWidth, innerHeight,
      timeOrigin: performance.timeOrigin,
      paints: performance.getEntriesByType('paint').map(p => ({name: p.name, startTime: p.startTime})),
      nav: (() => { const n = performance.getEntriesByType('navigation')[0]; return n ? {domContentLoadedEventEnd: n.domContentLoadedEventEnd, loadEventEnd: n.loadEventEnd} : null })()
    })`), v => v && v.paints.length > 0, 5000)
    const fcpEntry = timing.paints.find(p => p.name === 'first-contentful-paint') || timing.paints[0]
    const coldStartMs = coldStartFromPaint(launchEpoch, timing.timeOrigin, fcpEntry.startTime)
    const launchToAppReadyMs = (timing.timeOrigin + ready.at) - launchEpoch

    // Scripted click sequence: 24 thumbnail selections and 6 filter toggles, all inside the viewport.
    const tileIds = workload.thumbnails.map(t => 'tile-' + t.id)
    const filterCycle = ['changes', 'all', 'checks', 'all', 'changes', 'all']
    const plan = []
    for (let group = 0; group < 6; group++) {
      for (let j = 0; j < 4; j++) plan.push({id: tileIds[(group * 4 + j * 2 + 1) % THUMB_COUNT], kind: 'tile'})
      plan.push({id: 'filter-' + filterCycle[group], kind: 'filter'})
    }
    if (plan.length !== WORKLOAD.clicks) throw Error('Click plan length mismatch')

    for (let i = 0; i < plan.length; i++) {
      const step = plan[i]
      const rect = await evaluateJson(`(() => { const el = document.getElementById(${JSON.stringify(step.id)}); if (!el) return 'null'; const r = el.getBoundingClientRect(); return JSON.stringify({x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height}) })()`)
      if (!rect || rect.w <= 0 || rect.h <= 0) throw Error('Click target missing or invisible: ' + step.id)
      if (rect.x < 0 || rect.y < 0 || rect.x > timing.innerWidth || rect.y > timing.innerHeight) throw Error('Click target outside viewport: ' + step.id + ' ' + JSON.stringify(rect))
      await page('Input.dispatchMouseEvent', {type: 'mouseMoved', x: rect.x, y: rect.y, button: 'none', buttons: 0})
      await page('Input.dispatchMouseEvent', {type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1})
      await page('Input.dispatchMouseEvent', {type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', buttons: 0, clickCount: 1})
      await waitFor('click sample ' + (i + 1), () => evaluateJson('JSON.stringify(window.__latencies.length)'), n => n >= i + 1, 3000)
      await sleep(12)
    }
    const latencySamples = await evaluateJson('JSON.stringify(window.__latencies)')
    if (!Array.isArray(latencySamples) || latencySamples.length !== WORKLOAD.clicks) throw Error('Expected ' + WORKLOAD.clicks + ' click samples, got ' + latencySamples?.length)
    const latencies = latencySamples.map(s => s.dt)
    const clickSummary = summarizeLatency(latencies)

    // Activity burst: 60 events every 33 ms with requestAnimationFrame interval sampling.
    const started = await evaluate('window.__startBurst()')
    if (started !== true) throw Error('Burst did not start')
    await waitFor('burst completion', () => evaluateJson('JSON.stringify({done: window.__burstDone, count: window.__burstCount})'), v => v && v.done === true, 20000)
    const burst = await evaluateJson('JSON.stringify({intervals: window.__frameIntervals, events: window.__burstCount, startAt: window.__burstStartAt, endAt: window.__burstEndAt})')
    const intervals = burst.intervals.filter(v => Number.isFinite(v) && v > 0)
    if (burst.events !== WORKLOAD.burstEvents) throw Error('Expected ' + WORKLOAD.burstEvents + ' burst events, got ' + burst.events)
    if (intervals.length < 10) throw Error('Too few frame samples: ' + intervals.length)
    const frameStats = droppedFrameStats(intervals)
    const burstDurationMs = burst.endAt - burst.startAt

    // Idle CPU: cpuTime delta across the headless Edge process group over a quiet window.
    await sleep(600)
    const infoA = await cdp.send('SystemInfo.getProcessInfo')
    const idleStart = performance.now()
    await sleep(IDLE_WINDOW_MS)
    const idleWallMs = performance.now() - idleStart
    const infoB = await cdp.send('SystemInfo.getProcessInfo')
    const before = new Map((infoA.processInfo || []).map(p => [p.id, p.cpuTime]))
    let cpuSeconds = 0
    for (const proc of infoB.processInfo || []) {
      const prev = before.get(proc.id)
      if (typeof prev === 'number' && typeof proc.cpuTime === 'number') cpuSeconds += Math.max(0, proc.cpuTime - prev)
    }
    const idleCpu = {
      windowMs: round(idleWallMs, 1),
      cpuSeconds: round(cpuSeconds, 3),
      percentOfOneCore: round((cpuSeconds / (idleWallMs / 1000)) * 100, 3),
      processCount: (infoB.processInfo || []).length,
      method: 'CDP SystemInfo.getProcessInfo cpuTime delta summed over all Edge processes after settle; percent of one logical CPU'
    }

    // Memory: page JS heap from CDP Performance metrics plus OS working set for the temporary profile.
    const {metrics} = await page('Performance.getMetrics')
    const metric = Object.fromEntries(metrics.map(m => [m.name, m.value]))
    const workingSet = workingSetForTag(profileTag)
    if (workingSet.count === 0) browserMetricsNote = 'No Edge processes matched the temporary profile tag for working-set measurement.'
    const memory = {
      jsHeapUsedBytes: metric.JSHeapUsedSize ?? null,
      jsHeapTotalBytes: metric.JSHeapTotalSize ?? null,
      browserWorkingSetBytes: workingSet.workingSetBytes,
      processCount: workingSet.count,
      workingSetError: workingSet.error || browserMetricsNote || null,
      method: 'CDP Performance.getMetrics JSHeapUsedSize/JSHeapTotalSize after idle; Edge working set summed from Win32_Process WorkingSetSize for processes tagged with the temporary profile'
    }

    const gpui = probeGpui()
    const result = {
      schema: 'deebuff.ui-perf/1',
      card: CARD,
      fictional: true,
      generatedAt: new Date().toISOString(),
      command: 'node experiments/ui/run.mjs',
      node: process.version,
      hardware,
      edge: {product: version.product, revision: version.revision, jsVersion: version.jsVersion, executable: 'msedge.exe'},
      workload: {
        thumbnails: THUMB_COUNT,
        thumbnailsLoaded: ready.images,
        imageErrors: ready.imageErrors,
        burstEvents: WORKLOAD.burstEvents,
        burstIntervalMs: WORKLOAD.burstIntervalMs,
        clicks: WORKLOAD.clicks,
        viewport: {width: Math.round(timing.innerWidth), height: Math.round(timing.innerHeight)}
      },
      web: {
        status: 'measured',
        metrics: {
          coldStartMs: round(coldStartMs, 2),
          launchToAppReadyMs: round(launchToAppReadyMs, 2),
          fcpEntry: fcpEntry.name,
          fcpMs: round(fcpEntry.startTime, 2),
          domContentLoadedMs: timing.nav ? round(timing.nav.domContentLoadedEventEnd, 2) : null,
          loadMs: timing.nav ? round(timing.nav.loadEventEnd, 2) : null,
          clickToPaintMs: {
            n: clickSummary.n,
            min: round(clickSummary.min, 3),
            p50: round(clickSummary.p50, 3),
            p95: round(clickSummary.p95, 3),
            max: round(clickSummary.max, 3),
            mean: round(clickSummary.mean, 3),
            samplesMs: latencySamples.map(s => round(s.dt, 3)),
            method: 'CDP trusted mouse clicks on 24 thumbnail tiles and 6 filter buttons; click event start to the second requestAnimationFrame callback after the DOM update'
          },
          idleCpu,
          memory,
          burst: {
            eventsDelivered: burst.events,
            durationMs: round(burstDurationMs, 1),
            frames: frameStats.frames,
            expectedFrameMs: round(frameStats.expectedFrameMs, 3),
            thresholdFactor: frameStats.thresholdFactor,
            droppedFrames: frameStats.droppedFrames,
            droppedPercent: round(frameStats.droppedPercent, 3),
            medianFrameMs: round(frameStats.medianFrameMs, 3),
            p95FrameMs: round(frameStats.p95FrameMs, 3),
            maxFrameMs: round(frameStats.maxFrameMs, 3),
            fpsMean: round(frameStats.fpsMean, 3),
            method: 'requestAnimationFrame interval sampling during the 60-event burst (33 ms interval); a frame is dropped when its interval exceeds 1.5x the median interval of the same window'
          }
        },
        missing: []
      },
      gpui,
      recommendation: {
        choice: 'lightweight web view',
        reason: 'It is the only option with measured values. The GPUI slice was not built or run, so every GPUI metric is missing; under the card rule to choose the simpler option when unmeasured, the lightweight web view wins provisionally. Revisit GPUI only when a runnable slice and its toolchain are available.'
      }
    }

    await closeAndCleanup()
    fs.writeFileSync(path.join(here, 'results.json'), JSON.stringify(result, null, 2) + '\n')
    fs.writeFileSync(path.join(here, 'evidence.md'), renderEvidence(result) + '\n')

    console.log('DB-06 UI performance pilot')
    console.log('  hardware:', hardware.cpuModel, '(' + hardware.logicalProcessors + ' logical processors),', hardware.totalMemoryGiB + ' GiB RAM')
    console.log('  edge:', version.product)
    console.log('  cold start (launch -> FCP):', result.web.metrics.coldStartMs, 'ms; app ready:', result.web.metrics.launchToAppReadyMs, 'ms')
    console.log('  click-to-paint p95:', result.web.metrics.clickToPaintMs.p95, 'ms (p50', result.web.metrics.clickToPaintMs.p50, 'ms, max', result.web.metrics.clickToPaintMs.max, 'ms, n=' + result.web.metrics.clickToPaintMs.n + ')')
    console.log('  idle CPU:', result.web.metrics.idleCpu.percentOfOneCore, '% of one core over', result.web.metrics.idleCpu.windowMs, 'ms')
    console.log('  memory: JS heap', result.web.metrics.memory.jsHeapUsedBytes, 'bytes; Edge working set', result.web.metrics.memory.browserWorkingSetBytes, 'bytes across', result.web.metrics.memory.processCount, 'processes')
    console.log('  dropped frames:', result.web.metrics.burst.droppedFrames, 'of', result.web.metrics.burst.frames, '(' + result.web.metrics.burst.droppedPercent + '%), mean', result.web.metrics.burst.fpsMean, 'fps')
    console.log('  gpui:', gpui.status, '-', gpui.reason)
    console.log('  wrote experiments/ui/results.json and experiments/ui/evidence.md')
    return result

    async function closeAndCleanup() {
      await closeEdge()
      await removeProfile()
    }
  } finally {
    try { await closeEdge() } catch {}
    if (server.listening) server.close()
    cdp?.close()
    await removeProfile()
  }

  async function closeEdge() {
    if (!cdp && !child) return
    try { if (cdp) await Promise.race([cdp.send('Browser.close'), sleep(1500)]) } catch {}
    cdp?.close()
    cdp = null
    let exited = !child || child.exitCode !== null
    if (!exited) {
      exited = await Promise.race([new Promise(resolve => child.once('exit', () => resolve(true))), sleep(2500).then(() => false)])
    }
    if (!exited) {
      try { child.kill() } catch {}
      killTaggedEdge(profileTag)
      await sleep(500)
    }
    child = null
  }

  async function removeProfile() {
    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        fs.rmSync(profileDir, {recursive: true, force: true, maxRetries: 2, retryDelay: 80})
        if (!fs.existsSync(profileDir)) return
      } catch {}
      await sleep(250)
    }
    console.warn('warning: temporary Edge profile was not fully removed:', profileDir)
  }
}

run().catch(error => {
  console.error('DB-06 run failed:', error.message)
  process.exitCode = 1
})
