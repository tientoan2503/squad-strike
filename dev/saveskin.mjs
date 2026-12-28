// Keeps the skins made on /dev/skins.html: pictures in public/agents/skins/, names and choices in src/skins.json. Dev server only.
import fs from 'node:fs';
import { AGENTS } from '../shared/config.js';
import { local } from './local.mjs';

const BOOK = new URL('../src/skins.json', import.meta.url), DIR = new URL('../public/agents/skins/', import.meta.url);
const MAX = 4e6;

/** What message `m` makes of the book: the new book, plus a picture to write or drop. Returns the problem as text if it cannot be done. */
export function apply(m, book) {
  if (!m || typeof m !== 'object' || typeof m.agent !== 'string' || !Object.hasOwn(AGENTS, m.agent)) return 'Không có nhân vật này';
  const next = structuredClone(book), list = (next.list[m.agent] ??= []), at = list.findIndex((s) => s.id === m.id), file = (id) => `${m.agent}-${id}.webp`;
  const tidy = () => { if (!list.length) delete next.list[m.agent]; return next; };
  if (m.do === 'use') {
    if (m.id && at < 0) return 'Không có skin này';
    if (m.id) next.use[m.agent] = m.id; else delete next.use[m.agent];
    return { book: tidy() };
  }
  if (m.do === 'drop') {
    if (at < 0) return 'Không có skin này';
    list.splice(at, 1);
    if (next.use[m.agent] === m.id) delete next.use[m.agent];
    return { book: tidy(), drop: file(m.id) };
  }
  if (m.do !== 'save') return 'Không hiểu yêu cầu';
  const image = Buffer.from(typeof m.image === 'string' ? m.image : '', 'base64');
  if (image.length > MAX || image.toString('latin1', 0, 4) !== 'RIFF' || image.toString('latin1', 8, 12) !== 'WEBP') return 'Ảnh không hợp lệ';
  if (m.id) return at < 0 ? 'Không có skin này' : { book: next, write: file(m.id), image };
  const name = typeof m.name === 'string' ? m.name.trim().slice(0, 40) : '';
  if (!name) return 'Skin cần có tên';
  if (list.some((s) => s.name === name)) return 'Đã có skin tên này';
  const plain = name.toLowerCase().replaceAll('đ', 'd').normalize('NFD').replace(/[^a-z0-9]+/g, (x) => (/^\p{M}+$/u.test(x) ? '' : '-')).replace(/^-|-$/g, '') || 'skin';
  let id = plain;
  for (let n = 2; list.some((s) => s.id === id); n++) id = `${plain}-${n}`;
  list.push({ id, name });
  return { book: next, write: file(id), image };
}

export const saveSkin = local(MAX * 1.4, (m) => {
  const now = fs.readFileSync(BOOK, 'utf8'), r = apply(m, JSON.parse(now));
  if (typeof r === 'string') return r;
  // The picture comes first, so that the list never names one that is not there.
  if (r.write) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(new URL(r.write, DIR), r.image); }
  // Writing the file reloads every open page, so only when it says something new.
  const text = JSON.stringify(r.book, null, 2) + '\n';
  if (text !== now) fs.writeFileSync(BOOK, text);
  if (r.drop) fs.rmSync(new URL(r.drop, DIR), { force: true });
});
