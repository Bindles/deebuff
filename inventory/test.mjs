import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {discover} from './discover.mjs'

// Synthetic fixture only. Everything lives under the OS temp folder and is removed afterwards.
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'deebuff-inventory-'))
const selected = path.join(base, 'selected')
const unselected = path.join(base, 'unselected')
const hooks = path.join(base, 'empty-hooks')
fs.mkdirSync(selected, {recursive: true})
fs.mkdirSync(unselected, {recursive: true})
fs.mkdirSync(hooks, {recursive: true})

const env = {...process.env}
for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX']) delete env[key]
env.GIT_TERMINAL_PROMPT = '0'
env.GIT_CONFIG_NOSYSTEM = '1'

function g(cwd, ...args) {
  return execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=' + hooks, '-c', 'core.autocrlf=false', ...args], {
    cwd, env, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}
function write(dir, name, text) {
  fs.mkdirSync(dir, {recursive: true})
  fs.writeFileSync(path.join(dir, name), text)
}
function initRepo(dir, {commit = true} = {}) {
  fs.mkdirSync(dir, {recursive: true})
  g(dir, 'init', '-q', '-b', 'main')
  g(dir, 'config', 'user.name', 'Fixture User')
  g(dir, 'config', 'user.email', 'fixture@example.invalid')
  if (commit) {
    write(dir, 'readme.txt', 'fictional fixture\n')
    g(dir, 'add', 'readme.txt')
    g(dir, 'commit', '-qm', 'fixture seed')
  }
}

// Seed repository outside every selected root.
const source = path.join(base, 'source-repo')
initRepo(source)

// alpha: tracked modification, staged rename and one untracked file.
const alpha = path.join(selected, 'alpha')
g(base, 'clone', '-q', '-b', 'main', source, alpha)
write(alpha, 'second.txt', 'second\n')
g(alpha, 'add', 'second.txt')
g(alpha, 'commit', '-qm', 'second')
g(alpha, 'mv', 'second.txt', 'renamed.txt')
fs.appendFileSync(path.join(alpha, 'readme.txt'), 'changed\n')
write(alpha, 'scratch.tmp', 'local only\n')

// Two independent clones of the same history.
g(base, 'clone', '-q', '-b', 'main', source, path.join(selected, 'clone-a'))
g(base, 'clone', '-q', '-b', 'main', source, path.join(selected, 'clone-b'))

// Nested branch work.
const feature = path.join(selected, 'nested', 'team', 'feature-work')
g(base, 'clone', '-q', '-b', 'main', source, feature)
g(feature, 'switch', '-q', '-c', 'feature/demo')
write(feature, 'plan.txt', 'fixture plan\n')
g(feature, 'add', 'plan.txt')
g(feature, 'commit', '-qm', 'fixture feature')

// Detached checkout.
const detached = path.join(selected, 'detached')
g(base, 'clone', '-q', '-b', 'main', source, detached)
g(detached, 'switch', '-q', '--detach', 'HEAD')

// Unborn repository with no commit and no remote.
const unborn = path.join(selected, 'empty-unborn')
initRepo(unborn, {commit: false})

// Clones of an empty repository get a repo identity from their shared origin URL.
const emptySource = path.join(base, 'empty-source')
initRepo(emptySource, {commit: false})
g(base, 'clone', '-q', emptySource, path.join(selected, 'empty-clone-a'))
g(base, 'clone', '-q', emptySource, path.join(selected, 'empty-clone-b'))

// beta: clone with an upstream and one unpushed commit.
const bare = path.join(base, 'remotes', 'origin.git')
fs.mkdirSync(path.dirname(bare), {recursive: true})
g(base, 'init', '-q', '--bare', '-b', 'main', bare)
g(source, 'push', '-q', bare, 'main:main')
const beta = path.join(selected, 'beta')
g(base, 'clone', '-q', bare, beta)
write(beta, 'extra.txt', 'extra\n')
g(beta, 'add', 'extra.txt')
g(beta, 'commit', '-qm', 'fixture extra')

// Skipped and broken folders inside the selected root.
const sshRepo = path.join(selected, '.ssh', 'secret-repo')
initRepo(sshRepo)
const modulesRepo = path.join(selected, 'node_modules', 'pkg-repo')
initRepo(modulesRepo)
const broken = path.join(selected, 'broken')
fs.mkdirSync(broken, {recursive: true})
write(broken, '.git', 'gitdir: missing-target\n')
write(path.join(selected, 'plain'), 'notes.txt', 'not a repository\n')

// Repository outside the selected roots.
g(base, 'clone', '-q', '-b', 'main', source, path.join(unselected, 'hidden-repo'))
const fileRoot = path.join(base, 'not-a-dir.txt')
write(base, 'not-a-dir.txt', 'plain file\n')
const missingRoot = path.join(base, 'missing-folder')

after(() => {
  try { fs.rmSync(base, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}) } catch {}
})

const byPath = (report, relativePath) => report.checkouts.find(item => item.relativePath === relativePath)
const iso = value => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value
const stripTimes = report => report.checkouts.map(({observedAt, ...rest}) => rest)

test('discovers checkouts only under selected roots and emits no private paths', () => {
  const report = discover([selected])
  assert.equal(report.version, 1)
  assert.equal(report.roots.length, 1)
  assert.equal(report.roots[0].status, 'scanned')
  assert.equal(report.roots[0].name, 'selected')
  assert.equal(report.roots[0].checkouts, report.checkouts.length)
  assert.deepEqual(report.checkouts.map(item => item.relativePath).sort(), [
    'alpha', 'beta', 'clone-a', 'clone-b', 'detached',
    'empty-clone-a', 'empty-clone-b', 'empty-unborn', 'nested/team/feature-work'
  ])
  assert.deepEqual(report.errors, [{rootIndex: 0, code: 'invalid-git', scope: 'checkout'}])
  assert.ok(!report.checkouts.some(item => ['hidden-repo', 'secret-repo', 'pkg-repo'].includes(item.name)))
  for (const item of report.checkouts) {
    assert.ok(!path.isAbsolute(item.relativePath))
    assert.ok(!/[A-Za-z]:[\\/]/.test(item.relativePath + item.name))
    assert.equal(item.rootIndex, 0)
  }
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report)

  const json = JSON.stringify(report)
  const username = (() => { try { return os.userInfo().username } catch { return '' } })()
  for (const banned of [base, selected, source, bare, os.homedir(), 'fixture@example.invalid']) {
    assert.ok(!json.includes(banned), 'report must not contain ' + banned)
  }
  if (username.length >= 3) assert.ok(!json.toLowerCase().includes(username.toLowerCase()), 'report must not contain the user name')
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(json), 'report must not contain an email address')
})

test('clones share repoId, keep distinct checkoutIds and survive a move', () => {
  const before = discover([selected])
  const cloneA = byPath(before, 'clone-a')
  const cloneB = byPath(before, 'clone-b')
  const alphaItem = byPath(before, 'alpha')
  assert.match(cloneA.repoId, /^r-[0-9a-f]{20}$/)
  assert.equal(cloneA.repoId, cloneB.repoId)
  assert.equal(cloneA.repoId, alphaItem.repoId)
  for (const item of [cloneA, cloneB, alphaItem]) assert.match(item.checkoutId, /^c-[0-9a-f]{20}$/)
  assert.notEqual(cloneA.checkoutId, cloneB.checkoutId)
  assert.notEqual(cloneA.checkoutId, alphaItem.checkoutId)

  const from = path.join(selected, 'clone-b')
  const to = path.join(selected, 'moved-clone-b')
  fs.renameSync(from, to)
  try {
    const after = discover([selected])
    const moved = byPath(after, 'moved-clone-b')
    assert.ok(moved, 'moved checkout is still discovered')
    assert.equal(moved.checkoutId, cloneB.checkoutId)
    assert.equal(moved.repoId, cloneB.repoId)
    assert.equal(moved.name, 'moved-clone-b')
    assert.ok(!byPath(after, 'clone-b'))
  } finally {
    if (fs.existsSync(to) && !fs.existsSync(from)) fs.renameSync(to, from)
  }
})

test('reports dirty, untracked, branch, upstream and unknown values safely', () => {
  const report = discover([selected])

  const alphaItem = byPath(report, 'alpha')
  assert.equal(alphaItem.branch, 'main')
  assert.equal(alphaItem.detached, false)
  assert.equal(alphaItem.dirty, true)
  assert.equal(alphaItem.untracked, true)
  assert.equal(alphaItem.trackedChanges, 2)
  assert.equal(alphaItem.untrackedFiles, 1)
  assert.equal(alphaItem.upstream, 'origin/main')
  assert.equal(alphaItem.unpushedCommits, 1)
  assert.match(alphaItem.head, /^[0-9a-f]{40}$/)
  assert.ok(iso(alphaItem.lastCommitAt))
  assert.ok(iso(alphaItem.lastActivityAt))
  assert.ok(iso(alphaItem.observedAt))

  const betaItem = byPath(report, 'beta')
  assert.equal(betaItem.branch, 'main')
  assert.equal(betaItem.dirty, false)
  assert.equal(betaItem.untracked, false)
  assert.equal(betaItem.trackedChanges, 0)
  assert.equal(betaItem.untrackedFiles, 0)
  assert.equal(betaItem.upstream, 'origin/main')
  assert.equal(betaItem.unpushedCommits, 1)
  assert.equal(betaItem.repoId, alphaItem.repoId)

  const featureItem = byPath(report, 'nested/team/feature-work')
  assert.equal(featureItem.branch, 'feature/demo')
  assert.equal(featureItem.detached, false)
  assert.equal(featureItem.dirty, false)
  assert.equal(featureItem.untracked, false)
  assert.equal(featureItem.upstream, null)
  assert.equal(featureItem.unpushedCommits, null)
  assert.equal(featureItem.repoId, alphaItem.repoId)

  const detachedItem = byPath(report, 'detached')
  assert.equal(detachedItem.branch, null)
  assert.equal(detachedItem.detached, true)
  assert.match(detachedItem.head, /^[0-9a-f]{40}$/)

  const unbornItem = byPath(report, 'empty-unborn')
  assert.equal(unbornItem.branch, 'main')
  assert.equal(unbornItem.head, null)
  assert.equal(unbornItem.repoId, null)
  assert.equal(unbornItem.unpushedCommits, null)
  assert.equal(unbornItem.lastCommitAt, null)
  assert.equal(unbornItem.dirty, false)
  assert.equal(unbornItem.untracked, false)
  assert.match(unbornItem.checkoutId, /^c-[0-9a-f]{20}$/)

  const emptyA = byPath(report, 'empty-clone-a')
  const emptyB = byPath(report, 'empty-clone-b')
  assert.equal(emptyA.head, null)
  assert.match(emptyA.repoId, /^u-[0-9a-f]{20}$/)
  assert.equal(emptyA.repoId, emptyB.repoId)
  assert.notEqual(emptyA.checkoutId, emptyB.checkoutId)

  // Replay: same state gives the same checkouts and identifiers.
  const again = discover([selected])
  assert.deepEqual(stripTimes(again), stripTimes(report))
})

test('skips sensitive folders, refuses private roots and handles missing or broken roots', () => {
  const report = discover([selected, missingRoot, fileRoot, path.join(selected, '.ssh'), os.homedir(), path.join(selected, 'nested')])
  assert.deepEqual(report.roots.map(root => root.status), ['scanned', 'missing', 'not-directory', 'refused', 'refused', 'scanned'])
  const codes = report.errors.map(error => error.code)
  for (const code of ['missing', 'not-directory', 'refused-sensitive', 'refused-home', 'invalid-git']) assert.ok(codes.includes(code), 'expected error code ' + code)
  assert.equal(report.checkouts.length, 9)
  assert.equal(new Set(report.checkouts.map(item => item.checkoutId)).size, report.checkouts.length)
  assert.equal(report.roots[5].checkouts, 0, 'overlapping root does not duplicate an already found checkout')
  assert.ok(!report.checkouts.some(item => ['hidden-repo', 'secret-repo', 'pkg-repo'].includes(item.name)))

  const secret = discover([sshRepo, path.join(selected, '.ssh')])
  assert.deepEqual(secret.roots.map(root => root.status), ['refused', 'refused'])
  assert.ok(secret.errors.every(error => error.code === 'refused-sensitive' && error.scope === 'root'))
  assert.equal(secret.checkouts.length, 0)

  assert.throws(() => discover('not-an-array'), TypeError)
  assert.throws(() => discover(['']), TypeError)
})

test('depth and checkout caps mark truncated output', () => {
  const shallow = discover([selected], {maxDepth: 1})
  assert.ok(!byPath(shallow, 'nested/team/feature-work'))
  assert.ok(byPath(shallow, 'alpha'))
  assert.equal(shallow.roots[0].truncated, true)

  const capped = discover([selected, unselected], {maxCheckouts: 2})
  assert.equal(capped.checkouts.length, 2)
  assert.equal(capped.roots[0].truncated, true)
  assert.equal(capped.roots[1].status, 'skipped')
  assert.ok(capped.errors.some(error => error.code === 'checkout-limit' && error.rootIndex === 1))
})
