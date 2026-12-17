export function projectNames(chats) {
  if (!Array.isArray(chats)) return [];
  const seen = new Set();
  const names = [];
  for (let i = 0; i < chats.length; i++) {
    const chat = chats[i];
    if (!chat || typeof chat !== 'object') continue;
    const project = chat.project;
    if (typeof project !== 'string') continue;
    const name = project.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}
