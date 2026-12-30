// Saved progress. Works for this visit even when the browser blocks storage or it is full,
// and ignores anything saved that is not a plain object.
const memory = {};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function load(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    if (isObject(v) && !memory[key]) return v;
  } catch { /* blocked, or damaged */ }
  return memory[key] ? structuredClone(memory[key]) : {};
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    delete memory[key];
  } catch {
    memory[key] = structuredClone(value);
  }
}
