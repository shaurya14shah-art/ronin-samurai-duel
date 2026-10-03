// Network contract for server-authoritative duels.
//
// Clients send only intent (DuelistInput); the server runs the sim and is the only authority on
// hits, damage and results. Everything a client sends passes through `sanitizeInput`: unknown
// fields are dropped, numbers are clamped, enums are checked. A malformed message is ignored.

import type { AttackDir, DuelistInput, Line, Stance } from './types.js';
import type { DuelEvent } from './types.js';
import type { DuelSnapshot } from './duel.js';

const DIRS: readonly AttackDir[] = ['overhead', 'diag_l', 'diag_r', 'horiz_l', 'horiz_r', 'thrust', 'low'];
const LINES: readonly Line[] = ['high', 'left', 'right', 'center', 'low'];
const STANCES: readonly Stance[] = ['high', 'middle', 'low', 'fluid', 'empty'];

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function vec(v: unknown): { x: number; z: number } | null {
  if (!v || typeof v !== 'object') return null;
  const x = num((v as any).x), z = num((v as any).z);
  if (x === null || z === null) return null;
  const l = Math.hypot(x, z);
  return l > 1 ? { x: x / l, z: z / l } : { x, z };
}

/** Turn an untrusted client message into a valid input, or null if it is not one. */
export function sanitizeInput(raw: unknown): DuelistInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const move = vec(r.move) ?? { x: 0, z: 0 };
  const facing = num(r.facing);
  if (facing === null || Math.abs(facing) > 1000) return null;
  const input: DuelistInput = { move, facing: Math.atan2(Math.sin(facing), Math.cos(facing)), guard: r.guard === true };
  if (typeof r.guardLine === 'string' && (LINES as readonly string[]).includes(r.guardLine)) input.guardLine = r.guardLine as Line;
  if (r.attack && typeof r.attack === 'object') {
    const dir = (r.attack as any).dir;
    if (typeof dir === 'string' && (DIRS as readonly string[]).includes(dir)) input.attack = { dir: dir as AttackDir, committed: (r.attack as any).committed === true };
  }
  if (r.technique === 'wind_step') input.technique = 'wind_step';
  if (r.feint === true) input.feint = true;
  if (r.parry === true) input.parry = true;
  const step = vec(r.step);
  if (step && Math.hypot(step.x, step.z) > 0.1) input.step = step;
  if (typeof r.stance === 'string' && (STANCES as readonly string[]).includes(r.stance)) input.stance = r.stance as Stance;
  if (r.draw === true) input.draw = true;
  return input;
}

/**
 * Per-player input on the server. Held state (move, facing, guard) is the latest received;
 * one-shot intents (attack, parry, step…) are queued so none is lost or repeated between ticks.
 * A client that floods is limited to `maxPerSecond` messages.
 */
export class InputBuffer {
  private held: DuelistInput;
  private shots: Partial<DuelistInput>[] = [];
  private window: number[] = [];
  rejected = 0;

  constructor(facing: number, private maxPerSecond = 90) {
    this.held = { move: { x: 0, z: 0 }, facing, guard: false };
  }

  /** Offer a raw message at server time `now` (seconds). Returns whether it was accepted. */
  push(raw: unknown, now: number): boolean {
    this.window = this.window.filter(t => now - t < 1);
    if (this.window.length >= this.maxPerSecond) { this.rejected++; return false; }
    const input = sanitizeInput(raw);
    if (!input) { this.rejected++; return false; }
    this.window.push(now);
    this.held = { move: input.move, facing: input.facing, guard: input.guard, guardLine: input.guardLine };
    const shot: Partial<DuelistInput> = {};
    for (const k of ['attack', 'technique', 'feint', 'parry', 'step', 'stance', 'draw'] as const) if (input[k] !== undefined) (shot as any)[k] = input[k];
    if (Object.keys(shot).length && this.shots.length < 8) this.shots.push(shot);
    return true;
  }

  /** The input for this tick: held state plus at most one queued intent. */
  take(): DuelistInput {
    const shot = this.shots.shift() ?? {};
    return { ...this.held, ...shot };
  }
}

/** What the server broadcasts: the full authoritative state and what happened since last time. */
export interface NetSnapshot {
  state: DuelSnapshot;
  events: DuelEvent[];
  round: number;
  /** Fighter id → display name. */
  names: Record<string, string>;
}
