import * as THREE from 'three';
import { WeaponModel } from './WeaponModel';
import { PlayerStats } from '../player/PlayerStats';
import { BladeSegmentData, createSwordPhysics, SwordPhysics } from './SwordPhysics';

export interface CombatTarget extends THREE.Object3D {
    takeDamage(amount: number, hitDirection?: THREE.Vector3, knockbackForce?: number): void;
    getHealth?(): number;
    getHitBox?(box: THREE.Box3): THREE.Box3;
    claimDefeatReward?(): number;
    tryDeflect?(source: THREE.Vector3, heavy: boolean): boolean;
    onParried?(): void;
    readonly attackRange?: number;
    getSwordSegments?(): BladeSegmentData[];
    getBladeVelocity?(): THREE.Vector3;
    getStamina?(): number;
    onCriticalHit?(hitData: CriticalHitData): void;
}

export interface CriticalHitData {
    isCritical: boolean;
    multiplier: number;
    hitAngle: number; // 0 = perfect alignment, 1 = glancing
    trajectory: string;
    targetPart: 'head' | 'torso' | 'arm' | 'leg';
    damage: number;
}

export function combatFeedback(text: string, kind: string): void {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('combat-feedback', { detail: { text, kind } }));
    }
}

export class CollisionSystem {
    public isAbilityActive = false;
    private baseDamage = 25;
    private weaponAbility = 'none';
    private attackMultiplier = 1;
    private attackTechnique = 'none';
    private heavy = false;
    private isTrackingSwing = false;
    private hitTargets = new Set<CombatTarget>();
    private previousBase = new THREE.Vector3();
    private previousTip = new THREE.Vector3();
    private currentBase = new THREE.Vector3();
    private currentTip = new THREE.Vector3();
    private sampleStart = new THREE.Vector3();
    private sampleEnd = new THREE.Vector3();
    private direction = new THREE.Vector3();
    private closestPoint = new THREE.Vector3();
    private targetPosition = new THREE.Vector3();
    private ray = new THREE.Ray();
    private box = new THREE.Box3();
    private localBox = new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.35), new THREE.Vector3(0.35, 1.9, 0.35));
    private swordPhysics: SwordPhysics;
    private lastClashTime = 0;
    private clashCooldown = 0.15;

    public onHitTarget?: (target: CombatTarget, damage: number, isCritical: boolean) => void;

    constructor(private weapon: WeaponModel, private targets: CombatTarget[], private playerStats: PlayerStats) {
        this.swordPhysics = createSwordPhysics(0.95, 1.2, 0.4);
    }

    public setWeaponDetails(damage: number, ability: string, physics?: SwordPhysics): void {
        this.baseDamage = Number.isFinite(damage) ? Math.max(1, damage) : 25;
        this.weaponAbility = ability;
        if (physics) this.swordPhysics = physics;
        this.reset();
    }

    public getBaseDamage(): number {
        return this.baseDamage;
    }

    public beginAttack(multiplier = 1, technique = 'none', heavy = false): void {
        this.reset();
        this.attackMultiplier = Number.isFinite(multiplier) ? THREE.MathUtils.clamp(multiplier, 0.1, 3) : 1;
        this.attackTechnique = technique;
        this.isAbilityActive = technique !== 'none';
        this.heavy = heavy;
    }

    public reset(): void {
        this.isTrackingSwing = false;
        this.hitTargets.clear();
        this.attackMultiplier = 1;
        this.attackTechnique = 'none';
        this.isAbilityActive = false;
        this.heavy = false;
        this.weapon.getCollisionPoints(this.previousBase, this.previousTip);
    }

    public isTargetAlive(target: CombatTarget): boolean {
        if (target.getHealth) return target.getHealth() > 0;
        if ('currentHealth' in target && typeof target.currentHealth === 'number') return target.currentHealth > 0;
        return target.visible;
    }

    public update(isSwinging: boolean): boolean {
        const segments = this.weapon.getBladeSegments();
        this.currentBase.copy(segments.base);
        this.currentTip.copy(segments.tip);

        if (!isSwinging) {
            this.isTrackingSwing = false;
            this.previousBase.copy(this.currentBase);
            this.previousTip.copy(this.currentTip);
            return false;
        }

        if (!this.isTrackingSwing) {
            this.isTrackingSwing = true;
            this.hitTargets.clear();
        }

        let clashed = false;
        for (const target of this.targets) {
            if (this.hitTargets.has(target) || !this.isTargetAlive(target)) continue;
            target.updateWorldMatrix(true, false);
            if (target.getHitBox) target.getHitBox(this.box);
            else this.box.copy(this.localBox).applyMatrix4(target.matrixWorld);
            this.box.expandByScalar(0.045);

            let hit = this.checkSegmentBox(this.currentBase, this.currentTip);
            for (let sample = 0; !hit && sample <= 6; sample++) {
                this.sampleStart.lerpVectors(this.previousBase, this.previousTip, sample / 6);
                this.sampleEnd.lerpVectors(this.currentBase, this.currentTip, sample / 6);
                hit = this.checkSegmentBox(this.sampleStart, this.sampleEnd);
            }

            if (hit && this.registerHit(target)) {
                clashed = true;
                break;
            }

            if (target.getSwordSegments && target.getBladeVelocity) {
                const clash = this.checkBladeClash(target);
                if (clash) {
                    clashed = true;
                    this.handleBladeClash(target, clash);
                    break;
                }
            }
        }

        this.previousBase.copy(this.currentBase);
        this.previousTip.copy(this.currentTip);
        return clashed;
    }

    private checkSegmentBox(start: THREE.Vector3, end: THREE.Vector3): boolean {
        if (this.box.containsPoint(start) || this.box.containsPoint(end)) return true;
        this.direction.subVectors(end, start);
        const distanceSq = this.direction.lengthSq();
        if (distanceSq < 0.000001) return false;
        this.ray.set(start, this.direction.normalize());
        return this.ray.intersectBox(this.box, this.closestPoint) !== null &&
            start.distanceToSquared(this.closestPoint) <= distanceSq;
    }

    private checkBladeClash(target: CombatTarget): { mySeg: number; otherSeg: number; type: string; force: number } | null {
        if (this.lastClashTime > 0) return null;

        const mySegments = this.swordPhysics.getSegmentData?.() ?? [];
        const otherSegments = target.getSwordSegments?.() ?? [];
        const otherVelocity = target.getBladeVelocity?.() ?? new THREE.Vector3();
        const myStamina = this.playerStats.currentStamina;
        const otherStamina = target.getStamina?.() ?? 100;

        if (mySegments.length === 0 || otherSegments.length === 0) return null;

        const clash = this.swordPhysics.checkBladeClash(otherSegments, otherVelocity, otherStamina, this.playerStats.currentStamina);
        if (!clash) return null;
        return {
            mySeg: clash.mySegment,
            otherSeg: clash.otherSegment,
            type: clash.type,
            force: clash.force,
        };
    }

    private handleBladeClash(target: CombatTarget, clash: { mySeg: number; otherSeg: number; type: string; force: number }): void {
        this.lastClashTime = this.clashCooldown;
        combatFeedback(`Blade clash: ${clash.type}`, 'clash');

        const knockback = clash.force * 0.5;
        const direction = new THREE.Vector3().subVectors(
            this.swordPhysics.getSegmentData()[clash.mySeg].center,
            target.getSwordSegments!()[clash.otherSeg].center
        ).normalize();

        if (target.tryDeflect) {
            target.tryDeflect(this.swordPhysics.getSegmentData()[clash.mySeg].center, this.heavy);
        }

        if (clash.type === 'overpower') {
            combatFeedback('Overpowered!', 'overpower');
        } else if (clash.type === 'deflect') {
            combatFeedback('Deflected!', 'deflect');
        } else if (clash.type === 'bind') {
            combatFeedback('Blades bound', 'bind');
        }
    }

    private lastHitData: CriticalHitData | null = null;

    public getLastHitData(): CriticalHitData | null {
        return this.lastHitData;
    }

    private registerHit(target: CombatTarget): boolean {
        this.hitTargets.add(target);
        if (target.tryDeflect?.(this.currentBase, this.heavy)) {
            combatFeedback('Blades clash', 'clash');
            return true;
        }
        target.getWorldPosition(this.targetPosition);
        this.direction.subVectors(this.targetPosition, this.currentBase);
        this.direction.y = 0;
        if (this.direction.lengthSq() < 0.0001) this.direction.set(0, 0, -1);
        this.direction.normalize();
        const technique = this.isAbilityActive ? this.attackTechnique : this.weaponAbility;
        const force = technique === 'void_step' ? 4 : technique === 'committed_heart' ? 3.5 : this.heavy ? 2.5 : 1.2;
        
        const baseDamage = this.baseDamage * this.attackMultiplier;
        const { isCritical, multiplier, hitAngle, targetPart } = this.calculateCriticalHit(target, technique);
        const finalDamage = Math.round(baseDamage * multiplier);
        
        this.lastHitData = {
            isCritical,
            multiplier,
            hitAngle,
            trajectory: technique,
            targetPart,
            damage: finalDamage
        };
        
        target.takeDamage(finalDamage, this.direction, force);
        this.onHitTarget?.(target, finalDamage, isCritical);
        
        if (target.onCriticalHit && isCritical) {
            target.onCriticalHit(this.lastHitData);
        }
        
        const reward = target.claimDefeatReward?.() ?? 0;
        if (reward > 0) {
            this.playerStats.gainExperience(reward);
            combatFeedback(`Rival defeated · +${reward} XP`, 'defeat');
        } else {
            const feedbackText = isCritical ? 'CRITICAL HIT!' : (this.heavy ? 'Heavy hit' : 'Hit');
            const feedbackKind = isCritical ? 'critical' : 'hit';
            combatFeedback(feedbackText, feedbackKind);
        }
        return false;
    }

    private calculateCriticalHit(target: CombatTarget, technique: string): { isCritical: boolean; multiplier: number; hitAngle: number; targetPart: 'head' | 'torso' | 'arm' | 'leg' } {
        const targetPos = new THREE.Vector3();
        target.getWorldPosition(targetPos);
        
        const toTarget = new THREE.Vector3().subVectors(targetPos, this.currentBase);
        toTarget.y = 0;
        toTarget.normalize();
        
        const swingDir = new THREE.Vector3().subVectors(this.currentTip, this.currentBase);
        swingDir.y = 0;
        swingDir.normalize();
        
        const alignment = Math.abs(toTarget.dot(swingDir));
        const hitAngle = 1 - alignment;
        
        let baseCritChance = 0.05;
        if (technique === 'committed_heart') baseCritChance = 0.25;
        else if (technique === 'passing_step') baseCritChance = 0.15;
        else if (this.heavy) baseCritChance = 0.12;
        else if (technique === 'void_step') baseCritChance = 0.18;
        
        const distanceBonus = Math.max(0, 1 - toTarget.length() / 3) * 0.1;
        const alignmentBonus = alignment * 0.15;
        const finalCritChance = Math.min(0.5, baseCritChance + distanceBonus + alignmentBonus);
        
        const isCritical = Math.random() < finalCritChance;
        
        let multiplier = 1.0;
        let targetPart: 'head' | 'torso' | 'arm' | 'leg' = 'torso';
        
        if (isCritical) {
            multiplier = 1.5 + Math.random() * 1.0;
            if (technique === 'committed_heart') multiplier += 0.5;
            if (alignment > 0.9) multiplier += 0.3;
            
            const partRoll = Math.random();
            if (partRoll < 0.15) targetPart = 'head';
            else if (partRoll < 0.35) targetPart = 'arm';
            else if (partRoll < 0.55) targetPart = 'torso';
            else targetPart = 'leg';
        }
        
        return { isCritical, multiplier, hitAngle, targetPart };
    }
}