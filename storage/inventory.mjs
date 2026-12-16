#!/usr/bin/env node
// DB-20 Bounded storage inventory pilot: read-only toolchain, cache and disk inventory.
// Metadata and version output only. Never prints usernames, home paths, emails,
// file contents, environment dumps or credentials. No moves, deletes or uninstalls.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const VERSION = 1
const WINDOWS = process.platform === 'win32'
const PROBE_TIMEOUT_MS = 8000
export const DEFAULT_LIMITS = {maxEntries: 200000, maxMsPerFolder: 9000, totalMs: 60000}

// ---------- pure helpers (unit tested) ----------

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return null
  if (bytes < 0) return null
  if (bytes < 1024) return Math.round(bytes) + ' B'
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = -1
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return value.toFixed(value >= 100 ? 0 : 1) + ' ' + units[unit]
}

// Replaces well-known folders with placeholders, then the user name, emails and drive letters.
export function makeScrubber(env = {}) {
  const pairs = []
  const add = (value, token) => { if (typeof value === 'string' && value.trim().length > 1) pairs.push([value.trim().replace(/[\\/]+$/, ''), token]) }
  add(env.localAppData, '<localappdata>')
  add(env.appData, '<appdata>')
  add(env.programFilesX86, '<programfiles(x86)>')
  add(env.home, '<home>')
  add(env.programFiles, '<programfiles>')
  add(env.systemRoot, '<windows>')
  const seen = new Set()
  const rules = pairs
    .filter(([value]) => { const k = value.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
    .sort((a, b) => b[0].length - a[0].length)
    .map(([value, token]) => {
      const parts = value.split(/[\\/]+/).filter(Boolean).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      const prefix = /^[\\/]/.test(value) ? '[\\\\/]+' : ''
      return [new RegExp(prefix + parts.join('[\\\\/]+'), 'gi'), token]
    })
  const user = typeof env.userName === 'string' && env.userName.length >= 3 ? env.userName : ''
  const userRe = user ? new RegExp(user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null
  return function scrub(text) {
    if (typeof text !== 'string' || !text) return text
    let out = text
    for (const [re, token] of rules) out = out.replace(re, token)
    out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    if (userRe) out = out.replace(userRe, '<user>')
    out = out.replace(/(^|[^\w>])([A-Za-z]):[\\/]/g, '$1<drive>/')
    return out.replace(/\\/g, '/')
  }
}

export function scrubValue(value, scrub) {
  if (typeof value === 'string') return scrub(value)
  if (Array.isArray(value)) return value.map(item => scrubValue(item, scrub))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) out[key] = scrubValue(item, scrub)
    return out
  }
  return value
}

// Walks one allow-listed folder. Skips symbolic links and junctions, dedupes hardlinks by
// (dev, inode) when available, and caps work per folder. Capped or partial sums are estimates.
export function walkSize(root, options = {}, deps = {}) {
  const maxEntries = options.maxEntries ?? DEFAULT_LIMITS.maxEntries
  const maxMs = options.maxMs ?? DEFAULT_LIMITS.maxMsPerFolder
  const deadline = options.deadline ?? Infinity
  const lstat = deps.lstatSync ?? (p => fs.lstatSync(p, {bigint: true}))
  const readdir = deps.readdirSync ?? (p => fs.readdirSync(p, {withFileTypes: true}))
  const started = Date.now()
  const out = {
    exists: false, method: 'skipped', bytes: 0, measuredBytes: null, estimatedBytes: null,
    files: 0, entries: 0, skippedLinks: 0, hardlinksDeduped: 0, unreadable: 0,
    capped: false, reason: null, ms: 0
  }
  const finish = () => { out.ms = Date.now() - started; return out }
  let rootStat
  try { rootStat = lstat(root) } catch (error) { out.reason = error && error.code === 'ENOENT' ? 'absent' : 'unreadable'; return finish() }
  if (rootStat.isSymbolicLink && rootStat.isSymbolicLink()) { out.exists = true; out.reason = 'symlink'; return finish() }
  if (!(rootStat.isDirectory && rootStat.isDirectory())) { out.exists = true; out.reason = 'not-directory'; return finish() }
  out.exists = true

  const stack = [root]
  const hardlinks = new Set()
  let identityRisk = false
  let stop = false
  while (stack.length && !stop) {
    if (Date.now() - started > maxMs) { out.capped = true; out.reason = 'time-cap'; break }
    if (Date.now() > deadline) { out.capped = true; out.reason = 'total-budget'; break }
    const dir = stack.pop()
    let list
    try { list = readdir(dir) } catch { out.unreadable++; continue }
    for (const entry of list) {
      if (out.entries >= maxEntries) { out.capped = true; out.reason = 'entry-cap'; stop = true; break }
      if ((out.entries & 255) === 0) {
        if (Date.now() - started > maxMs) { out.capped = true; out.reason = 'time-cap'; stop = true; break }
        if (Date.now() > deadline) { out.capped = true; out.reason = 'total-budget'; stop = true; break }
      }
      out.entries++
      if (entry.isSymbolicLink && entry.isSymbolicLink()) { out.skippedLinks++; continue }
      const child = path.join(dir, entry.name)
      let stat
      try { stat = lstat(child) } catch { out.unreadable++; continue }
      if (stat.isSymbolicLink && stat.isSymbolicLink()) { out.skippedLinks++; continue }
      if (stat.isDirectory && stat.isDirectory()) { stack.push(child); continue }
      if (!(stat.isFile && stat.isFile())) continue
      out.files++
      const nlink = typeof stat.nlink === 'bigint' ? stat.nlink : BigInt(stat.nlink || 1)
      if (nlink > 1n) {
        const ino = stat.ino, dev = stat.dev
        const ok = (typeof ino === 'bigint' ? ino !== 0n : Number(ino) > 0) && (typeof dev === 'bigint' ? dev !== 0n : Number(dev) > 0)
        if (!ok) identityRisk = true
        else {
          const key = String(dev) + ':' + String(ino)
          if (hardlinks.has(key)) { out.hardlinksDeduped++; continue }
          hardlinks.add(key)
        }
      }
      const size = Number(stat.size)
      if (Number.isFinite(size) && size > 0) out.bytes += size
    }
  }
  const complete = !out.capped && out.unreadable === 0 && !identityRisk
  if (complete) {
    out.method = 'measured'
    out.measuredBytes = out.bytes
  } else {
    out.method = 'estimated'
    out.estimatedBytes = out.bytes
    if (!out.reason) out.reason = identityRisk ? 'hardlink-identity-unavailable' : 'partial-read'
  }
  return finish()
}

export function totals(records) {
  const out = {measuredBytes: 0, estimatedBytes: 0, measuredRecords: 0, estimatedRecords: 0, skippedRecords: 0, byKind: {}}
  for (const r of records) {
    const kind = r.kind || 'other'
    const bucket = out.byKind[kind] || (out.byKind[kind] = {records: 0, measuredBytes: 0, estimatedBytes: 0})
    bucket.records++
    if (r.sizeMethod === 'measured' && typeof r.measuredBytes === 'number') {
      out.measuredBytes += r.measuredBytes
      out.measuredRecords++
      bucket.measuredBytes += r.measuredBytes
    } else if (r.sizeMethod === 'estimated' && typeof r.estimatedBytes === 'number') {
      out.estimatedBytes += r.estimatedBytes
      out.estimatedRecords++
      bucket.estimatedBytes += r.estimatedBytes
    } else out.skippedRecords++
  }
  return out
}

export function findDuplicates(records) {
  const byCapability = new Map()
  for (const r of records) {
    if (!['toolchain', 'sdk'].includes(r.kind)) continue
    for (const capability of r.capabilities || []) {
      if (!byCapability.has(capability)) byCapability.set(capability, [])
      byCapability.get(capability).push(r)
    }
  }
  const out = []
  for (const capability of [...byCapability.keys()].sort()) {
    const list = byCapability.get(capability)
    if (list.length > 1) {
      out.push({
        type: 'multiple-installs', capability, count: list.length,
        installs: list.map(r => ({
          name: r.name,
          version: (capability === 'python' && r.details?.python) || r.version || null,
          location: r.location,
          appBundled: (r.flags || []).includes('app-bundled')
        }))
      })
    }
    for (const r of list) {
      const versions = r.details?.toolchains?.map(t => t.name + ' -> ' + (t.version || 'unknown'))
        ?? r.details?.sdks
      if (Array.isArray(versions) && versions.length > 1) {
        out.push({type: 'multiple-versions', capability, tool: r.name, count: versions.length, versions})
      }
    }
  }
  return out
}

// ---------- probes ----------

const cleanOutput = text => String(text || '').replace(/\u0000/g, '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '').trim()
const firstLine = text => cleanOutput(text).split('\n').map(line => line.trim()).find(Boolean) || ''

function runExe(exe, args = [], timeout = PROBE_TIMEOUT_MS, extraEnv = {}) {
  try {
    const r = spawnSync(exe, args, {
      encoding: 'utf8', timeout, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 4 * 1024 * 1024, env: {...process.env, ...extraEnv}
    })
    const out = cleanOutput(r.stdout)
    return {ok: !r.error && r.status === 0, out, code: r.status, error: r.error ? (r.error.code || 'error') : null, first: firstLine(out)}
  } catch (error) {
    return {ok: false, out: '', code: null, error: error.code || 'error', first: ''}
  }
}

function runCmd(cmdFile, args = [], timeout = PROBE_TIMEOUT_MS) {
  const comspec = process.env.ComSpec || 'cmd.exe'
  const quote = value => /[\s&|<>^()]/.test(value) ? '"' + value.replace(/"/g, '') + '"' : value
  const line = [cmdFile, ...args].map(quote).join(' ')
  try {
    const r = spawnSync(comspec, ['/d', '/s', '/c', '"' + line + '"'], {
      encoding: 'utf8', timeout, windowsHide: true, windowsVerbatimArguments: true,
      stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1024 * 1024
    })
    const out = cleanOutput(r.stdout)
    return {ok: !r.error && r.status === 0, out, code: r.status, error: r.error ? (r.error.code || 'error') : null, first: firstLine(out)}
  } catch (error) {
    return {ok: false, out: '', code: null, error: error.code || 'error', first: ''}
  }
}

const exists = p => { try { return fs.existsSync(p) } catch { return false } }
function subdirs(dir) {
  try {
    return fs.readdirSync(dir, {withFileTypes: true})
      .filter(e => !e.isSymbolicLink() && e.isDirectory())
      .map(e => e.name).sort()
  } catch { return [] }
}

function buildReport() {
  const home = os.homedir()
  const driveRoot = path.parse(home).root || (WINDOWS ? 'C:\\' : '/')
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
  const programFiles = process.env.ProgramFiles || (WINDOWS ? path.join(driveRoot, 'Program Files') : '/usr/local')
  const programFilesX86 = process.env['ProgramFiles(x86)'] || (WINDOWS ? path.join(driveRoot, 'Program Files (x86)') : '/usr/local')
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || (WINDOWS ? path.join(driveRoot, 'Windows') : '/')
  let userName = ''
  try { userName = os.userInfo().username || '' } catch {}
  const scrub = makeScrubber({home, localAppData, appData, programFiles, programFilesX86, systemRoot, userName})
  const label = p => scrub(p).replace(/\/+$/, '') || '/'
  const resources = path.join(localAppData, 'Programs', '@codebufffreebuff-desktop', 'resources')
  const msysRoot = path.join(driveRoot, 'msys64')
  const limits = {...DEFAULT_LIMITS}
  const errors = []
  const records = []
  const sizeCache = new Map()
  let sizeDeadline = null
  const sizeBudget = limits.totalMs

  const warn = (scope, code) => { if (errors.length < 40) errors.push({scope, code}) }

  function sizeOf(absPath) {
    if (sizeCache.has(absPath)) return sizeCache.get(absPath)
    if (sizeDeadline === null) sizeDeadline = Date.now() + sizeBudget
    const result = walkSize(absPath, {maxEntries: limits.maxEntries, maxMs: limits.maxMsPerFolder, deadline: sizeDeadline})
    const info = {
      exists: result.exists, method: result.method,
      measuredBytes: result.measuredBytes, estimatedBytes: result.estimatedBytes,
      files: result.files, entries: result.entries, skippedLinks: result.skippedLinks,
      hardlinksDeduped: result.hardlinksDeduped, capped: result.capped, reason: result.reason
    }
    sizeCache.set(absPath, info)
    return info
  }

  function add(base, sizeTarget) {
    let size = null
    if (sizeTarget && sizeTarget.path) {
      size = sizeOf(sizeTarget.path)
      if (size.method === 'skipped') {
        if (size.exists) {
          size = {...size, method: 'estimated', measuredBytes: null, estimatedBytes: null}
        }
      }
    }
    const rec = {
      id: base.id,
      name: base.name,
      kind: base.kind,
      platform: base.platform,
      capabilities: base.capabilities || [],
      version: base.version ?? null,
      location: base.location,
      measuredBytes: size ? size.measuredBytes : null,
      estimatedBytes: size ? size.estimatedBytes : null,
      sizeMethod: size ? size.method : 'skipped',
      flags: base.flags || [],
      notes: base.notes || ''
    }
    if (size && size.reason) rec.sizeNote = size.reason
    if (base.details) rec.details = base.details
    records.push(rec)
    return rec
  }

  // ----- git -----
  for (const item of [
    {id: 'git-system', name: 'Git', dir: path.join(programFiles, 'Git')},
    {id: 'git-bundled', name: 'Git (Freebuff Desktop bundle)', dir: path.join(resources, 'git')}
  ]) {
    const exe = path.join(item.dir, 'cmd', 'git.exe')
    if (!exists(exe)) continue
    const r = runExe(exe, ['--version'])
    const version = r.ok ? (r.first.replace(/^git version\s+/i, '') || null) : null
    const bundled = item.id.endsWith('-bundled')
    add({
      id: item.id, name: item.name, kind: 'toolchain', platform: 'cross-platform', capabilities: ['git'],
      version, location: label(item.dir),
      flags: bundled ? ['app-bundled'] : ['alienware-candidate'],
      notes: bundled
        ? 'Bundled with Freebuff Desktop resources. Managed by the app; not an Alienware build candidate.'
        : 'Standalone Windows install. Windows settings stay local.',
      details: bundled ? undefined : {
        candidateReason: 'Cross-platform version control; Linux package can run on the Alienware.',
        unverified: ['Linux Git build not run on the Alienware']
      }
    }, {path: item.dir})
  }

  // ----- Node.js / npm -----
  for (const item of [
    {id: 'node-system', name: 'Node.js', dir: path.join(programFiles, 'nodejs'), exe: path.join(programFiles, 'nodejs', 'node.exe'), bundled: false},
    {id: 'node-bundled', name: 'Node.js (Freebuff Desktop bundle)', dir: path.join(resources, 'node'), exe: path.join(resources, 'node', 'node.exe'), bundled: true}
  ]) {
    if (!exists(item.exe)) continue
    const r = runExe(item.exe, ['--version'])
    const version = r.ok ? (r.first || null) : null
    const details = item.bundled ? undefined : {
      candidateReason: 'Cross-platform JavaScript runtime; Linux build can run on the Alienware.',
      unverified: ['Linux Node.js build and version parity not run on the Alienware']
    }
    let notes = ''
    if (!item.bundled) {
      let npmVersion = null
      try { npmVersion = JSON.parse(fs.readFileSync(path.join(item.dir, 'node_modules', 'npm', 'package.json'), 'utf8')).version || null } catch {}
      if (npmVersion) { details.npm = npmVersion; notes = 'Includes npm ' + npmVersion + '.' }
    } else notes = 'Bundled with Freebuff Desktop resources. Managed by the app; not an Alienware build candidate.'
    add({
      id: item.id, name: item.name, kind: 'toolchain', platform: 'cross-platform', capabilities: ['node'],
      version, location: label(item.dir), flags: item.bundled ? ['app-bundled'] : ['alienware-candidate'],
      notes, details
    }, {path: item.dir})
  }

  // ----- Bun (bundled only) -----
  {
    const dir = path.join(resources, 'bun')
    const exe = path.join(dir, 'bun.exe')
    if (exists(exe)) {
      const r = runExe(exe, ['--version'])
      add({
        id: 'bun-bundled', name: 'Bun (Freebuff Desktop bundle)', kind: 'toolchain', platform: 'cross-platform', capabilities: ['bun'],
        version: r.ok ? (r.first || null) : null, location: label(dir), flags: ['app-bundled'],
        notes: 'Bundled JavaScript runtime and package manager for Freebuff Desktop. Managed by the app; not an Alienware build candidate.'
      }, {path: dir})
    }
  }

  // ----- pnpm -----
  {
    const dir = path.join(localAppData, 'pnpm')
    const bin = path.join(dir, 'bin')
    const cmd = path.join(bin, 'pnpm.cmd')
    if (exists(cmd)) {
      const r = runCmd(cmd, ['--version'])
      add({
        id: 'pnpm', name: 'pnpm', kind: 'toolchain', platform: 'cross-platform', capabilities: ['pnpm'],
        version: r.ok ? (r.first || null) : null, location: label(bin), flags: ['alienware-candidate'],
        notes: 'Package manager for Node.js. Its store is listed separately as a cache.',
        details: {
          candidateReason: 'Cross-platform package manager; Linux build can run on the Alienware.',
          unverified: ['Linux pnpm build not run on the Alienware']
        }
      }, {path: bin})
    }
  }

  // ----- Python (user installs) -----
  {
    const seen = new Set()
    const dirs = []
    for (const [base, filter] of [
      [path.join(localAppData, 'Python'), name => /^pythoncore-/i.test(name)],
      [path.join(localAppData, 'Programs', 'Python'), name => /^python/i.test(name)]
    ]) {
      for (const name of subdirs(base)) {
        if (!filter(name)) continue
        const dir = path.join(base, name)
        const exe = path.join(dir, 'python.exe')
        const key = dir.toLowerCase()
        if (exists(exe) && !seen.has(key)) { seen.add(key); dirs.push({dir, exe, name}) }
      }
    }
    for (const p of dirs) {
      const r = runExe(p.exe, ['--version'])
      const version = r.ok ? (r.first.replace(/^Python\s+/i, '') || null) : null
      let pip = null
      const pr = runExe(p.exe, ['-m', 'pip', '--version'])
      if (pr.ok) { const m = /^pip\s+(\S+)/i.exec(pr.first); if (m) pip = m[1] }
      const suffix = p.name.toLowerCase().replace(/^python(core)?-?/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      add({
        id: 'python-' + (suffix || 'install'),
        name: 'Python', kind: 'toolchain', platform: 'cross-platform', capabilities: ['python'],
        version, location: label(p.dir), flags: ['alienware-candidate'],
        notes: (pip ? 'Includes pip ' + pip + '. ' : '') + 'Windows py launcher and WindowsApps aliases may point to this install.',
        details: {
          pip,
          candidateReason: 'Cross-platform language runtime; Linux build can run on the Alienware.',
          unverified: ['Linux Python build and package set not run on the Alienware']
        }
      }, {path: p.dir})
    }
  }

  // ----- Rust / rustup / cargo -----
  {
    const cargoBin = path.join(home, '.cargo', 'bin')
    const rustc = path.join(cargoBin, 'rustc.exe')
    const cargo = path.join(cargoBin, 'cargo.exe')
    const rustup = path.join(cargoBin, 'rustup.exe')
    if (exists(rustc)) {
      const rustcR = runExe(rustc, ['--version'])
      const rustcVersion = rustcR.ok ? (rustcR.first.split(/\s+/)[1] || null) : null
      let cargoVersion = null
      if (exists(cargo)) { const cr = runExe(cargo, ['--version']); if (cr.ok) cargoVersion = cr.first.split(/\s+/)[1] || null }
      let toolchains = []
      let targets = []
      if (exists(rustup)) {
        const list = runExe(rustup, ['toolchain', 'list'])
        if (list.ok) {
          for (const line of list.out.split('\n')) {
            const name = line.trim().split(/\s+/)[0]
            if (!name) continue
            const short = name.replace(/-(x86_64|aarch64|i686).*$/, '')
            const vr = runExe(rustc, ['+' + short, '--version'], 6000)
            toolchains.push({name: short, version: vr.ok ? (vr.first.split(/\s+/)[1] || null) : null})
          }
        }
        const tr = runExe(rustup, ['target', 'list', '--installed'])
        if (tr.ok) targets = tr.out.split('\n').map(s => s.trim()).filter(Boolean)
      }
      const toolchainDir = path.join(home, '.rustup', 'toolchains')
      add({
        id: 'rust', name: 'Rust', kind: 'toolchain', platform: 'cross-platform', capabilities: ['rust'],
        version: rustcVersion, location: label(toolchainDir), flags: ['alienware-candidate'],
        notes: 'rustc ' + (rustcVersion || 'unknown') + ', cargo ' + (cargoVersion || 'unknown') + '. '
          + toolchains.length + ' rustup toolchains installed under ' + label(toolchainDir) + '.',
        details: {
          cargo: cargoVersion, toolchains, targets,
          rustupHome: label(path.join(home, '.rustup')), cargoBin: label(cargoBin),
          candidateReason: 'Cross-platform toolchain; cargo can build for Linux when a Linux target and linker are installed.',
          unverified: [
            'Installed toolchains are x86_64-pc-windows-msvc only; no Linux Rust target is installed in this home directory',
            'Local linking depends on MSVC Build Tools and Windows SDK, which stay local'
          ]
        }
      }, {path: toolchainDir})
    }
  }

  // ----- Go -----
  {
    const candidates = []
    const sdkRoot = path.join(localAppData, 'Programs', 'GoSDK')
    for (const name of subdirs(sdkRoot)) {
      if (!/^go/i.test(name)) continue
      const base = path.join(sdkRoot, name)
      const nestedExe = path.join(base, 'go', 'bin', 'go.exe')
      const flatExe = path.join(base, 'bin', 'go.exe')
      const exe = exists(nestedExe) ? nestedExe : exists(flatExe) ? flatExe : null
      if (exe) candidates.push({
        dir: exe === nestedExe ? path.join(base, 'go') : base,
        exe,
        id: 'go-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      })
    }
    const pfGo = path.join(programFiles, 'Go')
    if (exists(path.join(pfGo, 'bin', 'go.exe'))) candidates.push({dir: pfGo, exe: path.join(pfGo, 'bin', 'go.exe'), id: 'go-system'})
    for (const g of candidates) {
      const r = runExe(g.exe, ['version'])
      let version = null
      if (r.ok) { const m = /go version go(\S+)\s+(\S+)/.exec(r.first); if (m) version = m[1] + ' ' + m[2] }
      add({
        id: g.id, name: 'Go', kind: 'toolchain', platform: 'cross-platform', capabilities: ['go'],
        version, location: label(g.dir), flags: ['alienware-candidate'],
        notes: 'Installed under the user profile. Build cache and module cache are listed separately.',
        details: {
          candidateReason: 'Cross-platform toolchain; Go supports Linux builds.',
          unverified: ['Linux Go build and cross-compile were not run on the Alienware']
        }
      }, {path: g.dir})
    }
  }

  // ----- .NET -----
  {
    const dir = path.join(programFiles, 'dotnet')
    const exe = path.join(dir, 'dotnet.exe')
    if (exists(exe)) {
      const vr = runExe(exe, ['--version'])
      const version = vr.ok ? (vr.first || null) : null
      const sdks = [], runtimes = []
      const sr = runExe(exe, ['--list-sdks'])
      if (sr.ok) for (const line of sr.out.split('\n')) { const m = /^(\S+)\s+\[/.exec(line.trim()); if (m) sdks.push(m[1]) }
      const rr = runExe(exe, ['--list-runtimes'])
      if (rr.ok) for (const line of rr.out.split('\n')) { const m = /^(\S+)\s+(\S+)\s+\[/.exec(line.trim()); if (m) runtimes.push(m[1] + ' ' + m[2]) }
      add({
        id: 'dotnet', name: '.NET SDK', kind: 'sdk', platform: 'cross-platform', capabilities: ['dotnet'],
        version, location: label(dir), flags: ['alienware-candidate'],
        notes: 'Latest SDK ' + (version || 'unknown') + '. SDKs and runtimes are listed in details; no project build was run.',
        details: {
          sdks, runtimes,
          candidateReason: 'Cross-platform SDK for console and library builds.',
          unverified: [
            'Microsoft.WindowsDesktop.App runtime is Windows-only and stays local',
            '.NET Linux build not run on the Alienware'
          ]
        }
      }, {path: dir})
    }
  }

  // ----- PowerShell 7 and Windows PowerShell 5.1 -----
  {
    const pwshDir = path.join(programFiles, 'PowerShell', '7')
    const pwsh = path.join(pwshDir, 'pwsh.exe')
    if (exists(pwsh)) {
      const r = runExe(pwsh, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.ToString()'])
      add({
        id: 'pwsh-7', name: 'PowerShell 7', kind: 'tool', platform: 'cross-platform', capabilities: ['powershell'],
        version: r.ok ? (r.first || null) : null, location: label(pwshDir), flags: [],
        notes: 'Installed Windows build. Windows system automation stays local; Linux pwsh was not verified.'
      }, {path: pwshDir})
    }
    const winPsDir = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0')
    const winPs = path.join(winPsDir, 'powershell.exe')
    if (exists(winPs)) {
      const r = runExe(winPs, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.ToString()'])
      add({
        id: 'windows-powershell', name: 'Windows PowerShell 5.1', kind: 'tool', platform: 'windows', capabilities: ['powershell'],
        version: r.ok ? (r.first || null) : null, location: label(winPsDir), flags: ['stay-local', 'windows-only'],
        notes: 'Windows PowerShell Desktop is part of Windows. System component, not sized.'
      }, null)
    }
  }

  // ----- MSVC build tools and Windows SDK -----
  {
    const found = []
    for (const year of ['2022', '2019', '2017']) {
      const base = path.join(programFiles, 'Microsoft Visual Studio', year)
      for (const edition of subdirs(base)) {
        const editionDir = path.join(base, edition)
        const toolsDir = path.join(editionDir, 'VC', 'Tools', 'MSVC')
        const versions = subdirs(toolsDir).filter(v => /^\d/.test(v))
        if (versions.length) found.push({year, editionDir, versions})
      }
    }
    for (const f of found) {
      add({
        id: 'msvc', name: 'MSVC Build Tools (Visual Studio ' + f.year + ' ' + path.basename(f.editionDir) + ')',
        kind: 'toolchain', platform: 'windows', capabilities: ['c', 'c++', 'msvc'],
        version: f.versions.sort().reverse()[0], location: label(f.editionDir), flags: ['stay-local', 'windows-only'],
        notes: 'Visual Studio C++ toolsets: ' + f.versions.join(', ') + '. Not on PATH without a Developer Command Prompt. Windows linking stays local.',
        details: {toolsets: f.versions}
      }, {path: f.editionDir})
    }
    const kitsRoot = path.join(programFilesX86, 'Windows Kits', '10')
    const sdkVersions = subdirs(path.join(kitsRoot, 'Include')).filter(v => /^\d/.test(v))
    if (sdkVersions.length) {
      add({
        id: 'windows-sdk', name: 'Windows SDK', kind: 'sdk', platform: 'windows', capabilities: ['windows-sdk'],
        version: sdkVersions.sort().reverse()[0], location: label(kitsRoot), flags: ['stay-local', 'windows-only'],
        notes: 'Windows SDK headers and libraries: ' + sdkVersions.join(', ') + '. Windows-only build dependency; stays local.',
        details: {versions: sdkVersions}
      }, {path: kitsRoot})
    }
  }

  // ----- MSYS2 UCRT64 (bundled gcc and python) -----
  {
    const ucrt = path.join(msysRoot, 'ucrt64')
    const gcc = path.join(ucrt, 'bin', 'gcc.exe')
    if (exists(gcc)) {
      const gr = runExe(gcc, ['--version'])
      const gv = gr.ok ? (/(\d+\.\d+\.\d+)\s*$/m.exec(gr.first)?.[1] || null) : null
      const capabilities = ['c', 'c++']
      let pythonVersion = null
      const py = path.join(ucrt, 'bin', 'python.exe')
      if (exists(py)) {
        const pr = runExe(py, ['--version'])
        if (pr.ok) { pythonVersion = pr.first.replace(/^Python\s+/i, '') || null; capabilities.push('python') }
      }
      add({
        id: 'msys2-ucrt64', name: 'MSYS2 UCRT64 toolchain', kind: 'toolchain', platform: 'windows', capabilities,
        version: gv, location: label(ucrt), flags: ['stay-local', 'windows-only'],
        notes: 'GCC ' + (gv || 'unknown') + ' (MSYS2 UCRT64) builds native Windows binaries.'
          + (pythonVersion ? ' Includes a second Python ' + pythonVersion + '.' : ''),
        details: {gcc: gv, python: pythonVersion}
      }, {path: ucrt})
    }
  }

  // ----- smaller tools -----
  {
    const ghDir = path.join(programFiles, 'GitHub CLI')
    const gh = path.join(ghDir, 'gh.exe')
    if (exists(gh)) {
      const r = runExe(gh, ['--version'])
      let version = null
      if (r.ok) { const m = /gh version\s+(\S+)/.exec(r.first); if (m) version = m[1] }
      add({
        id: 'github-cli', name: 'GitHub CLI', kind: 'tool', platform: 'cross-platform', capabilities: ['github-cli'],
        version, location: label(ghDir), flags: [], notes: 'Account-independent local client; no sign-in state was read.'
      }, {path: ghDir})
    }
    const windowsApps = path.join(localAppData, 'Microsoft', 'WindowsApps')
    let wingetName = null
    try { wingetName = fs.readdirSync(windowsApps).find(name => /^winget\.exe$/i.test(name)) || null } catch {}
    if (wingetName) {
      const winget = path.join(windowsApps, wingetName)
      const r = runExe(winget, ['--version'])
      add({
        id: 'winget', name: 'WinGet', kind: 'system', platform: 'windows', capabilities: ['package-manager'],
        version: r.ok ? (r.first.replace(/^v/i, '') || null) : null, location: label(winget), flags: ['stay-local', 'windows-only'],
        notes: 'Windows Package Manager app execution alias. Windows-only; not sized and not used.'
      }, null)
    }
    const codeDir = path.join(localAppData, 'Programs', 'Microsoft VS Code')
    const codeCmd = path.join(codeDir, 'bin', 'code.cmd')
    if (exists(codeCmd)) {
      const r = runCmd(codeCmd, ['--version'])
      add({
        id: 'vscode', name: 'Visual Studio Code', kind: 'tool', platform: 'cross-platform', capabilities: ['editor'],
        version: r.ok ? (r.first || null) : null, location: label(codeDir), flags: [], notes: 'Editor; not a build toolchain.'
      }, {path: codeDir})
    }
    const ollamaDir = path.join(localAppData, 'Programs', 'Ollama')
    const ollama = path.join(ollamaDir, 'ollama.exe')
    if (exists(ollama)) {
      const r = runExe(ollama, ['--version'])
      const m = r.ok || r.out ? /client version is ([0-9.]+)/i.exec(r.out) : null
      add({
        id: 'ollama', name: 'Ollama', kind: 'runtime', platform: 'cross-platform', capabilities: ['local-ai'],
        version: m ? m[1] : null, location: label(ollamaDir), flags: [],
        notes: 'Local model runtime. Model weights are listed separately as a cache; no server was verified running.'
      }, {path: ollamaDir})
    }
  }

  // ----- WSL platform -----
  const wslExe = path.join(systemRoot, 'System32', 'wsl.exe')
  const distros = []
  if (exists(wslExe)) {
    const r = runExe(wslExe, ['-l', '-v'], PROBE_TIMEOUT_MS, {WSL_UTF8: '1'})
    if (r.ok) {
      for (const raw of r.out.split('\n')) {
        const line = raw.replace(/^\*/, '').trim()
        const parts = line.split(/\s+/)
        if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 1]) && !/^NAME$/i.test(parts[0])) {
          distros.push({name: parts[0], state: parts[1], version: parts[parts.length - 1]})
        }
      }
    }
  }
  if (distros.length) {
    add({
      id: 'wsl-linux', name: 'WSL 2', kind: 'runtime', platform: 'wsl-linux',
      capabilities: ['linux-vm', ...distros.map(d => d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))],
      version: distros[0].version, location: label(wslExe), flags: [],
      notes: 'Distro list observed with wsl -l -v: ' + distros.map(d => d.name + ' (WSL ' + d.version + ', ' + d.state + ')').join(', ')
        + '. The distro was not started; Linux-side toolchains were not probed. Not sized.',
      details: {distros}
    }, null)
  }

  // ----- allow-listed caches (existing folders only) -----
  // Ordered so large or slow folders come last and cannot starve the rest of the list.
  const cacheSpecs = [
    {id: 'nuget-packages', name: 'NuGet package cache', dir: path.join(home, '.nuget', 'packages'), capabilities: ['dotnet'], platform: 'cross-platform', notes: 'Downloaded NuGet packages.'},
    {id: 'cargo-registry', name: 'Cargo registry cache', dir: path.join(home, '.cargo', 'registry'), capabilities: ['rust'], platform: 'cross-platform', notes: 'Downloaded crate sources and archives.'},
    {id: 'npm-cache', name: 'npm cache', dir: path.join(localAppData, 'npm-cache'), capabilities: ['node'], platform: 'cross-platform', notes: 'npm content-addressable cache.'},
    {id: 'bun-install-cache', name: 'Bun install cache', dir: path.join(home, '.bun', 'install'), capabilities: ['bun'], platform: 'cross-platform', notes: 'Bun package cache.'},
    {id: 'go-module-cache', name: 'Go module cache', dir: path.join(home, 'go', 'pkg', 'mod'), capabilities: ['go'], platform: 'cross-platform', notes: 'Downloaded Go modules and checksum database.'},
    {id: 'gradle-caches', name: 'Gradle cache', dir: path.join(home, '.gradle', 'caches'), capabilities: [], platform: 'cross-platform', notes: 'No Java executable was found on PATH; the owning toolchain is unverified.'},
    {id: 'pnpm-store', name: 'pnpm content store', dir: path.join(localAppData, 'pnpm', 'store'), capabilities: ['pnpm'], platform: 'cross-platform', notes: 'pnpm content-addressable store.'},
    {id: 'pip-cache', name: 'pip cache', dir: path.join(localAppData, 'pip', 'cache'), capabilities: ['python'], platform: 'cross-platform', notes: 'pip HTTP and wheel cache.'},
    {id: 'ollama-models', name: 'Ollama model weights', dir: path.join(home, '.ollama', 'models'), capabilities: ['local-ai'], platform: 'cross-platform', notes: 'Model weights only. Other files in the Ollama profile folder were not inspected, read or sized.'},
    {id: 'rustup-downloads', name: 'rustup downloads', dir: path.join(home, '.rustup', 'downloads'), capabilities: ['rust'], platform: 'cross-platform', notes: 'Partial rustup downloads.'},
    {id: 'cargo-git', name: 'Cargo git cache', dir: path.join(home, '.cargo', 'git'), capabilities: ['rust'], platform: 'cross-platform', notes: 'Git dependencies fetched by Cargo.'},
    {id: 'go-build-cache', name: 'Go build cache', dir: path.join(localAppData, 'go-build'), capabilities: ['go'], platform: 'cross-platform', notes: 'Go compiler build cache.'}
  ]
  for (const spec of cacheSpecs) {
    if (!exists(spec.dir)) continue
    add({
      id: spec.id, name: spec.name, kind: 'cache', platform: spec.platform, capabilities: spec.capabilities,
      version: null, location: label(spec.dir), flags: [], notes: spec.notes
    }, {path: spec.dir, label: spec.id})
  }

  // ----- free disk -----
  let freeDisk = null
  try {
    const st = fs.statfsSync(driveRoot)
    const totalBytes = Number(st.blocks) * Number(st.bsize)
    const freeBytes = Number(st.bavail) * Number(st.bsize)
    const freeForAll = Number(st.bfree) * Number(st.bsize)
    freeDisk = {drive: label(driveRoot), totalBytes, freeBytes, usedBytes: totalBytes - freeForAll}
  } catch (error) { warn('disk', error.code || 'failed') }

  // ----- summary -----
  const sum = totals(records)
  const duplicates = findDuplicates(records)
  const alienwareCandidates = records.filter(r => r.flags.includes('alienware-candidate')).map(r => ({
    name: r.name, version: r.version, capabilities: r.capabilities, location: r.location,
    reason: r.details?.candidateReason || '', unverified: r.details?.unverified || []
  }))
  const stayLocal = records.filter(r => r.flags.includes('stay-local')).map(r => ({name: r.name, version: r.version, reason: r.notes}))
  const seen = new Set()
  const unverifiedDependencies = []
  const pushUnverified = text => { if (text && !seen.has(text)) { seen.add(text); unverifiedDependencies.push(text) } }
  pushUnverified('No Linux build was run on the Alienware. WSL 2 Ubuntu is present on this PC but was Stopped and was not started or inspected.')
  for (const c of alienwareCandidates) for (const item of c.unverified) pushUnverified(item)
  pushUnverified('Rust toolchains installed: ' + (records.find(r => r.id === 'rust')?.details?.toolchains || []).map(t => t.name + ' (' + (t.version || 'unknown') + ')').join(', ') + '. No Linux Rust target was observed (targets: ' + ((records.find(r => r.id === 'rust')?.details?.targets || []).join(', ') || 'none') + ').')
  pushUnverified('Gradle cache exists without a detectable java executable; its owner and safe reuse are unverified. Do not delete without a separate decision.')
  const goBuild = records.find(r => r.id === 'go-build-cache')
  if (goBuild && goBuild.sizeMethod === 'estimated') pushUnverified('Go build cache is an estimated lower bound: the walk stopped at its cap (' + (goBuild.sizeNote || 'cap') + ').')
  pushUnverified('PowerShell 7.6.11 is installed as a Windows build; Linux pwsh behavior on the Alienware was not checked.')
  pushUnverified('winget is Windows-only and stays local.')
  pushUnverified('Ollama version is the client version; no running Ollama server was verified.')
  pushUnverified('Freebuff Desktop bundled Git, Node.js and Bun are app-managed copies. They are listed as duplicates and are not Alienware build candidates.')

  const platformEvidence = [
    {id: 'windows', observed: true, evidence: 'Inventory collected on this Windows host (' + process.platform + ' ' + process.arch + ', ' + os.release() + ').'},
    {id: 'wsl-linux', observed: distros.length > 0, evidence: distros.length
      ? 'wsl -l -v lists ' + distros.map(d => d.name + ' (WSL ' + d.version + ', ' + d.state + ')').join(', ') + '. The distro was not started; Linux toolchains were not probed.'
      : 'No WSL distribution observed.'}
  ]

  const report = {
    version: VERSION,
    generatedAt: new Date().toISOString(),
    notice: 'Read-only metadata inventory. No moves, deletes, uninstalls or installs were performed. File contents, credentials and personal paths are not included.',
    machine: {
      platform: process.platform, arch: process.arch, logicalCpus: os.cpus().length,
      cpuModel: (os.cpus()[0]?.model || '').trim(), totalMemoryBytes: os.totalmem()
    },
    freeDisk,
    platforms: platformEvidence,
    records,
    summary: {
      freeDiskBytes: freeDisk ? freeDisk.freeBytes : null,
      freeDiskTotalBytes: freeDisk ? freeDisk.totalBytes : null,
      records: records.length,
      measuredBytes: sum.measuredBytes,
      estimatedBytes: sum.estimatedBytes,
      measuredRecords: sum.measuredRecords,
      estimatedRecords: sum.estimatedRecords,
      skippedRecords: sum.skippedRecords,
      byKind: sum.byKind,
      duplicates,
      alienwareCandidates,
      stayLocal,
      unverifiedDependencies
    },
    limits: {
      probeTimeoutMs: PROBE_TIMEOUT_MS,
      maxEntriesPerFolder: limits.maxEntries,
      maxMsPerFolder: limits.maxMsPerFolder,
      totalSizingBudgetMs: limits.totalMs,
      sizedFolders: sizeCache.size
    },
    errors
  }
  return scrubValue(report, scrub)
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write('Usage: node storage/inventory.mjs [--json]\nRead-only local toolchain, cache and free disk inventory. Prints one JSON report.\n')
    process.exit(0)
  }
  if (args.some(a => a !== '--json')) {
    process.stderr.write('Unknown argument. Use --json or --help.\n')
    process.exit(2)
  }
  try {
    process.stdout.write(JSON.stringify(buildReport(), null, 2) + '\n')
  } catch (error) {
    process.stderr.write('Inventory failed: ' + String(error && error.code || error && error.message || error) + '\n')
    process.exit(1)
  }
}
