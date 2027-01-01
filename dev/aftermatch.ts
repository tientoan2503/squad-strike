// What the guns did in the match that just ended, on the dev server only. The same numbers as on /dev/monitor.html.
import type { Net } from '../src/net/net';
import { fetchMatches, show } from './gunboard';

const CSS = `
#guns-after { position: fixed; right: 16px; top: 16px; z-index: 60; box-sizing: border-box; max-width: min(700px, calc(100vw - 32px)); max-height: 34vh; overflow: auto; padding: 10px 14px; border-radius: 5px; background: rgba(22,30,35,.96); color: #e8edf0; font: 14px/1.45 system-ui, sans-serif; pointer-events: auto; }
#guns-after header { display: flex; gap: 14px; align-items: center; margin-bottom: 6px; } #guns-after header b { margin-right: auto; }
#guns-after .gb th, #guns-after .gb td { padding: 5px 8px; }
#guns-after a { color: #6fcbff; } #guns-after button { min-height: 30px; padding: 0 10px; border: 1px solid #45525b; border-radius: 4px; background: #232d34; color: inherit; font: inherit; cursor: pointer; }`;

/** code: of the room this page is in. */
export function afterMatch(net: Net, code: () => string) {
  const style = document.createElement('style'), box = document.createElement('section'), head = document.createElement('header'), name = document.createElement('b'), more = document.createElement('a'), shut = document.createElement('button'), body = document.createElement('div');
  style.textContent = CSS;
  box.id = 'guns-after';
  box.hidden = true;
  name.textContent = 'Súng trong trận vừa rồi';
  Object.assign(more, { href: '/dev/monitor.html', target: '_blank', textContent: 'Mở monitor súng' });
  Object.assign(shut, { type: 'button', textContent: 'Đóng', onclick: () => { box.hidden = true; } });
  head.append(name, more, shut);
  box.append(head, body);
  document.head.append(style);
  document.body.append(box);
  net.on('end', () => {
    const here = code();
    // The server writes it down on its next tick.
    setTimeout(async () => {
      const last = (await fetchMatches().catch(() => [])).filter((m) => !m.run && m.id.endsWith(`-${here}`)).sort((a, b) => b.at - a.at)[0];
      if (!last) return;
      show(body, [last], { who: 'h', old: false });
      box.hidden = false;
    }, 700);
  });
  net.on('welcome', () => { box.hidden = true; });
}
