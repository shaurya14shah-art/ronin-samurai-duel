import { randomUUID } from 'crypto';
import { WeaponBlueprint } from './ForgeRoomState.js';

export interface WeaponStore {
  save(weapon: WeaponBlueprint): Promise<string>;
  load(id: string): Promise<WeaponBlueprint | null>;
  listByPlayer(playerId: string): Promise<WeaponBlueprint[]>;
  delete(id: string): Promise<boolean>;
}

export class InMemoryWeaponStore implements WeaponStore {
  private weapons: Map<string, WeaponBlueprint> = new Map();

  async save(weapon: Omit<WeaponBlueprint, 'id'> & { id?: string }): Promise<string> {
    const id = weapon.id || randomUUID();
    const finalWeapon = { ...weapon, id } as WeaponBlueprint;
    
    // Basic validation
    if (!finalWeapon.name || !finalWeapon.materials) {
      throw new Error("Invalid weapon blueprint: Missing name or materials");
    }
    
    this.weapons.set(id, finalWeapon);
    console.log(`[WeaponStore] Saved weapon ${id}: ${finalWeapon.name}`);
    return id;
  }

  async load(id: string): Promise<WeaponBlueprint | null> {
    return this.weapons.get(id) || null;
  }

  async listByPlayer(playerId: string): Promise<WeaponBlueprint[]> {
    // Stub implementation: Returns all weapons.
    // In a real database, you'd filter by the player/owner ID.
    return Array.from(this.weapons.values());
  }

  async delete(id: string): Promise<boolean> {
    const result = this.weapons.delete(id);
    if (result) {
      console.log(`[WeaponStore] Deleted weapon ${id}`);
    }
    return result;
  }
}

// Singleton instance for in-memory storage
export const weaponStorage = new InMemoryWeaponStore();
