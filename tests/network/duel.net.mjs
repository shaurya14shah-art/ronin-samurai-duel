// End-to-end check of the server-authoritative duel, against a running server:
//   npm run dev:server   (ws://localhost:2567)
//   node tests/network/duel.net.mjs
//
// Two real clients join one room. The server must: seat them, run the sim, resolve a cut it
// was asked for by intent only, ignore a client claiming damage or teleporting, and report
// state to both sides.

import { Client } from 'colyseus.js';
import assert from 'node:assert/strict';

const url = process.env.RONIN_SERVER ?? 'ws://localhost:2567';
const wait = ms => new Promise(r => setTimeout(r, ms));

function track(room) {
  const s = { you: null, snap: null, events: [], results: [] };
  room.onMessage('welcome', m => { s.you = m.you; });
  room.onMessage('snap', m => { s.snap = m; s.events.push(...m.events); });
  room.onMessage('result', m => s.results.push(m));
  room.onMessage('joined', () => {});
  room.onMessage('left', () => {});
  room.onMessage('pong', () => {});
  return s;
}

const a = await new Client(url).create('duel', { name: 'Tester A', private: true });
const sa = track(a);
const b = await new Client(url).joinById(a.roomId, { name: 'Tester B' });
const sb = track(b);
await wait(400);
assert.ok(sa.you && sb.you && sa.you !== sb.you, 'both seated in different slots');

const me = () => sa.snap.state.fighters.find(f => f.id === sa.you);
const foe = () => sa.snap.state.fighters.find(f => f.id === sb.you);
const facingTo = (p, q) => Math.atan2(q.pos.x - p.pos.x, q.pos.z - p.pos.z);

// Close the distance: A walks toward B while both draw.
a.send('input', { facing: facingTo(me(), foe()), move: { x: 0, z: 0 }, draw: true });
b.send('input', { facing: facingTo(foe(), me()), move: { x: 0, z: 0 }, draw: true });
await wait(700);
for (let i = 0; i < 90; i++) {
  const d = Math.hypot(me().pos.x - foe().pos.x, me().pos.z - foe().pos.z);
  a.send('input', { facing: facingTo(me(), foe()), move: { x: 0, z: d > 1.5 ? 1 : 0 } });
  b.send('input', { facing: facingTo(foe(), me()), move: { x: 0, z: 0 } });
  await wait(1000 / 30);
  if (d <= 1.5) break;
}
const vitBefore = foe().vitality;

// A cheat: claim damage, teleport, absurd speed. The server must ignore all of it.
b.send('input', { facing: 0, damage: 999, vitality: 1000, pos: { x: 500, z: 500 }, move: { x: 0, z: 0 } });
a.send('input', { facing: facingTo(me(), foe()), kill: true, hp: 0 });

// An honest cut from A, by intent only.
a.send('input', { facing: facingTo(me(), foe()), move: { x: 0, z: 0 }, attack: { dir: 'diag_l', committed: false } });
for (let i = 0; i < 40; i++) {
  a.send('input', { facing: facingTo(me(), foe()), move: { x: 0, z: 0 } });
  b.send('input', { facing: facingTo(foe(), me()), move: { x: 0, z: 0 } });
  await wait(1000 / 30);
}

const hit = sa.events.find(e => e.type === 'hit' && e.a === sa.you);
assert.ok(hit, 'the server resolved the cut');
assert.ok(foe().vitality < vitBefore, 'damage was applied by the server');
assert.ok(Math.hypot(foe().pos.x, foe().pos.z - -20) < 10, 'the teleport claim was ignored');
assert.ok(sb.events.some(e => e.type === 'hit'), 'the struck client saw it too');
assert.equal(JSON.stringify(sa.snap.state.fighters.map(f => f.vitality)), JSON.stringify(sb.snap.state.fighters.map(f => f.vitality)), 'both clients agree');

await a.leave();
await b.leave();
console.log(`ok · ${hit.contact} cut, ${(vitBefore - foe().vitality).toFixed(1)} vitality, cheat ignored, clients agree`);
process.exit(0);
