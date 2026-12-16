export function attentionRank(item) {
    if (!item || typeof item.state !== 'string') return 5;
    const states = { blocked: 0, review: 1, waiting: 2, running: 3, done: 4 };
    return Object.hasOwn(states, item.state) ? states[item.state] : 5;
}
