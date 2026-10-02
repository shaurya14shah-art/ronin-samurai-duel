import { PlayerStats } from '../player/PlayerStats';
import { SkillTreeSystem } from '../player/SkillTreeSystem';

export enum SwordSchool {
    NONE = 0,
    STILL_WATER = 1,
    WIND = 2,
    IRON = 3,
    EMPTY = 4,
    FALLING_LEAF = 5,
}

export interface SchoolData {
    id: SwordSchool;
    name: string;
    philosophy: string;
    description: string;
    primaryStances: number[];
    exclusiveTechniques: string[];
    statModifiers: Partial<{ strength: number; agility: number; vitality: number; endurance: number }>;
    passiveDescription: string;
}

export const SCHOOL_DATA: Record<SwordSchool, SchoolData> = {
    [SwordSchool.NONE]: {
        id: SwordSchool.NONE,
        name: 'Ronin',
        philosophy: 'No master, no school. The path is yours to forge.',
        description: 'A wanderer without allegiance. Freedom to learn any technique, but no master to guide you.',
        primaryStances: [0, 1, 2, 3, 4],
        exclusiveTechniques: [],
        statModifiers: {},
        passiveDescription: 'Can learn from any school, but gains no school bonuses.',
    },
    [SwordSchool.STILL_WATER]: {
        id: SwordSchool.STILL_WATER,
        name: 'Still Water',
        philosophy: 'The calm surface reflects the truth. Strike only when the moment is perfect.',
        description: 'A defensive school focused on perfect timing and counter-attacks. Masters wait for the opponent to commit, then strike with surgical precision.',
        primaryStances: [2, 4], // Low, Empty
        exclusiveTechniques: ['perfect_parry', 'counter_strike', 'still_mind'],
        statModifiers: { vitality: 2, endurance: 1 },
        passiveDescription: 'Parry window increased by 30%. Successful parries restore 5 composure.',
    },
    [SwordSchool.WIND]: {
        id: SwordSchool.WIND,
        name: 'Wind',
        philosophy: 'Be formless like the wind. Strike from where you are not expected.',
        description: 'An aggressive mobility school. Practitioners use speed and positioning to overwhelm opponents before they can react.',
        primaryStances: [0, 3], // High, Fluid
        exclusiveTechniques: ['passing_step', 'wind_dance', 'gale_cut'],
        statModifiers: { agility: 2, strength: 1 },
        passiveDescription: 'Footwork distance +25%. Stamina cost for footwork reduced by 20%.',
    },
    [SwordSchool.IRON]: {
        id: SwordSchool.IRON,
        name: 'Iron',
        philosophy: 'Unbreakable. The mountain does not yield.',
        description: 'A defensive discipline school. Practitioners endure punishment and wear down opponents through superior posture and endurance.',
        primaryStances: [1, 0], // Middle, High
        exclusiveTechniques: ['iron_guard', 'mountain_stance', 'unbreakable_will'],
        statModifiers: { endurance: 3, vitality: 2 },
        passiveDescription: 'Block stamina cost reduced by 40%. Guard break threshold doubled.',
    },
    [SwordSchool.EMPTY]: {
        id: SwordSchool.EMPTY,
        name: 'Empty',
        philosophy: 'The cup must be empty to be filled. No technique, only truth.',
        description: 'The school of adaptation. Practitioners have no fixed form, flowing between stances and techniques as the situation demands.',
        primaryStances: [4, 3], // Empty, Fluid
        exclusiveTechniques: ['empty_mind', 'formless', 'adaptation'],
        statModifiers: { agility: 1, endurance: 1, vitality: 1 },
        passiveDescription: 'Stance switch cooldown reduced by 50%. Can use any stance without penalty.',
    },
    [SwordSchool.FALLING_LEAF]: {
        id: SwordSchool.FALLING_LEAF,
        name: 'Falling Leaf',
        philosophy: 'The leaf does not resist the wind. It rides it.',
        description: 'Evasion and redirection. Practitioners never meet force with force, instead redirecting and evading until the opponent exhausts themselves.',
        primaryStances: [2, 3], // Low, Fluid
        exclusiveTechniques: ['leaf_drift', 'redirect', 'second_wind'],
        statModifiers: { agility: 2, vitality: 1 },
        passiveDescription: 'Dodge/footwork invulnerability frames +50%. Successful evasions restore 10 stamina.',
    },
};

export class SwordSchoolSystem {
    private currentSchool: SwordSchool = SwordSchool.NONE;
    private schoolReputation: Map<SwordSchool, number> = new Map();
    private unlockedSchools: Set<SwordSchool> = new Set([SwordSchool.NONE]);

    constructor(private stats: PlayerStats, private skillTree: SkillTreeSystem) {
        const schoolValues = Object.values(SwordSchool).filter(v => typeof v === 'number') as SwordSchool[];
        for (const school of schoolValues) {
            this.schoolReputation.set(school, 0);
        }
    }

    getCurrentSchool(): SwordSchool {
        return this.currentSchool;
    }

    getSchoolData(school: SwordSchool): SchoolData {
        return SCHOOL_DATA[school];
    }

    getAvailableSchools(): SwordSchool[] {
        return Array.from(this.unlockedSchools);
    }

    getReputation(school: SwordSchool): number {
        return this.schoolReputation.get(school) ?? 0;
    }

    canJoinSchool(school: SwordSchool): boolean {
        if (this.unlockedSchools.has(school)) return true;
        const data = SCHOOL_DATA[school];
        const rep = this.schoolReputation.get(school) ?? 0;
        return rep >= 100; // Require 100 reputation to join
    }

    joinSchool(school: SwordSchool): boolean {
        if (!this.canJoinSchool(school)) return false;
        if (this.currentSchool !== SwordSchool.NONE) {
            this.leaveSchool();
        }
        this.currentSchool = school;
        this.unlockedSchools.add(school);
        
        // Apply school stat modifiers
        const data = SCHOOL_DATA[school];
        this.stats.applyStatModifiers(data.statModifiers);
        
        // Unlock school-exclusive techniques
        for (const tech of data.exclusiveTechniques) {
            this.skillTree.unlockTechnique(tech);
        }
        
        return true;
    }

    leaveSchool(): void {
        if (this.currentSchool === SwordSchool.NONE) return;
        
        const data = SCHOOL_DATA[this.currentSchool];
        
        // Remove stat modifiers (inverse)
        for (const [stat, value] of Object.entries(data.statModifiers)) {
            this.stats.applyStatModifiers({ [stat]: -value } as any);
        }
        
        // Lock school-exclusive techniques (but keep if learned from other sources)
        // For now, just mark as locked - in a full implementation we'd track sources
        
        this.currentSchool = SwordSchool.NONE;
    }

    addReputation(school: SwordSchool, amount: number): void {
        const current = this.schoolReputation.get(school) ?? 0;
        this.schoolReputation.set(school, Math.max(0, current + amount));
    }

    getPassiveEffects(): string[] {
        const data = SCHOOL_DATA[this.currentSchool];
        return data ? [data.passiveDescription] : [];
    }

    getSchoolStances(): number[] {
        return SCHOOL_DATA[this.currentSchool]?.primaryStances ?? [];
    }

    hasTechnique(technique: string): boolean {
        const data = SCHOOL_DATA[this.currentSchool];
        return data?.exclusiveTechniques.includes(technique) ?? false;
    }
}