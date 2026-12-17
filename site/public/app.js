const LANES = [
  {key: 'blocked', name: 'Needs input', tone: 'amber'},
  {key: 'review', name: 'Review', tone: 'sky'},
  {key: 'running', name: 'Active', tone: 'mint'},
  {key: 'queued', name: 'Queued', tone: 'lilac'},
  {key: 'stale', name: 'Stalled', tone: 'rose'},
  {key: 'recent', name: 'Recent', tone: 'slate'}
]
const RESULT_TONE = {pass: 'mint', fail: 'rose', unknown: 'amber', null: 'slate'}
const STATE_TONE = {merged: 'mint', proposed: 'sky', unfinished: 'amber', 'local-only': 'lilac', blocked: 'amber', 'in-progress': 'sky', review: 'sky', queued: 'lilac', done: 'mint'}
const $ = id => document.getElementById(id)
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many)
const fmtTime = iso => {
  if (!iso) return 'time unknown'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'time unknown'
  return new Intl.DateTimeFormat('en-GB', {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC'}).format(date) + ' UTC'
}
const fmtBytes = bytes => bytes === null || bytes === undefined ? 'free space unknown' : Math.round(bytes / 2 ** 30) + ' GiB free'
const laneOf = project => project.flags.blocked ? 'blocked' : project.flags.review ? 'review' : project.flags.running ? 'running' : project.flags.queued ? 'queued' : project.flags.stale ? 'stale' : 'recent'

let data
let byId = new Map()
let selectedId = null
let choice = null
let query = ''

function projectTerms(project) {
  const checkouts = data.checkouts.filter(item => item.projectId === project.id)
  const contributions = data.contributions.filter(item => item.projectId === project.id)
  const tasks = data.tasks.filter(item => item.projectId === project.id)
  const evidence = data.evidence.filter(item => item.projectId === project.id)
  return [
    project.name, project.summary, project.nextStep || '', project.id,
    ...checkouts.flatMap(item => [item.branch, item.fork || '', item.path, item.deviceId]),
    ...contributions.flatMap(item => [item.title, item.fork || '', item.state]),
    ...tasks.flatMap(item => [item.title, item.question || '', item.nextStep || '']),
    ...evidence.map(item => item.summary)
  ]
}
function matchesQuery(project) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const haystack = projectTerms(project).join(' ').toLowerCase()
  return words.every(word => haystack.includes(word))
}

function renderDevices() {
  $('device-strip').innerHTML = data.devices.map(device => {
    const stale = !device.connected || device.freshness !== 'fresh'
    const state = device.connected ? (device.freshness === 'fresh' ? 'Connected' : 'Stale') : 'Offline'
    return '<div class="device' + (stale ? ' is-stale' : '') + '">' +
      '<span class="dot ' + (stale ? 'off' : 'ok') + '" aria-hidden="true"></span>' +
      '<b>' + esc(device.name) + '</b>' +
      '<span class="badge ' + (stale ? 'amber' : 'mint') + '">' + esc(state) + '</span>' +
      '<span class="device-meta">' + esc(device.platform) + ' · ' + esc(fmtBytes(device.freeBytes)) + ' · last seen ' + esc(fmtTime(device.lastSeenAt)) + '</span>' +
      '</div>'
  }).join('')
}

function renderLanes() {
  const visible = data.projects.filter(matchesQuery)
  $('project-count').textContent = visible.length === data.projects.length
    ? plural(data.projects.length, 'project', 'projects')
    : visible.length + ' of ' + data.projects.length + ' projects'
  if (!visible.length) {
    $('lanes').innerHTML = '<div class="empty-state"><b>No projects match that search.</b><span>Try a project name, branch, fork or note.</span><button type="button" class="btn small" data-clear>Reset search</button></div>'
    return
  }
  $('lanes').innerHTML = LANES.map(lane => {
    const items = visible.filter(project => laneOf(project) === lane.key)
    if (!items.length && query) return ''
    return '<section class="lane tone-' + lane.tone + '" aria-label="' + esc(lane.name) + '">' +
      '<div class="lane-head"><span class="lane-dot" aria-hidden="true"></span><b>' + esc(lane.name) + '</b><span class="lane-count">' + items.length + '</span></div>' +
      (items.length ? items.map(project => {
        const checkouts = data.checkouts.filter(item => item.projectId === project.id)
        const contributions = data.contributions.filter(item => item.projectId === project.id)
        const local = checkouts.filter(item => item.trackedChanges > 0 || item.untrackedFiles > 0 || item.unpushedCommits > 0)
        const forks = new Set(contributions.map(item => item.fork).filter(Boolean))
        const meta = [
          plural(checkouts.length, 'checkout', 'checkouts') + (forks.size ? ' · ' + forks.size + ' forks' : ''),
          local.length ? local.length + ' with local work' : null,
          'updated ' + fmtTime(project.lastActivityAt)
        ].filter(Boolean).join(' · ')
        return '<button type="button" class="project-card" data-project="' + esc(project.id) + '" aria-pressed="' + (project.id === selectedId) + '">' +
          '<span class="project-name">' + esc(project.name) + '</span>' +
          '<span class="summary">' + esc(project.summary) + '</span>' +
          (project.nextStep ? '<span class="next"><b>Next step</b>' + esc(project.nextStep) + '</span>' : '<span class="next"><b>Next step</b>No next step yet.</span>') +
          '<span class="card-meta">' + esc(meta) + '</span>' +
          '</button>'
      }).join('') : '<p class="lane-empty">Nothing here right now.</p>') +
      '</section>'
  }).join('')
}

function checkoutLine(checkout) {
  const counts = []
  counts.push(checkout.trackedChanges === null ? 'status unknown' : checkout.trackedChanges + ' tracked')
  if (checkout.untrackedFiles !== null) counts.push(checkout.untrackedFiles + ' new')
  counts.push(checkout.unpushedCommits === null ? 'push unknown' : checkout.unpushedCommits + ' unpushed')
  return counts.join(' · ')
}

function renderDetail() {
  const project = byId.get(selectedId) || data.projects[0]
  if (!project) return
  const lane = LANES.find(item => item.key === laneOf(project))
  const deviceName = id => (data.devices.find(item => item.id === id) || {}).name || id
  const checkouts = data.checkouts.filter(item => item.projectId === project.id)
  const contributions = data.contributions.filter(item => item.projectId === project.id)
  const tasks = data.tasks.filter(item => item.projectId === project.id)
  const evidence = data.evidence.filter(item => item.projectId === project.id)
  const section = (title, items, render, empty) => '<section><h4>' + esc(title) + ' <span>' + items.length + '</span></h4>' +
    (items.length ? items.map(render).join('') : '<p class="lane-empty">' + esc(empty) + '</p>') + '</section>'
  $('project-detail').innerHTML =
    '<div class="detail-head"><div><p class="eyebrow">Selected project</p><h3>' + esc(project.name) + '</h3></div>' +
    '<span class="badge ' + lane.tone + '">' + esc(lane.name) + '</span></div>' +
    '<p class="detail-summary">' + esc(project.summary) + '</p>' +
    (project.nextStep ? '<p class="detail-next"><b>Next step</b>' + esc(project.nextStep) + '</p>' : '') +
    '<div class="detail-grid">' +
    section('Checkouts', checkouts, item =>
      '<div class="record"><b>' + esc(deviceName(item.deviceId)) + ' · ' + esc(item.branch) + '</b>' +
      '<div class="row-chips"><span class="badge ' + (item.freshness === 'fresh' ? 'slate' : 'amber') + '">' + esc(item.freshness) + '</span>' +
      (item.fork ? '<span class="badge lilac">' + esc(item.fork) + '</span>' : '<span class="badge slate">upstream</span>') + '</div>' +
      '<small>' + esc(checkoutLine(item)) + ' · ' + esc(fmtTime(item.observedAt)) + '</small></div>', 'No checkouts recorded.') +
    section('Contributions', contributions, item =>
      '<div class="record"><b>' + esc(item.title) + '</b>' +
      '<div class="row-chips"><span class="badge ' + (STATE_TONE[item.state] || 'slate') + '">' + esc(item.state) + '</span>' +
      (item.fork ? '<span class="badge lilac">' + esc(item.fork) + '</span>' : '') +
      (item.pushed ? '' : '<span class="badge amber">unpushed</span>') +
      (item.needsDecision ? '<span class="badge amber">needs decision</span>' : '') + '</div>' +
      '<small>' + esc(fmtTime(item.updatedAt)) + '</small></div>', 'No contributions recorded.') +
    section('Tasks', tasks, item =>
      '<div class="record"><b>' + esc(item.title) + '</b>' +
      '<div class="row-chips"><span class="badge ' + (STATE_TONE[item.state] || 'slate') + '">' + esc(item.state) + '</span></div>' +
      (item.question ? '<blockquote>' + esc(item.question) + '</blockquote>' : '') +
      (item.nextStep ? '<p class="record-next">' + esc(item.nextStep) + '</p>' : '') +
      '<small>opened ' + esc(fmtTime(item.createdAt)) + '</small></div>', 'No tasks recorded.') +
    section('Evidence', evidence, item =>
      '<div class="record"><b>' + esc(item.summary) + '</b>' +
      '<div class="row-chips"><span class="badge ' + (RESULT_TONE[item.result === null ? 'null' : item.result] || 'slate') + '">' + esc(item.result === null ? 'unmeasured' : item.result) + '</span>' +
      '<span class="badge slate">' + esc(item.kind) + '</span></div>' +
      '<small>' + esc(fmtTime(item.observedAt)) + '</small></div>', 'No evidence recorded yet.') +
    '</div>'
}

function renderDecision() {
  const decision = data.decisions.find(item => item.state === 'pending')
  if (!decision) {
    $('decision-panel').innerHTML = '<h4>Decisions</h4><p class="fineprint">Nothing is waiting for a decision right now.</p>'
    return
  }
  const project = byId.get(decision.projectId)
  const contribution = data.contributions.find(item => item.projectId === decision.projectId && item.needsDecision)
  const checkout = contribution ? data.checkouts.find(item => item.id === contribution.checkoutId) : null
  const device = checkout ? data.devices.find(item => item.id === checkout.deviceId) : null
  const options = Object.entries(decision.options)
  $('decision-panel').innerHTML =
    '<p class="eyebrow"><span class="pulse" aria-hidden="true"></span> Needs a decision</p>' +
    '<div class="decision-project">' + esc(project ? project.name : decision.projectId) + '</div>' +
    '<p class="q">' + esc(decision.question) + '</p>' +
    (contribution ? '<p class="context">' + esc(contribution.title) + (contribution.fork ? ' · ' + esc(contribution.fork) : '') + (checkout ? ' · ' + esc(checkout.branch) : '') + (device ? ' · ' + esc(device.name) : '') + '</p>' : '') +
    '<div class="choices" role="group" aria-label="Decision options">' +
    options.map(([key]) => '<button type="button" class="choice" data-choice="' + esc(key) + '" aria-pressed="' + (choice === key) + '">' + esc(key) + '</button>').join('') +
    '</div>' +
    '<p class="consequence" role="status" aria-live="polite">' + (choice ? esc(decision.options[choice]) : 'Pick an option to see its consequence. Nothing changes — this is a demo.') + '</p>' +
    '<p class="fineprint">Demo only. Deebuff records feedback without touching files. Restoring files needs a separate confirmation.</p>'
}

function renderIdeas() {
  $('ideas-panel').innerHTML = '<h4>Idea capture</h4><div class="idea-list">' + data.ideas.map(idea => {
    const project = idea.projectId ? byId.get(idea.projectId) : null
    return '<div class="idea"><span>' + esc(idea.text) + '</span><span class="idea-meta">' +
      (project ? '<span class="badge sky">' + esc(project.name) + '</span>' : '<span class="badge amber">unassigned</span>') +
      '<span>' + esc(fmtTime(idea.capturedAt)) + '</span></span></div>'
  }).join('') + '</div>'
}

function describeEvent(event) {
  if (typeof event.value === 'string') return event.value
  if (!event.value || typeof event.value !== 'object') return ''
  const value = event.value
  const parts = []
  if (value.title) parts.push(value.title)
  if (value.state) parts.push(value.state)
  if ('result' in value) parts.push('result: ' + (value.result === null ? 'unknown' : value.result))
  if (value.branch) parts.push('branch ' + value.branch)
  if (value.fork) parts.push(value.fork)
  if (value.name) parts.push(value.name)
  return parts.join(' · ')
}

function renderActivity() {
  const events = data.events
  const seen = new Map()
  let duplicates = 0
  let conflicts = 0
  for (const event of events) {
    const key = event.projectId + '\u0000' + event.eventId
    const payload = JSON.stringify(event.value)
    if (seen.has(key)) {
      if (seen.get(key) === payload) duplicates++
      else conflicts++
    } else {
      seen.set(key, payload)
    }
  }
  const unique = seen.size
  const sorted = [...events].sort((a, b) => (b.observedAt ?? -Infinity) - (a.observedAt ?? -Infinity)).slice(0, 4)
  $('activity-panel').innerHTML =
    '<h4>Activity replay</h4>' +
    '<div class="stats">' +
    '<div class="stat"><b>' + events.length + '</b><span>event deliveries</span></div>' +
    '<div class="stat"><b>' + unique + '</b><span>unique events</span></div>' +
    '<div class="stat"><b>' + duplicates + '</b><span>duplicate counted once</span></div>' +
    '<div class="stat"><b>' + conflicts + '</b><span>conflicting payloads</span></div>' +
    '</div>' +
    '<div class="event-list">' + sorted.map(event => {
      const project = byId.get(event.projectId)
      const detail = describeEvent(event)
      return '<div class="event-row"><b>' + esc(event.kind) + ' · ' + esc(event.entityId) + '</b><small>' + esc(event.observedAt === null ? 'time unknown' : fmtTime(new Date(event.observedAt).toISOString())) + '</small>' +
        '<p>' + esc((project && event.kind !== 'project' ? project.name + ' · ' : '') + (detail || 'recorded') + ' · ' + event.freshness) + '</p></div>'
    }).join('') + '</div>' +
    '<p class="fineprint">Replaying the fixture in any order gives the same latest view. Unknown times and freshness stay unknown.</p>'
}

function renderSearchState() {
  $('clear-search').hidden = !query
}

function renderAll() {
  renderDevices()
  renderLanes()
  renderDetail()
  renderDecision()
  renderIdeas()
  renderActivity()
  renderSearchState()
}

function wireEvents() {
  $('project-search').addEventListener('input', event => {
    query = event.target.value.trim()
    renderLanes()
    renderSearchState()
  })
  $('clear-search').addEventListener('click', () => {
    query = ''
    $('project-search').value = ''
    renderLanes()
    renderSearchState()
    $('project-search').focus()
  })
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-project], [data-choice], [data-clear]')
    if (!target) return
    if (target.dataset.project) {
      selectedId = target.dataset.project
      renderLanes()
      renderDetail()
      const picked = [...$('lanes').querySelectorAll('[data-project]')].find(card => card.dataset.project === selectedId)
      if (picked) picked.focus()
      return
    }
    if (target.dataset.choice) {
      const key = target.dataset.choice
      choice = choice === key ? null : key
      renderDecision()
      const picked = [...$('decision-panel').querySelectorAll('[data-choice]')].find(button => button.dataset.choice === key)
      if (picked) picked.focus()
      return
    }
    if ('clear' in target.dataset) {
      query = ''
      $('project-search').value = ''
      renderLanes()
      renderSearchState()
      $('project-search').focus()
    }
  })
}

async function start() {
  try {
    const response = await fetch('./data/weekend.json', {cache: 'no-store'})
    if (!response.ok) throw Error('Snapshot unavailable (' + response.status + ')')
    data = await response.json()
    if (!data || !Array.isArray(data.projects) || !Array.isArray(data.devices) || !Array.isArray(data.events)) throw Error('Snapshot has an unexpected shape')
    byId = new Map(data.projects.map(project => [project.id, project]))
    const pending = data.decisions.find(item => item.state === 'pending')
    selectedId = pending && byId.has(pending.projectId) ? pending.projectId : data.projects[0]?.id
    $('snapshot-time').textContent = '· ' + fmtTime(data.meta.generatedAt) + ' · fictional'
    $('demo-app').setAttribute('aria-busy', 'false')
    wireEvents()
    renderAll()
  } catch (error) {
    $('demo-app').setAttribute('aria-busy', 'false')
    $('device-strip').innerHTML = ''
    $('demo-error').hidden = false
    $('demo-error').textContent = 'The fictional snapshot could not load: ' + error.message + '. Reload the page to try again.'
  }
}
start()
