import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {
  VERSION, DEFAULT_LIMITS, formatBytes, makeScrubber, scrubValue, walkSize, totals, findDuplicates
} from './inventory.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))

test('formatBytes gives readable values and keeps unknown values null', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(1023), '1023 B')
  assert.equal(formatBytes(1024), '1.0 KB')
  assert.equal(formatBytes(1536), '1.5 KB')
  assert.equal(formatBytes(1024 * 1024 * 250), '250 MB')
  assert.equal(formatBytes(1024 ** 4 * 2.5), '2.5 TB')
  assert.equal(formatBytes(null), null)
  assert.equal(formatBytes(undefined), null)
  assert.equal(formatBytes(-1), null)
  assert.equal(formatBytes(NaN), null)
})

test('scrubber replaces known folders, user name, emails and drive letters', () => {
  const scrub = makeScrubber({
    home: 'C:\\Users\\Alice', localAppData: 'C:\\Users\\Alice\\AppData\\Local',
    appData: 'C:\\Users\\Alice\\AppData\\Roaming', programFiles: 'C:\\Program Files',
    programFilesX86: 'C:\\Program Files (x86)', systemRoot: 'C:\\Windows', userName: 'Alice'
  })
  assert.equal(scrub('C:\\Users\\Alice\\.cargo\\registry'), '<home>/.cargo/registry')
  assert.equal(scrub('c:/users/alice/appdata/local/npm-cache/_cacache'), '<localappdata>/npm-cache/_cacache')
  assert.equal(scrub('C:\\Users\\Alice\\AppData\\Roaming\\npm'), '<appdata>/npm')
  assert.equal(scrub('C:\\Program Files (x86)\\Windows Kits\\10'), '<programfiles(x86)>/Windows Kits/10')
  assert.equal(scrub('C:\\Program Files\\Git\\cmd\\git.exe'), '<programfiles>/Git/cmd/git.exe')
  assert.equal(scrub('C:\\WINDOWS\\System32\\wsl.exe'), '<windows>/System32/wsl.exe')
  assert.equal(scrub('C:\\msys64\\ucrt64'), '<drive>/msys64/ucrt64')
  assert.equal(scrub('Alice <alice@example.com>'), '<user> <<email>>')
  assert.equal(scrub('https://example.com/a'), 'https://example.com/a')
  assert.equal(scrub(''), '')
})

test('scrubValue walks nested objects and arrays', () => {
  const scrub = makeScrubber({home: 'C:\\Users\\Bob', userName: 'Bob'})
  const input = {a: 'C:\\Users\\Bob\\x', list: [{note: 'bob@example.com'}], n: 4, ok: true, missing: null}
  const out = scrubValue(input, scrub)
  assert.deepEqual(out, {a: '<home>/x', list: [{note: '<email>'}], n: 4, ok: true, missing: null})
  assert.equal(input.a, 'C:\\Users\\Bob\\x')
})

function fakeFs(tree) {
  const norm = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '')
  const nodes = new Map()
  const children = new Map()
  for (const [rawKey, node] of Object.entries(tree)) {
    const key = norm(rawKey)
    nodes.set(key, node)
    const cut = key.lastIndexOf('/')
    const parent = cut > 0 ? key.slice(0, cut) : '/'
    const name = key.slice(cut + 1)
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(name)
  }
  const seen = node => ({
    isSymbolicLink: () => node.type === 'link',
    isDirectory: () => node.type === 'dir',
    isFile: () => node.type === 'file',
    size: BigInt(node.size ?? 0),
    nlink: BigInt(node.nlink ?? 1),
    ino: BigInt(node.ino ?? 0),
    dev: BigInt(node.dev ?? 0)
  })
  return {
    lstatSync(p) {
      const node = nodes.get(norm(p))
      if (!node) { const error = new Error('missing'); error.code = 'ENOENT'; throw error }
      return seen(node)
    },
    readdirSync(p) {
      const names = children.get(norm(p))
      if (!names) { const error = new Error('missing'); error.code = 'ENOENT'; throw error }
      return names.map(name => {
        const node = nodes.get((norm(p) === '/' ? '' : norm(p)) + '/' + name)
        return {name, ...seen(node)}
      })
    }
  }
}

test('walkSize measures files, skips links and dedupes hardlinks', () => {
  const root = 'R:/root'
  const tree = {
    [root]: {type: 'dir'},
    [root + '/a.txt']: {type: 'file', size: 100},
    [root + '/sub']: {type: 'dir'},
    [root + '/sub/b.txt']: {type: 'file', size: 50},
    [root + '/link']: {type: 'link', size: 999},
    [root + '/h1']: {type: 'file', size: 200, nlink: 2, ino: 7, dev: 3},
    [root + '/h2']: {type: 'file', size: 200, nlink: 2, ino: 7, dev: 3}
  }
  const result = walkSize(root, {}, fakeFs(tree))
  assert.equal(result.exists, true)
  assert.equal(result.method, 'measured')
  assert.equal(result.measuredBytes, 350)
  assert.equal(result.estimatedBytes, null)
  assert.equal(result.files, 4)
  assert.equal(result.skippedLinks, 1)
  assert.equal(result.hardlinksDeduped, 1)
  assert.equal(result.capped, false)
})

test('walkSize skips junctions reported only by lstat', () => {
  const root = 'R:/root'
  const tree = {
    [root]: {type: 'dir'},
    [root + '/real.txt']: {type: 'file', size: 10},
    [root + '/junction']: {type: 'link', size: 777}
  }
  const base = fakeFs(tree)
  const deps = {
    lstatSync: base.lstatSync,
    readdirSync: p => base.readdirSync(p).map(e => ({...e, isSymbolicLink: () => false, isDirectory: () => !/junction/.test(e.name), isFile: () => /real/.test(e.name)}))
  }
  const result = walkSize(root, {}, deps)
  assert.equal(result.method, 'measured')
  assert.equal(result.measuredBytes, 10)
  assert.equal(result.skippedLinks, 1)
})

test('walkSize reports estimates when identity or read access is incomplete', () => {
  const root = 'R:/root'
  const hardNoId = {
    [root]: {type: 'dir'},
    [root + '/a']: {type: 'file', size: 300, nlink: 2},
    [root + '/b']: {type: 'file', size: 300, nlink: 2}
  }
  const risk = walkSize(root, {}, fakeFs(hardNoId))
  assert.equal(risk.method, 'estimated')
  assert.equal(risk.measuredBytes, null)
  assert.equal(risk.estimatedBytes, 600)
  assert.equal(risk.reason, 'hardlink-identity-unavailable')

  const cappedTree = {
    [root]: {type: 'dir'},
    [root + '/a']: {type: 'file', size: 10},
    [root + '/b']: {type: 'file', size: 20},
    [root + '/c']: {type: 'file', size: 40}
  }
  const capped = walkSize(root, {maxEntries: 2}, fakeFs(cappedTree))
  assert.equal(capped.capped, true)
  assert.equal(capped.method, 'estimated')
  assert.equal(capped.measuredBytes, null)
  assert.ok(capped.estimatedBytes > 0 && capped.estimatedBytes < 70)
  assert.equal(capped.reason, 'entry-cap')

  const partialTree = {[root]: {type: 'dir'}, [root + '/ok']: {type: 'file', size: 10}, [root + '/bad']: {type: 'dir'}}
  const partialBase = fakeFs(partialTree)
  const partial = walkSize(root, {}, {
    lstatSync: partialBase.lstatSync,
    readdirSync: p => {
      if (/bad$/.test(String(p).replace(/\\/g, '/'))) { const error = new Error('denied'); error.code = 'EACCES'; throw error }
      return partialBase.readdirSync(p)
    }
  })
  assert.equal(partial.method, 'estimated')
  assert.equal(partial.estimatedBytes, 10)
  assert.equal(partial.unreadable, 1)

  const missing = walkSize('R:/absent', {}, fakeFs({}))
  assert.equal(missing.exists, false)
  assert.equal(missing.method, 'skipped')
  assert.equal(missing.reason, 'absent')
})

test('walkSize on a real temp folder dedupes a hardlink and caps work', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deebuff-storage-test-'))
  try {
    fs.writeFileSync(path.join(dir, 'one.bin'), Buffer.alloc(1234, 1))
    fs.writeFileSync(path.join(dir, 'two.bin'), Buffer.alloc(4321, 2))
    fs.mkdirSync(path.join(dir, 'nested'))
    fs.writeFileSync(path.join(dir, 'nested', 'three.bin'), Buffer.alloc(10, 3))
    let linked = false
    try { fs.linkSync(path.join(dir, 'one.bin'), path.join(dir, 'hard.bin')); linked = true } catch {}
    const result = walkSize(dir, {maxEntries: DEFAULT_LIMITS.maxEntries, maxMs: 5000})
    const expected = 1234 + 4321 + 10
    assert.equal(result.method, 'measured')
    assert.equal(result.measuredBytes, expected)
    assert.equal(result.estimatedBytes, null)
    if (linked) assert.equal(result.hardlinksDeduped, 1)
    const small = walkSize(dir, {maxEntries: 1})
    assert.equal(small.capped, true)
    assert.equal(small.method, 'estimated')
  } finally {
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 50})
  }
})

test('totals separates measured, estimated and skipped records by kind', () => {
  const sum = totals([
    {kind: 'toolchain', sizeMethod: 'measured', measuredBytes: 100, estimatedBytes: null},
    {kind: 'cache', sizeMethod: 'measured', measuredBytes: 200, estimatedBytes: null},
    {kind: 'cache', sizeMethod: 'estimated', measuredBytes: null, estimatedBytes: 50},
    {kind: 'runtime', sizeMethod: 'skipped', measuredBytes: null, estimatedBytes: null}
  ])
  assert.equal(sum.measuredBytes, 300)
  assert.equal(sum.estimatedBytes, 50)
  assert.equal(sum.measuredRecords, 2)
  assert.equal(sum.estimatedRecords, 1)
  assert.equal(sum.skippedRecords, 1)
  assert.deepEqual(sum.byKind.cache, {records: 2, measuredBytes: 200, estimatedBytes: 50})
  assert.deepEqual(sum.byKind.toolchain, {records: 1, measuredBytes: 100, estimatedBytes: 0})
  assert.deepEqual(sum.byKind.runtime, {records: 1, measuredBytes: 0, estimatedBytes: 0})
})

test('findDuplicates finds repeated installs, bundled copies and multiple versions', () => {
  const records = [
    {name: 'Node.js', kind: 'toolchain', capabilities: ['node'], version: 'v26.13.0', location: '<programfiles>/nodejs', flags: ['alienware-candidate'], details: {}},
    {name: 'Node.js (bundle)', kind: 'toolchain', capabilities: ['node'], version: 'v24.22.3', location: '<localappdata>/bundle/node', flags: ['app-bundled']},
    {name: 'Python', kind: 'toolchain', capabilities: ['python'], version: '3.14.7', location: '<home>/py', flags: [], details: {}},
    {name: 'MSYS2 UCRT64', kind: 'toolchain', capabilities: ['c', 'python'], version: '16.2.0', location: '<drive>/msys64', flags: [], details: {python: '3.14.10'}},
    {name: 'Rust', kind: 'toolchain', capabilities: ['rust'], version: '1.100.1', location: '<home>/.rustup', flags: [], details: {toolchains: [{name: 'stable', version: '1.100.1'}, {name: '1.66.1', version: '1.66.1'}]}},
    {name: '.NET SDK', kind: 'sdk', capabilities: ['dotnet'], version: '11.0.101', location: '<programfiles>/dotnet', flags: [], details: {sdks: ['10.0.405', '11.0.101']}},
    {name: 'Git', kind: 'toolchain', capabilities: ['git'], version: '2.56', location: '<programfiles>/Git', flags: [], details: {}}
  ]
  const duplicates = findDuplicates(records)
  const node = duplicates.find(d => d.type === 'multiple-installs' && d.capability === 'node')
  assert.ok(node)
  assert.equal(node.count, 2)
  assert.equal(node.installs.filter(i => i.appBundled).length, 1)
  const python = duplicates.find(d => d.type === 'multiple-installs' && d.capability === 'python')
  assert.ok(python)
  assert.deepEqual(python.installs.map(i => i.version), ['3.14.7', '3.14.10'])
  assert.ok(!duplicates.some(d => d.capability === 'c'))
  assert.ok(!duplicates.some(d => d.capability === 'git'))
  const rust = duplicates.find(d => d.type === 'multiple-versions' && d.capability === 'rust')
  assert.equal(rust.count, 2)
  const dotnet = duplicates.find(d => d.type === 'multiple-versions' && d.capability === 'dotnet')
  assert.equal(dotnet.count, 2)
})

test('generated report.json is scrubbed and internally consistent', t => {
  const reportPath = path.join(here, 'report.json')
  if (!fs.existsSync(reportPath)) return t.skip('Run node storage/inventory.mjs > storage/report.json first')
  const text = fs.readFileSync(reportPath, 'utf8')
  const report = JSON.parse(text)
  assert.equal(report.version, VERSION)
  assert.ok(Array.isArray(report.records) && report.records.length > 0)
  const home = os.homedir()
  let user = ''
  try { user = os.userInfo().username || '' } catch {}
  assert.ok(!text.toLowerCase().includes(home.toLowerCase()), 'report must not contain the home path')
  if (user.length >= 3) assert.ok(!text.toLowerCase().includes(user.toLowerCase()), 'report must not contain the user name')
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text), 'report must not contain an email address')
  assert.ok(!/[A-Za-z]:[\\/]/.test(text), 'report must not contain absolute drive paths')
  assert.ok(!text.includes('\\\\'), 'report must use forward slashes only')
  for (const record of report.records) {
    assert.ok(['toolchain', 'sdk', 'cache', 'runtime', 'tool', 'system'].includes(record.kind), 'valid kind ' + record.kind)
    assert.ok(['windows', 'cross-platform', 'wsl-linux'].includes(record.platform), 'valid platform ' + record.platform)
    assert.ok(Array.isArray(record.capabilities) && Array.isArray(record.flags))
    assert.ok(record.location && !record.location.includes(':'), 'location label is scrubbed')
    assert.ok(['measured', 'estimated', 'skipped'].includes(record.sizeMethod), 'valid sizeMethod')
    if (record.sizeMethod === 'measured') {
      assert.equal(typeof record.measuredBytes, 'number')
      assert.equal(record.estimatedBytes, null)
    } else if (record.sizeMethod === 'estimated') {
      assert.equal(record.measuredBytes, null)
      assert.equal(record.estimatedBytes === null || typeof record.estimatedBytes === 'number', true)
    } else {
      assert.equal(record.measuredBytes, null)
      assert.equal(record.estimatedBytes, null)
    }
  }
  const sum = totals(report.records)
  assert.equal(report.summary.measuredBytes, sum.measuredBytes)
  assert.equal(report.summary.estimatedBytes, sum.estimatedBytes)
  assert.equal(report.summary.records, report.records.length)
  assert.equal(report.summary.freeDiskBytes, report.freeDisk.freeBytes)
  assert.deepEqual(report.summary.duplicates, findDuplicates(report.records))
  const toolchains = report.records.filter(r => r.kind === 'toolchain')
  assert.ok(toolchains.length >= 3)
  assert.ok(report.records.some(r => r.flags.includes('stay-local')), 'has stay-local records')
  assert.ok(report.summary.alienwareCandidates.length > 0, 'has alienware candidates')
  for (const candidate of report.summary.alienwareCandidates) assert.ok(Array.isArray(candidate.unverified))
  for (const r of report.records) {
    assert.equal(r.estimatedBytes === null || r.measuredBytes === null, true)
  }
})
