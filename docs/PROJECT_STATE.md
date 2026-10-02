# Project State

_Last updated: 2026-10-02 (Phase 0 audit)_

This file says what is actually true about the code right now. If it conflicts with
`client/GAME_STATE_TRANSFER.md` or `GEMINI.md`, this file wins: both of those
overstate what works (see "Documentation drift" below).

## How the audit was done

- Read every non-forge client module, the server, `shared/`, and the existing docs.
- `npm test`: **80/80 pass** (the transfer doc claims 103).
- `client: tsc --noEmit`: **fails**, 2 errors in `forge/glm/{Hammer,Reveal}.tsx`
  (`Archetype.curve` missing). So `npm run build` is broken, although
  `vite build` on its own bundles fine (1.02 MB JS, one chunk).
- `server`/`shared` typecheck clean.
- Ran the client in a browser (Vite, port 5233). It loads with no console errors.
  Headless measurement over 30 frames: `scene.update` ≈ 0.2 ms, raw `renderer.render` ≈ 1 ms,
  158 draw calls, ~67k triangles at 1177×883. The post-processing chain (bloom + manga grade)
  was not profiled separately. In-pane FPS (1.3) was throttled by the preview pane and
  isn't meaningful.
- Pointer lock can't be acquired in an automated browser, and `AdaptiveRival.update` returns
  early without `document.pointerLockElement`. So **live duels could not be exercised
  in-browser**. Combat findings come from code reading plus unit tests.
- Before this audit the game was not under version control. A baseline commit now exists
  (`git log` in `AG/Games`).

## What works

| Area | Status |
|---|---|
| World | Seeded heightfield terrain with chunk streaming, a courtyard hub, 5 landmarks, day/night, 4 weather states, instanced grass with a wind shader, falling leaves. Runs. |
| Movement | Grounded walk/run, no jump, slope following, wall refusal, stamina-gated sprint. Tested. |
| Player attack timeline | WINDUP → COMMITMENT → TRAJECTORY → IMPACT → RECOVERY exists, with per-trajectory timings for 7 trajectories. Direction comes from mouse flick, else movement keys, else stance. |
| Hit detection | Swept blade segment (base→tip of the actual weapon mesh, 7 temporal samples) against target AABBs. One hit per swing. |
| Rival AI | Observes the player through a reaction-delay buffer (0.22–0.30 s), so it can't react inhumanly fast. Three temperaments, stamina and fatigue, feints, punishes an observed whiff, leash/home behaviour. 14 tests. |
| Audio | Procedural WebAudio soundscape: wind, rain, footsteps by material, steel, bell, player and rival breathing, birds. 30 tests. |
| Persistence | `JourneySave` in localStorage: position, time, weapons, skills, per-rival `falls`/`defeatedUntil`. |
| Forge | Large React forging minigame. Its weapon stats feed `CombatSystem.equipWeapon`. |

## What is broken (verified in code)

1. **Timed parry can effectively never succeed.** `handleParryBlock` compares `stateTimer`
   to the parry window, but `stateTimer` is only zeroed in `reset()` and otherwise grows for
   the whole session. After the first fraction of a second of play, every parry reads as "late".
2. **Holding block is a perfect parry.** A held F guard with facing dot ≥ 0.9 calls
   `attacker.onParried()`. That staggers the rival for 0.95 s, which makes guard strictly better
   than parry and close to invulnerable while facing.
3. **Movement has no weight.** `FirstPersonController.update` computes accelerated velocity and
   then overwrites it with `moveDir * maxSpeed`. Acceleration and deceleration are dead code.
4. **Rival aggression check reads a nonexistent field.** `WorldScene.updateEncounters` reads
   `combatSystem.isDrawn`. The real field is `drawn`, so the check is always false.
5. **Menu click becomes an attack.** `InputSystem` listens to `mousedown` on `window`, so clicking
   "Begin the journey" starts a windup (observed in-browser).
6. **Two footwork systems.** The controller's Shift-step and `CombatSystem`'s Q/Space footwork
   both move the player. They have separate costs and cooldowns.
7. **`npm run build` fails** (forge TS errors above).

## What contradicts the design direction

- **Randomness decides combat.** Crits are `Math.random() < chance` with a 1.5–2.5× random
  multiplier, and the body part hit is rolled at random. Player wounds are also rolled at random
  on any hit. Outcomes don't follow from blade position, angle or timing.
- **Numbers and labels on screen.** `"CRITICAL! ARM · 47 DMG"`, `"+150 XP"`, `"Perfect Block!"`,
  `"Not enough stamina"`, and the HUD's stance/technique/drawn panels and key-hint bar.
- **Stat progression.** Level/XP, a skill tree that unlocks techniques and the parry window,
  sword schools with stat modifiers, and a server that grants strength/agility for sending
  "attack"/"sprint" messages.
- **Light attacks are free**, so swinging carries no resource consequence.
- **Rival attack is not a blade.** The AI's strike is a cone plus distance check at one instant
  (`dot ≥ 0.72`, `≤ attackRange`), with two attack shapes (side cut, overhead). Player block and
  parry are judged only by camera facing, not by guard position against the attack line.
- **"Habit learning" doesn't exist.** The rival tracks only "did the player just whiff". Rival
  memory across encounters is `falls` and `defeatedUntil`. There is no attack-frequency model
  and no cross-encounter adaptation.
- **`SwordPhysics` is mostly decorative.** Its segments are laid along camera-up from the camera
  position, not along the visible blade. Clash force for the other blade is `myForce * staminaRatio`.

## Multiplayer

**Does not exist.** The client never imports `colyseus.js`. The server has a `WorldRoom`. It
accepts client-sent positions verbatim (no validation) and grants stats for client-claimed
actions, which is the anti-pattern `SECURITY` forbids. A `ForgeRoom` also exists. Combat
simulation lives entirely in client classes coupled to Three.js, the DOM and `window` events.
The server can't run it, so server authority is currently impossible without restructuring.

## Documentation drift

`client/GAME_STATE_TRANSFER.md` claims 103 passing tests, a compiling build, "habit learning"
and "positional blocking". `client/docs/COMBAT_CURRENT_STATE.md` describes an older 348-line
CombatSystem. `GEMINI.md` lists combat as "planned". All three are superseded by this file
and `CLAUDE.md`.

## Current blockers

- Combat rules can't move to the server until they are separated from rendering (see `ARCHITECTURE.md`).
- In-browser combat verification needs a test hook that bypasses pointer lock for the AI.

## Next priorities

See `ROADMAP.md`. In short: a deterministic shared duel simulation first, then rewiring the
client onto it, then networking it.
