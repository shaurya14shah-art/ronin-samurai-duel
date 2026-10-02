import * as THREE from 'three';
import { WeaponModel, AttackDirection } from './WeaponModel';
import { CollisionSystem, combatFeedback } from './CollisionSystem';
import type { CombatTarget } from './CollisionSystem';
import { InputSystem } from '../core/InputSystem';
import { PlayerStats } from '../player/PlayerStats';
import { SwordPhysics, AttackTrajectory, BladeSegment, createSwordPhysics, TRAJECTORY_CONFIG, SEGMENT_CONFIG } from './SwordPhysics';

export enum CombatPhase {
    IDLE,
    WINDUP,
    COMMITMENT,
    TRAJECTORY,
    IMPACT,
    RECOVERY,
    PARRYING,
    FEINT_RECOVERY,
    DRAWING,
    SHEATHING,
}

export enum CombatStance {
    HIGH = 0,
    MIDDLE = 1,
    LOW = 2,
    FLUID = 3,
    EMPTY = 4,
}

export interface CameraEffects {
    addCamShake(x: number, y: number, z: number): void;
    addCamKick(x: number, y: number, z: number): void;
    addFovPunch(amount: number): void;
    dash?(direction?: THREE.Vector3): boolean;
    displace?(delta: THREE.Vector3): void;
}

export class CombatSystem {
    public weapon: WeaponModel;
    public collisionSystem: CollisionSystem;
    public swordPhysics: SwordPhysics;
    public phase: CombatPhase = CombatPhase.IDLE;
    public stance: CombatStance = CombatStance.MIDDLE;
    public drawn: boolean = true;
    public phaseTimer = 0;
    public phaseDuration = 0;
    public cameraEffects: CameraEffects | null = null;

    private stateTimer = 0;
    private activeTechnique = 'none';
    private attackTechnique = 'none';
    private weaponSpeed = 1.0;
    private forgeStaminaMod = 1;
    private forgeRecoveryMod = 1;
    private forgeParryWindowMs = 0;
    private forgeComposureForce = 1;
    private forgeFeintRecoveryMod = 1;
    private heavy = false;
    private blocking = false;
    private parryConsumed = false;
    private recoveryDuration = 0.32;
    private footworkRemaining = 0;
    private footworkTotal = 0;
    private footworkApplied = 0;
    private footworkSpeed = 0;
    private footworkCooldown = 0;
    private footworkDirection = new THREE.Vector3();
    private forward = new THREE.Vector3();
    private worldPosition = new THREE.Vector3();
    private targetPosition = new THREE.Vector3();
    private toTarget = new THREE.Vector3();
    private displacement = new THREE.Vector3();
    private parentQuaternion = new THREE.Quaternion();

    private currentTrajectory: AttackTrajectory = AttackTrajectory.LEFT_DIAGONAL;
    // Smoothed mouse flick, accumulated per frame and consumed on attack so the
    // arc follows the gesture instead of a stale raw mouse delta.
    private gesture = new THREE.Vector2();
    private static readonly GESTURE_THRESHOLD = 9;
    private committedStrike = false;
    private feintWindow = 0;
    private feinted = false;
    private canFeint = true;
    private firstStrikeWindow = 0;
    private firstStrikeAdvantage = false;
    private inStandoff = false;
    private standoffTimer = 0;
    private distancePhase: 'too_far' | 'ideal' | 'danger' | 'close' = 'ideal';

    private woundState = {
        arm: 0,
        leg: 0,
        torso: 0,
        weapon: 0,
    };

    private breathingIntensity = 0;
    private lastBreathTime = 0;
    private breathCycle = 0;
    private hitPauseTimer = 0;
    private hitPauseIntensity = 0;
    private timeScale = 1;
    private targetTimeScale = 1;
    private footworkProgress = 0;
    private footworkDuration = 0;
    private footworkStepHeight = 0;
    private footworkPeakHeight = 0.08;
    private criticalChance = 0;
    private lastHitAngle = 0;
    private perfectParryWindow = false;
    private consecutiveHits = 0;
    private lastHitTime = 0;
    private criticalActive = false;
    private criticalTrajectory: AttackTrajectory | null = null;

    constructor(
        private camera: THREE.PerspectiveCamera,
        private inputSystem: InputSystem,
        private targets: CombatTarget[],
        private playerStats: PlayerStats
    ) {
        this.weapon = new WeaponModel();
        this.weapon.attachToCamera(camera);
        this.weapon.setStance(this.stance);
        this.collisionSystem = new CollisionSystem(this.weapon, this.targets, this.playerStats);
        this.collisionSystem.onHitTarget = (_target, _damage, isCritical) => {
            this.cameraEffects?.addCamShake(isCritical ? 0.035 : 0.02, isCritical ? 0.035 : 0.02, 0.02);
            this.cameraEffects?.addFovPunch(isCritical ? 2.2 : 1.2);
        };
        this.swordPhysics = createSwordPhysics(0.95, 1.2, 0.4);

        inputSystem.on('mousedown', () => this.onAttackIntent(false));
        inputSystem.on('rightmousedown', () => this.onFeintIntent());
        inputSystem.on('middlemousedown', () => this.onAbilityIntent());
        inputSystem.on('keydown', code => {
            if (code === 'KeyR') this.onAttackIntent(true);
            if (code === 'KeyB') this.onFeintIntent();
            if (code === 'KeyC') this.onAbilityIntent();
            if (code === 'KeyT') this.onParryIntent(false);
            if (code === 'KeyF') this.onParryIntent(true);
            if (code === 'KeyE' && this.canAct()) this.cycleTechnique();
            if (code === 'KeyQ' || code === 'Space') this.onFootworkIntent();
            if (code === 'KeyX') this.toggleDraw();
            if (code === 'KeyV') this.cycleStance();
            if (code === 'KeyZ') this.initiateStandoff();
        });
        inputSystem.on('pointerlockchange', locked => {
            if (!locked) this.reset();
        });
    }

    public getPhaseName(): string {
        return CombatPhase[this.phase].toLowerCase();
    }

    public getStanceName(): string {
        return CombatStance[this.stance].toLowerCase();
    }

    public getStanceStyleName(): string {
        switch (this.stance) {
            case CombatStance.LOW: return '🐍 Serpent (Snake)';
            case CombatStance.HIGH: return '🐅 Tiger (High)';
            case CombatStance.MIDDLE: return '🪶 Crane (Center)';
            case CombatStance.FLUID: return '🐉 Dragon (Fluid)';
            case CombatStance.EMPTY: return '🌑 Shadow (Mist)';
            default: return '🪶 Crane (Center)';
        }
    }

    public getTrajectoryName(): string {
        return ['Overhead', 'Left Diagonal', 'Right Diagonal', 'Horizontal Left', 'Horizontal Right', 'Thrust', 'Low Strike'][this.currentTrajectory];
    }

    public getDistancePhase(): string {
        return this.distancePhase;
    }

    public get selectedTechnique(): string {
        return this.activeTechnique ?? 'none';
    }

    public get isActing(): boolean {
        return this.phase !== CombatPhase.IDLE;
    }

    public getWoundState() {
        return { ...this.woundState };
    }

    public getBreathingIntensity(): number {
        return this.breathingIntensity;
    }

    public isInStandoff(): boolean {
        return this.inStandoff;
    }

    public getStandoffProgress(): number {
        return this.standoffTimer;
    }

    public hasFirstStrikeAdvantage(): boolean {
        return this.firstStrikeAdvantage;
    }

    public reset(): void {
        this.phase = CombatPhase.IDLE;
        this.phaseTimer = 0;
        this.phaseDuration = 0;
        this.stateTimer = 0;
        this.heavy = false;
        this.blocking = false;
        this.parryConsumed = false;
        this.attackTechnique = 'none';
        this.committedStrike = false;
        this.feinted = false;
        this.canFeint = true;
        this.firstStrikeAdvantage = false;
        this.inStandoff = false;
        this.standoffTimer = 0;
        this.firstStrikeWindow = 0;
        this.footworkRemaining = 0;
        this.footworkTotal = 0;
        this.footworkApplied = 0;
        this.footworkCooldown = 0;
        this.collisionSystem.reset();
        this.swordPhysics.reset();
        this.weapon.reset();
    }

    public equipWeapon(weapon: any): void {
        this.reset();
        if (weapon.geometry && weapon.metallurgy) {
            this.weapon.replaceWeaponMesh(weapon.geometry, weapon.metallurgy);
        } else {
            this.weapon.setWeaponScale(weapon.id);
        }
        const s = weapon.stats ?? {};
        const speed = s.speed;
        this.weaponSpeed = Number.isFinite(speed) ? THREE.MathUtils.clamp(speed, 0.75, 1.35) : 1;

        // Forge-derived combat overrides: when a forged blade is equipped, its real
        // physics replace the sword defaults and tune stamina, recovery, parry and clash.
        const bladeLength = weapon.geometry?.bladeLength ? THREE.MathUtils.clamp(weapon.geometry.bladeLength / 100, 0.35, 1.4) : 0.95;
        const mass = Number.isFinite(s.weight) && s.weight > 0.3 ? THREE.MathUtils.clamp(s.weight, 0.4, 8) : 1.2;
        const balancePoint = Number.isFinite(s.balancePointCm) ? THREE.MathUtils.clamp(s.balancePointCm / 100, 0.05, 0.7) : 0.4;
        this.swordPhysics = createSwordPhysics(bladeLength, mass, balancePoint);
        this.forgeStaminaMod = Number.isFinite(s.staminaCost) ? THREE.MathUtils.clamp(s.staminaCost / 24, 0.7, 1.5) : 1;
        this.forgeRecoveryMod = Number.isFinite(s.recoveryMs) ? THREE.MathUtils.clamp(s.recoveryMs / 240, 0.85, 1.3) : 1;
        this.forgeParryWindowMs = Number.isFinite(s.parryWindowMs) ? THREE.MathUtils.clamp(s.parryWindowMs, 80, 200) : 0;
        this.forgeComposureForce = Number.isFinite(s.composureDamage) ? THREE.MathUtils.clamp(s.composureDamage / 50, 0.8, 1.5) : 1;
        this.forgeFeintRecoveryMod = Number.isFinite(s.feintRecoveryMs) ? THREE.MathUtils.clamp(s.feintRecoveryMs / 100, 0.85, 1.3) : 1;
        this.swordPhysics.clashStabilityMod = Number.isFinite(s.clashStability) ? THREE.MathUtils.clamp(s.clashStability / 70, 0.6, 1.4) : 1;
        this.collisionSystem.setWeaponDetails(s.damage, weapon.ability || 'none', this.swordPhysics);
        this.weapon.mesh.visible = true;
    }

    public toggleDraw(): void {
        if (this.phase !== CombatPhase.IDLE || this.playerStats.currentHp <= 0 || !this.weapon.mesh.visible) return;
        if (this.drawn) {
            this.startSheathing();
        } else {
            this.startDrawing();
        }
    }

    public cycleStance(): void {
        if (this.phase !== CombatPhase.IDLE || !this.drawn || !this.canAct()) return;
        const stances = [CombatStance.MIDDLE, CombatStance.LOW, CombatStance.HIGH, CombatStance.FLUID, CombatStance.EMPTY];
        const currentIndex = stances.indexOf(this.stance);
        this.stance = stances[(currentIndex + 1) % stances.length];
        this.weapon.setStance(this.stance);
        this.phase = CombatPhase.RECOVERY;
        this.phaseTimer = 0;
        this.phaseDuration = 0.35;
        combatFeedback(this.getStanceStyleName(), 'stance');
    }

    public initiateStandoff(): void {
        if (this.phase !== CombatPhase.IDLE || !this.drawn || !this.canAct()) return;
        this.inStandoff = true;
        this.standoffTimer = 8.0;
        this.firstStrikeWindow = 3.0;
        this.firstStrikeAdvantage = true;
        combatFeedback('Standoff initiated', 'standoff');
    }

    private canAct(): boolean {
        return this.playerStats.currentHp > 0 &&
            this.weapon.mesh.visible && this.drawn &&
            (this.phase === CombatPhase.IDLE || this.phase === CombatPhase.RECOVERY);
    }

    private spendStamina(amount: number): boolean {
        if (this.playerStats.drainStamina(amount)) return true;
        combatFeedback('Not enough stamina', 'stamina');
        return false;
    }

    private spendComposure(amount: number): boolean {
        if (this.playerStats.currentComposure >= amount) {
            this.playerStats.currentComposure -= amount;
            return true;
        }
        combatFeedback('Composure broken', 'composure');
        return false;
    }

    private cycleTechnique(): void {
        const available = ['none'];
        for (const technique of ['passing_step', 'committed_heart', 'void_step']) {
            if (this.playerStats.hasTechnique(`${technique}_unlock`)) available.push(technique);
        }
        this.activeTechnique = available[(available.indexOf(this.activeTechnique) + 1) % available.length];
        const labels: Record<string, string> = {
            none: 'Standard', passing_step: 'Passing Step', committed_heart: 'Committed Heart', void_step: 'Void Step'
        };
        combatFeedback(`Technique: ${labels[this.activeTechnique]}`, 'technique');
    }

    private getWindupDuration(trajectory: AttackTrajectory, committed: boolean): number {
        const config = TRAJECTORY_CONFIG[trajectory];
        const woundMult = 1 + this.woundState.arm * 0.3;
        const stanceMult = this.getStanceWindupMod(trajectory);
        const composureMult = 1 + (1 - this.playerStats.currentComposure / this.playerStats.maxComposure) * 0.3;
        return (config.windup + (this.woundState.arm * 0.1)) * woundMult * stanceMult * composureMult * (committed ? 2.0 : 1.0) / this.weaponSpeed;
    }

    private getStanceWindupMod(trajectory: AttackTrajectory): number {
        const affinity = TRAJECTORY_CONFIG[trajectory].stanceAffinity;
        const stanceNames = ['HIGH', 'MIDDLE', 'LOW', 'FLUID', 'EMPTY'];
        if (stanceNames[this.stance] === affinity) return 0.85;
        if (this.stance === CombatStance.EMPTY) return 1.3;
        return 1.0;
    }

    private getCommitmentDuration(trajectory: AttackTrajectory): number {
        return TRAJECTORY_CONFIG[trajectory].commitment / this.weaponSpeed;
    }

    private getTrajectoryDuration(trajectory: AttackTrajectory): number {
        return TRAJECTORY_CONFIG[trajectory].trajectoryDuration / this.weaponSpeed;
    }

    private getImpactDuration(trajectory: AttackTrajectory): number {
        return TRAJECTORY_CONFIG[trajectory].impact / this.weaponSpeed;
    }

    private getRecoveryDuration(trajectory: AttackTrajectory, committed: boolean): number {
        const config = TRAJECTORY_CONFIG[trajectory];
        const woundMult = 1 + this.woundState.arm * 0.4;
        const stanceMult = this.getStanceRecoveryMod();
        const missedMult = this.feinted ? 0.5 : 1.0;
        return (config.recovery + this.woundState.arm * 0.15) * woundMult * stanceMult * missedMult * (committed ? 2.5 : 1.0) * this.forgeRecoveryMod / this.weaponSpeed;
    }

    private getStanceRecoveryMod(): number {
        switch (this.stance) {
            case CombatStance.HIGH: return 1.3;
            case CombatStance.LOW: return 0.85;
            case CombatStance.FLUID: return 0.9;
            case CombatStance.EMPTY: return 1.2;
            default: return 1.0;
        }
    }

    private startAttack(trajectory: AttackTrajectory, committed: boolean, technique: string = 'none'): void {
        if (!this.isTrajectoryAllowed(trajectory)) return;
        this.currentTrajectory = trajectory;
        this.committedStrike = committed;
        this.attackTechnique = technique;
        this.heavy = committed;
        this.feinted = false;
        this.canFeint = true;
        this.feinted = false;

        const windup = this.getWindupDuration(trajectory, committed);
        const commitment = this.getCommitmentDuration(trajectory);
        const trajectoryDur = this.getTrajectoryDuration(trajectory);
        const impact = this.getImpactDuration(trajectory);
        const recovery = this.getRecoveryDuration(trajectory, committed);

        this.phase = CombatPhase.WINDUP;
        this.phaseTimer = 0;
        this.phaseDuration = windup;

        const multiplier = this.getTechniqueMultiplier(technique, committed);
        this.collisionSystem.beginAttack(multiplier, technique, committed);
        this.swordPhysics.startAttack(trajectory, this.camera.position, this.camera.quaternion, committed, false);
        this.weapon.playWindup(this.mapTrajectoryToDirection(trajectory), windup);
        this.cameraEffects?.addFovPunch(committed ? -0.9 : -0.5);

        if (this.firstStrikeWindow > 0 && this.firstStrikeAdvantage) {
            this.firstStrikeAdvantage = false;
            combatFeedback('First strike!', 'first_strike');
        }
    }

    private mapTrajectoryToDirection(trajectory: AttackTrajectory): AttackDirection {
        switch (trajectory) {
            case AttackTrajectory.OVERHEAD: return AttackDirection.OVERHEAD;
            case AttackTrajectory.LEFT_DIAGONAL: return AttackDirection.LEFT;
            case AttackTrajectory.RIGHT_DIAGONAL: return AttackDirection.RIGHT;
            case AttackTrajectory.HORIZONTAL_LEFT: return AttackDirection.LEFT;
            case AttackTrajectory.HORIZONTAL_RIGHT: return AttackDirection.RIGHT;
            case AttackTrajectory.THRUST: return AttackDirection.THRUST;
            case AttackTrajectory.LOW_STRIKE: return AttackDirection.LEFT;
            default: return AttackDirection.LEFT;
        }
    }

    private getTechniqueMultiplier(technique: string, committed: boolean): number {
        switch (technique) {
            case 'passing_step': return 1.35;
            case 'committed_heart': return 2.2;
            case 'void_step': return 1.1;
            default: return committed ? 1.75 : 1.0;
        }
    }

    private attackBuffer: { committed: boolean; trajectory: AttackTrajectory; technique: string; time: number } | null = null;
    private readonly bufferWindow = 0.15;

    private onAttackIntent(committed: boolean): void {
        if (this.playerStats.currentHp <= 0 || !this.weapon.mesh.visible) return;

        if (!this.drawn) {
            this.startDrawing();
            if (this.phase === CombatPhase.DRAWING) this.bufferAttack(committed);
            return;
        }

        if (!this.canAct()) {
            if (this.phase === CombatPhase.RECOVERY && this.phaseTimer > this.phaseDuration - this.bufferWindow) {
                this.bufferAttack(committed);
            }
            return;
        }

        const trajectory = this.determineTrajectory();
        this.gesture.set(0, 0);
        this.currentTrajectory = trajectory;
        if (!this.isTrajectoryAllowed(trajectory)) {
            combatFeedback('Stance prevents this attack', 'error');
            return;
        }

        if (committed) {
            const staminaCost = Math.round(25 * this.forgeStaminaMod);
            const composureCost = 15;
            if (!this.spendStamina(staminaCost) || !this.spendComposure(composureCost)) return;
        }
        // Normal attacks cost NO stamina - only committed/special attacks do

        this.startAttack(trajectory, committed);
    }

    private getStanceStaminaCost(): number {
        const base = Math.round(14 * this.forgeStaminaMod);
        const stanceMod = [1.3, 1.0, 0.8, 1.1, 0.7][this.stance];
        return Math.round(base * stanceMod * (1 + this.woundState.arm * 0.2));
    }

    private isTrajectoryAllowed(trajectory: AttackTrajectory): boolean {
        if (this.stance === CombatStance.EMPTY) return false;
        if (this.stance === CombatStance.HIGH && trajectory === AttackTrajectory.LOW_STRIKE) return false;
        if (this.stance === CombatStance.LOW && trajectory === AttackTrajectory.OVERHEAD) return false;
        return true;
    }

    private bufferAttack(committed: boolean): void {
        const trajectory = this.determineTrajectory();
        this.gesture.set(0, 0);
        this.attackBuffer = { committed, trajectory, technique: this.activeTechnique, time: this.bufferWindow };
    }

    private determineTrajectory(): AttackTrajectory {
        const movement = this.inputSystem.getMovementVector();
        const g = this.gesture;
        const flick = g.length() >= CombatSystem.GESTURE_THRESHOLD;

        // Flick direction dominates; stance determines which attack TYPE is available
        if (flick) {
            const absX = Math.abs(g.x);
            const absY = Math.abs(g.y);

            if (absY >= absX) {
                // Vertical flick: up = overhead (or thrust in LOW), down = thrust (or overhead in HIGH)
                if (g.y < 0) {
                    // Flick up
                    if (this.stance === CombatStance.LOW) return AttackTrajectory.THRUST;
                    return AttackTrajectory.OVERHEAD;
                } else {
                    // Flick down
                    if (this.stance === CombatStance.HIGH) return AttackTrajectory.THRUST;
                    return AttackTrajectory.THRUST;
                }
            } else {
                // Horizontal flick: stance determines diagonal vs horizontal
                if (g.x > 0) {
                    if (this.stance === CombatStance.LOW) return AttackTrajectory.HORIZONTAL_RIGHT;
                    return AttackTrajectory.RIGHT_DIAGONAL;
                } else {
                    if (this.stance === CombatStance.LOW) return AttackTrajectory.HORIZONTAL_LEFT;
                    return AttackTrajectory.LEFT_DIAGONAL;
                }
            }
        }

        // No flick: stance-based fallback
        if (this.stance === CombatStance.HIGH) {
            if (movement.z < -0.5) return AttackTrajectory.OVERHEAD;
            if (movement.x > 0.5) return AttackTrajectory.RIGHT_DIAGONAL;
            if (movement.x < -0.5) return AttackTrajectory.LEFT_DIAGONAL;
            return AttackTrajectory.OVERHEAD;
        }

        if (this.stance === CombatStance.LOW) {
            if (movement.z > 0.5) return AttackTrajectory.THRUST;
            if (movement.x > 0.5) return AttackTrajectory.HORIZONTAL_RIGHT;
            if (movement.x < -0.5) return AttackTrajectory.HORIZONTAL_LEFT;
            return AttackTrajectory.LOW_STRIKE;
        }

        // MIDDLE / FLUID / EMPTY: movement fallback
        if (movement.z < -0.5) return AttackTrajectory.OVERHEAD;
        if (movement.z > 0.5) return AttackTrajectory.THRUST;
        if (movement.x > 0.5) return AttackTrajectory.RIGHT_DIAGONAL;
        if (movement.x < -0.5) return AttackTrajectory.LEFT_DIAGONAL;
        return AttackTrajectory.HORIZONTAL_LEFT;
    }

    private onFeintIntent(): void {
        const inFeintablePhase = this.phase === CombatPhase.WINDUP || (this.phase === CombatPhase.COMMITMENT && this.phaseTimer < 0.08);
        if (!inFeintablePhase || !this.canFeint) return;

        if (!this.spendStamina(Math.round(15 * this.forgeStaminaMod)) || !this.spendComposure(5)) return;

        this.feinted = true;
        this.swordPhysics.feint();
        this.phase = CombatPhase.FEINT_RECOVERY;
        this.phaseTimer = 0;
        this.phaseDuration = 0.18 * this.forgeFeintRecoveryMod;
        this.weapon.cancelAttack(this.phaseDuration);
        combatFeedback('Feint', 'feint');
    }

    private onAbilityIntent(): void {
        if (!this.canAct() || this.activeTechnique === 'none') return;
        if (!this.playerStats.hasTechnique(`${this.activeTechnique}_unlock`) || !this.spendStamina(30)) return;

        const technique = this.activeTechnique;
        let trajectory: AttackTrajectory;

        switch (technique) {
            case 'passing_step':
                trajectory = AttackTrajectory.THRUST;
                if (!this.spendComposure(20)) return;
                break;
            case 'committed_heart':
                trajectory = AttackTrajectory.OVERHEAD;
                if (!this.spendComposure(40)) return;
                break;
            case 'void_step':
                trajectory = AttackTrajectory.HORIZONTAL_LEFT;
                if (!this.spendComposure(10)) return;
                break;
            default:
                return;
        }

        if (!this.isTrajectoryAllowed(trajectory)) {
            combatFeedback('Stance prevents this technique', 'error');
            return;
        }

        this.startAttack(trajectory, true, technique);
    }

    private onParryIntent(block: boolean): void {
        if (!this.canAct() || !this.drawn) return;
        const staminaCost = Math.round((block ? 8 : 18) * this.forgeStaminaMod);
        const composureCost = block ? 3 : 12;
        if (!this.spendStamina(staminaCost) || !this.spendComposure(composureCost)) return;

        this.phase = CombatPhase.PARRYING;
        this.phaseTimer = 0;
        this.phaseDuration = block ? 0.6 : 0.18;
        this.blocking = block;
        this.parryConsumed = false;

        if (block) {
            this.weapon.playBlockAnimation();
            combatFeedback('Guard', 'guard');
        } else {
            this.weapon.playParryAnimation();
            combatFeedback('Parry attempt', 'parry_attempt');
        }
    }

    private onFootworkIntent(): void {
        if (this.playerStats.currentHp <= 0 || this.footworkCooldown > 0) return;

        let movement = this.inputSystem.getMovementVector();
        if (movement.lengthSq() === 0) {
            // Default to backward retreat (hiki-ashi) when stationary
            movement = new THREE.Vector3(0, 0, 1);
        }

        const staminaCost = this.getFootworkCost(movement);
        if (!this.spendStamina(staminaCost)) return;

        this.phase = CombatPhase.RECOVERY;
        this.phaseTimer = 0;
        this.phaseDuration = this.getFootworkDuration(movement);
        this.footworkCooldown = this.getFootworkCooldown(movement);

        this.executeFootwork(movement);
        combatFeedback(this.getFootworkName(movement), 'footwork');
    }

    private getFootworkCost(movement: THREE.Vector3): number {
        const base = 4;
        const stanceMod = [1.4, 1.0, 0.7, 0.8, 0.6][this.stance];
        return Math.round(base * stanceMod * (1 + this.woundState.leg * 0.3));
    }

    private getFootworkDuration(movement: THREE.Vector3): number {
        if (movement.z > 0.1) return 0.35; // retreat
        if (movement.z < -0.1) return 0.22; // forward step
        return 0.25; // sidestep
    }

    private getFootworkCooldown(movement: THREE.Vector3): number {
        if (movement.z > 0.1) return 0.5; // retreat
        if (movement.z < -0.1) return 0.45; // forward
        return 0.35; // sidestep
    }

    private getFootworkName(movement: THREE.Vector3): string {
        if (movement.z > 0.1) return 'Retreat';
        if (movement.z < -0.1) return 'Forward Step';
        return movement.x > 0 ? 'Sidestep Right' : 'Sidestep Left';
    }

    private executeFootwork(movement: THREE.Vector3): void {
        this.camera.getWorldDirection(this.forward);
        this.forward.y = 0;
        if (this.forward.lengthSq() < 0.001) this.forward.set(0, 0, -1);
        this.forward.normalize();

        this.footworkDirection.set(-this.forward.z, 0, this.forward.x).multiplyScalar(movement.x);
        this.footworkDirection.addScaledVector(this.forward, -movement.z).normalize();

        const speed = this.getFootworkSpeed(movement);
        this.footworkRemaining = this.getFootworkDistance(movement);
        this.footworkTotal = this.footworkRemaining;
        this.footworkApplied = 0;
        this.footworkSpeed = speed;
        this.footworkDuration = this.footworkRemaining / speed;
        this.footworkProgress = 0;
        this.footworkStepHeight = 0;
    }

    private getFootworkSpeed(movement: THREE.Vector3): number {
        const base = [3.5, 4.8, 4.2][movement.z > 0.1 ? 0 : movement.z < -0.1 ? 1 : 2];
        return base * (1 - this.woundState.leg * 0.4) * [0.7, 1.0, 1.2, 1.1, 1.3][this.stance];
    }

    private getFootworkDistance(movement: THREE.Vector3): number {
        const base = [1.4, 0.9, 1.1][movement.z > 0.1 ? 0 : movement.z < -0.1 ? 1 : 2];
        return base * (1 - this.woundState.leg * 0.4) * [0.7, 1.0, 1.2, 1.1, 1.3][this.stance];
    }

    private startDrawing(): void {
        this.phase = CombatPhase.DRAWING;
        this.phaseTimer = 0;
        this.phaseDuration = this.playerStats.hasTechnique('iaijutsu_unlock') ? 0.3 : 0.6;
        this.drawn = true;
        this.weapon.playDrawAnimation(this.phaseDuration);
        combatFeedback('Drawing sword', 'draw');
        window.dispatchEvent(new CustomEvent('sword-state', { detail: { state: 'drawing' } }));
    }

    private startSheathing(): void {
        this.phase = CombatPhase.SHEATHING;
        this.phaseTimer = 0;
        this.phaseDuration = 0.55;
        this.drawn = false;
        this.weapon.playSheathAnimation(this.phaseDuration);
        combatFeedback('Sheathing sword', 'sheath');
        window.dispatchEvent(new CustomEvent('sword-state', { detail: { state: 'sheathing' } }));
    }

    public onIncomingAttack(damage: number, attacker: CombatTarget): void {
        if (!Number.isFinite(damage) || damage <= 0 || this.playerStats.currentHp <= 0) return;
        if (!this.drawn || !this.collisionSystem.isTargetAlive(attacker)) return;

        this.camera.getWorldPosition(this.worldPosition);
        attacker.getWorldPosition(this.targetPosition);
        this.toTarget.subVectors(this.targetPosition, this.worldPosition);
        const vertical = this.toTarget.y;
        this.toTarget.y = 0;
        const distance = this.toTarget.length();
        const attackRange = attacker.attackRange ?? 2.15;

        if (distance > attackRange + 0.1 || Math.abs(vertical) > 2.6) return;

        this.camera.getWorldDirection(this.forward);
        this.forward.y = 0;
        let facingDot = -1;
        if (this.forward.lengthSq() > 0.01 && distance > 0.001) {
            facingDot = THREE.MathUtils.clamp(this.forward.normalize().dot(this.toTarget.normalize()), -1, 1);
        }

        const isBlock = this.blocking && this.phase === CombatPhase.PARRYING && this.weapon.mesh.visible;
        const isParry = !isBlock && this.weapon.mesh.visible && this.phase === CombatPhase.PARRYING &&
            facingDot >= Math.cos(Math.PI * 0.32);

        if (isBlock || isParry) {
            this.handleParryBlock(damage, attacker, distance, facingDot, isBlock);
            return;
        }

        this.applyDamage(damage, attacker);
    }

    private getStanceBlockMod(): number {
        return [1.0, 1.0, 0.95, 1.05, 0.75][this.stance];
    }

    private handleParryBlock(damage: number, attacker: CombatTarget, distance: number, facingDot: number, isBlock: boolean): void {
        if (isBlock) {
            if (!this.inputSystem.isKeyPressed('KeyF')) {
                this.recover(0.18);
                this.playerStats.takeDamage(damage * 0.5);
                return;
            }
            const effectiveDot = facingDot * this.getStanceBlockMod();
            const tier: 'perfect' | 'good' | 'poor' | 'failed' =
                effectiveDot >= 0.9 ? 'perfect' :
                effectiveDot >= 0.7 ? 'good' :
                effectiveDot >= 0.4 ? 'poor' : 'failed';
            const baseStaminaCost = (8 + damage * 0.9) * this.forgeStaminaMod;

            switch (tier) {
                case 'perfect':
                    if (attacker.onParried) attacker.onParried();
                    else attacker.takeDamage(0, this.toTarget, 2.5 * this.forgeComposureForce);
                    combatFeedback('Perfect Block!', 'block');
                    this.triggerHitPause(0.08, 1.8, 0.3);
                    break;
                case 'good':
                    if (!this.playerStats.drainStamina(baseStaminaCost * 0.25) || this.playerStats.currentStamina <= 0) {
                        this.breakGuard(damage);
                        return;
                    }
                    this.playerStats.takeDamage(damage * 0.5);
                    combatFeedback('Blocked', 'block');
                    this.triggerHitPause(0.05, 1.1, 0.3);
                    break;
                case 'poor':
                    if (!this.playerStats.drainStamina(baseStaminaCost * 0.75) || this.playerStats.currentStamina <= 0) {
                        this.breakGuard(damage);
                        return;
                    }
                    this.playerStats.takeDamage(damage * 0.75);
                    combatFeedback('Poor Block', 'block');
                    this.triggerHitPause(0.06, 1.3, 0.3);
                    break;
                default:
                    combatFeedback('Block Failed', 'guard_break');
                    this.breakGuard(damage);
                    break;
            }
            return;
        }

        const parryWindow = this.forgeParryWindowMs > 0
            ? this.forgeParryWindowMs / 1000
            : (this.playerStats.hasTechnique('parry_master') ? 0.12 : 0.08);
        const composurePenalty = (1 - this.playerStats.currentComposure / this.playerStats.maxComposure) * 0.03;
        const effectiveWindow = parryWindow - composurePenalty;

        if (!this.parryConsumed && this.stateTimer >= 0.02 && this.stateTimer <= effectiveWindow) {
            this.parryConsumed = true;
            if (attacker.onParried) attacker.onParried();
            else attacker.takeDamage(0, this.toTarget, 2.5 * this.forgeComposureForce);
            combatFeedback('Perfect Parry!', 'parry');
            this.triggerHitPause(0.12, 2.0, 0.3);
            this.recover(0.1);
            this.firstStrikeAdvantage = true;
            this.firstStrikeWindow = 1.0;
            return;
        }

        if (this.stateTimer > effectiveWindow) {
            combatFeedback('Parry failed - late', 'parry_fail');
        } else {
            combatFeedback('Parry failed - early', 'parry_fail');
        }
        this.playerStats.takeDamage(damage);
        this.triggerHitPause(0.1, 1.5, 0.55);
        this.recover(0.4);
    }

    private applyDamage(damage: number, attacker: CombatTarget): void {
        const woundRoll = Math.random();
        if (woundRoll < 0.15) this.woundState.arm = Math.min(1, this.woundState.arm + 0.25);
        else if (woundRoll < 0.3) this.woundState.leg = Math.min(1, this.woundState.leg + 0.25);
        else if (woundRoll < 0.4) this.woundState.torso = Math.min(1, this.woundState.torso + 0.25);
        else if (woundRoll < 0.45) this.woundState.weapon = Math.min(1, this.woundState.weapon + 0.25);

        this.playerStats.takeDamage(damage);
        this.triggerHitPause(0.1, 1.5, 0.55);
        this.recover(0.3);
        combatFeedback(this.playerStats.currentHp <= 0 ? 'Defeated' : 'Hit', 'damage');
    }

    private breakGuard(damage: number): void {
        this.playerStats.currentStamina = 0;
        this.playerStats.drainStamina(0);
        this.playerStats.reduceComposure(30);
        this.triggerHitPause(0.15, 2.0, 0.3);
        this.recover(0.85);
        this.playerStats.takeDamage(damage * 0.75);
        combatFeedback('Guard Broken!', 'guard_break');
    }

    private recover(duration: number): void {
        this.phase = CombatPhase.RECOVERY;
        this.phaseTimer = 0;
        this.phaseDuration = duration;
        this.blocking = false;
        this.footworkRemaining = 0;
        this.collisionSystem.reset();
        this.swordPhysics.reset();
        this.weapon.playRecovery(duration);
    }

    public update(dt: number): void {
        if (!Number.isFinite(dt) || dt <= 0) return;
        if (this.playerStats.currentHp <= 0 || !this.weapon.mesh.visible) {
            if (this.phase !== CombatPhase.IDLE) this.reset();
            return;
        }

        // GLM-style timeScale ramping: chase targetScale at 6/s, recover at 1.6/s
        this.timeScale += (this.targetTimeScale - this.timeScale) * Math.min(1, dt * 6);
        this.targetTimeScale += (1 - this.targetTimeScale) * Math.min(1, dt * 1.6);
        
        if (this.hitPauseTimer > 0) {
            this.hitPauseTimer = Math.max(0, this.hitPauseTimer - dt);
        }

        dt = Math.min(dt * this.timeScale, 0.05);
        this.updateBreathing(dt);
        this.updateStandoff(dt);
        this.updateDistancePhase();
        this.updateWounds(dt);
        this.updateBreathingAudio(dt);
        this.updateGesture();

        let remaining = Math.min(dt, 0.1);
        while (remaining > 0.000001) {
            const step = Math.min(remaining, 1 / 120);
            this.tick(step);
            remaining -= step;
        }
    }

    private updateGesture(): void {
        const delta = this.inputSystem.mouseDelta;
        this.gesture.set(this.gesture.x * 0.72 + delta.x, this.gesture.y * 0.72 + delta.y);
        if (this.gesture.lengthSq() > 40000) this.gesture.setLength(200);
    }

    public triggerHitPause(duration: number, intensity: number = 1.0, timeScaleTarget = 0.06): void {
        this.hitPauseTimer = Math.max(this.hitPauseTimer, duration);
        this.hitPauseIntensity = Math.max(this.hitPauseIntensity, intensity);
        this.targetTimeScale = Math.min(this.targetTimeScale, timeScaleTarget);
        this.cameraEffects?.addCamShake(
            (Math.random() - 0.5) * 0.06 * intensity,
            (Math.random() - 0.5) * 0.05 * intensity,
            (Math.random() - 0.5) * 0.04 * intensity
        );
    }

    private triggerCriticalHit(hitData: any): void {
        this.criticalActive = true;
        this.criticalTrajectory = this.currentTrajectory;
        this.consecutiveHits++;
        this.lastHitTime = 0;
        
        const intensity = hitData.multiplier;
        // Critical hit: deathblow-style timeScale (0.25) for dramatic effect
        this.triggerHitPause(0.15 + intensity * 0.05, 2.0 + intensity, 0.25);
        
        this.weapon.playCriticalHit(this.currentTrajectory, hitData.targetPart, intensity);
        this.swordPhysics.triggerCriticalImpact(hitData.targetPart, intensity);
        
        combatFeedback(`CRITICAL! ${hitData.targetPart.toUpperCase()} · ${hitData.damage} DMG`, 'critical');
        
        window.dispatchEvent(new CustomEvent('critical-hit', {
            detail: { 
                trajectory: this.currentTrajectory, 
                part: hitData.targetPart, 
                damage: hitData.damage, 
                multiplier: hitData.multiplier 
            }
        }));
        
        setTimeout(() => {
            this.criticalActive = false;
            this.criticalTrajectory = null;
        }, 500);
        
        this.recover(0.35);
    }

    public isCriticalActive(): boolean {
        return this.criticalActive;
    }

    public getCriticalTrajectory(): AttackTrajectory | null {
        return this.criticalTrajectory;
    }

    private updateBreathing(dt: number): void {
        const staminaRatio = this.playerStats.currentStamina / Math.max(1, this.playerStats.maxStamina);
        const composureRatio = this.playerStats.currentComposure / Math.max(1, this.playerStats.maxComposure);
        const exertion = 1 - Math.min(staminaRatio, composureRatio);
        const inCombat = this.phase !== CombatPhase.IDLE;
        const targetIntensity = inCombat ? 0.3 + exertion * 0.7 : Math.max(0, 0.15 - composureRatio * 0.1);
        this.breathingIntensity += (targetIntensity - this.breathingIntensity) * dt * 2;
        this.breathCycle += dt * (0.5 + this.breathingIntensity * 2);
    }

    private updateBreathingAudio(dt: number): void {
        if (this.breathingIntensity < 0.15) return;
        this.lastBreathTime -= dt;
        if (this.lastBreathTime <= 0) {
            const rate = 0.8 + this.breathingIntensity * 1.5;
            this.lastBreathTime = 1 / rate;
            window.dispatchEvent(new CustomEvent('breath', { detail: { intensity: this.breathingIntensity, exhale: Math.random() > 0.5 } }));
        }
    }

    private updateStandoff(dt: number): void {
        if (!this.inStandoff) return;
        this.standoffTimer -= dt;
        this.firstStrikeWindow = Math.max(0, this.firstStrikeWindow - dt);
        if (this.standoffTimer <= 0 || this.phase !== CombatPhase.IDLE) {
            this.inStandoff = false;
            this.firstStrikeAdvantage = false;
        }
    }

    private updateDistancePhase(): void {
        if (this.targets.length === 0) {
            this.distancePhase = 'ideal';
            return;
        }

        let minDist = Infinity;
        for (const target of this.targets) {
            if (!this.collisionSystem.isTargetAlive(target)) continue;
            this.camera.getWorldPosition(this.worldPosition);
            target.getWorldPosition(this.targetPosition);
            this.toTarget.subVectors(this.targetPosition, this.worldPosition);
            this.toTarget.y = 0;
            minDist = Math.min(minDist, this.toTarget.length());
        }

        if (minDist > 3.0) this.distancePhase = 'too_far';
        else if (minDist > 1.5) this.distancePhase = 'ideal';
        else if (minDist > 1.0) this.distancePhase = 'danger';
        else this.distancePhase = 'close';
    }

    private updateWounds(dt: number): void {
        for (const key of Object.keys(this.woundState) as Array<keyof typeof this.woundState>) {
            if (this.woundState[key] > 0) {
                this.woundState[key] = Math.max(0, this.woundState[key] - dt * 0.01);
            }
        }
    }

    private tick(dt: number): void {
        this.footworkCooldown = Math.max(0, this.footworkCooldown - dt);
        this.moveFeet(dt);
        const moving = this.inputSystem.isKeyPressed('KeyW') ||
            this.inputSystem.isKeyPressed('KeyA') ||
            this.inputSystem.isKeyPressed('KeyS') ||
            this.inputSystem.isKeyPressed('KeyD');
        this.weapon.update(dt, this.inputSystem.mouseDelta, moving);
        this.swordPhysics.updateTransform(this.camera.position, this.camera.quaternion, dt);

        if (this.phase === CombatPhase.DRAWING || this.phase === CombatPhase.SHEATHING) {
            this.handleDrawSheath(dt);
            return;
        }

        if (this.collisionSystem.update(this.phase === CombatPhase.TRAJECTORY || this.phase === CombatPhase.IMPACT)) {
            const hitData = this.collisionSystem.getLastHitData();
            const wasImpact = this.phase === CombatPhase.IMPACT;
            
            if (hitData?.isCritical) {
                this.triggerCriticalHit(hitData);
            } else {
                this.recover(0.48);
                if (wasImpact) this.triggerHitPause(0.08, 1.5, 0.62);
                else this.triggerHitPause(0.05, 1.0, 0.62);
                this.cameraEffects?.addFovPunch(wasImpact ? 0.8 : 0.5);
                this.cameraEffects?.addCamKick(0, 0, (wasImpact ? 0.05 : 0.03) * (this.committedStrike ? 1.6 : 1));
            }
            return;
        }

        this.phaseTimer += dt;
        this.stateTimer += dt;

        switch (this.phase) {
            case CombatPhase.WINDUP:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.phase = CombatPhase.COMMITMENT;
                    this.phaseTimer = 0;
                    this.phaseDuration = this.getCommitmentDuration(this.currentTrajectory);
                    const arc = this.swordPhysics.getCurrentArc();
                    if (arc) arc.committed = true;
                    this.weapon.playSwing(this.phaseDuration + this.getTrajectoryDuration(this.currentTrajectory) + this.getImpactDuration(this.currentTrajectory));
                    this.cameraEffects?.addCamKick(0, 0.01, 0.02);
                }
                break;

            case CombatPhase.COMMITMENT:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.phase = CombatPhase.TRAJECTORY;
                    this.phaseTimer = 0;
                    this.phaseDuration = this.getTrajectoryDuration(this.currentTrajectory);
                    this.collisionSystem.beginAttack(this.collisionSystem.getBaseDamage() * this.getTechniqueMultiplier(this.attackTechnique, this.committedStrike), this.attackTechnique, this.committedStrike);
                    this.cameraEffects?.addFovPunch(this.committedStrike ? 1.4 : 0.9);
                    this.cameraEffects?.addCamKick(0, 0, 0.03);
                }
                break;

            case CombatPhase.TRAJECTORY:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.phase = CombatPhase.IMPACT;
                    this.phaseTimer = 0;
                    this.phaseDuration = this.getImpactDuration(this.currentTrajectory);
                }
                break;

            case CombatPhase.IMPACT:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.recover(this.getRecoveryDuration(this.currentTrajectory, this.committedStrike));
                }
                break;

            case CombatPhase.PARRYING:
                if (this.blocking) {
                    if (!this.inputSystem.isKeyPressed('KeyF')) this.recover(0.18);
                    else if (!this.playerStats.drainStamina(6 * dt) || this.playerStats.currentStamina <= 0) this.breakGuard(0);
                } else if (this.phaseTimer >= this.phaseDuration) {
                    this.recover(0.22);
                }
                break;

            case CombatPhase.FEINT_RECOVERY:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.phase = CombatPhase.IDLE;
                    this.phaseTimer = 0;
                    this.canFeint = true;
                }
                break;

            case CombatPhase.RECOVERY:
                if (this.phaseTimer >= this.phaseDuration) {
                    this.phase = CombatPhase.IDLE;
                    this.phaseTimer = 0;
                    this.canFeint = true;
                    this.weapon.reset();
                    if (this.attackBuffer) {
                        const buf = this.attackBuffer;
                        this.attackBuffer = null;
                        if (buf.committed && !this.spendComposure(15)) return;
                        const staminaCost = buf.committed ? 35 : this.getStanceStaminaCost();
                        if (!this.spendStamina(staminaCost)) return;
                        this.startAttack(buf.trajectory, buf.committed, buf.technique);
                    }
                } else if (this.attackBuffer) {
                    this.attackBuffer.time -= dt;
                    if (this.attackBuffer.time <= 0) this.attackBuffer = null;
                }
                break;
        }
    }

    private handleDrawSheath(dt: number): void {
        this.phaseTimer += dt;
        if (this.phaseTimer >= this.phaseDuration) {
            if (this.phase === CombatPhase.DRAWING) {
                this.phase = CombatPhase.IDLE;
                this.phaseTimer = 0;
                combatFeedback('Sword drawn', 'draw_complete');
                if (this.attackBuffer) {
                    const buf = this.attackBuffer;
                    this.attackBuffer = null;
                    if (buf.committed && !this.spendComposure(15)) return;
                    const staminaCost = buf.committed ? 35 : this.getStanceStaminaCost();
                    if (!this.spendStamina(staminaCost)) return;
                    this.startAttack(buf.trajectory, buf.committed, buf.technique);
                }
            } else {
                this.phase = CombatPhase.IDLE;
                this.phaseTimer = 0;
                combatFeedback('Sword sheathed', 'sheath_complete');
            }
        }
    }

    private moveFeet(dt: number): void {
        if (this.footworkTotal <= 0 || this.footworkProgress >= 1) return;
        
        this.footworkProgress = Math.min(1, this.footworkProgress + dt / this.footworkDuration);
        
        const easeProgress = this.footworkProgress < 0.5
            ? 2 * this.footworkProgress * this.footworkProgress
            : 1 - Math.pow(-2 * this.footworkProgress + 2, 2) / 2;
        
        const applied = this.footworkTotal * easeProgress;
        const distance = applied - this.footworkApplied;
        this.footworkApplied = applied;
        this.footworkRemaining = this.footworkTotal - this.footworkApplied;
        this.displacement.copy(this.footworkDirection).multiplyScalar(distance);
        
        if (this.cameraEffects?.displace) {
            this.cameraEffects.displace(this.displacement);
        } else if (this.camera.parent) {
            this.camera.parent.getWorldQuaternion(this.parentQuaternion).invert();
            this.displacement.applyQuaternion(this.parentQuaternion);
            this.camera.parent.position.add(this.displacement);
        } else {
            this.camera.position.add(this.displacement);
        }
        
        // Add the step arc on top of the controller's camera bob instead of
        // replacing the camera height (which caused a visible pop).
        const stepHeight = Math.sin(this.footworkProgress * Math.PI) * this.footworkPeakHeight;
        this.camera.position.y += stepHeight - this.footworkStepHeight;
        this.footworkStepHeight = stepHeight;
        
        if (this.footworkProgress >= 1) {
            this.footworkRemaining = 0;
            this.camera.position.y -= this.footworkStepHeight;
            this.footworkStepHeight = 0;
        }
    }
}