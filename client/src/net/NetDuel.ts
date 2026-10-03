import { Client, type Room } from 'colyseus.js';
import type { DuelistInput, NetSnapshot } from '@ronin/combat';

// The client end of a server-authoritative duel. It sends stamped intent and receives the
// server's state; it never decides an outcome. Prediction of our own fighter lives in the
// shared `Predictor` (driven by DuelDirector).

export const SERVER_URL = `ws://${typeof location !== 'undefined' ? location.hostname : 'localhost'}:2567`;

/** Dev aid: `?lag=150` adds 150 ms each way, to feel and test prediction on a local server. */
const LAG_MS = (() => {
    if (typeof location === 'undefined') return 0;
    const v = Number(new URLSearchParams(location.search).get('lag'));
    return Number.isFinite(v) ? Math.min(Math.max(v, 0), 1000) : 0;
})();
const later = (fn: () => void) => (LAG_MS ? window.setTimeout(fn, LAG_MS) : fn());

export class NetDuel {
    you = '';
    names: Record<string, string> = {};
    latest: NetSnapshot | null = null;
    pingMs = 0;
    onSnap: (s: NetSnapshot) => void = () => {};
    onResult: (r: { winner: string | null; loser: string; round: number }) => void = () => {};
    onJoined: (id: string, name: string) => void = () => {};
    onLeft: (id: string) => void = () => {};
    private pingTimer = 0;

    private constructor(readonly room: Room, readonly code: string) {
        room.onMessage('welcome', (m: { you: string; names: Record<string, string> }) => { this.you = m.you; this.names = m.names; });
        room.onMessage('snap', (s: NetSnapshot) => later(() => { this.latest = s; this.names = s.names; this.onSnap(s); }));
        room.onMessage('result', r => this.onResult(r));
        room.onMessage('joined', (m: { id: string; name: string }) => { this.names[m.id] = m.name; this.onJoined(m.id, m.name); });
        room.onMessage('left', (m: { id: string }) => { delete this.names[m.id]; this.onLeft(m.id); });
        room.onMessage('pong', (m: { t: number }) => later(() => { this.pingMs = Math.round(performance.now() - m.t); }));
        this.pingTimer = window.setInterval(() => { const t = performance.now(); later(() => { try { room.send('ping', { t }); } catch { /* left */ } }); }, 1000);
        room.send('ping', { t: performance.now() });
    }

    static async quick(name: string): Promise<NetDuel> {
        const room = await new Client(SERVER_URL).joinOrCreate('duel', { name });
        return NetDuel.ready(room);
    }

    static async host(name: string): Promise<NetDuel> {
        const room = await new Client(SERVER_URL).create('duel', { name, private: true });
        return NetDuel.ready(room);
    }

    static async join(code: string, name: string): Promise<NetDuel> {
        const room = await new Client(SERVER_URL).joinById(code.trim(), { name });
        return NetDuel.ready(room);
    }

    private static async ready(room: Room): Promise<NetDuel> {
        const net = new NetDuel(room, room.roomId);
        // Wait for the seat assignment.
        for (let i = 0; i < 50 && !net.you; i++) await new Promise(r => setTimeout(r, 20));
        if (!net.you) throw new Error('The server did not seat us.');
        return net;
    }

    get opponentId(): string | null {
        return Object.keys(this.names).find(id => id !== this.you) ?? null;
    }

    send(input: DuelistInput & { seq: number }): void {
        later(() => { try { this.room.send('input', input); } catch { /* left meanwhile */ } });
    }

    leave(): void {
        window.clearInterval(this.pingTimer);
        void this.room.leave(true).catch(() => {});
    }
}
