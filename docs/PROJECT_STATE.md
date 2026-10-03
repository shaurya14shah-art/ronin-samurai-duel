# Project State

_Last updated: 2026-10-03 (session 3: map, photo mode, title light, server-authoritative 1v1)_

## Verified this session

| Check | Result |
|---|---|
| `npm test` | **83/83 pass** (sim/AI, net input validation, input, walker, terrain, soundscape, forge) |
| `npm run build` | passes (shared, client, server) |
| `npm run test:net` (server running) | two real clients; server resolves a cut, ignores a damage/teleport claim, both clients agree |
| `node tools/two-player.mjs <dir>` | two headless browsers host and join by code through the UI, enter the ring; A's cut lands on B, judged by the server |
| Headless visual checks (`node tools/shot.mjs <png> --js …`) | title, play HUD, duel, pause, character, settings, death, every forge step, all captured and inspected |

`tools/shot.mjs` drives the running dev server in headless Chromium (Metal/ANGLE). Use it for
visual verification: the desktop preview pane stops presenting frames when hidden.

## What changed in session 3

- **Title light.** The title pins clear evening weather and a low sun, regardless of the save.
  Your saved weather comes back when play begins.
- **Photo mode** (P, or from the pause menu). It freezes the moment and gives you a free
  camera. You can set FOV, exposure, time of day, haze, weather and depth of field (with focus
  distance), and save the frame as a PNG. H hides the panel.
- **World map** (M, or from the pause menu). It is painted from the real terrain heights,
  cedars, meadows and routes. Landmarks appear once discovered (walking near them). Rival
  records come from the duel memory. You can place your own mark (double-click), zoom and pan.
- **Multiplayer: 1v1 duels, server-authoritative** (`server/src/rooms/DuelRoom.ts`).
  - The server runs the same shared sim at 60 Hz. Clients send intent only: `sanitizeInput`,
    plus an `InputBuffer` that rate-limits to 90/s and caps one-shots.
  - The server broadcasts snapshots and events at 30 Hz, and decides hits, deaths and rounds.
    A new round starts 4 s after a death, and a disconnect gets a 20 s reconnect window.
  - UI (`ui/MultiplayerScreen.ts`): Quick duel, Host a private duel (shows a code), Join by
    code. Status shows your opponent and the ping. If the server is down, it says so and tells
    you how to start it.
  - The old trusting `WorldRoom` and its schema were deleted.

## What changed in session 2

- **Screen specks gone.** The stars were drawn with depth testing off, so they showed over
  everything. They're now depth-tested soft sprites. Square leaf and firefly points were removed.
- **First-person sword.** `FirstPersonRig` replaces `WeaponModel` for the player. The katana is
  held forward in a two-hand grip with wrist-hung forearms. The arc follows the sim. Draw and
  sheathe go from the left hip, and the saya and hakama are visible when looking down.
- **Characters.** `characters/Swordsman` is the Mesh2Motion CC0 body and clips, dressed with
  generated skinned cloth shells (kimono, obi, hakama, tabi), a kasa and a katana. Legs and body
  come from clips; the arms are solved with IK onto the sim-posed blade. All five rivals use it,
  and so does the player's portrait.
- **World.** Physical sky. PBR ground (ambientCG). Needle-card cedars, a following wind grass
  field and a ridged mountain range. Poly Haven rocks and meadows.
- **Rendering fixes.**
  - Bloom smeared HDR infinities into a black frame; a clamp pass now sits before bloom.
  - The grade used a reversed `smoothstep`; fixed, and chromatic aberration is gone.
  - Removed the old night dome and a world-spanning mud plane.
  - Shadow bias added.
  - OutputPass now tone-maps the frame.
- **UI system** (`client/src/ui`):
  - Theme tokens and fonts.
  - `UIState` as the single visibility authority.
  - HUD: thin vitality and stamina lines, a composure ensō, the objective, a duel strip,
    contextual prompts, brush reveals and the top-right figure.
  - Screens: title over the live world, pause, death, character (gear from the inventory,
    stances, techniques, rival journal), and settings bound to real systems.
  - The duel intro and aftermath reveals.
- **Forge.** In-world 3D (`world/Smithy`, `forge/ForgeSession`) with CC0 Quaternius props. Five
  steps: steel, form, fire (timed quench), fittings, finish. Output is a real forged weapon,
  carried and equipped. The old React "Emberhold" overlay is no longer mounted (its code remains
  in `forge/glm`).
- **Combat.**
  - Forged blade mass shapes the swing (`massFactor`, tested).
  - Rivals hold one step out and step in to cut (in-game neutral distance 2.0–2.6 m, was 1.5 m).
  - Footwork in guard is a little quicker.
  - Early duels show the core controls for their first seconds.

## Known gaps (honest)

- **No one has hand-played a duel with real mouse and keyboard yet.** Every check so far is
  scripted or headless. The next session should play one.
- The mannequin's face is featureless under the kasa. That's visible on the character screen.
- The journal exists only as the Rivals tab.
- **Online duels have no client-side prediction or reconciliation.** Your own fighter is shown
  from server snapshots, so input lag equals the round trip. That's fine on LAN; it will feel
  heavy over the internet. Remote fighters are smoothed, not interpolated on a timeline.
- Online: no accounts, no persistence of results, and no lobby list. The server URL is
  `ws://<page host>:2567`. The online duel has never been hand-played by two people.
- `ForgeRoom` is still registered on the server, but nothing uses it.
- Courtyard and landmark buildings (`Structures.ts`) are still box primitives. Bamboo is still
  6-sided cylinders.
- A ground normal map rendered black on the chunked terrain, so it isn't used; the root cause
  wasn't found.
- Skill tree, XP and schools remain in saves but have no UI and no effect on combat.

## Next priorities

1. Hand-play duels and tune against the feel (`shared/src/combat/constants.ts`).
2. Replace box architecture (shrine, tea house, torii) with modelled structures.
3. Client prediction and reconciliation for online duels (the sim already has snapshot/restore).
4. Hand-play an online duel between two machines.
