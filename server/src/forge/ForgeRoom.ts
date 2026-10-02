import { Room, Client } from '@colyseus/core';
import { ForgeRoomState, BilletControlPoint, WeaponBlueprint } from './ForgeRoomState.js';
import { weaponStorage } from './WeaponStorage.js';

// Note: In a real implementation, we would import shared simulation logic from '@ronin/shared'
// import { validateStrike, applyHeating, advanceForgeStep } from '@ronin/shared/forge';

export class ForgeRoom extends Room<ForgeRoomState> {
  maxClients = 10; // 1 player + spectators
  private forgerId: string | null = null;

  onCreate(options: any) {
    console.log("[ForgeRoom] created with options:", options);
    this.setState(new ForgeRoomState());

    // Materials selection
    this.onMessage("select_material", (client, message) => {
      this.enforceForger(client);
      const { materialId } = message;
      if (this.state.currentStep !== "MATERIAL_SELECTION") return;
      
      this.state.materials.push(materialId);
      this.state.playerAction = "select_material";
      console.log(`[ForgeRoom] Player selected material: ${materialId}`);
    });

    // Bellows pumping
    this.onMessage("pump_bellows", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "HEATING" && this.state.currentStep !== "FORGING") return;
      
      this.state.temperature = Math.min(1500, this.state.temperature + 50);
      this.state.playerAction = "pump_bellows";
      console.log(`[ForgeRoom] Temp increased to: ${this.state.temperature}`);
    });

    // Hammer strike
    this.onMessage("hammer_strike", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "FORGING") return;
      if (this.state.temperature < 800) {
        console.warn("[ForgeRoom] Strike failed: metal too cold!");
        return;
      }
      
      const { x, y, force } = message;
      // Stub: modify control points based on strike
      // This would use the @ronin/shared simulation engine to accurately deform the mesh
      const cp = new BilletControlPoint();
      cp.x = x || 0;
      cp.y = y || 0;
      cp.thickness = Math.max(1, 10 - (force || 5));
      cp.temperature = this.state.temperature;
      this.state.billetControlPoints.push(cp);
      
      // Striking slightly cools the metal
      this.state.temperature = Math.max(20, this.state.temperature - 10);
      
      this.state.playerAction = "hammer_strike";
      console.log(`[ForgeRoom] Hammer strike at ${x}, ${y} with force ${force}`);
    });

    // Apply clay for differential hardening
    this.onMessage("apply_clay", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "QUENCHING") return;
      
      this.state.clayPattern = message.pattern || "standard";
      this.state.playerAction = "apply_clay";
      console.log(`[ForgeRoom] Clay pattern applied: ${this.state.clayPattern}`);
    });

    // Quenching
    this.onMessage("quench", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "QUENCHING") return;
      
      this.state.temperature = 20; // rapid cool
      this.state.playerAction = "quench";
      
      // Update stats based on clay and quenching
      const hasClay = this.state.clayPattern.length > 0;
      this.state.weaponStats.set("hardness", hasClay ? 80 : 50);
      this.state.weaponStats.set("flexibility", hasClay ? 60 : 30);
      
      console.log("[ForgeRoom] Metal quenched!");
    });

    // Grinding
    this.onMessage("grind", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "GRINDING") return;
      
      this.state.playerAction = "grind";
      const sharpness = this.state.weaponStats.get("sharpness") || 0;
      this.state.weaponStats.set("sharpness", sharpness + 10);
      console.log("[ForgeRoom] Grinding edge");
    });

    // Handle Assembly
    this.onMessage("set_handle", (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "ASSEMBLY") return;
      
      this.state.playerAction = "set_handle";
      this.state.weaponStats.set("handling", 75);
      console.log(`[ForgeRoom] Handle attached: ${message.handleId}`);
    });

    // State machine advance
    this.onMessage("advance_step", (client, message) => {
      this.enforceForger(client);
      const steps = ["MATERIAL_SELECTION", "HEATING", "FORGING", "QUENCHING", "GRINDING", "ASSEMBLY", "COMPLETE"];
      const currentIndex = steps.indexOf(this.state.currentStep);
      
      if (currentIndex < steps.length - 1) {
        this.state.currentStep = steps[currentIndex + 1];
        console.log(`[ForgeRoom] Advanced to step: ${this.state.currentStep}`);
      }
    });

    // Finalize
    this.onMessage("complete_forge", async (client, message) => {
      this.enforceForger(client);
      if (this.state.currentStep !== "COMPLETE") return;
      
      const weapon: Omit<WeaponBlueprint, 'id'> = {
        name: message.name || "Unnamed Blade",
        materials: Array.from(this.state.materials),
        stats: Object.fromEntries(this.state.weaponStats.entries()),
        createdAt: Date.now()
      };
      
      try {
        const weaponId = await weaponStorage.save(weapon);
        client.send("forge_complete", { weaponId });
        console.log(`[ForgeRoom] Forge complete, generated weapon ID: ${weaponId}`);
      } catch (e) {
        client.error(500, "Failed to store weapon");
        console.error("Failed to store weapon:", e);
      }
    });
  }

  onJoin(client: Client, options: any) {
    if (!this.forgerId) {
      this.forgerId = client.sessionId;
      console.log(`[ForgeRoom] Player ${client.sessionId} joined as Forger.`);
      client.send("role", "FORGER");
    } else {
      console.log(`[ForgeRoom] Player ${client.sessionId} joined as Spectator.`);
      client.send("role", "SPECTATOR");
    }
  }

  onLeave(client: Client, consented: boolean) {
    console.log(`[ForgeRoom] Client ${client.sessionId} left.`);
    if (client.sessionId === this.forgerId) {
      this.forgerId = null;
      console.log("[ForgeRoom] Forger left the room. Disconnecting others.");
      this.disconnect();
    }
  }

  onDispose() {
    console.log("[ForgeRoom] Disposed");
  }

  private enforceForger(client: Client) {
    if (client.sessionId !== this.forgerId) {
      client.error(401, "Only the forger can perform this action");
      throw new Error("Unauthorized forge action");
    }
  }
}
