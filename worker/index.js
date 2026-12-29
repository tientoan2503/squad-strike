import { DurableObject } from 'cloudflare:workers';
import { Hub } from '../server/hub.js';
import { TICK_MS } from '../shared/config.js';

const MAX_MESSAGE = 16 * 1024;

/** One object holds every room, as the Node server does, so the room list stays complete. */
export class Game extends DurableObject {
  // Players come over the internet, where a line that hangs for half a second must not throw them back.
  hub = new Hub({ slack: 2 });
  sockets = 0;
  timer = 0;

  fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();

    const link = {
      readyState: 1,
      send(s) {
        if (this.readyState !== 1) return;
        try { server.send(s); } catch { this.readyState = 3; }
      },
    };
    const c = this.hub.connect(link);
    server.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || e.data.length > MAX_MESSAGE) return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      c.receive(m);
    });
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      link.readyState = 3;
      try { server.close(); } catch {}
      c.close();
      if (--this.sockets === 0) { clearInterval(this.timer); this.timer = 0; }
    };
    server.addEventListener('close', close);
    server.addEventListener('error', close);

    if (this.sockets++ === 0) this.timer = setInterval(() => this.hub.tick(Date.now()), TICK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  fetch(req, env) {
    if (new URL(req.url).pathname !== '/ws') return new Response('Not found', { status: 404 });
    // The hint only counts when the object is first created; the players are in Vietnam.
    return env.GAME.get(env.GAME.idFromName('hub'), { locationHint: 'apac' }).fetch(req);
  },
};
