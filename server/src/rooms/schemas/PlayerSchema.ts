import { Schema, defineTypes } from '@colyseus/schema';
import { INITIAL_PLAYER_STATS } from '@ronin/shared';

export class PlayerSchema extends Schema {
  id!: string;
  name!: string;
  x: number = 0;
  y: number = 0;
  z: number = 0;

  // Organic Progression Stats
  strength: number = INITIAL_PLAYER_STATS.strength;
  agility: number = INITIAL_PLAYER_STATS.agility;
  vitality: number = INITIAL_PLAYER_STATS.vitality;
  focus: number = INITIAL_PLAYER_STATS.focus;
  technique: number = INITIAL_PLAYER_STATS.technique;

  constructor(id?: any, name?: string) {
    super();
    if (typeof id === 'string') this.id = id;
    if (typeof name === 'string') this.name = name;
  }
}

defineTypes(PlayerSchema, {
  id: "string",
  name: "string",
  x: "number",
  y: "number",
  z: "number",
  strength: "number",
  agility: "number",
  vitality: "number",
  focus: "number",
  technique: "number"
});
