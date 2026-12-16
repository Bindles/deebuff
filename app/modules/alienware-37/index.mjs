export function missingTools(required, available) {
  const r = Array.isArray(required) ? required : [];
  const a = Array.isArray(available) ? available : [];
  const seen = new Set();
  const result = [];
  for (let i = 0; i < r.length; i++) {
    const tool = r[i];
    if (!seen.has(tool) && !a.includes(tool)) {
      seen.add(tool);
      result.push(tool);
    }
  }
  return result;
}
