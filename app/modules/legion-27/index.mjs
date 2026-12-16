export function shortTitle(text) {
  if (typeof text !== "string") return "Untitled";
  const s = text.trim().replace(/\s+/g, " ");
  if (s.length === 0) return "Untitled";
  const points = Array.from(s);
  if (points.length > 52) return points.slice(0,49).join("") + "...";
  return s;
}
