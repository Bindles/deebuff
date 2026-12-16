import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {replay} from './replay.mjs'

const fixture = JSON.parse(readFileSync(new URL('../fixtures/artex/artex.json', import.meta.url)))
const sample = (eventId, extra = {}) => ({
  projectId: 'artex', eventId, entityId: 'palette', kind: 'task', observedAt: 10,
  source: null, freshness: 'unknown', value: null, ...extra
})

test('fictional Artex observations preserve both forks, parent run and offline evidence', () => {
  const events = [
    sample('project', {kind: 'project', entityId: fixture.project.id, value: fixture.project}),
    ...fixture.checkouts.map(c => sample(c.id, {entityId: c.id, kind: 'checkout', observedAt: Date.parse(c.lastSeen),
      source: c.device, freshness: 'stale', value: c})),
    ...fixture.contributions.map(c => sample(c.id, {entityId: c.id, kind: 'contribution',
      observedAt: Date.parse(c.observedAt), value: c})),
    sample('online', {entityId: 'travel-laptop', kind: 'device', value: 'online'}),
    sample('offline', {entityId: 'travel-laptop', kind: 'device', value: 'offline', observedAt: 11}),
    sample('root', {entityId: 'r1', kind: 'run'}),
    sample('child', {entityId: 'r2', kind: 'run', parentRunId: 'r1'}),
    sample('e1', {entityId: 'e1', kind: 'evidence', value: {runId: 'r2', result: null}}),
    sample('decision', {value: fixture.questions[0]})
  ]
  const result = replay(events)
  assert.deepEqual(replay([...events, ...events].reverse()), result)
  assert.deepEqual(result.conflicts, [])
  const byKind = k => result.latest.filter(e => e.kind === k)
  assert.equal(byKind('contribution').length, 4)
  assert.equal(new Set(byKind('checkout').map(e => e.value.fork).filter(Boolean)).size, 2)
  assert.equal(byKind('device')[0].value, 'offline')
  assert.equal(byKind('checkout').find(e => e.source === 'travel-laptop').freshness, 'stale')
  assert.equal(byKind('run').find(e => e.entityId === 'r2').parentRunId, 'r1')
  assert.equal(byKind('evidence')[0].value.result, null)
  assert.equal(byKind('task')[0].value.unanswered, true)
})

test('duplicate deliveries and project-local conflicts are independent of arrival order', () => {
  const original = sample('new', {value: {a: 1, b: ['two']}})
  const equal = sample('new', {value: {b: ['two'], a: 1}, parentRunId: null})
  assert.deepEqual(replay([original, equal]), replay([equal]))
  const events = [original, equal, sample('new', {projectId: 'other'}),
    sample('new', {value: 2}), sample('new', {value: 3}), sample('older', {observedAt: 5})]
  const result = replay(events)
  assert.equal(result.conflicts.length, 1)
  assert.equal(result.conflicts[0].variants.length, 3)
  assert.deepEqual(result.latest.map(e => e.eventId), ['older', 'new'])
  assert.equal(JSON.stringify(replay(events.reverse())), JSON.stringify(result))
})

test('ties, unknown clocks, delimiter collisions and immutable output', () => {
  const e = sample('a', {value: {count: 2}})
  const result = replay([e])
  result.latest[0].value.count++
  assert.equal(e.value.count, 2)
  const events = [e, sample('b'), sample('z', {observedAt: null})]
  assert.equal(replay(events).latest[0].eventId, 'b')
  assert.equal(replay([sample('a:b', {projectId: 'c'}), sample('b', {projectId: 'c:a'})]).latest.length, 2)
  assert.deepEqual(replay([]), {latest: [], conflicts: []})
})

test('invalid records fail closed', () => {
  for (const invalid of [{projectId: ''}, {source: 2}, {value: NaN}, {observedAt: 'yesterday'},
    {value: undefined}, {freshness: 'live'}, {parentRunId: 'r1'}, {kind: 'run', parentRunId: 'palette'}]) {
    assert.throws(() => replay([sample('a', invalid)]), TypeError)
  }
})

test('10,000 observations replay twice into 1,994 distinct project-scoped entities', () => {
  const events = Array.from({length: 10000}, (_, i) => sample(String(i), {
    projectId: i % 2 ? 'Codefield' : 'Iron', entityId: String(i % 997), observedAt: i, value: i
  }))
  const result = replay(events)
  assert.equal(result.latest.length, 1994)
  assert.deepEqual(result.latest.filter(e => e.entityId === '0').map(e => [e.projectId, e.value]),
    [['Codefield', 8973], ['Iron', 9970]])
  assert.deepEqual(replay([...events, ...events].reverse()), result)
})
