import { Schema, type, ArraySchema, MapSchema } from '@colyseus/schema';

// Stub for shared types that would normally come from @ronin/shared
export interface WeaponBlueprint {
  id: string;
  name: string;
  materials: string[];
  stats: Record<string, number>;
  createdAt: number;
}

export class BilletControlPoint extends Schema {
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") thickness: number = 0;
  @type("number") temperature: number = 20;
}

export class ForgeRoomState extends Schema {
  @type("string") currentStep: string = "MATERIAL_SELECTION"; // MATERIAL_SELECTION, HEATING, FORGING, QUENCHING, GRINDING, ASSEMBLY, COMPLETE
  @type("number") temperature: number = 20; // Ambient temp
  @type(["string"]) materials = new ArraySchema<string>();
  @type([BilletControlPoint]) billetControlPoints = new ArraySchema<BilletControlPoint>();
  @type({ map: "number" }) weaponStats = new MapSchema<number>();
  @type("string") playerAction: string = "idle";
  @type("string") clayPattern: string = "";
}
