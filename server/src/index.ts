import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { createServer } from 'http';
import { monitor } from '@colyseus/monitor';

import { ForgeRoom } from './forge/ForgeRoom.js';
import { DuelRoom } from './rooms/DuelRoom.js';

const port = Number(process.env.PORT) || 2567;
const app = express();

app.use(express.json());

const server = createServer(app);

// Initialize Colyseus Server
const gameServer = new Server({
  transport: new WebSocketTransport({
    server
  }),
});

// Register the ForgeRoom
gameServer.define("forge", ForgeRoom);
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
  gameServer.gracefullyShutdown().then(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.info('SIGINT signal received. Shutting down gracefully...');
  gameServer.gracefullyShutdown().then(() => {
    process.exit(0);
  });
});
