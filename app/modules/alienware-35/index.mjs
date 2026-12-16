export function requiredTools(files) {
    if (!Array.isArray(files)) return [];
    const set = new Set();
    for (const f of files) {
        if (typeof f !== 'string') continue;
        if (f === 'package.json') set.add('node');
        else if (f === 'pyproject.toml' || f === 'requirements.txt') set.add('python');
        else if (f === 'Gemfile') set.add('ruby');
        else if (f === 'Cargo.toml') set.add('rust');
    }
    const order = ['node', 'python', 'ruby', 'rust'];
    const result = [];
    for (const t of order) {
        if (set.has(t)) result.push(t);
    }
    return result;
}
