# Project State

_Last updated: 2026-10-02 (end of session 1: audit → shared sim → AI → client rewire)_

This file is the source of truth for what works. Older notes were moved to `docs/archive/`.
They describe the removed combat system and overstate what worked then.

## Verified now

| Check | Result |
|---|---|
| `npm test` | **79/79 pass**: 20 sim rule tests, 4 AI tests, 5 player-input tests, plus walker, terrain, soundscape and forge |
| `npm run build` | **passes** (shared → client `tsc` + `vite build` → server) |
| In-browser (before the legacy code was deleted, same director code) | Rival waits sheathed in standoff, draws only after the player draws, closes distance, lands Wind Step and horizontal cuts. Player vitality falls; death dialog appears |

**Not yet verified in a browser:** the player's own cuts, guard and parry against the live rival,
and the build after the final cleanup commit. The preview pane was closed mid-session, and it
throttles rendering to ~1 fps when hidden. The same behaviours are covered headlessly by the sim
and input tests, but someone still needs to **play a duel by hand**: that's the first job next session.

## What works

- **Deterministic duel sim** (`shared/src/combat`). Every rule in `COMBAT_DESIGN.md` marked
  **[sim]** is implemented and has a test: geometric sweep hits, blade-contact zones from
  distance, guard lines, timed parry (risk on whiff), clashes, interrupts, feints with escalating
  cost, footwork, stamina/posture/composure, deterministic wounds, five stances, draw-cut, first
  strike, Wind Step. Same inputs give the same state hash, and snapshot/restore replays exactly.
- **AI** (`shared/src/combat/ai.ts`). Uses only delayed observation, with five personalities.
  It learns per-line success, feint and parry habits within a fight and across encounters, with
  decayed memory, and changes approach on encounter 4. A 25-pairing AI-vs-AI soak finishes duels
  in 5–84 s with no stuck phases.
- **Client on the sim.** `client/src/duel/`: DuelDirector, PlayerIntent, PlayerSword, RivalFigure.
  The five landmark rivals and two training dummies are sim fighters. Rival memory persists in
  `localStorage` (`ronin.rivalMinds.v1`).
- **Removed:** random crits, random wounds, damage numbers, XP from kills, stance/technique/wound
  HUD panels, the key-hint bar, the legacy `CombatSystem`/`CollisionSystem`/`SwordPhysics`/`AdaptiveRival`.
- **Fixed from the audit:** the parry timer that could never succeed and block-as-perfect-parry
  (both gone with the rewrite), the overwritten walker velocity (it now accelerates and
  decelerates), the menu click becoming a swing, the nonexistent `isDrawn` read, `npm run build`.

## Known gaps and debt (honest list)

- **Forge stats are mostly ignored.** Only blade length reaches the sim. Weight, balance, speed and
  parry window from the forge used to tune the old system. They need a principled mapping into
  `buildAttack` (e.g. mass → windup/force).
- **Skill tree, XP, levels and sword schools still exist in the UI and saves.** They no longer
  touch combat. Removal or replacement is pending (decision D4).
- **First-person blade motion is canned keyframes** (`WeaponModel` swing tracks) timed to sim
  phases. It doesn't trace the sim's actual arc, and the guard line maps onto the nearest stance
  pose (left and right share one). Readability of the *player's own* guard line is weak.
- **Rival figure is primitive geometry** with hand-placed poses. It's legible, but nowhere near the
  animation bar in the directive.
- **Inside duel space the sim owns the player's position.** Prop colliders are ignored there, and
  the walker's terrain grounding only sets height.
- **Multiplayer: none yet.** The sim is ready for it (deterministic, snapshot/restore, input-only
  interface). The server `WorldRoom` still trusts client positions and grants stats for client
  "actions". That has to be replaced, not extended.
- Post-processing cost is unmeasured. `docs/PERFORMANCE.md` doesn't exist yet.

## Next priorities

1. Play-test a full duel by hand, then tune timings by feel (the constants are all in `shared/src/combat/constants.ts`).
2. First-person presentation of guard line and attack arc (roadmap step 5).
3. Networked 1v1 with server-authoritative sim (roadmap step 6). Replace `WorldRoom`.
4. Decide what the forge feeds into the sim, and retire stat progression.
