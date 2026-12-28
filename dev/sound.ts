// Sound lab: /dev/sound.html?id=medina. Someone walks circles on a real map while you listen for distance, direction and walls.
import { BOXES, HALF, MAP, lineOfSight, topAt, useMap } from '../shared/map.js';
import { WEAPONS } from '../shared/config.js';
import { MAPS, MAP_IDS } from '../shared/maps.js';
import { sound } from '../src/audio';
import { surfaceAt, type Surface } from '../src/audio/surface';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = document.createElement('canvas'), g = cv.getContext('2d')!;
document.body.prepend(cv);
const EAR = 1.6, SPEED = { walk: 3.4, run: 6, stop: 0 }, STRIDE = { walk: 1.9, run: 2.4 };
const COLOR: Record<Surface, string> = {
  concrete: '#5d636b', tile: '#8b8f96', stone: '#776d62', wood: '#8a6440', crate: '#a0703a', gravel: '#80745f', grass: '#4f7a45',
  soft: '#7a4f6d', water: '#3d7fa8', grate: '#5a8fb0', metal: '#3f6f8f',
};
const me = { x: 0, z: 0, yaw: 0 };
const bot = { cx: 0, cz: 0, a: 0, r: 12, gait: 'run' as 'walk' | 'run' | 'stop', walked: 0, x: 0, z: 0, on: 'concrete' as Surface };
let scale = 1, ox = 0, oy = 0, dragging = false, turn = 0, last = performance.now();

const dpr = () => devicePixelRatio || 1;
/** The walker climbs onto anything up to container height, so its steps cross crates, containers and stairs. */
const feet = (x: number, z: number) => {
  let y = 0;
  for (const b of BOXES) if (b.max[1] <= 3 && topAt(b, x, z) > y && x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2]) y = topAt(b, x, z);
  return y;
};
const sx = (x: number) => ox + x * scale, sy = (z: number) => oy + z * scale;
const toWorld = (e: MouseEvent) => ({ x: (e.clientX * dpr() - ox) / scale, z: (e.clientY * dpr() - oy) / scale });

function fit() {
  cv.width = innerWidth * dpr(); cv.height = innerHeight * dpr();
  cv.style.width = `${innerWidth}px`; cv.style.height = `${innerHeight}px`;
  // The panel takes the left edge; the map gets the rest.
  const left = 300 * dpr(), pad = 20 * dpr();
  scale = Math.min((cv.width - left - 2 * pad) / (2 * HALF.x), (cv.height - 2 * pad) / (2 * HALF.z));
  ox = left + (cv.width - left) / 2; oy = cv.height / 2;
}
function pick(id: string) {
  useMap(id);
  history.replaceState(null, '', `?id=${id}`);
  const s = (MAP.spawns as { red: { x: number; z: number; yaw: number }[] }).red[0];
  Object.assign(me, { x: s.x, z: s.z, yaw: s.yaw });
  Object.assign(bot, { cx: s.x, cz: s.z });
  fit();
}

const maps = $<HTMLSelectElement>('map');
for (const id of MAP_IDS) maps.add(new Option(`${(MAPS as Record<string, { name: string }>)[id].name} (${id})`, id));
maps.value = MAP_IDS.includes(new URLSearchParams(location.search).get('id') ?? '') ? new URLSearchParams(location.search).get('id')! : MAP_IDS[0];
maps.onchange = () => pick(maps.value);
pick(maps.value);

for (const b of document.querySelectorAll<HTMLButtonElement>('#gaits button')) {
  b.onclick = () => {
    bot.gait = b.dataset.g as typeof bot.gait;
    for (const o of document.querySelectorAll('#gaits button')) o.classList.toggle('on', o === b);
  };
}
const radius = $<HTMLInputElement>('radius');
radius.oninput = () => { bot.r = Number(radius.value); $('rv').textContent = `${bot.r} m`; };
const gun = $<HTMLSelectElement>('gun');
for (const [id, w] of Object.entries(WEAPONS)) gun.add(new Option(`${w.name} (${id})`, id));
gun.add(new Option('Tháp súng (turret)', 'turret'));
const fire = (n: number) => {
  const rpm = (WEAPONS as Record<string, { rpm: number }>)[gun.value]?.rpm ?? 600;
  for (let i = 0; i < n; i++) setTimeout(() => sound.shot(gun.value, { x: bot.x, y: 1.4, z: bot.z }, 'bot'), (i * 60000) / rpm);
};
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-s]')) {
  b.onclick = () => {
    const at = { x: bot.x, y: 1.4, z: bot.z };
    if (b.dataset.s === 'boom') sound.boom({ ...at, y: 0.5 });
    else if (b.dataset.s === 'land') { const y = feet(at.x, at.z); sound.step({ ...at, y }, 'land'); bot.on = surfaceAt(at.x, y, at.z); }
    else fire(b.dataset.s === 'burst' ? 12 : 1);
  };
}
$('start').onclick = () => { sound.unlock(); $('start').remove(); };

cv.addEventListener('pointerdown', (e) => {
  const w = toWorld(e);
  if (e.shiftKey) { bot.cx = w.x; bot.cz = w.z; return; }
  dragging = true;
  Object.assign(me, w);
});
addEventListener('pointermove', (e) => { if (dragging) Object.assign(me, toWorld(e)); });
addEventListener('pointerup', () => { dragging = false; });
cv.addEventListener('wheel', (e) => { me.yaw -= e.deltaY * 0.004; e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => { if (e.code === 'KeyA') turn = 1; if (e.code === 'KeyD') turn = -1; });
addEventListener('keyup', (e) => { if (e.code === 'KeyA' || e.code === 'KeyD') turn = 0; });
addEventListener('resize', fit);

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  me.yaw += turn * 2.2 * dt;
  const speed = SPEED[bot.gait];
  bot.a += (speed * dt) / bot.r;
  bot.x = bot.cx + Math.cos(bot.a) * bot.r;
  bot.z = bot.cz + Math.sin(bot.a) * bot.r;
  if (bot.gait !== 'stop') {
    bot.walked += speed * dt;
    if (bot.walked > STRIDE[bot.gait]) {
      bot.walked = 0;
      const y = feet(bot.x, bot.z);
      sound.step({ x: bot.x, y, z: bot.z }, bot.gait);
      bot.on = surfaceAt(bot.x, y, bot.z);
    }
  }
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  sound.listen({ x: me.x, y: EAR, z: me.z }, { x: fx, y: 0, z: fz });
  draw(fx, fz);
  requestAnimationFrame(frame);
}

function draw(fx: number, fz: number) {
  const k = dpr();
  g.fillStyle = '#15181c';
  g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#2a3038';
  g.strokeRect(sx(-HALF.x), sy(-HALF.z), 2 * HALF.x * scale, 2 * HALF.z * scale);
  for (const f of MAP.decor as { k: string; p: number[]; w: number; d: number }[]) {
    if (f.k !== 'floor') continue;
    g.fillStyle = COLOR[surfaceAt(f.p[0], 0, f.p[2])] + '55';
    g.fillRect(sx(f.p[0] - f.w / 2), sy(f.p[2] - f.d / 2), f.w * scale, f.d * scale);
  }
  // Walls in light grey, what you can stand on in its surface colour; roofs and walkways overhead only as outlines.
  for (const b of [...BOXES].sort((a, c) => a.max[1] - c.max[1])) {
    const x = sx(b.min[0]), y = sy(b.min[2]), w = (b.max[0] - b.min[0]) * scale, d = (b.max[2] - b.min[2]) * scale;
    if (b.min[1] > 2) { g.strokeStyle = '#ffffff22'; g.strokeRect(x, y, w, d); continue; }
    const mx = (b.min[0] + b.max[0]) / 2, mz = (b.min[2] + b.max[2]) / 2;
    g.fillStyle = b.max[1] > 2 ? '#c9ccd1' : COLOR[surfaceAt(mx, topAt(b, mx, mz), mz)];
    g.fillRect(x, y, w, d);
  }
  // The walking circle, and the straight line from ear to feet: red when a wall is in the way.
  g.setLineDash([6 * k, 6 * k]);
  g.strokeStyle = '#ffffff40';
  g.beginPath(); g.arc(sx(bot.cx), sy(bot.cz), bot.r * scale, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  const clear = lineOfSight([me.x, EAR, me.z], [bot.x, feet(bot.x, bot.z) + 0.3, bot.z]);
  g.strokeStyle = clear ? '#5fd38a' : '#ff5a4e';
  g.lineWidth = 2 * k;
  g.beginPath(); g.moveTo(sx(me.x), sy(me.z)); g.lineTo(sx(bot.x), sy(bot.z)); g.stroke();
  g.lineWidth = 1;
  g.fillStyle = '#ffb347';
  g.beginPath(); g.arc(sx(bot.x), sy(bot.z), 7 * k, 0, Math.PI * 2); g.fill();
  // You: a triangle pointing where you face.
  const rx = -fz, rz = fx, s = 14 * k;
  g.fillStyle = '#5ab4ff';
  g.beginPath();
  g.moveTo(sx(me.x) + fx * s, sy(me.z) + fz * s);
  g.lineTo(sx(me.x) - fx * s * 0.6 + rx * s * 0.6, sy(me.z) - fz * s * 0.6 + rz * s * 0.6);
  g.lineTo(sx(me.x) - fx * s * 0.6 - rx * s * 0.6, sy(me.z) - fz * s * 0.6 - rz * s * 0.6);
  g.fill();

  const h = sound.heard, dx = bot.x - me.x, dz = bot.z - me.z;
  const side = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * (180 / Math.PI);
  const where = Math.abs(side) < 30 ? 'trước mặt' : Math.abs(side) > 150 ? 'sau lưng' : side > 0 ? 'bên phải' : 'bên trái';
  $('read').textContent = [
    `khoảng cách  ${Math.hypot(dx, dz).toFixed(1)} m`,
    `hướng        ${Math.abs(side).toFixed(0)}° ${where}`,
    `mặt sàn      ${bot.on}`,
    `bước gần nhất:`,
    `  âm lượng   ${(20 * Math.log10(Math.max(h.near, 1e-4))).toFixed(1)} dB`,
    `  bị chặn    ${(h.shut * 100).toFixed(0)}%`,
    `  lọc cao    ${Math.round(h.cut)} Hz`,
  ].join('\n');
}
requestAnimationFrame(frame);
Object.assign(window, { sound, me, bot });
