# Architecture

## Current (as found, 2026-10-02)

```
client/ (Vite, Three 0.170, React only for the forge)
  core/main.ts          Game loop, post-processing (bloom + manga grade), menu
  core/InputSystem.ts   Singleton; DOM events → callbacks + polled state
  world/WorldScene.ts   God object (~1.1k lines): terrain, props, encounters, audio wiring, saves, UI glue
  combat/CombatSystem.ts  Player combat state machine (~1.2k lines). Reads input, mutates PlayerStats,
                          drives WeaponModel, calls CollisionSystem, dispatches window events
  combat/CollisionSystem.ts  Swept blade vs AABB, random crits, XP
  combat/SwordPhysics.ts     Segment/arc data (mostly unused by hit detection)
  world/AdaptiveRival.ts     AI + its own mesh, animation and attack resolution in one class
server/ (Colyseus 0.16)  WorldRoom (trusts client), ForgeRoom
shared/                  Forge material math, stat-gain progression
```

Coupling problems that block the vision:

- Combat **rules**, **presentation** and **input** live in the same classes. Rules depend on
  `THREE.Object3D`, `window.dispatchEvent` and `Math.random`.
- Player and AI resolve attacks asymmetrically. The player uses a swept blade; the AI uses an
  instantaneous cone. Two humans in multiplayer would need a third path.
- Time is variable-dt with ad-hoc 120 Hz substeps, plus a hit-pause time scale that also slows
  the rules. That's fine for one player and unusable for networked determinism.

## Target

```
shared/src/combat/     PURE, deterministic, fixed 60 Hz tick, no DOM/Three/random
  types.ts             Vec2, DuelistInput, DuelistState, events
  constants.ts         All tuning in one place (timings, costs, ranges)
  attacks.ts           Attack definitions per direction (timeline, arc, reach, posture)
  duelist.ts           Per-fighter state machine: stance, guard, footwork, attack phases,
                       stamina / composure / posture
  resolve.ts           Blade-vs-body and blade-vs-blade resolution from geometry + timing
  duel.ts              N-fighter world step: apply inputs → advance → resolve → events
  rng.ts               Seeded PRNG for AI only (rules themselves are random-free)

server/   Runs shared/combat authoritatively. Validates input rates and ranges.
          Snapshots state at 20 Hz.
client/   Samples input → DuelistInput. Predicts the local fighter with the same shared code,
          reconciles on snapshot. Renders: body, blade, camera, audio react to EVENTS, never
          to rule internals.
client AI Produces DuelistInput, exactly like a human. It sees the opponent only through
          delayed observations. The same sim judges it.
```

Rules of the target architecture:

1. **One rulebook.** Player, AI and remote players all go through `shared/combat`. Nothing in
   `client/` decides whether a hit landed.
2. **Inputs in, events out.** The sim consumes `DuelistInput` per tick and emits typed events
   (`swing_start`, `clash`, `parry`, `hit`, `whiff`, `guard_break` …). Audio, animation and camera
   subscribe to events.
3. **Deterministic.** Same inputs, same outputs. No `Math.random`, no wall-clock in rules. This is
   what makes reconciliation, replays and AI-vs-AI regression tests possible.
4. **Hit-pause is presentation.** Slowing the rules for juice breaks networking. Impact feel is
   done in the camera, weapon and audio layers.
5. **2.5D combat space.** Fighters are discs on the ground plane with a facing. Attacks are swept
   arcs in that plane, plus a height band (high/mid/low) for line and guard matching. That is
   enough to model distance, angle, line and timing believably. It's far cheaper and more robust
   to network than full 3D rigid-body blades. The visible 3D blade is driven *from* the sim
   state, not the other way round.
