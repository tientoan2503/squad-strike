// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Msg = Record<string, any> & { t: string };

/** The part of WebSocket the game relies on. */
export interface Link {
  readyState: number;
  onopen: (() => void) | null; onclose: (() => void) | null; onmessage: ((e: { data: string }) => void) | null;
  send(s: string): void; close(): void;
}
const wsLink = () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) as unknown as Link;

export class Net {
  private ws!: Link;
  private pings = 0;
  private timer = 0;
  private subs = new Map<string, ((m: Msg) => void)[]>();
  private offset = 0;
  private best = Infinity;
  ping = 0;
  onOpen = () => {};
  onClose = () => {};

  constructor(private open: () => Link = wsLink) {}

  connect() {
    this.ws = this.open();
    this.ws.onopen = () => { this.best = Infinity; this.sync(); this.onOpen(); };
    this.ws.onclose = () => this.onClose();
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data) as Msg;
      if (m.t === 'pong') {
        const now = performance.now(), rtt = now - m.c;
        this.ping = this.ping ? this.ping * 0.8 + rtt * 0.2 : rtt;
        // The fastest round trip gives the most accurate clock.
        if (rtt <= this.best) { this.best = rtt; this.offset = m.now - (m.c + rtt / 2); } else this.best += 0.5;
        return;
      }
      // Joining another player's machine means following a new clock, not yet measured.
      if (m.t === 'welcome' && this.best === Infinity) { this.offset = m.now - performance.now(); this.sync(); }
      for (const f of this.subs.get(m.t) ?? []) f(m);
    };
  }
  private sync() {
    const ws = this.ws;
    clearTimeout(this.timer);
    this.pings = 0;
    const tick = () => {
      if (ws.readyState !== 1 || ws !== this.ws) return;
      this.send({ t: 'ping', c: Math.round(performance.now() * 10) / 10 });
      this.timer = window.setTimeout(tick, this.pings++ < 6 ? 150 : 2000);
    };
    tick();
  }
  on(t: string, f: (m: Msg) => void) { this.subs.set(t, [...(this.subs.get(t) ?? []), f]); }
  send(m: Msg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  /** Leaving a room is done by reconnecting, which the server treats as a departure. */
  leave() { this.ws.close(); }
  /** Current server time in ms. */
  now() { return performance.now() + this.offset; }
}
