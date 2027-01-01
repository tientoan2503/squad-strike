import { dart, fly } from './drone.js';
import { execute } from './execute.js';
import { Room } from './room.js';
import { AGENTS, LIMITS } from '../shared/config.js';
import { MAPS, MAP_IDS } from '../shared/maps.js';

/** Rooms and the people in them, independent of how messages travel. Runs in Node and in a browser tab. */
export class Hub {
  /** debug: the module server/debug.js, on the dev server only. */
  constructor({ lan = [], slack = 1, debug = null } = {}) {
    this.debug = debug;
    this.rooms = new Map();
    this.lan = lan;
    this.slack = slack;
  }

  newCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let c;
    do c = Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); while (this.rooms.has(c));
    return c;
  }
  listing() {
    return [...this.rooms.values()].map((r) => ({ code: r.code, mode: r.mode, map: r.map, phase: r.phase, n: r.players.size, host: r.players.get(r.host)?.name ?? '' }));
  }

  /** ws needs readyState and send(string). Returns the handlers for what arrives from that side. */
  connect(ws) {
    let room = null, me = null;
    const reply = (m) => ws.send(JSON.stringify(m));
    const receive = (m) => {
      if (!m || typeof m !== 'object') return;
      const now = Date.now();
      if (m.t === 'ping') { reply({ t: 'pong', c: m.c, now }); return; }
      if (!me) {
        if (m.t === 'rooms') reply({ t: 'rooms', rooms: this.listing(), lan: this.lan });
        if (m.t !== 'join') return;
        const code = String(m.code ?? '').toUpperCase().trim();
        if (code) {
          room = this.rooms.get(code);
          if (!room) { reply({ t: 'err', msg: `Không tìm thấy phòng ${code.slice(0, 8)}.` }); return; }
        } else {
          const c = this.newCode();
          room = new Room(c, Object.hasOwn(LIMITS, m.mode) ? m.mode : 'tdm', this.slack, Object.hasOwn(MAPS, m.map) ? m.map : MAP_IDS[0]);
          this.rooms.set(c, room);
        }
        room.enter();
        me = room.add({
          ws, name: String(m.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Lính mới',
          agent: Object.hasOwn(AGENTS, m.agent) ? m.agent : 'loi',
        });
        if (!me) reply({ t: 'err', msg: `Phòng đã đủ ${room.cap} người.` });
        return;
      }
      room.enter();
      switch (m.t) {
        case 'st': room.move(me, m, now); break;
        case 'shoot': room.shoot(me, m.o, m.d, m.at, now, !!m.all); break;
        case 'exe': execute(room, me, m.id, m.at, now); break;
        case 'reload': room.reload(me, now); break;
        case 'nade': room.throwNade(me, m.o, m.d, now); break;
        case 'skill': room.skill(me, m.i, m.o, m.d, now, m.k); break;
        case 'fly': fly(room, me, m, now); break;
        case 'dart': dart(room, me, m.d, m.at, now); break;
        case 'agent': room.setAgent(me, m.agent); break;
        case 'team': room.setTeam(me, m.team, now); break;
        case 'mode': if (room.host === me.id) room.setMode(m.mode); break;
        case 'rules': if (room.host === me.id) room.setRules(m); break;
        case 'map': if (room.host === me.id) room.setMap(m.map); break;
        case 'lock': room.lock(me); break;
        case 'bot': if (room.host === me.id && room.phase !== 'pick') m.add ? room.addBot() : room.removeBot(); break;
        case 'start': if (room.host === me.id) room.start(); break;
        case 'dbg': this.debug?.command(room, me, m, now); break;
      }
    };
    const close = () => {
      if (!me) return;
      room.remove(me);
      me = null;
      if (!room.humans.length) this.rooms.delete(room.code);
    };
    return { receive, close };
  }

  tick(now) {
    for (const r of this.rooms.values()) {
      try { this.debug?.tend(r, now); r.tick(now); } catch (e) { console.error('Room', r.code, e); }
    }
  }
}
