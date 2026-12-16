export function matchesProject(terms, query) {
  if (typeof query !== "string" || query.trim() === "") return true;
  const qWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 0);
  if (qWords.length === 0) return true;
  const tStr = Array.isArray(terms) ? terms.join(" ") : "";
  const tLower = tStr.toLowerCase();
  for (const w of qWords) {
    if (tLower.indexOf(w) === -1) return false;
  }
  return true;
}
