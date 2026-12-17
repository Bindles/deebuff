export function chooseToolHost(hosts, required) {
  if (!Array.isArray(hosts) || !Array.isArray(required) || required.length === 0) return null;
  if (!required.every(tool => typeof tool === 'string')) return null;
  const eligible = [];
  for (let i = 0; i < hosts.length; i++) {
    const host = hosts[i];
    if (!host || typeof host !== 'object') continue;
    if (typeof host.name !== 'string' || host.name.length === 0) continue;
    if (host.online !== true || host.busy !== false) continue;
    if (!Array.isArray(host.tools)) continue;
    if (!required.every(tool => host.tools.includes(tool))) continue;
    eligible.push(host.name);
  }
  if (eligible.includes('alienware')) return 'alienware';
  return eligible.length ? eligible[0] : null;
}
