export function workSummary(states) {
  if (!Array.isArray(states)) return { active: 0, needsMe: 0, done: 0, waiting: 0 };
  let active = 0, needsMe = 0, done = 0, waiting = 0;
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    if (s === 'running') active++;
    else if (s === 'blocked' || s === 'review') needsMe++;
    else if (s === 'done') done++;
    else if (s === 'queued' || s === 'waiting') waiting++;
  }
  return { active, needsMe, done, waiting };
}
