import { Material, Recipe, Weapon, WeaponAbility, recipeManager } from './RecipeManager';

export enum ForgeState {
    IDLE = 'IDLE',
    SELECTING_MATERIALS = 'SELECTING_MATERIALS',
    HEATING = 'HEATING',
    HAMMERING = 'HAMMERING',
    COOLING = 'COOLING',
    FINISHED = 'FINISHED'
}

export type ForgeEventCallback = (newState: ForgeState, oldState: ForgeState) => void;

export class ForgeSystem {
    private state: ForgeState = ForgeState.IDLE;
    private stateListeners: Set<ForgeEventCallback> = new Set();
    
    private selectedMaterials: Material[] = [];
    private activeRecipe: Recipe | null = null;
    
    private heatLevel: number = 0;
    private hammerStrikes: number = 0;
    private qualityScore: number = 100;
    private craftedWeapon: Weapon | null = null;

    // Constants for the forge simulation
    private readonly MAX_HEAT = 100;
    private readonly IDEAL_HEAT_MIN = 70;
    private readonly IDEAL_HEAT_MAX = 90;
    private readonly REQUIRED_STRIKES = 5;

    /**
     * Subscribe to state changes.
     * @returns A function to unsubscribe.
     */
    public onStateChange(callback: ForgeEventCallback): () => void {
        this.stateListeners.add(callback);
        return () => this.stateListeners.delete(callback);
    }

    private transitionTo(newState: ForgeState): void {
        if (this.state === newState) return;
        const oldState = this.state;
        this.state = newState;
        this.stateListeners.forEach(cb => cb(newState, oldState));
    }

    public getState(): ForgeState {
        return this.state;
    }

    public getHeatLevel(): number {
        return this.heatLevel;
    }

    public getQualityScore(): number {
        return this.qualityScore;
    }

    public getCraftedWeapon(): Weapon | null {
        return this.craftedWeapon;
    }

    /**
     * Start the forging process with a set of materials.
     */
    public startForging(materials: Material[]): void {
        if (this.state !== ForgeState.IDLE && this.state !== ForgeState.FINISHED) {
            throw new Error(`Cannot start forging from state: ${this.state}`);
        }

        this.transitionTo(ForgeState.SELECTING_MATERIALS);

        this.selectedMaterials = [...materials];
        this.activeRecipe = recipeManager.findRecipe(this.selectedMaterials);
        
        this.heatLevel = 0;
        this.hammerStrikes = 0;
        this.qualityScore = 100;
        this.craftedWeapon = null;

        // Transition straight to heating after material selection
        this.transitionTo(ForgeState.HEATING);
    }

    /**
     * Updates the heat of the forge over time (dt in seconds).
     * @param dt Delta time in seconds
     * @param isApplyingHeat Whether the heat source is active
     */
    public updateHeat(dt: number, isApplyingHeat: boolean = false): void {
        if (this.state !== ForgeState.HEATING && this.state !== ForgeState.HAMMERING && this.state !== ForgeState.COOLING) {
            return;
        }

        if (this.state === ForgeState.COOLING) {
            // Rapid cooling
            this.heatLevel = Math.max(0, this.heatLevel - dt * 25);
            if (this.heatLevel <= 0) {
                this.finalizeWeapon();
            }
            return;
        }

        if (isApplyingHeat) {
            this.heatLevel = Math.min(this.MAX_HEAT, this.heatLevel + dt * 15);
            if (this.heatLevel > this.IDEAL_HEAT_MAX) {
                // Overheating degrades quality
                this.qualityScore -= dt * 5;
            }
        } else {
            // Natural cooling
            this.heatLevel = Math.max(0, this.heatLevel - dt * 5);
        }
        
        this.qualityScore = Math.max(0, this.qualityScore);
    }

    /**
     * Move from heating to hammering phase.
     */
    public beginHammering(): void {
        if (this.state !== ForgeState.HEATING) {
            throw new Error(`Cannot begin hammering from state: ${this.state}`);
        }
        this.transitionTo(ForgeState.HAMMERING);
    }

    /**
     * Strike the metal with the hammer.
     */
    public strikeHammer(): void {
        if (this.state !== ForgeState.HAMMERING) {
            throw new Error(`Cannot strike hammer in state: ${this.state}`);
        }

        this.hammerStrikes++;

        if (this.heatLevel < this.IDEAL_HEAT_MIN) {
            // Too cold
            this.qualityScore -= 10;
        } else if (this.heatLevel > this.IDEAL_HEAT_MAX) {
            // Too hot
            this.qualityScore -= 15;
        }

        this.qualityScore = Math.max(0, this.qualityScore);

        if (this.hammerStrikes >= this.REQUIRED_STRIKES) {
            this.transitionTo(ForgeState.COOLING);
        }
    }

    /**
     * Quench the weapon to rapidly cool it (manual cooling).
     */
    public quench(): void {
        if (this.state !== ForgeState.HAMMERING && this.state !== ForgeState.HEATING) {
            throw new Error(`Cannot quench in state: ${this.state}`);
        }
        this.transitionTo(ForgeState.COOLING);
    }

    /**
     * Computes the final weapon stats based on base recipe output and quality score.
     */
    private finalizeWeapon(): void {
        if (!this.activeRecipe) {
            // Junk weapon if no recipe matches
            this.craftedWeapon = {
                id: 'wpn_steel_sword',
                name: 'Steel Sword',
                type: 'sword',
                ability: 'none',
                stats: { damage: 40, speed: 1.2, durability: 100, weight: 5 }
            };
        } else {
            const baseStats = this.activeRecipe.output.stats;
            const qualityMultiplier = Math.max(0.1, this.qualityScore / 100);

            // Abilities are now tied to the player's Skill Tree, not the weapon.
            // Just set ability: 'none' for all weapons.
            const finalAbility: WeaponAbility = 'none';

            this.craftedWeapon = {
                ...this.activeRecipe.output,
                ability: finalAbility,
                stats: {
                    damage: Math.round(baseStats.damage * qualityMultiplier),
                    speed: baseStats.speed, // Speed generally remains standard based on weapon type
                    durability: Math.round(baseStats.durability * qualityMultiplier),
                    weight: baseStats.weight
                }
            };
        }

        this.transitionTo(ForgeState.FINISHED);
    }

    /**
     * Reset the forge back to idle state for a new session.
     */
    public reset(): void {
        this.selectedMaterials = [];
        this.activeRecipe = null;
        this.heatLevel = 0;
        this.hammerStrikes = 0;
        this.qualityScore = 100;
        this.craftedWeapon = null;
        this.transitionTo(ForgeState.IDLE);
    }
}
