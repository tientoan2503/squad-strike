/** Remembered settings. Storage can be blocked, and the game must run without it. */
export function load(key: string) { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } }
export function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* not remembered */ } }
