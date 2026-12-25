import { el } from '../core/dom';

/** Line drawings on a 24 by 24 grid, one per skill. A leading "f" fills the shape. */
const P: Record<string, string[]> = {
  frag: ['M4 20 14 10', 'M9 20H4v-5', 'fM14 4l1.6 3.4L19 6l-1.4 3.4L21 11l-3.4 1.6L19 16l-3.4-1.4L14 18l-1.6-3.4L9 16l1.4-3.4L7 11l3.4-1.6L9 6l3.4 1.4z'],
  adrenaline: ['M2 13h4l2-6 4 12 3-9 2 3h5'],
  flash: ['M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8', 'fM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  storm: ['fM13 2 5 13.5h5L8.5 22 19 9.5h-6z'],
  dash: ['M12 5l7 7-7 7', 'M6 5l7 7-7 7', 'M2 12h9'],
  cloak: ['M4 20V11a8 8 0 0 1 16 0v9l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2z', 'M9 11h.1M15 11h.1'],
  blink: ['M5 6v12M9 4v16', 'M13 12h8M17 8l4 4-4 4'],
  dark: ['fM15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3z'],
  mine: ['M4 17h16M7 17a5 5 0 0 1 10 0', 'M12 9V6M5 11 3 9M19 11l2-2', 'fM11 13h2v2h-2z'],
  scan: ['M12 21a9 9 0 1 1 9-9M12 16a4 4 0 1 1 4-4', 'M12 12l8-8'],
  grapple: ['M4 20 15 9', 'M12 4a6 6 0 0 1 8 8M12 4l1 4M20 12l-4-1'],
  pierce: ['M2 12h12', 'fM14 7l8 5-8 5z', 'M8 4v5M8 15v5'],
  jet: ['M8 4h8v8H8zM9 12l-1 3h8l-1-3', 'M9 18v3M12 17v4M15 18v3'],
  strike: ['M12 3v9M9 9l3 3 3-3', 'M4 17a8 3 0 0 0 16 0 8 3 0 0 0-16 0z'],
  gust: ['M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6'],
  feather: ['M4 20 14 10', 'M20 3c-7 0-12 4-12 11l3 0c6 0 9-5 9-11z'],
  shield: ['M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'],
  slam: ['M12 3v9M8 8l4 4 4-4', 'M3 20l4-4 3 3 2-3 2 3 3-3 4 4'],
  bastion: ['M3 6h18v12H3zM3 12h18M9 6v6M15 6v6M6 12v6M12 12v6M18 12v6'],
  bulwark: ['fM12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'],
  turret: ['M8 8h8v5H8zM16 10h6M12 13v3M12 16l-5 5M12 16l5 5M12 16v5'],
  emp: ['M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0', 'M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9', 'M17 5l2-2M7 19l-2 2'],
  bug: ['M8 10a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z', 'M8 11 4 8M8 14H3M8 17l-4 3M16 11l4-3M16 14h5M16 17l4 3M10 6 8 3M14 6l2-3'],
  lockdown: ['M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', 'M12 14v3'],
  molotov: ['fM12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.500-7C10 8 11 5 12 2z'],
  rocket: ['M14 4c4-1 6 0 6 0s1 2 0 6l-7 7-6-6z', 'M7 11l-4 1 3 3M13 17l-1 4-3-3', 'M5 19l3-3'],
  firewall: ['M3 20c0-4 2-5 2.500-9C7 13 8 14 8 17c1-3 2-5 4-11 2 5 3 8 4 11 0-3 1-4 2.500-6 .5 4 2.500 5 2.500 9z'],
  barrage: ['M5 4v6M3 8l2 2 2-2M12 3v6M10 7l2 2 2-2M19 4v6M17 8l2 2 2-2', 'M3 19h18M5 15l1 2M12 14v3M19 15l-1 2'],
  cloud: ['fM7 19a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 9a5 5 0 0 1 0 10z'],
  icewall: ['M4 20V9l4-5 4 6 3-4 5 6v8zM8 4v16M15 6v14'],
  fogline: ['M3 7h11M17 7h4M3 12h5M11 12h10M3 17h13M19 17h2'],
  blizzard: ['M12 2v20M3.400 7l17.200 10M20.600 7 3.400 17', 'M9 4l3 2.500L15 4M9 20l3-2.500 3 2.500'],
  heal: ['fM9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  smoke: ['M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8z', 'M8 21h8'],
  mire: ['M3 15c2 0 2-2 4.500-2S10 15 12 15s2-2 4.500-2S19 15 21 15M3 19c2 0 2-2 4.500-2S10 19 12 19s2-2 4.500-2S19 19 21 19', 'M12 4v5M10 7l2 2 2-2'],
  revive: ['M12 21V9M7 13l5-5 5 5', 'M5 6a9 9 0 0 1 14 0'],
  drum: ['M4 8a8 3 0 0 0 16 0 8 3 0 0 0-16 0zM4 8l2 11c3 2 9 2 12 0l2-11'],
  aegis: ['M9 5l6 2v4c0 3-3 5-6 6-3-1-6-3-6-6V7z', 'M17 6a9 9 0 0 1 0 12M20 4a13 13 0 0 1 0 16'],
  daze: ['M12 12c0-1.500 2-1.500 2 .5 0 3-5 3-5-.5 0-5 8-5 8 .5 0 7-11 7-11-.5C6 3 20 3 20 12'],
  warcry: ['M3 10v4l5 0 9 5V5l-9 5zM20 9a4 4 0 0 1 0 6'],
  assault: ['M4 4l12 12M20 4 8 16M14 18l4-4M6 14l4 4M16 16l4 4M8 16l-4 4'],
  scout: ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v5M12 17v5M2 12h5M17 12h5'],
  guard: ['M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6z', 'fM12 6.500l4.800 1.800v3c0 2.900-2 5-4.800 6.200z'],
  control: ['M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5'],
  support: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  pen: ['M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'],
  passive: ['M12 3l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.700l-5.400 3 1.100-6.100L3.200 9.400l6.100-.8z'],
  tip: ['M9 17h6M10 20h4M8.500 14a6 6 0 1 1 7 0c-.6.5-.5 1.500-.5 3H9c0-1.500.1-2.500-.5-3z'],
  nade: ['M7 13a5 5 0 0 0 10 0 5 5 0 0 0-10 0zM10 8V5h4v3M14 5h4v4'],
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(id: string) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  for (const d of P[id] ?? P.frag) {
    const p = document.createElementNS(NS, 'path'), full = d[0] === 'f';
    p.setAttribute('d', full ? d.slice(1) : d);
    if (full) p.setAttribute('class', 'full');
    s.append(p);
  }
  return s;
}
/** Difficulty as one to three marks. */
export const level = (n: number) => el('span', { class: 'hard', role: 'img', 'aria-label': ['Dễ chơi', 'Vừa sức', 'Cần luyện tập'][n - 1] }, ...[1, 2, 3].map((i) => el('i', { class: i <= n ? 'on' : '' })));
