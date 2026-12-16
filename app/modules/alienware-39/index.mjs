export function inboxCounts(states) {
  if (!Array.isArray(states)) return { queued: 0, delivered: 0, blocked: 0 };
  const counts = { queued: 0, delivered: 0, blocked: 0 };
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    if (s === "queued") counts.queued++;
    else if (s === "delivered") counts.delivered++;
    else if (s === "blocked") counts.blocked++;
  }
  return counts;
}
