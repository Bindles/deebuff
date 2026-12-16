#!/usr/bin/env node
// DB-22 bounded inventory pilot: read-only, local-only Git discovery under selected roots.
// Never prints absolute paths, home folders, user names, emails or remote URLs.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync, spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const VERSION = 1
export const DEFAULT_MAX_DEPTH = 5
export const DEFAULT_MAX_CHECKOUTS = 500

const WINDOWS = process.platform === 'win32'
const GIT_TIMEOUT_MS = 8000
const GIT_MAX_BUFFER = 8 * 1024 * 1024

// A selected root inside one of these locations is refused. Dot folders are not entered while walking either.
const SENSITIVE_ROOT_SEGMENTS = new Set([
  '.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.config', '.local',
  '.password-store', '.1password', '.bitwarden', '.keepass', '.keepassxc',
  'keychains', 'credentials', 'credential', 'secrets', 'tokens', '.git', '.hg', '.svn'
])

// Folder names skipped while walking selected roots (lowercase). Any name starting with "." is skipped too.
const SKIP_DIRECTORY_NAMES = new Set([
  ...SENSITIVE_ROOT_SEGMENTS,
  'node_modules', 'bower_components', 'venv', '__pycache__', 'appdata', 'library',
  '$recycle.bin', 'system volume information'
])

const GIT_ENV = (() => {
  const env = {...process.env}
  for (const key of [
    'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_CEILING_DIRECTORIES',
    'GIT_DISCOVERY_ACROSS_FILESYSTEM', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT'
  ]) delete env[key]
  env.GIT_OPTIONAL_LOCKS = '0'
  env.GIT_TERMINAL_PROMPT = '0'
  env.GIT_PAGER = 'cat'
  env.LC_ALL = 'C'
  return env
})()

const sha = (...parts) => createHash('sha256').update(parts.join('\0')).digest('hex')
const validOid = value => typeof value === 'string' && /^[0-9a-f]{40,64}$/.test(value)

const USER_NAME = (() => {
  try { return os.userInfo().username || '' } catch { return '' }
})()

function homeDirs() {
  const homes = new Set()
  try { homes.add(fs.realpathSync(os.homedir())) } catch {}
  try { homes.add(os.homedir()) } catch {}
  return [...homes].filter(Boolean).sort((a, b) => b.length - a.length)
}

function replaceAllCI(text, find, replacement) {
  if (!find) return text
  const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(escaped, 'gi'), replacement)
}

// Display labels only. Identifiers and hashes never pass through this.
function scrub(text) {
  if (typeof text !== 'string' || !text) return text
  let out = text
  for (const home of homeDirs()) out = replaceAllCI(out, home, '[home]')
  if (USER_NAME.length >= 3) out = replaceAllCI(out, USER_NAME, 'user')
  return out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
}

function samePath(a, b) {
  return WINDOWS ? a.toLowerCase() === b.toLowerCase() : a === b
}

function git(cwd, args) {
  try {
    const out = execFileSync('git', ['--no-pager', '-c', 'core.fsmonitor=false', ...args], {
      cwd, env: GIT_ENV, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER,
      windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
    })
    return {ok: true, out: out.replace(/\r?\n$/, '')}
  } catch {
    return {ok: false, out: ''}
  }
}

function hasGit() {
  try {
    const probe = spawnSync('git', ['--version'], {env: GIT_ENV, windowsHide: true, encoding: 'utf8'})
    return probe.status === 0
  } catch {
    return false
  }
}

function classifyRoot(input) {
  let real
  try {
    real = fs.realpathSync(path.resolve(input))
  } catch (error) {
    if (error.code === 'ENOENT') return {status: 'missing', code: 'missing'}
    if (error.code === 'ENOTDIR') return {status: 'not-directory', code: 'not-directory'}
    return {status: 'unreadable', code: 'unreadable'}
  }
  try {
    if (!fs.statSync(real).isDirectory()) return {status: 'not-directory', code: 'not-directory'}
  } catch {
    return {status: 'unreadable', code: 'unreadable'}
  }
  for (const home of homeDirs()) {
    const rel = path.relative(real, home)
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) return {status: 'refused', code: 'refused-home'}
  }
  if (samePath(real, path.parse(real).root)) return {status: 'refused', code: 'refused-root'}
  const segments = real.split(/[\\/]+/).filter(Boolean).map(segment => segment.toLowerCase())
  if (segments.some(segment => SENSITIVE_ROOT_SEGMENTS.has(segment))) return {status: 'refused', code: 'refused-sensitive'}
  return {status: 'scanned', real}
}

function isCheckoutDir(dir) {
  try {
    const stat = fs.lstatSync(path.join(dir, '.git'))
    return stat.isDirectory() || stat.isFile()
  } catch {
    return false
  }
}

function normalizeRemote(url) {
  return url
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/@]*@/i, match => match.slice(0, match.indexOf('://') + 3))
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .toLowerCase()
}

function readCheckout(dir, relativePath, rootIndex, cache) {
  const base = git(dir, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir', '--show-toplevel'])
  if (!base.ok) return {error: 'invalid-git'}
  const lines = base.out.split(/\r?\n/).filter(Boolean)
  if (lines.length < 3) return {error: 'invalid-git'}
  const gitDir = path.resolve(dir, lines[0])
  const commonDir = path.resolve(dir, lines[1])
  const top = path.resolve(dir, lines[2])
  let dirReal = dir
  let topReal = top
  try { dirReal = fs.realpathSync(dir) } catch {}
  try { topReal = fs.realpathSync(top) } catch {}
  if (!samePath(dirReal, topReal)) return {error: 'invalid-git'}

  let worktree = 'main'
  try {
    const gReal = fs.realpathSync(gitDir)
    const cReal = fs.realpathSync(commonDir)
    if (!samePath(gReal, cReal)) worktree = path.relative(cReal, gReal).split(path.sep).join('/') || 'linked'
  } catch {}

  let head = null
  let branch = null
  let detached = false
  let upstream = null
  let unpushedCommits = null
  let dirty = null
  let untracked = null
  let trackedChanges = null
  let untrackedFiles = null

  const status = git(dir, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=normal'])
  if (status.ok) {
    let tracked = 0
    let untrackedCount = 0
    let skipNext = false
    for (const token of status.out.split('\0')) {
      if (!token) continue
      if (skipNext) { skipNext = false; continue }
      if (token.startsWith('# ')) {
        if (token.startsWith('# branch.oid ')) {
          const value = token.slice('# branch.oid '.length).trim()
          if (validOid(value)) head = value
        } else if (token.startsWith('# branch.head ')) {
          const value = token.slice('# branch.head '.length)
          if (value === '(detached)') detached = true
          else if (value && value !== '(unknown)') branch = scrub(value)
        } else if (token.startsWith('# branch.upstream ')) {
          const value = token.slice('# branch.upstream '.length).trim()
          if (value) upstream = scrub(value)
        } else if (token.startsWith('# branch.ab ')) {
          const match = /^\+(\d+) -(\d+)$/.exec(token.slice('# branch.ab '.length).trim())
          if (match) unpushedCommits = Number(match[1])
        }
      } else if (token.startsWith('? ')) {
        untrackedCount++
      } else if (token.startsWith('2 ')) {
        tracked++
        skipNext = true
      } else if (token.startsWith('1 ') || token.startsWith('u ')) {
        tracked++
      }
    }
    trackedChanges = tracked
    untrackedFiles = untrackedCount
    dirty = tracked > 0
    untracked = untrackedCount > 0
    if (!upstream) unpushedCommits = null
  }

  // repoId: shared by clones of the same history. Never derived from a folder path.
  let roots = null
  if (head) {
    if (cache.roots.has(head)) roots = cache.roots.get(head)
    else {
      const result = git(dir, ['rev-list', '--max-parents=0', 'HEAD'])
      const list = result.ok ? result.out.split(/\s+/).filter(validOid) : []
      roots = list.length ? [...new Set(list)].sort() : null
      cache.roots.set(head, roots)
    }
  } else {
    const result = git(dir, ['rev-list', '--max-parents=0', '--all'])
    const list = result.ok ? result.out.split(/\s+/).filter(validOid) : []
    roots = list.length ? [...new Set(list)].sort() : null
  }
  let repoId = roots ? 'r-' + sha('deebuff-repo-v1', ...roots).slice(0, 20) : null
  if (!repoId) {
    const remote = git(dir, ['config', '--get', 'remote.origin.url'])
    const url = remote.ok ? remote.out.trim() : ''
    if (url) repoId = 'u-' + sha('deebuff-remote-v1', normalizeRemote(url)).slice(0, 20)
  }

  // checkoutId: repo identity plus a path-free fingerprint of this physical checkout.
  let salt = null
  try {
    const stat = fs.statSync(dir, {bigint: true})
    if (stat.ino !== 0n && stat.dev !== 0n) salt = 'inode:' + stat.dev + ':' + stat.ino
  } catch {}
  if (!salt) {
    let meta = ''
    try {
      const stat = fs.statSync(gitDir, {bigint: true})
      meta = stat.birthtimeNs + ':' + stat.mtimeNs
    } catch {}
    let reflog = ''
    try {
      const first = fs.readFileSync(path.join(gitDir, 'logs', 'HEAD'), 'utf8').split('\n')[0]
      reflog = sha('deebuff-reflog-v1', first).slice(0, 20)
    } catch {}
    salt = 'meta:' + worktree + ':' + meta + ':' + reflog
  }
  const checkoutId = 'c-' + sha('deebuff-checkout-v1', repoId || 'no-repo', worktree, salt).slice(0, 20)

  // Times: unknown stays null.
  let lastCommitAt = null
  if (head) {
    if (!cache.commitTime.has(head)) {
      const result = git(dir, ['show', '-s', '--format=%ct', head])
      const seconds = result.ok && /^\d+$/.test(result.out.trim()) ? Number(result.out.trim()) : null
      cache.commitTime.set(head, seconds === null ? null : new Date(seconds * 1000).toISOString())
    }
    lastCommitAt = cache.commitTime.get(head)
  }
  const times = []
  if (lastCommitAt) times.push(Date.parse(lastCommitAt))
  for (const name of ['index', 'HEAD', 'FETCH_HEAD', path.join('logs', 'HEAD')]) {
    try {
      const stat = fs.statSync(path.join(gitDir, name))
      if (Number.isFinite(stat.mtimeMs)) times.push(stat.mtimeMs)
    } catch {}
  }
  const lastActivityAt = times.length ? new Date(Math.max(...times)).toISOString() : null

  return {
    rootIndex,
    relativePath: scrub(relativePath),
    name: scrub(path.basename(dir)),
    repoId,
    checkoutId,
    branch,
    detached,
    head,
    dirty,
    untracked,
    trackedChanges,
    untrackedFiles,
    upstream,
    unpushedCommits,
    lastCommitAt,
    lastActivityAt,
    observedAt: new Date().toISOString()
  }
}

export function discover(roots, options = {}) {
  if (!Array.isArray(roots) || roots.some(root => typeof root !== 'string' || !root.trim())) {
    throw new TypeError('roots must be an array of non-empty directory paths')
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('options must be an object')
  const maxDepth = Number.isInteger(options.maxDepth) && options.maxDepth >= 0 ? options.maxDepth : DEFAULT_MAX_DEPTH
  const maxCheckouts = Number.isInteger(options.maxCheckouts) && options.maxCheckouts > 0 ? options.maxCheckouts : DEFAULT_MAX_CHECKOUTS
  if (!hasGit()) throw new Error('Git is required on PATH')

  const report = {version: VERSION, generatedAt: new Date().toISOString(), roots: [], checkouts: [], errors: []}
  const seen = new Set()
  const cache = {roots: new Map(), commitTime: new Map()}
  let capReached = false

  for (let rootIndex = 0; rootIndex < roots.length; rootIndex++) {
    const input = roots[rootIndex]
    const info = {
      index: rootIndex,
      name: scrub(path.basename(path.resolve(input)) || 'root'),
      status: 'scanned',
      checkouts: 0,
      truncated: false
    }
    report.roots.push(info)
    if (capReached) {
      info.status = 'skipped'
      report.errors.push({rootIndex, code: 'checkout-limit', scope: 'root'})
      continue
    }
    const classified = classifyRoot(input)
    if (classified.status !== 'scanned') {
      info.status = classified.status
      report.errors.push({rootIndex, code: classified.code, scope: 'root'})
      continue
    }
    info.name = scrub(path.basename(classified.real) || info.name)
    const stack = [{dir: classified.real, rel: '', depth: 0}]
    while (stack.length && !capReached) {
      const current = stack.pop()
      if (isCheckoutDir(current.dir)) {
        const item = readCheckout(current.dir, current.rel, rootIndex, cache)
        if (item.error) {
          report.errors.push({rootIndex, code: item.error, scope: 'checkout'})
        } else if (!seen.has(item.checkoutId)) {
          if (report.checkouts.length >= maxCheckouts) {
            info.truncated = true
            capReached = true
            break
          }
          seen.add(item.checkoutId)
          report.checkouts.push(item)
          info.checkouts++
        }
        // Never walk into a checkout.
        continue
      }
      let entries
      try {
        entries = fs.readdirSync(current.dir, {withFileTypes: true})
      } catch {
        report.errors.push({rootIndex, code: 'unreadable-directory', scope: 'nested'})
        continue
      }
      const children = []
      for (const entry of entries) {
        if (entry.isSymbolicLink() || !entry.isDirectory()) continue
        const lower = entry.name.toLowerCase()
        if (options.exclude?.some(prefix=>lower.startsWith(prefix))) continue
        if (lower.startsWith('.') || SKIP_DIRECTORY_NAMES.has(lower)) continue
        children.push(entry.name)
      }
      children.sort((a, b) => {
        const al = a.toLowerCase()
        const bl = b.toLowerCase()
        return al < bl ? -1 : al > bl ? 1 : a < b ? -1 : a > b ? 1 : 0
      })
      if (current.depth + 1 > maxDepth) {
        if (children.length) info.truncated = true
        continue
      }
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push({
          dir: path.join(current.dir, children[i]),
          rel: current.rel ? current.rel + '/' + children[i] : children[i],
          depth: current.depth + 1
        })
      }
    }
    if (capReached) info.truncated = true
  }
  return report
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const args = process.argv.slice(2)
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    process.stderr.write('Usage: node inventory/discover.mjs <selected-root> [...]\nRead-only local Git discovery. Prints a JSON report without absolute paths.\n')
    process.exit(args.length ? 0 : 2)
  }
  try {
    process.stdout.write(JSON.stringify(discover(args), null, 2) + '\n')
  } catch (error) {
    process.stderr.write(String(error && error.message || error) + '\n')
    process.exit(1)
  }
}
