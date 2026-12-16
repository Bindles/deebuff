import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {replay} from '../../contracts/replay.mjs'
import {projectLane} from '../../app/modules/alienware-32/index.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixtureText = fs.readFileSync(path.join(here, 'weekend.json'), 'utf8')
const readme = fs.readFileSync(path.join(here, 'README.md'), 'utf8')
const exercise = fs.readFileSync(path.join(here, 'exercise.md'), 'utf8')
const data = JSON.parse(fixtureText)

const failures = []
let passed = 0
function check(ok, label) {
  if (ok) {
    passed++
    console.log('PASS', label)
  } else {
    failures.push(label)
    console.log('FAIL', label)
  }
}
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0
const isIso = value => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const isHex40 = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)
const isCount = value => value === null || (Number.isSafeInteger(value) && value >= 0)
const unique = list => new Set(list).size === list.length

// Top-level shape and fictional notice.
const HOUR = 3600000
const FLAGS = ['blocked', 'review', 'running', 'queued', 'stale']
const LANES = ['Needs input', 'Review', 'Active', 'Queued', 'Stalled', 'Recent']
check(
  JSON.stringify(Object.keys(data)) === JSON.stringify(['meta', 'devices', 'projects', 'checkouts', 'contributions', 'tasks', 'decisions', 'evidence', 'ideas', 'events']),
  'top-level keys are meta, devices, projects, checkouts, contributions, tasks, decisions, evidence, ideas and events'
)
check(data.meta?.fictional === true && data.meta?.name === 'Weekend', 'meta marks the fixture as fictional Weekend data')
check(data.meta?.generatedAt === '2026-01-11T18:00:00.000Z', 'meta generatedAt is the fixed snapshot time')
check(nonEmpty(data.meta?.description), 'meta has a description')
const generatedMs = Date.parse(data.meta.generatedAt)

// No real accounts, links or personal paths.
const combined = fixtureText + '\n' + readme + '\n' + exercise
const emailLike = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const urlLike = /https?:\/\//
const realUserPath = /[A-Za-z]:\/Users\/|\/Users\/|[A-Za-z]:\\Users\\/
check(!emailLike.test(combined), 'no email addresses appear')
check(!urlLike.test(combined), 'no URLs appear')
check(!realUserPath.test(combined), 'no real user profile paths appear')
const credentialKey = /^(password|passwd|token|secret|credential|credentials|email|account|login|apikey)$/i
let badKey = ''
function walk(value, visit) {
  if (Array.isArray(value)) value.forEach(item => walk(item, visit))
  else if (value && typeof value === 'object')
    for (const [key, item] of Object.entries(value)) {
      visit(key, item)
      walk(item, visit)
    }
}
walk(data, key => {
  if (credentialKey.test(key)) badKey = key
})
check(!badKey, 'no account or credential fields appear')

// Unique ids in each list.
for (const name of ['devices', 'projects', 'checkouts', 'contributions', 'tasks', 'decisions', 'evidence', 'ideas']) {
  check(Array.isArray(data[name]) && data[name].length > 0 && unique(data[name].map(item => item.id)), name + ' ids are unique')
}

// Devices.
const devices = new Map(data.devices.map(device => [device.id, device]))
check(data.devices.length === 3 && ['main', 'alienware', 'legion'].every(id => devices.has(id)), 'three devices: main, alienware and legion')
check(
  data.devices.every(device =>
    nonEmpty(device.name) && nonEmpty(device.platform) &&
    typeof device.connected === 'boolean' && isIso(device.lastSeenAt) &&
    (device.freeBytes === null || (Number.isFinite(device.freeBytes) && device.freeBytes >= 0)) &&
    ['fresh', 'stale', 'unknown'].includes(device.freshness)
  ),
  'device records are well formed'
)
const disconnected = data.devices.filter(device => device.connected === false)
check(disconnected.length >= 1 && disconnected.every(device => device.freshness === 'stale'), 'a disconnected device is stale')
check(disconnected.some(device => device.freeBytes === null), 'the disconnected device has unknown free space')

// Projects and lane precedence mirrors app/modules/alienware-32 (blocked > review > running > queued > stale > recent).
const projects = new Map(data.projects.map(project => [project.id, project]))
check(data.projects.length >= 6, 'at least six projects exist')
check(
  data.projects.every(project =>
    nonEmpty(project.name) && nonEmpty(project.summary) &&
    (project.nextStep === null || nonEmpty(project.nextStep)) && isIso(project.lastActivityAt) &&
    project.flags && Object.keys(project.flags).length === FLAGS.length &&
    FLAGS.every(flag => typeof project.flags[flag] === 'boolean')
  ),
  'project records and flags are well formed'
)
const laneByName = new Map(data.projects.map(project => [project.name, projectLane(project.flags)]))
const expectedLanes = [
  ['Fieldnotes', 'Needs input'],
  ['Ledgerlight', 'Review'],
  ['Sunroom', 'Active'],
  ['Tidepool', 'Queued'],
  ['Garden Log', 'Stalled'],
  ['Postcards', 'Recent']
]
check(expectedLanes.every(([name, expected]) => laneByName.get(name) === expected), 'project lanes follow blocked > review > running > queued > stale > recent')
check(LANES.every(name => [...laneByName.values()].includes(name)), 'all six lanes are represented')
check(data.projects.some(project => project.flags.blocked && project.flags.review), 'blocked precedence is exercised with review also true')
check(data.projects.some(project => !project.flags.blocked && project.flags.review && project.flags.running), 'review precedence is exercised with running also true')
check(data.projects.some(project => !project.flags.blocked && !project.flags.review && project.flags.running && project.flags.queued), 'running precedence is exercised with queued also true')
check(data.projects.some(project => !project.flags.blocked && !project.flags.review && !project.flags.running && project.flags.queued && project.flags.stale), 'queued precedence is exercised with stale also true')
const staleProject = expectedLanes.find(([name]) => laneByName.get(name) === 'Stalled')?.[0]
const staleProjectId = data.projects.find(project => project.name === staleProject)?.id

// Checkouts.
const checkouts = new Map(data.checkouts.map(checkout => [checkout.id, checkout]))
check(data.checkouts.length >= 7, 'at least seven checkouts exist')
check(
  data.checkouts.every(checkout =>
    /^(C:\/project\/|\/home\/dev\/projects\/)/.test(checkout.path) && nonEmpty(checkout.branch) &&
    (checkout.fork === null || nonEmpty(checkout.fork)) && (checkout.head === null || isHex40(checkout.head)) &&
    isCount(checkout.trackedChanges) && isCount(checkout.untrackedFiles) && isCount(checkout.unpushedCommits) &&
    ['fresh', 'stale', 'unknown'].includes(checkout.freshness) && isIso(checkout.observedAt) &&
    projects.has(checkout.projectId) && devices.has(checkout.deviceId)
  ),
  'checkout records are well formed and linked'
)
const fieldCheckouts = data.checkouts.filter(checkout => checkout.projectId === 'p-fieldnotes')
check(new Set(fieldCheckouts.map(checkout => checkout.deviceId)).size >= 2, 'related Fieldnotes checkouts span two PCs')
check(
  fieldCheckouts.some(checkout => checkout.fork === null) &&
  fieldCheckouts.some(checkout => checkout.fork === 'fork-fern') &&
  fieldCheckouts.some(checkout => checkout.fork === 'fork-rove'),
  'related Fieldnotes checkouts cover upstream and both forks'
)
check(data.checkouts.some(checkout => checkout.freshness === 'stale' && devices.get(checkout.deviceId).connected === false), 'a stale checkout belongs to the disconnected device')
check(data.checkouts.some(checkout => checkout.freshness === 'unknown' && checkout.unpushedCommits === null), 'one checkout has unknown push state')
check(data.checkouts.some(checkout => checkout.unpushedCommits > 0), 'an unpushed checkout exists')

// Contributions.
const contributions = new Map(data.contributions.map(contribution => [contribution.id, contribution]))
const contributionStates = ['merged', 'proposed', 'unfinished', 'local-only']
check(data.contributions.length >= 6, 'at least six contributions exist')
check(
  data.contributions.every(contribution =>
    nonEmpty(contribution.title) && contributionStates.includes(contribution.state) &&
    typeof contribution.pushed === 'boolean' && typeof contribution.needsDecision === 'boolean' &&
    isIso(contribution.updatedAt) && projects.has(contribution.projectId) && checkouts.has(contribution.checkoutId) &&
    (contribution.fork === null || nonEmpty(contribution.fork))
  ),
  'contribution records are well formed and linked'
)
check(
  data.contributions.every(contribution => {
    const checkout = checkouts.get(contribution.checkoutId)
    return checkout.projectId === contribution.projectId && (contribution.fork === null || checkout.fork === contribution.fork)
  }),
  'contributions match their checkout project and fork'
)
const forks = new Set(data.contributions.map(contribution => contribution.fork).filter(Boolean))
check(forks.size >= 2 && forks.has('fork-fern') && forks.has('fork-rove'), 'two forks exist: fork-fern and fork-rove')
const localEdits = data.contributions.filter(contribution => contribution.pushed === false)
check(localEdits.length >= 1 && localEdits.every(contribution => checkouts.get(contribution.checkoutId).unpushedCommits > 0), 'unpushed local edits sit on checkouts with unpushed commits')
const waiting = data.contributions.filter(contribution => contribution.needsDecision === true)
check(waiting.length === 1 && waiting[0].state === 'unfinished', 'one unfinished contribution waits for a decision')
check(data.contributions.filter(contribution => contribution.state === 'unfinished').length === 1, 'the unfinished contribution is unique')
check(waiting[0] && generatedMs - Date.parse(waiting[0].updatedAt) >= 48 * HOUR, 'the change waiting for a decision is at least 48 hours old')

// Tasks.
const tasks = new Map(data.tasks.map(task => [task.id, task]))
const taskStates = ['blocked', 'unfinished', 'in-progress', 'review', 'queued', 'done']
check(data.tasks.length >= 5, 'at least five tasks exist')
check(
  data.tasks.every(task =>
    nonEmpty(task.title) && taskStates.includes(task.state) &&
    (task.question === null || nonEmpty(task.question)) && isIso(task.createdAt) && isIso(task.updatedAt) &&
    (task.nextStep === null || nonEmpty(task.nextStep)) && projects.has(task.projectId)
  ),
  'task records are well formed and linked'
)
check(data.tasks.some(task => task.state === 'blocked' && nonEmpty(task.question)), 'blocked work includes an open question')
check(data.tasks.some(task => task.state === 'unfinished'), 'unfinished work exists')
const blockedTask = data.tasks.find(task => task.state === 'blocked' && nonEmpty(task.question))
check(blockedTask && generatedMs - Date.parse(blockedTask.createdAt) >= 48 * HOUR, 'the open question is at least 48 hours old')

// Decisions.
const decisions = new Map(data.decisions.map(decision => [decision.id, decision]))
const optionKeys = ['Keep', 'Request changes', 'Reject']
check(data.decisions.length >= 2, 'at least two decisions exist')
check(
  data.decisions.every(decision =>
    nonEmpty(decision.question) && ['pending', 'resolved'].includes(decision.state) &&
    projects.has(decision.projectId) && tasks.has(decision.taskId) && tasks.get(decision.taskId).projectId === decision.projectId &&
    decision.options && JSON.stringify(Object.keys(decision.options).sort()) === JSON.stringify([...optionKeys].sort()) &&
    optionKeys.every(key => nonEmpty(decision.options[key]))
  ),
  'decisions offer Keep, Request changes and Reject with consequences'
)
const pending = data.decisions.find(decision => decision.state === 'pending')
check(Boolean(pending), 'one decision is pending')
check(data.decisions.filter(decision => decision.state === 'resolved').every(decision => optionKeys.includes(decision.resolution)), 'resolved decisions name a valid resolution')
check(data.decisions.filter(decision => decision.state === 'pending').every(decision => decision.resolution === undefined), 'pending decisions have no resolution yet')
check(pending && data.contributions.some(contribution => contribution.projectId === pending.projectId && contribution.needsDecision === true), 'the pending decision belongs to the project with a change awaiting a decision')

// Evidence.
const evidence = new Map(data.evidence.map(item => [item.id, item]))
check(data.evidence.length >= 3, 'at least three evidence records exist')
check(
  data.evidence.every(item =>
    nonEmpty(item.kind) && nonEmpty(item.summary) && ['pass', 'fail', 'unknown', null].includes(item.result) &&
    (item.observedAt === null || isIso(item.observedAt)) && projects.has(item.projectId) && tasks.has(item.taskId) &&
    tasks.get(item.taskId).projectId === item.projectId
  ),
  'evidence records are well formed and linked'
)
check(data.evidence.some(item => item.result === null || item.result === 'unknown'), 'evidence preserves an unknown result')
check(data.evidence.some(item => item.observedAt === null), 'evidence can have an unknown observation time')

// Ideas.
const ideas = new Map(data.ideas.map(idea => [idea.id, idea]))
check(
  data.ideas.length >= 2 && data.ideas.every(idea =>
    nonEmpty(idea.text) && isIso(idea.capturedAt) && ['captured', 'assigned'].includes(idea.state) &&
    (idea.projectId === null || projects.has(idea.projectId)) && (idea.projectId === null) === (idea.state === 'captured')
  ),
  'idea records are well formed and match their assignment state'
)
check(data.ideas.some(idea => idea.projectId === null && idea.state === 'captured'), 'an unassigned idea is captured')
check(data.ideas.some(idea => idea.projectId !== null && idea.state === 'assigned'), 'an assigned idea links to a project')
const unassignedIdea = data.ideas.find(idea => idea.projectId === null && idea.state === 'captured')

// Events: DB-05 envelope and references.
const events = data.events
const allowed = new Set(['projectId', 'eventId', 'entityId', 'kind', 'observedAt', 'source', 'freshness', 'value', 'parentRunId'])
const kinds = new Set(['project', 'checkout', 'contribution', 'task', 'run', 'evidence', 'device'])
const freshnessValues = new Set(['fresh', 'stale', 'unknown'])
check(Array.isArray(events) && events.length > 0, 'events list exists')
check(
  events.every(event =>
    event && Object.keys(event).every(key => allowed.has(key)) &&
    ['projectId', 'eventId', 'entityId', 'kind', 'observedAt', 'source', 'freshness', 'value'].every(key => Object.hasOwn(event, key)) &&
    nonEmpty(event.projectId) && nonEmpty(event.eventId) && nonEmpty(event.entityId) && kinds.has(event.kind) &&
    (event.observedAt === null || Number.isSafeInteger(event.observedAt)) &&
    (event.source === null || nonEmpty(event.source)) && freshnessValues.has(event.freshness) &&
    (event.parentRunId === undefined || (nonEmpty(event.parentRunId) && event.kind === 'run' && event.parentRunId !== event.entityId))
  ),
  'events are valid DB-05 activity records'
)
check(events.every(event => event.observedAt === null || event.observedAt <= generatedMs), 'event times do not pass the snapshot time')

let badRef = ''
const runExists = (projectId, entityId) => events.some(other => other.projectId === projectId && other.kind === 'run' && other.entityId === entityId)
for (const event of events) {
  if (!projects.has(event.projectId)) { badRef = 'project ' + event.projectId; break }
  const value = event.value
  if (event.kind === 'project' && !projects.has(event.entityId)) badRef = event.entityId
  if (event.kind === 'checkout') {
    const checkout = checkouts.get(event.entityId)
    if (!checkout || checkout.projectId !== event.projectId) badRef = event.entityId
    else if (value && typeof value === 'object') {
      if (value.deviceId !== undefined && value.deviceId !== checkout.deviceId) badRef = 'deviceId ' + value.deviceId
      if (value.branch !== undefined && value.branch !== checkout.branch) badRef = 'branch ' + event.entityId
      if (value.fork !== undefined && value.fork !== checkout.fork) badRef = 'fork ' + event.entityId
      if (value.head !== undefined && value.head !== checkout.head) badRef = 'head ' + event.entityId
    }
  }
  if (event.kind === 'contribution') {
    const contribution = contributions.get(event.entityId)
    if (!contribution || contribution.projectId !== event.projectId) badRef = event.entityId
    else if (value && typeof value === 'object') {
      if (value.checkoutId !== undefined && value.checkoutId !== contribution.checkoutId) badRef = 'checkoutId ' + value.checkoutId
      if (value.fork !== undefined && value.fork !== contribution.fork) badRef = 'fork ' + event.entityId
      if (value.state !== undefined && value.state !== contribution.state) badRef = 'state ' + event.entityId
      if (value.pushed !== undefined && value.pushed !== contribution.pushed) badRef = 'pushed ' + event.entityId
      if (value.needsDecision !== undefined && value.needsDecision !== contribution.needsDecision) badRef = 'needsDecision ' + event.entityId
    }
  }
  if (event.kind === 'task') {
    const task = tasks.get(event.entityId)
    if (!task || task.projectId !== event.projectId) badRef = event.entityId
    else if (value && typeof value === 'object') {
      if (value.projectId !== undefined && value.projectId !== task.projectId) badRef = 'projectId ' + value.projectId
      if (value.state !== undefined && value.state !== task.state) badRef = 'state ' + event.entityId
    }
  }
  if (event.kind === 'evidence') {
    const item = evidence.get(event.entityId)
    if (!item || item.projectId !== event.projectId) badRef = event.entityId
    else {
      if (value && typeof value === 'object') {
        if (value.taskId !== undefined && value.taskId !== item.taskId) badRef = 'taskId ' + value.taskId
        if (value.result !== undefined && value.result !== item.result) badRef = 'result ' + event.entityId
      }
      const expectedTime = item.observedAt === null ? null : Date.parse(item.observedAt)
      if (event.observedAt !== expectedTime) badRef = 'evidence time ' + event.entityId
    }
  }
  if (event.kind === 'device') {
    if (!devices.has(event.entityId)) badRef = event.entityId
    else if (typeof value !== 'string' || !['online', 'offline'].includes(value)) badRef = 'device value ' + event.entityId
  }
  if (event.parentRunId !== undefined && !runExists(event.projectId, event.parentRunId)) badRef = 'parentRunId ' + event.parentRunId
  if (value && typeof value === 'object') {
    if (value.checkoutId !== undefined && (!checkouts.has(value.checkoutId) || checkouts.get(value.checkoutId).projectId !== event.projectId)) badRef = 'checkoutId ' + value.checkoutId
    if (value.contributionId !== undefined && (!contributions.has(value.contributionId) || contributions.get(value.contributionId).projectId !== event.projectId)) badRef = 'contributionId ' + value.contributionId
    if (value.taskId !== undefined && (!tasks.has(value.taskId) || tasks.get(value.taskId).projectId !== event.projectId)) badRef = 'taskId ' + value.taskId
    if (value.deviceId !== undefined && !devices.has(value.deviceId)) badRef = 'deviceId ' + value.deviceId
    if (value.projectId !== undefined && !projects.has(value.projectId)) badRef = 'projectId ' + value.projectId
    if (value.runId !== undefined && !runExists(event.projectId, value.runId)) badRef = 'runId ' + value.runId
  }
  if (badRef) break
}
check(!badRef, 'all event references resolve inside their project' + (badRef ? ' (' + badRef + ')' : ''))

// Duplicate deliveries.
const pairKey = event => JSON.stringify([event.projectId, event.eventId])
const pairCounts = new Map()
for (const event of events) pairCounts.set(pairKey(event), (pairCounts.get(pairKey(event)) || 0) + 1)
const duplicateKeys = [...pairCounts].filter(([, count]) => count > 1).map(([key]) => key)
check(duplicateKeys.length >= 1, 'duplicate deliveries are present')
check(
  duplicateKeys.every(key => {
    const group = events.filter(event => pairKey(event) === key)
    const first = JSON.stringify(group[0])
    return group.every(event => JSON.stringify(event) === first)
  }),
  'duplicate deliveries repeat an identical payload'
)
const deduped = []
const seenPairs = new Set()
for (const event of events) {
  const key = pairKey(event)
  if (!seenPairs.has(key)) {
    seenPairs.add(key)
    deduped.push(event)
  }
}

// Replay through the DB-05 contract.
const forward = replay(events)
const backward = replay([...events].reverse())
const doubled = replay([...events, ...events])
const plain = replay(deduped)
check(isDeepStrictEqual(forward, backward) && JSON.stringify(forward) === JSON.stringify(backward), 'replay is independent of arrival order')
check(isDeepStrictEqual(forward, doubled), 'replaying duplicate deliveries twice gives the same view')
check(isDeepStrictEqual(forward, plain), 'duplicate deliveries are counted once')
check(Array.isArray(forward.conflicts) && forward.conflicts.length === 0, 'no conflicting event payloads are present')
const distinctEntities = new Set(events.map(event => JSON.stringify([event.projectId, event.kind, event.entityId]))).size
check(forward.latest.length === distinctEntities, 'replay returns one latest record for each project-scoped entity')
check(events.some(event => event.eventId === 'ev-field-cache') && forward.latest.some(event => event.projectId === 'p-fieldnotes' && event.kind === 'contribution' && event.entityId === 'c-field-cache'), 'the unfinished Fieldnotes contribution is in the replayed view')
check(events.some(event => event.observedAt === null), 'events can have an unknown observation time')
const unknownEvidence = forward.latest.find(event => event.projectId === 'p-fieldnotes' && event.kind === 'evidence' && event.entityId === 'e-field-cache-unknown')
check(
  unknownEvidence && unknownEvidence.observedAt === null && unknownEvidence.source === null &&
  unknownEvidence.freshness === 'unknown' && unknownEvidence.value && unknownEvidence.value.result === null,
  'unknown time, unknown source and null evidence result survive replay'
)
check(
  forward.latest.some(event => event.kind === 'evidence' && event.value && typeof event.value === 'object' && (event.value.result === null || event.value.result === 'unknown')),
  'replayed evidence keeps an unknown result'
)
const replayedForks = new Set(forward.latest.filter(event => event.kind === 'contribution').map(event => event.value?.fork).filter(Boolean))
check(replayedForks.has('fork-fern') && replayedForks.has('fork-rove'), 'replayed contributions cover two forks')
const replayedDevice = forward.latest.find(event => event.projectId === 'p-gardenlog' && event.kind === 'device' && event.entityId === 'legion')
check(
  replayedDevice && replayedDevice.value === 'offline' && replayedDevice.freshness === 'stale' && replayedDevice.source === 'legion' &&
  replayedDevice.observedAt === Date.parse(devices.get('legion').lastSeenAt),
  'replayed device state is offline and stale after the disconnect'
)
const onlineEvent = events.find(event => event.eventId === 'ev-garden-device-online')
check(onlineEvent && onlineEvent.value === 'online' && onlineEvent.observedAt < replayedDevice.observedAt, 'the earlier online event stays in the log before the disconnect')
const staleCheckoutEvent = forward.latest.find(event => event.projectId === 'p-gardenlog' && event.kind === 'checkout' && event.entityId === 'co-garden-legion')
check(
  staleCheckoutEvent && staleCheckoutEvent.freshness === 'stale' &&
  staleCheckoutEvent.observedAt === Date.parse(checkouts.get('co-garden-legion').observedAt),
  'stale checkout keeps its recorded timestamp'
)
const parentRun = forward.latest.find(event => event.projectId === 'p-fieldnotes' && event.kind === 'run' && event.entityId === 'r-field-legend')
const childRun = forward.latest.find(event => event.projectId === 'p-fieldnotes' && event.kind === 'run' && event.entityId === 'r-field-legend-2')
check(parentRun && childRun && parentRun.parentRunId === undefined && childRun.parentRunId === 'r-field-legend', 'parent and child runs survive replay')

// Documentation stays in sync with the fixture.
const derivedTokens = [
  ...data.projects.map(project => project.id),
  ...expectedLanes.flatMap(([name]) => [name, laneByName.get(name)]),
  pending?.id, pending?.taskId, waiting[0]?.id, blockedTask?.id, localEdits[0]?.id, staleProjectId, unassignedIdea?.id,
  'c-field-cache', 'c-field-local-legend', 'c-garden-seed', 'co-field-main', 'co-field-fern', 'co-field-rove',
  'd-ledger-dedupe', 'idea-plant-notes', 'legion', 'e-field-cache-unknown', 'ev-field-cache', 'r-field-legend', 'r-field-legend-2',
  'fork-fern', 'fork-rove'
].filter(Boolean)
check(derivedTokens.every(token => exercise.includes(token)), 'exercise answer key names every derived project, lane and id')
check(readme.toLowerCase().includes('fictional') && exercise.toLowerCase().includes('fictional'), 'README and exercise carry the fictional-data notice')
check(readme.includes('node fixtures/weekend/validate.mjs'), 'README gives the validator command from the repo root')
check(LANES.every(name => readme.includes(name) && exercise.includes(name)), 'README and exercise list all six lanes')
check(exercise.includes('Keep') && exercise.includes('Request changes') && exercise.includes('Reject'), 'exercise lists the three decision choices')

if (failures.length) {
  console.error('\n' + failures.length + ' check(s) failed:')
  failures.forEach(label => console.error(' -', label))
  process.exit(1)
}
console.log('\nAll ' + passed + ' checks passed.')
