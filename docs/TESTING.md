# Testing

`npm test` runs every `*.test.ts` in `shared/src` and `client/src` on the Node test runner (tsx).

- **Sim rules** (`shared/src/combat/duel.test.ts`): one test per rule, written so it fails if the
  rule is removed. Uses `testkit.ts` (two fighters facing along z; `run(duel, ticks, script)`).
- **Determinism**: the same scripted inputs must give equal `duel.hash()`, and snapshot →
  restore → continue must equal an uninterrupted run. Any rule touching `Math.random`, wall
  clock or iteration-order-dependent state breaks this test.
- **AI** (`ai.test.ts`): soak across all personality pairings (finite state, no phase held over
  4 s, fights happen), reaction-time floor, habit exploitation across encounters (averaged over
  seeds, because a single seed is noise), strategy change on encounter 4.
- **Player input** (`client/src/duel/PlayerIntent.test.ts`): gesture → cut direction, guard line,
  one-shot intents, no input without pointer lock, camera-yaw ↔ sim-facing convention.

Not automated yet: in-browser duel flows. The AI only runs during engagement, and pointer lock
can be simulated with `InputSystem.getInstance().setSimulatedLock(true)`. Frames can be stepped
manually via `__RONIN_DEBUG__.scene.update(1/60)` when the tab is throttled.

## Network

- `shared/src/combat/net.test.ts` (in `npm test`): input sanitizing, rate limit and one-shot cap,
  and no teleport through hostile input.
- `npm run test:net`: needs `npm run dev:server`. Two colyseus.js clients join one DuelRoom.
  The server must resolve an intent-only cut, ignore claimed damage and position, and both
  clients must agree on vitality.
- `node tools/two-player.mjs <outdir>`: needs both the client (:3000) and the server (:2567).
  Two headless browsers go through the real UI (host, code, join, enter the ring), and one
  cuts the other. Screenshots are written to `<outdir>`.
