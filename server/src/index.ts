import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { createServer } from 'http';
import { monitor } from '@colyseus/monitor';

import { DuelRoom, records } from './rooms/DuelRoom.js';

const port = Number(process.env.PORT) || 2567;
const app = express();

app.use(express.json());

// Open duels waiting for an opponent (public, not full). Read by the multiplayer screen.
app.get('/duels', async (_req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  const rooms = await matchMaker.query({ name: 'duel', private: false, locked: false });
  res.json(rooms.filter(r => r.clients === 1).map(r => ({ code: r.roomId, host: r.metadata?.host ?? 'Wanderer', record: r.metadata?.record ?? null })));
});

const server = createServer(app);

// Initialize Colyseus Server
const gameServer = new Server({
  transport: new WebSocketTransport({
    server
  }),
});

// Server-authoritative 1v1 duels (shared deterministic sim). Quick match and private rooms.
gameServer.define("duel", DuelRoom);

// Add colyseus monitor
app.use("/colyseus", monitor());

// Start listening
gameServer.listen(port).then(() => {
  console.log(`[RONIN] Game Server is listening on ws://localhost:${port}`);
}).catch((err: any) => {
  console.error("Error starting server:", err);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.info('SIGTERM signal received. Shutting down gracefully...');
  records.flush();
  gameServer.gracefullyShutdown().then(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.info('SIGINT signal received. Shutting down gracefully...');
  records.flush();
  gameServer.gracefullyShutdown().then(() => {
    process.exit(0);
  });
});
