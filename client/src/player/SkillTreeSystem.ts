import { PlayerStats, BaseStats } from './PlayerStats';

export interface SkillNode {
    id: string;
    name: string;
    description: string;
    cost: number;
    requirements: string[];
    statModifiers: Partial<BaseStats>;
}

export const DefaultSkillTree: SkillNode[] = [
    { id: 'vitality_1', name: 'Hard Conditioning', description: '+2 vitality: +20 health, +10 composure, +0.2 health recovery/s.', cost: 1, requirements: [], statModifiers: { vitality: 2 } },
    { id: 'vitality_2', name: 'Weathered Frame', description: '+3 vitality: +30 health, +15 composure, +0.3 health recovery/s.', cost: 1, requirements: ['vitality_1'], statModifiers: { vitality: 3 } },
    { id: 'endurance_1', name: 'Steady Breathing', description: '+2 endurance: +10 stamina and composure, +1 stamina and +2 composure recovery/s.', cost: 1, requirements: [], statModifiers: { endurance: 2 } },
    { id: 'endurance_2', name: 'Long Practice', description: '+3 endurance: +15 stamina and composure, +1.5 stamina and +3 composure recovery/s.', cost: 1, requirements: ['endurance_1'], statModifiers: { endurance: 3 } },
    { id: 'agility_1', name: 'Measured Footwork', description: '+2 agility: +0.5 stamina recovery/s. Does not increase movement or attack speed.', cost: 1, requirements: [], statModifiers: { agility: 2 } },
    { id: 'strength_1', name: 'Firm Grip', description: '+2 strength: +6 maximum composure. Does not increase weapon damage.', cost: 1, requirements: [], statModifiers: { strength: 2 } },
    { id: 'agility_2', name: 'Economy of Motion', description: '+3 agility: +0.75 stamina recovery/s.', cost: 1, requirements: ['agility_1'], statModifiers: { agility: 3 } },
    { id: 'strength_2', name: 'Settled Guard', description: '+3 strength: +9 maximum composure.', cost: 1, requirements: ['strength_1'], statModifiers: { strength: 3 } },
    { id: 'wind_step_unlock', name: 'Passing Step', description: 'Unlocks the advancing thrust: 1.35× damage, 30 base stamina. Cycle techniques, then use the selected technique; no extra movement.', cost: 2, requirements: ['agility_2'], statModifiers: {} },
    { id: 'blood_price_unlock', name: 'Committed Cut', description: 'Unlocks an overhead cut: 2× damage, 30 base stamina and 30 composure. A costly commitment, not a healing strike.', cost: 2, requirements: ['strength_2'], statModifiers: {} },
    { id: 'empty_ground_unlock', name: 'Clearing Cut', description: 'Unlocks a heavy sideways cut with stronger knockback: 1.75× damage, 30 base stamina. Must connect with the target.', cost: 2, requirements: ['endurance_2'], statModifiers: {} },
    { id: 'parry_master', name: 'Close Bind', description: 'Extends the timed parry window end from 180 to 250 ms. Still requires facing the incoming blade.', cost: 2, requirements: ['agility_1'], statModifiers: {} },
    { id: 'shadow_dash', name: 'Quiet Feet', description: 'Quick step costs 12 instead of 18 base stamina. No invisibility or invulnerability.', cost: 2, requirements: ['endurance_1'], statModifiers: {} },

    // School-exclusive techniques (unlocked via school membership)
    { id: 'perfect_parry', name: 'Perfect Parry', description: 'Parry window extended by 50ms. Successful parries restore 8 composure.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'counter_strike', name: 'Counter Strike', description: 'After a perfect parry, next attack within 0.5s deals 2× damage.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'still_mind', name: 'Still Mind', description: 'Composure regeneration doubled while not attacking.', cost: 0, requirements: [], statModifiers: {} },

    { id: 'passing_step', name: 'Passing Step', description: 'Instant forward step + thrust. 1.35× damage, 30 stamina. Requires ideal range.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'wind_dance', name: 'Wind Dance', description: 'Chain up to 3 quick steps in succession. Each step costs 50% stamina.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'gale_cut', name: 'Gale Cut', description: 'Spinning horizontal cut hits all around. 1.5× damage, 360° arc.', cost: 0, requirements: [], statModifiers: {} },

    { id: 'iron_guard', name: 'Iron Guard', description: 'Blocking costs 60% less stamina. Guard break threshold doubled.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'mountain_stance', name: 'Mountain Stance', description: 'While blocking, cannot be knocked back. Posture damage reduced by 75%.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'unbreakable_will', name: 'Unbreakable Will', description: 'At 0 composure, gain temporary invulnerability for 2s. Once per encounter.', cost: 0, requirements: [], statModifiers: {} },

    { id: 'empty_mind', name: 'Empty Mind', description: 'Stance switching instant and free. No stance penalties.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'formless', name: 'Formless', description: 'Can use any attack trajectory from any stance. No stance restrictions.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'adaptation', name: 'Adaptation', description: 'After being hit by same trajectory 3×, gain +50% damage resistance to it.', cost: 0, requirements: [], statModifiers: {} },

    { id: 'leaf_drift', name: 'Leaf Drift', description: 'Footwork grants 0.5s invulnerability. Successful evasions restore 15 stamina.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'redirect', name: 'Redirect', description: 'Perfect parry redirects attack to adjacent enemy. No counter window needed.', cost: 0, requirements: [], statModifiers: {} },
    { id: 'second_wind', name: 'Second Wind', description: 'When composure below 20%, stamina regen triples for 5s. Once per encounter.', cost: 0, requirements: [], statModifiers: {} },
];

export class SkillTreeSystem {
    private availableSkillPoints = 4;
    private unlockedNodes = new Set<string>();
    private nodes = new Map<string, SkillNode>();
    private onChangeListeners = new Set<() => void>();
    private unsubscribeLevelUp: () => void;

    private schoolTechniques = new Set([
        'perfect_parry', 'counter_strike', 'still_mind',
        'passing_step', 'wind_dance', 'gale_cut',
        'iron_guard', 'mountain_stance', 'unbreakable_will',
        'empty_mind', 'formless', 'adaptation',
        'leaf_drift', 'redirect', 'second_wind'
    ]);

    constructor(private playerStats: PlayerStats, private swordSchools: any, initialNodes: SkillNode[] = DefaultSkillTree) {
        initialNodes.forEach(node => this.nodes.set(node.id, node));
        this.availableSkillPoints += Math.max(0, playerStats.level - 1) * 2;
        this.unsubscribeLevelUp = playerStats.onLevelUp(() => this.addSkillPoints(2));
    }

    public getAvailablePoints(): number {
        return this.availableSkillPoints;
    }

    public addSkillPoints(points: number): void {
        if (!Number.isSafeInteger(points) || points <= 0) return;
        this.availableSkillPoints += points;
        this.notifyListeners();
    }

    public getUnlockedNodes(): string[] {
        return Array.from(this.unlockedNodes);
    }

    public getNodes(): SkillNode[] {
        return Array.from(this.nodes.values());
    }

    public isNodeUnlocked(id: string): boolean {
        return this.unlockedNodes.has(id);
    }

    public canUnlockNode(id: string): boolean {
        const node = this.nodes.get(id);
        return !!node && !this.unlockedNodes.has(id) && Number.isSafeInteger(node.cost) &&
            node.cost > 0 && this.availableSkillPoints >= node.cost &&
            node.requirements.every(req => this.unlockedNodes.has(req));
    }

    public unlockNode(id: string): boolean {
        if (!this.canUnlockNode(id)) return false;
        const node = this.nodes.get(id)!;
        this.availableSkillPoints -= node.cost;
        this.unlockedNodes.add(id);
        this.playerStats.applyStatModifiers(node.statModifiers);
        if (this.isSchoolTechnique(id)) {
            this.playerStats.unlockTechnique(id);
        } else if (['wind_step_unlock', 'blood_price_unlock', 'empty_ground_unlock', 'parry_master', 'shadow_dash'].includes(id)) {
            this.playerStats.unlockTechnique(id);
        }
        this.notifyListeners();
        return true;
    }

    public unlockSchoolTechnique(id: string): boolean {
        if (!this.isSchoolTechnique(id)) return false;
        if (this.unlockedNodes.has(id)) return true;
        const node = this.nodes.get(id);
        if (!node) return false;
        this.unlockedNodes.add(id);
        this.playerStats.unlockTechnique(id);
        this.notifyListeners();
        return true;
    }

    public isSchoolTechnique(id: string): boolean {
        return this.schoolTechniques.has(id);
    }

    public getSchoolTechniqueIds(): string[] {
        return Array.from(this.schoolTechniques);
    }

    public unlockTechnique(id: string): boolean {
        return this.unlockSchoolTechnique(id);
    }

    public onChange(listener: () => void): () => void {
        this.onChangeListeners.add(listener);
        return () => this.onChangeListeners.delete(listener);
    }

    public dispose(): void {
        this.unsubscribeLevelUp();
        this.onChangeListeners.clear();
    }

    private notifyListeners(): void {
        this.onChangeListeners.forEach(listener => listener());
    }
}
