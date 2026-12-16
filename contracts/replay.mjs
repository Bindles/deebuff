const kinds = new Set(['project', 'checkout', 'contribution', 'task', 'run', 'evidence', 'device'])
const freshness = new Set(['fresh', 'stale', 'unknown'])
const fields = new Set(['projectId', 'entityId', 'eventId', 'kind', 'observedAt', 'source', 'freshness', 'value', 'parentRunId'])
const id = s => typeof s === 'string' && s.trim().length > 0
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0

// Canonical JSON for comparisons within this implementation. Arrays retain order.
function canonical(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (Number.isFinite(value)) return value === 0 ? 0 : value
  if (typeof value !== 'object' || ancestors.has(value)) throw TypeError('Expected acyclic JSON')
  ancestors.add(value)
  let out
  if (Array.isArray(value)) {
    out = Array.from(value, v => canonical(v, ancestors))
  } else {
    const proto = Object.getPrototypeOf(value)
    if (proto !== null && proto !== Object.prototype) throw TypeError('Expected a plain JSON object')
    out = Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k], ancestors)]))
  }
  ancestors.delete(value)
  return out
}

function validate(e, index) {
  if (!e || !id(e.projectId) || !id(e.eventId) || !id(e.entityId) || !kinds.has(e.kind) ||
      !(e.source === null || id(e.source)) || !freshness.has(e.freshness) ||
      !(e.observedAt === null || Number.isSafeInteger(e.observedAt)) ||
      !Object.hasOwn(e, 'value') || Object.keys(e).some(k => !fields.has(k)) ||
      (e.parentRunId != null && (!id(e.parentRunId) || e.kind !== 'run' || e.parentRunId === e.entityId))) {
    throw TypeError('Invalid activity event at index ' + index)
  }
}

// Apply to the full input log. A late conflict must be able to expose a previous observation.
export function replay(events) {
  if (!Array.isArray(events)) throw TypeError('Expected an event array')
  const unique = new Map()
  const conflicts = new Map()
  for (let i = 0; i < events.length; i++) {
    const e = canonical(events[i])
    validate(e, i)
    if (e.parentRunId === null) delete e.parentRunId
    const key = JSON.stringify([e.projectId, e.eventId])
    const prev = unique.get(key)
    if (!prev) {
      unique.set(key, e)
      continue
    }
    const variant = JSON.stringify(e)
    let variants = conflicts.get(key)
    if (!variants) {
      const original = JSON.stringify(prev)
      if (original === variant) continue
      variants = new Map([[original, prev]])
      conflicts.set(key, variants)
    }
    variants.set(variant, e)
  }

  const latest = new Map()
  for (const [key, e] of unique) {
    if (conflicts.has(key)) continue
    const entity = JSON.stringify([e.projectId, e.kind, e.entityId])
    const prev = latest.get(entity)
    if (!prev || (e.observedAt ?? -Infinity) > (prev.observedAt ?? -Infinity) ||
        (e.observedAt === prev.observedAt && e.eventId > prev.eventId)) latest.set(entity, e)
  }
  const ordered = map => [...map.entries()].sort(([a], [b]) => compare(a, b)).map(([, v]) => v)
  return {
    latest: ordered(latest),
    conflicts: ordered(conflicts).map(map => {
      const variants = ordered(map)
      const {projectId, eventId} = variants[0]
      return {projectId, eventId, variants}
    })
  }
}
