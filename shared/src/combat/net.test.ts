import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeInput, InputBuffer } from './net.js';
import { Duel } from './duel.js';

test('untrusted input is clamped, enum-checked, and junk is dropped', () => {
  assert.equal(sanitizeInput(null), null);
  assert.equal(sanitizeInput({ facing: 'north' }), null);
  assert.equal(sanitizeInput({ facing: NaN }), null);
  const i = sanitizeInput({ facing: 7, move: { x: 30, z: 40 }, attack: { dir: 'teleport', committed: true }, damage: 999, guardLine: 'everywhere', stance: 'high', step: { x: 0, z: 0 } })!;
  assert.ok(Math.abs(Math.hypot(i.move.x, i.move.z) - 1) < 1e-9, 'movement cannot exceed full speed');
  assert.ok(Math.abs(i.facing) <= Math.PI, 'facing wrapped');
  assert.equal(i.attack, undefined, 'unknown attack refused');
  assert.equal((i as any).damage, undefined, 'clients cannot send outcomes');
  assert.equal(i.guardLine, undefined);
  assert.equal(i.stance, 'high');
  assert.equal(i.step, undefined, 'zero step ignored');
});

test('flooding is rate limited and one-shot intents are neither lost nor repeated', () => {
  const b = new InputBuffer(0, 10);
  let accepted = 0;
  for (let k = 0; k < 50; k++) if (b.push({ facing: 0, attack: { dir: 'diag_l', committed: false } }, 0.5)) accepted++;
  assert.equal(accepted, 10);
  assert.ok(b.rejected >= 40);
  let attacks = 0;
  for (let t = 0; t < 30; t++) if (b.take().attack) attacks++;
  assert.equal(attacks, 8, 'queued intents are bounded and each is used once');
});

test('the server sim moves no faster than the rules allow, whatever a client claims', () => {
  const duel = new Duel();
  duel.add('p0', { x: 0, z: 0 }, 0);
  const b = new InputBuffer(0);
  for (let t = 0; t < 60; t++) {
    b.push({ facing: 0, move: { x: 0, z: 1e9 } }, t / 60);
    duel.step({ p0: b.take() });
  }
  const p = duel.get('p0')!;
  assert.ok(p.pos.z < 3.3, `one second of the fastest legal walk, not a teleport (${p.pos.z.toFixed(2)} m)`);
});
