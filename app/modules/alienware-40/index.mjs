export function connectionLabel(open, ageSeconds) {
  if (open !== true) return 'Closed';
  if (typeof ageSeconds !== 'number' || !Number.isFinite(ageSeconds) || ageSeconds < 0) return 'Waiting';
  if (ageSeconds <= 30) return 'Connected';
  if (ageSeconds <= 90) return 'Delayed';
  return 'Stale';
}
