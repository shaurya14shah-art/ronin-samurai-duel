import { Room, Client } from "@colyseus/core";
import { Schema, MapSchema, defineTypes } from "@colyseus/schema";
import { PlayerSchema } from "./schemas/PlayerSchema.js";
import { addStatGain, StatGainEvent } from "@ronin/shared";

class WorldState extends Schema {
  players = new MapSchema<PlayerSchema>();
}

defineTypes(WorldState, {
  players: { map: PlayerSchema }
});

export class WorldRoom extends Room<WorldState> {
  maxClients = 100;

  onCreate(options: any) {
    this.setState(new WorldState());

    this.onMessage("move", (client, data) => {
      const player = this.state.players.get(client.sessionId);
      if (player) {
        player.x = data.x;
        player.y = data.y;
        player.z = data.z;
      }
    });

    this.onMessage("action", (client, data: { type: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;

      let statGains: StatGainEvent[] = [];

      switch (data.type) {
        case "attack":
        case "swing_sword":
          statGains.push({ stat: "strength", amount: 0.05 });
          statGains.push({ stat: "technique", amount: 0.02 });
          break;
        case "sprint":
          statGains.push({ stat: "agility", amount: 0.03 });
          statGains.push({ stat: "vitality", amount: 0.01 });
          break;
        case "meditate":
          statGains.push({ stat: "focus", amount: 0.04 });
          break;
        case "dodge":
          statGains.push({ stat: "agility", amount: 0.04 });
          statGains.push({ stat: "technique", amount: 0.01 });
          break;
        default:
          console.warn(`Unknown action type: ${data.type}`);
          break;
      }

      if (statGains.length > 0) {
        const currentStats = {
          strength: player.strength,
          agility: player.agility,
          vitality: player.vitality,
          focus: player.focus,
          technique: player.technique,
        };

        let updatedStats = currentStats;
        for (const gain of statGains) {
          updatedStats = addStatGain(updatedStats, gain);
        }

        player.strength = updatedStats.strength;
        player.agility = updatedStats.agility;
        player.vitality = updatedStats.vitality;
        player.focus = updatedStats.focus;
        player.technique = updatedStats.technique;
      }
    });
  }

  onJoin(client: Client, options: any) {
    console.log(client.sessionId, "joined the WorldRoom!");
    const newPlayer = new PlayerSchema(client.sessionId, options.name || "Vagabond");
    this.state.players.set(client.sessionId, newPlayer);
  }

  onLeave(client: Client, consented: boolean) {
    console.log(client.sessionId, "left the WorldRoom!");
    this.state.players.delete(client.sessionId);
  }

  onDispose() {
    console.log("WorldRoom disposed.");
  }
}
