import { Hub } from '../../server/hub.js';
import { LIMITS, TICK_MS } from '../../shared/config.js';
import { MAPS, MAP_IDS } from '../../shared/maps.js';
import type { Link, Msg } from './net';

/*
 * Multiplayer without a server, for the page published as a Claude artifact.
 *
 * Whoever creates a room runs the match in their own tab. Everyone in the page's shared room publishes one
 * small object ("presence"); others always get the newest version but may miss some in between. So:
 * - positions travel as "latest value";
 * - events travel in a numbered log that is repeated until the other side confirms it, so none is lost.
 */

interface Peer { peer: string; sameTab: boolean; kind: string; presence: Readonly<Record<string, unknown>> }
interface Cap {
  presence(patch: Record<string, unknown>): Promise<void>;
  peers(): readonly Peer[];
  onPeers(f: () => void, err?: (e: { code: string }) => void): () => void;
  connected(): boolean;
}
type To = 0 | string | string[];
interface HostPacket { v: number; k: number; r: { code: string; mode: string; map: string; phase: string; n: number; host: string }; a: Record<string, number>; q?: [number, [To, Msg][]]; s?: Msg }
interface GuestPacket { v: number; k: number; to: string; id: string; ack: number; q?: [number, Msg[]]; st?: [number, Msg] }

/** Pages of different versions ignore each other's rooms. */
const VERSION = 11;
const LIMIT = 3900; // The platform refuses objects over 4096 bytes.
const EVENT_GAP = 33, STATE_GAP = 50, BEAT = 1000;
const STALE = 1500, GONE = 15000, MISSING = 3000, BACKLOG = 32000;

const utf8 = new TextEncoder();
const size = (v: unknown) => utf8.encode(JSON.stringify(v)).length;
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Sends the oldest unconfirmed entries first, as many as fit. */
function windowOf<T>(log: { seq: number; bytes: number; out: T }[], from: number, room: number): [number, T[]] | undefined {
  const out: T[] = [];
  let first = 0;
  for (const e of log) {
    if (e.seq <= from) continue;
    if ((room -= e.bytes + 1) < 0) break;
    first ||= e.seq;
    out.push(e.out);
  }
  return out.length ? [first, out] : undefined;
}

/* ---------- Host side ---------- */

interface Conn { peer: string; id: string; base: number; ack: number; last: number; st: number; seen: number; missing: number; packet: unknown; hub: { receive(m: unknown): void; close(): void } }

class Host {
  hub = new Hub({ slack: 2 });
  private conns = new Map<string, Conn>();
  private log: { seq: number; bytes: number; out: [To, Msg]; raw: string; to: Set<string> }[] = [];
  private seq = 0;
  private snap: Msg | undefined;
  private nextTick = 0;
  fresh = false;

  private push(id: string, raw: string) {
    if (raw.startsWith('{"t":"snap"')) { this.snap = JSON.parse(raw); return; }
    const top = this.log[this.log.length - 1];
    // Broadcasts arrive as the same string once per person; keep one copy with a list of recipients.
    if (top && top.raw === raw && !top.to.has(id)) top.to.add(id);
    else this.log.push({ seq: ++this.seq, bytes: 0, out: [0, JSON.parse(raw)], raw, to: new Set([id]) });
    const e = this.log[this.log.length - 1], ids = [...this.conns.values()].map((c) => c.id), without = ids.filter((i) => !e.to.has(i));
    e.out[0] = e.to.size === 1 ? id : !without.length ? 0 : without.length === 1 ? `!${without[0]}` : [...e.to];
    e.bytes = size(e.out);
    this.fresh = true;
  }

  private drop(c: Conn) {
    this.conns.delete(c.peer);
    c.hub.close();
    if (!this.conns.size) this.log = [];
    this.fresh = true;
  }

  /** Reads what every guest published. */
  read(peers: readonly Peer[], me: string, now: number, online: boolean) {
    const here = new Set<string>();
    for (const p of peers) {
      const g = p.presence.ss as GuestPacket | undefined;
      if (p.kind !== 'viewer' || !isObj(g) || g.v !== VERSION || g.to !== me || typeof g.id !== 'string') continue;
      here.add(p.peer);
      let c = this.conns.get(p.peer);
      if (c && c.id !== g.id) { this.drop(c); c = undefined; }
      if (!c) {
        const id = g.id.slice(0, 8), conn: Conn = { peer: p.peer, id, base: this.seq, ack: this.seq, last: 0, st: 0, seen: now, missing: 0, packet: null, hub: null! };
        conn.hub = this.hub.connect({ get readyState() { return 1; }, send: (s: string) => this.push(id, s) });
        this.conns.set(p.peer, c = conn);
        this.fresh = true;
      }
      c.missing = 0;
      if (c.packet === g) continue;
      c.packet = g;
      c.seen = now;
      if (Number.isInteger(g.ack)) c.ack = Math.max(c.ack, Math.min(g.ack, this.seq));
      if (Array.isArray(g.q) && Number.isInteger(g.q[0]) && Array.isArray(g.q[1])) {
        g.q[1].forEach((m, i) => {
          if (g.q![0] + i !== c.last + 1) return;
          c.last++;
          this.fresh = true;
          c.hub.receive(m);
        });
      }
      if (Array.isArray(g.st) && Number(g.st[0]) > c.st) { c.st = Number(g.st[0]); c.hub.receive(g.st[1]); }
    }
    for (const c of [...this.conns.values()]) {
      if (!here.has(c.peer)) c.missing ||= now;
      const waiting = this.log.reduce((n, e) => n + (e.seq > c.ack ? e.bytes : 0), 0);
      if ((c.missing && now - c.missing > MISSING && online) || now - c.seen > GONE || waiting > BACKLOG) this.drop(c);
    }
    const done = Math.min(this.seq, ...[...this.conns.values()].map((c) => c.ack));
    while (this.log.length && this.log[0].seq <= done) this.log.shift();
  }

  tick(now: number) {
    if (now < this.nextTick) return;
    this.nextTick = Math.max(now - TICK_MS, this.nextTick) + TICK_MS;
    this.hub.tick(Date.now());
  }

  packet(k: number, now: number): HostPacket {
    const all = [...this.conns.values()], quick = all.filter((c) => now - c.seen < STALE);
    const r = this.hub.listing()[0], out: HostPacket = { v: VERSION, k, r, a: Object.fromEntries(all.map((c) => [c.id, c.last])) };
    if (r?.phase === 'play' && this.snap && all.length) out.s = this.snap;
    // Someone whose connection hangs must not hold up the others; they catch up once they answer again.
    const q = all.length ? windowOf(this.log, Math.min(...(quick.length ? quick : all).map((c) => c.ack)), LIMIT - size(out) - 30) : undefined;
    if (q) out.q = q;
    return out;
  }
  close() { for (const c of [...this.conns.values()]) this.drop(c); }
}

/* ---------- Guest side ---------- */

class Guest {
  id = nonce();
  fresh = true;
  joined = false;
  private log: { seq: number; bytes: number; out: Msg }[] = [];
  private seq = 0;
  private st: Msg | null = null;
  private stN = 0; private stLogged = 0;
  private started = false; private last = 0; private lastSnap = 0;
  private accepted = false; private missing = 0; private packet_: unknown = null;
  private since = performance.now();

  constructor(readonly host: string, private deliver: (m: Msg) => void, private lost: (why: string) => void) {}

  send(m: Msg) {
    if (m.t === 'st') { this.st = m; this.stN++; return; }
    // The host must know where the player stood when they fired.
    if (this.st && this.stLogged !== this.stN && ['shoot', 'skill', 'nade', 'reload'].includes(m.t)) { this.stLogged = this.stN; this.push(this.st); }
    this.push(m);
    if (m.t !== 'ping') this.fresh = true;
  }
  private push(m: Msg) { this.log.push({ seq: ++this.seq, bytes: size(m), out: m }); }

  read(peers: readonly Peer[], now: number, online: boolean) {
    const h = peers.find((p) => p.peer === this.host)?.presence.ss as HostPacket | undefined;
    const mine = isObj(h) && isObj(h.a) && Object.hasOwn(h.a, this.id);
    if (!mine) {
      if (!this.accepted) { if (now - this.since > 8000) this.lost('Chủ phòng không phản hồi. Hãy thử vào lại.'); return; }
      this.missing ||= now;
      if (now - this.missing > (online ? MISSING : GONE)) this.lost('');
      return;
    }
    this.accepted = true;
    this.missing = 0;
    if (this.packet_ === h) return;
    this.packet_ = h;
    while (this.log.length && this.log[0].seq <= h.a[this.id]) this.log.shift();
    if (Array.isArray(h.q) && Array.isArray(h.q[1])) {
      const [first, list] = h.q;
      for (let i = 0; i < list.length; i++) {
        const seq = first + i, [to, m] = list[i], direct = to === this.id || (Array.isArray(to) && to.includes(this.id));
        if (!this.started) { if (!direct) continue; this.started = true; this.last = seq - 1; }
        if (seq <= this.last) continue;
        if (seq > this.last + 1) break;
        this.last = seq;
        this.fresh = true;
        if (m?.t === 'welcome') this.joined = true;
        if (direct || to === 0 || (typeof to === 'string' && to[0] === '!' && to !== `!${this.id}`)) this.deliver(m);
      }
    }
    if (this.started && h.s && Number(h.s.now) > this.lastSnap) { this.lastSnap = h.s.now; this.deliver(h.s); }
  }

  packet(k: number): GuestPacket {
    const out: GuestPacket = { v: VERSION, k, to: this.host, id: this.id, ack: this.last };
    if (this.st) out.st = [this.stN, this.st];
    const q = windowOf(this.log, 0, LIMIT - size(out) - 30);
    if (q) out.q = q;
    return out;
  }
  get moving() { return this.stN; }
}

/* ---------- The page's connection to everyone else ---------- */

export type Status = 'wait' | 'on' | 'off';

class Live {
  status: Status = 'wait';
  host: Host | null = null;
  guest: Guest | null = null;
  private cap: Cap | null = null;
  private k = 0; private sentAt = 0; private sentState = 0; private quiet = true;

  constructor() {
    const claude = (window as unknown as { claude?: { use?(n: string): Promise<unknown> } }).claude;
    if (!claude?.use) this.status = 'off';
    else {
      claude.use('room').then((cap) => {
        this.cap = cap as Cap | null;
        if (!this.cap) { this.status = 'off'; return; }
        this.cap.onPeers(() => this.step(), () => { this.status = 'off'; });
      }, () => { this.status = 'off'; });
    }
    this.beat();
  }

  /** Browsers slow down timers of hidden tabs, which would freeze the match for everyone. Worker timers keep going. */
  private beat() {
    const step = () => this.step();
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),12)'], { type: 'text/javascript' })));
      let alive = false;
      w.onmessage = () => { alive = true; step(); };
      setTimeout(() => { if (!alive) setInterval(step, 12); }, 2000);
    } catch { setInterval(step, 12); }
  }

  private get online() { return !!this.cap?.connected(); }
  private get peers() { return this.cap?.peers() ?? []; }
  rooms() {
    return this.peers.flatMap((p) => {
      const h = p.presence.ss as HostPacket | undefined;
      if (p.sameTab || p.kind !== 'viewer' || !isObj(h) || h.v !== VERSION || !isObj(h.r)) return [];
      return [{ peer: p.peer, code: String(h.r.code).slice(0, 4), mode: Object.hasOwn(LIMITS, String(h.r.mode)) ? String(h.r.mode) : 'tdm', map: Object.hasOwn(MAPS, String(h.r.map)) ? String(h.r.map) : MAP_IDS[0], phase: String(h.r.phase), n: Number(h.r.n) || 0, host: String(h.r.host).slice(0, 16) }];
    });
  }

  step() {
    const now = performance.now();
    if (this.status !== 'off' && this.cap) this.status = this.online ? 'on' : 'wait';
    this.host?.tick(now);
    if (this.cap) {
      const me = this.peers.find((p) => p.sameTab)?.peer;
      if (me) this.host?.read(this.peers, me, now, this.online);
      this.guest?.read(this.peers, now, this.online);
    }
    this.flush(now);
  }

  private flush(now: number) {
    if (!this.cap) return;
    const side = this.host ?? this.guest, gap = now - this.sentAt;
    if (!side) {
      if (!this.quiet && gap > EVENT_GAP) { this.quiet = true; this.publish(null, now); }
      return;
    }
    const playing = this.host ? this.host.hub.listing()[0]?.phase === 'play' : this.guest!.moving !== this.sentState;
    if (gap < (side.fresh ? EVENT_GAP : playing ? STATE_GAP - 4 : BEAT)) return;
    side.fresh = false;
    this.sentState = this.guest?.moving ?? 0;
    this.quiet = false;
    this.publish(side.packet(++this.k, now), now);
  }
  private publish(ss: unknown, now: number) {
    this.sentAt = now;
    this.cap!.presence({ ss }).catch((e) => { if (e?.code === 'invalid_argument') console.error('presence', e.message); });
  }
}

/** Looks like a WebSocket to the rest of the game. */
export class LiveLink implements Link {
  private static live: Live | null = null;
  static get status(): Status { return LiveLink.live?.status ?? 'wait'; }
  readyState = 0;
  onopen: Link['onopen'] = null; onclose: Link['onclose'] = null; onmessage: Link['onmessage'] = null;
  private local: { receive(m: unknown): void; close(): void } | null = null;
  private live = (LiveLink.live ??= new Live());

  constructor() { setTimeout(() => { this.readyState = 1; this.onopen?.(); }); }

  private emit(s: string) { queueMicrotask(() => { if (this.readyState === 1) this.onmessage?.({ data: s }); }); }
  private reply(m: Msg) { this.emit(JSON.stringify(m)); }

  send(s: string) {
    const m = JSON.parse(s) as Msg, { live } = this;
    if (this.local) { this.local.receive(m); return; }
    if (live.guest) { live.guest.send(m); return; }
    if (m.t === 'rooms') this.reply({ t: 'rooms', rooms: live.rooms(), lan: [], net: live.status });
    if (m.t !== 'join') return;
    const code = String(m.code ?? '').toUpperCase().trim();
    if (!code) {
      live.host = new Host();
      this.local = live.host.hub.connect({ readyState: 1, send: (x: string) => this.emit(x) });
      this.local.receive(m);
      return;
    }
    const at = live.rooms().find((r) => r.code === code);
    if (!at) { this.reply({ t: 'err', msg: live.status === 'on' ? `Không tìm thấy phòng ${code}. Chủ phòng cần đang mở trang này.` : 'Chưa kết nối được với người khác.' }); return; }
    const guest: Guest = live.guest = new Guest(at.peer, (x) => {
      if (x.t === 'err' && !guest.joined) live.guest = null;
      this.reply(x);
    }, (why) => {
      live.guest = null;
      if (why) this.reply({ t: 'err', msg: why }); else this.close();
    });
    guest.send(m);
  }

  close() {
    if (this.readyState > 1) return;
    this.readyState = 3;
    this.local?.close();
    this.live.host?.close();
    this.live.host = this.live.guest = null;
    setTimeout(() => this.onclose?.());
  }
}
