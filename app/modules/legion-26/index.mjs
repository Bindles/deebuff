export function shortTitle(text) {
  if (typeof text !== 'string') return 'Untitled';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled';
  const chars = Array.from(clean);
  if (chars.length <= 52) return clean;
  return chars.slice(0, 49).join('') + '...';
}
