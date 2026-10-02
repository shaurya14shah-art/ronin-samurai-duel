import * as THREE from 'three';
import { CombatPhase } from '../combat/CombatSystem';
import { combatFeedback } from '../combat/CollisionSystem';

export enum RivalState {
    IDLE,
    STANDOFF,
    CHASE,
    ATTACK,
    DEAD,
    EVADE,
    STAGGERED
}

export type RivalPhase = 'idle' | 'approach' | 'circle' | 'windup' | 'commitment' | 'impact' | 'recovery' | 'evade' | 'staggered' | 'dead';
export type RivalIntent = 'waiting' | 'standoff' | 'observe' | 'probe' | 'circle' | 'retreat' | 'rest' | 'return' | 'cut' | 'feint' | 'recover' | 'dead';

type Temperament = {
    label: string;
    opening: number;
    reaction: number;
    decision: number;
    spacing: number;
    patience: number;
    pause: number;
    speed: number;
    windup: number;
    recovery: number;
    heavy: number;
    feint: number;
    regen: number;
    fatigue: number;
};

const temperaments: readonly Temperament[] = [
    { label: 'Patient', opening: 3.2, reaction: 0.3, decision: 0.22, spacing: 2.65, patience: 3.8, pause: 1.2, speed: 1.1, windup: 0.7, recovery: 1.05, heavy: 0.3, feint: 0.12, regen: 12, fatigue: 0.1 },
    { label: 'Pressing', opening: 2.2, reaction: 0.27, decision: 0.17, spacing: 2.2, patience: 1.9, pause: 0.65, speed: 1.5, windup: 0.57, recovery: 0.85, heavy: 0.42, feint: 0.08, regen: 8, fatigue: 0.18 },
    { label: 'Countering', opening: 3.5, reaction: 0.22, decision: 0.2, spacing: 2.8, patience: 4.8, pause: 1.05, speed: 1.3, windup: 0.6, recovery: 0.95, heavy: 0.16, feint: 0.25, regen: 11, fatigue: 0.12 }
];

export class AdaptiveRival extends THREE.Group {
    public state = RivalState.IDLE;
    public readonly attackRange = 1.9;
    public readonly maxHealth = 100;
    private currentHealth = 100;
    private meshGroup = new THREE.Group();
    private sword = new THREE.Group();
    private torsoMaterial = new THREE.MeshStandardMaterial({ color: 0x26354b, roughness: 0.8 });
    private pantsMaterial = new THREE.MeshStandardMaterial({ color: 0x101925, roughness: 0.9 });
    private skinMaterial = new THREE.MeshStandardMaterial({ color: 0xc7a88c, roughness: 0.8 });
    private hatMaterial = new THREE.MeshStandardMaterial({ color: 0x77522d, roughness: 0.9 });
    private obiMaterial = new THREE.MeshStandardMaterial({ color: 0x5a1818, roughness: 0.85 });
    private scabbardMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.35, metalness: 0.1 });
    private bladeMaterial = new THREE.MeshStandardMaterial({ color: 0xe3e8ef, metalness: 0.85, roughness: 0.24 });
    private armSegments: THREE.Mesh[] = [];
    private hands: THREE.Mesh[] = [];
    private legs: THREE.Mesh[] = [];
    private phaseValue: RivalPhase = 'idle';
    private phaseTimer = 0;
    private phaseDuration = 1;
    private attackCooldown = 0;
    private profile = temperaments[0];
    private intentValue: RivalIntent = 'waiting';
    private intentTimer = 0;
    private openingRemaining = 0;
    private engaged = false;
    private decisionTimer = 0;
    private pressure = 0;
    private stamina = 100;
    private fatigue = 0;
    private catchingBreath = false;
    private stunGrace = 0;
    private flinchYaw = 0;
    private feintAttack = false;
    private whiffUntil = 0;
    private observedCommit = false;
    private observedWhiff = false;
    private observationReady = false;
    private observations: { time: number; position: THREE.Vector3; state: CombatPhase }[] = [];
    private observedPosition = new THREE.Vector3();
    private observedState = CombatPhase.IDLE;
    private desiredVelocity = new THREE.Vector3();
    private previousPosition = new THREE.Vector3();
    private travelSpeed = 0;
    private stride = 0;
    private heavyAttack = false;
    private impactResolved = false;
    private rewardClaimed = false;
    private time = 0;
    private flashTimer = 0;
    private circleDirection = 1;
    private spawnPosition = new THREE.Vector3();
    private velocity = new THREE.Vector3();
    private attackDirection = new THREE.Vector3(0, 0, 1);
    private readonly leash = 8;
    private toPlayer = new THREE.Vector3();
    private moveDirection = new THREE.Vector3();
    private nextPosition = new THREE.Vector3();
    private handPosition = new THREE.Vector3();
    private elbowPosition = new THREE.Vector3();
    private shoulderPosition = new THREE.Vector3();
    private segmentDirection = new THREE.Vector3();
    private armUp = new THREE.Vector3(0, 1, 0);
    private guardPosition = new THREE.Vector3(0.24, 1.15, 0.35);
    private guardRotation = new THREE.Euler(0.85, 0, -0.3);
    private windupPosition = new THREE.Vector3();
    private windupQuaternion = new THREE.Quaternion();
    private endPosition = new THREE.Vector3();
    private endQuaternion = new THREE.Quaternion();
    private poseStart = new THREE.Vector3();
    private poseQuaternion = new THREE.Quaternion();
    private guardQuaternion = new THREE.Quaternion().setFromEuler(this.guardRotation);
    private bodyBox = new THREE.Box3(new THREE.Vector3(-0.34, 0.05, -0.28), new THREE.Vector3(0.34, 1.82, 0.28));

    constructor(private readonly random: () => number = Math.random) {
        super();
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.3), this.torsoMaterial);
        torso.position.y = 1.2;
        const pants = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.66, 8), this.pantsMaterial);
        pants.position.y = 0.64;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), this.skinMaterial);
        head.position.set(0, 1.65, 0.02);
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.12, 16), this.hatMaterial);
        hat.position.y = 1.77;
        const obi = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.32), this.obiMaterial);
        obi.position.y = 0.92;
        const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.065), this.scabbardMaterial);
        scabbard.position.set(-0.28, 0.92, 0.05);
        scabbard.rotation.set(0.35, 0, 0.25);
        this.meshGroup.add(torso, pants, head, hat, obi, scabbard);
        for (const side of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.18), this.pantsMaterial);
            leg.position.set(side * 0.16, 0.25, side * 0.1);
            this.legs.push(leg);
            this.meshGroup.add(leg);
            for (let i = 0; i < 2; i++) {
                const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1, 8), this.torsoMaterial);
                this.armSegments.push(arm);
                this.meshGroup.add(arm);
            }
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.skinMaterial);
            this.hands.push(hand);
            this.meshGroup.add(hand);
        }
        const bladeGeometry = new THREE.BoxGeometry(0.035, 0.95, 0.065);
        bladeGeometry.translate(0, 0.475, 0);
        const blade = new THREE.Mesh(bladeGeometry, this.bladeMaterial);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.12), this.hatMaterial);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.27, 8), this.pantsMaterial);
        grip.position.y = -0.135;
        this.sword.add(blade, guard, grip);
        this.meshGroup.add(this.sword);
        this.meshGroup.traverse(object => {
            if (object instanceof THREE.Mesh) {
                object.castShadow = true;
                object.receiveShadow = true;
            }
        });
        this.add(this.meshGroup);
        this.reset();
    }

    public get phase(): RivalPhase { return this.phaseValue; }
    public get phaseProgress(): number { return Math.min(1, this.phaseTimer / this.phaseDuration); }
    public get health(): number { return this.currentHealth; }
    public get healthRatio(): number { return this.currentHealth / this.maxHealth; }
    public get isDead(): boolean { return this.currentHealth <= 0; }
    public get isVulnerable(): boolean { return this.phaseValue === 'recovery' || this.phaseValue === 'staggered'; }
    public get isTelegraphing(): boolean { return this.phaseValue === 'windup'; }
    public get staminaRatio(): number { return this.stamina / 100; }
    public get intent(): RivalIntent { return this.intentValue; }
    public get temperament(): string { return this.profile.label; }
    public get status(): string {
        if (this.isDead) return 'Defeated';
        if (this.isVulnerable) return 'Open to counter';
        if (this.phaseValue === 'windup') return 'Gathering a cut';
        if (this.phaseValue === 'commitment' || this.phaseValue === 'impact') return 'Striking';
        const labels: Record<RivalIntent, string> = {
            waiting: 'Waiting', standoff: 'Studying you', observe: 'Watching', probe: 'Testing distance',
            circle: 'Seeking an angle', retreat: 'Resetting distance', rest: 'Catching breath',
            return: 'Disengaging', cut: 'Striking', feint: 'Testing your guard', recover: 'Open to counter', dead: 'Defeated'
        };
        return labels[this.intentValue];
    }

    public configureEncounter(index: number): void {
        const normalized = Number.isFinite(index) ? Math.max(0, Math.floor(index)) % temperaments.length : 0;
        this.profile = temperaments[normalized];
    }

    private roll(): number {
        const value = this.random();
        return Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 0.999999) : 0.5;
    }

    public getHealth(): number { return this.currentHealth; }

    public getHitBox(box: THREE.Box3): THREE.Box3 {
        this.updateWorldMatrix(true, false);
        return box.copy(this.bodyBox).applyMatrix4(this.matrixWorld);
    }

    public setPosition(x: number, y: number, z: number): void {
        this.position.set(x, y, z);
        this.spawnPosition.copy(this.position);
    }

    public reset(position?: THREE.Vector3): void {
        if (position) this.spawnPosition.copy(position);
        this.position.copy(this.spawnPosition);
        this.rotation.set(0, 0, 0);
        this.meshGroup.position.set(0, 0, 0);
        this.meshGroup.rotation.set(0, 0, 0);
        this.visible = true;
        this.currentHealth = this.maxHealth;
        this.rewardClaimed = false;
        this.velocity.set(0, 0, 0);
        this.attackCooldown = 0;
        this.intentValue = 'waiting';
        this.intentTimer = 0;
        this.openingRemaining = 0;
        this.engaged = false;
        this.decisionTimer = 0;
        this.pressure = 0;
        this.stamina = 100;
        this.fatigue = 0;
        this.catchingBreath = false;
        this.stunGrace = 0;
        this.feintAttack = false;
        this.whiffUntil = 0;
        this.observedCommit = false;
        this.observedWhiff = false;
        this.observationReady = false;
        this.observations = [];
        this.observedPosition.copy(this.position);
        this.observedState = CombatPhase.IDLE;
        this.desiredVelocity.set(0, 0, 0);
        this.attackDirection.set(0, 0, 1);
        this.travelSpeed = 0;
        this.stride = 0;
        this.heavyAttack = false;
        this.impactResolved = false;
        this.time = 0;
        this.flashTimer = 0;
        this.circleDirection = 1;
        this.previousPosition.copy(this.position);
        this.sword.position.copy(this.guardPosition);
        this.sword.quaternion.copy(this.guardQuaternion);
        this.setPhase('idle', 1);
        this.animate(0, false);
    }

    public claimDefeatReward(): number {
        if (!this.isDead || this.rewardClaimed) return 0;
        this.rewardClaimed = true;
        return 150;
    }

    private setPhase(phase: RivalPhase, duration: number): void {
        this.phaseValue = phase;
        this.phaseTimer = 0;
        this.phaseDuration = duration;
        this.poseStart.copy(this.sword.position);
        this.poseQuaternion.copy(this.sword.quaternion);
        const states: Record<RivalPhase, RivalState> = {
            idle: RivalState.IDLE, approach: RivalState.CHASE, circle: RivalState.STANDOFF,
            windup: RivalState.ATTACK, commitment: RivalState.ATTACK, impact: RivalState.ATTACK,
            recovery: RivalState.ATTACK, evade: RivalState.EVADE, staggered: RivalState.STAGGERED, dead: RivalState.DEAD
        };
        this.state = states[phase];
    }

    public takeDamage(amount: number, hitDirection?: THREE.Vector3, knockbackForce = 1.8): void {
        if (this.isDead || !Number.isFinite(amount) || amount < 0) return;
        this.currentHealth = Math.max(0, this.currentHealth - amount);
        this.flashTimer = 0.26;
        if (hitDirection) {
            this.flinchYaw = hitDirection.x !== 0 ? (hitDirection.x > 0 ? 0.35 : -0.35) : (this.roll() < 0.5 ? -0.3 : 0.3);
            this.velocity.set(hitDirection.x, 0, hitDirection.z);
            if (this.velocity.lengthSq() > 0) this.velocity.normalize().multiplyScalar(THREE.MathUtils.clamp(knockbackForce, 0, 3.5));
        }
        if (this.isDead) {
            this.velocity.set(0, 0, 0);
            this.setPhase('dead', 0.65);
            return;
        }
        this.impactResolved = true;
        this.attackCooldown = Math.max(this.attackCooldown, 0.6);
        this.observedWhiff = false;
        this.whiffUntil = 0;
        this.pressure = 0;
        if (this.phaseValue !== 'staggered' && this.stunGrace <= 0) {
            this.intentValue = 'recover';
            this.setPhase('staggered', amount === 0 ? 0.8 : knockbackForce >= 2.5 ? 0.68 : 0.40);
        } else if (this.phaseValue !== 'staggered') {
            this.chooseIntent('retreat', 0.8);
        }
    }

    public onParried(): void {
        if (this.isDead) return;
        this.velocity.set(0, 0, 0);
        this.impactResolved = true;
        this.attackCooldown = 0.65;
        this.stamina = Math.max(0, this.stamina - 18);
        this.pressure = 0;
        this.intentValue = 'recover';
        if (this.phaseValue !== 'staggered') this.setPhase('staggered', 0.95);
    }

    public tryDeflect(source: THREE.Vector3, heavy: boolean): boolean {
        if (this.phaseValue !== 'commitment' || heavy) return false;
        this.toPlayer.subVectors(source, this.position);
        this.toPlayer.y = 0;
        if (this.toPlayer.length() > this.attackRange || this.toPlayer.normalize().dot(this.attackDirection) < 0.65) return false;
        this.impactResolved = true;
        this.attackCooldown = 0.6;
        this.setPhase('staggered', 0.45);
        return true;
    }

    private beginAttack(): void {
        this.heavyAttack = this.stamina >= 42 && this.roll() < this.profile.heavy * this.healthRatio;
        this.feintAttack = this.roll() < this.profile.feint && this.whiffUntil < this.time;
        this.stamina = Math.max(0, this.stamina - (this.feintAttack ? 10 : this.heavyAttack ? 34 : 24));
        this.fatigue = Math.min(1, this.fatigue + this.profile.fatigue * (this.feintAttack ? 0.4 : 1));
        this.intentValue = this.feintAttack ? 'feint' : 'cut';
        this.pressure = 0;
        this.impactResolved = false;
        if (this.heavyAttack) {
            this.windupPosition.set(0.12, 1.75, 0.12);
            this.windupQuaternion.setFromEuler(new THREE.Euler(-0.45, 0, 0));
            this.endPosition.set(-0.08, 0.95, 0.6);
            this.endQuaternion.setFromEuler(new THREE.Euler(2.05, 0, 0.1));
        } else {
            const side = this.roll() < 0.5 ? -1 : 1;
            this.windupPosition.set(side * 0.52, 1.35, 0.12);
            this.windupQuaternion.setFromEuler(new THREE.Euler(0.3, 0, -side * 1.2));
            this.endPosition.set(-side * 0.25, 1.05, 0.55);
            this.endQuaternion.setFromEuler(new THREE.Euler(1.8, 0, side * 0.55));
        }
        this.setPhase('windup', this.profile.windup + (this.heavyAttack ? 0.23 : 0) + this.fatigue * 0.15);
    }

    private facePlayer(dt: number, speed: number): void {
        const desired = Math.atan2(this.toPlayer.x, this.toPlayer.z);
        const difference = Math.atan2(Math.sin(desired - this.rotation.y), Math.cos(desired - this.rotation.y));
        this.rotation.y += THREE.MathUtils.clamp(difference, -speed * dt, speed * dt);
    }

    private move(direction: THREE.Vector3, distance: number, playerPosition: THREE.Vector3): void {
        this.nextPosition.copy(this.position).addScaledVector(direction, distance);
        if (Math.hypot(this.nextPosition.x, this.nextPosition.z) < 12.2) return;
        if (Math.hypot(this.nextPosition.x - this.spawnPosition.x, this.nextPosition.z - this.spawnPosition.z) > this.leash) return;
        if (Math.hypot(this.nextPosition.x - playerPosition.x, this.nextPosition.z - playerPosition.z) < 0.8) return;
        this.position.x = this.nextPosition.x;
        this.position.z = this.nextPosition.z;
    }

    public update(dt: number, playerPosition: THREE.Vector3, onAttackPlayer: (damage: number) => void, playerCombatPhase: CombatPhase): void {
        if (!Number.isFinite(dt) || dt <= 0) return;
        if (typeof document !== 'undefined' && !document.pointerLockElement) return;
        let remaining = Math.min(dt, 0.1);
        while (remaining > 0.000001) {
            const step = Math.min(remaining, 1 / 120);
            this.tick(step, playerPosition, onAttackPlayer, playerCombatPhase);
            remaining -= step;
        }
    }

    private chooseIntent(intent: RivalIntent, duration: number): void {
        this.intentValue = intent;
        this.intentTimer = duration;
        this.desiredVelocity.set(0, 0, 0);
        this.setPhase(intent === 'probe' || intent === 'return' ? 'approach' : intent === 'retreat' ? 'evade' : 'circle', duration);
    }

    private observe(playerPosition: THREE.Vector3, state: CombatPhase): void {
        this.observations.push({ time: this.time, position: playerPosition.clone(), state });
        while (this.observations.length && this.observations[0].time <= this.time - this.profile.reaction) {
            const sample = this.observations.shift()!;
            this.observationReady = true;
            this.observedPosition.copy(sample.position);
            const distance = Math.hypot(sample.position.x - this.position.x, sample.position.z - this.position.z);
            if (sample.state === CombatPhase.COMMITMENT && this.observedState !== sample.state) {
                this.observedCommit = true;
                this.observedWhiff = false;
            }
            if (sample.state === CombatPhase.IMPACT && this.observedCommit && distance > 2.3) this.observedWhiff = true;
            if (sample.state === CombatPhase.RECOVERY && this.observedState !== sample.state) {
                if (this.observedCommit && this.observedWhiff) this.whiffUntil = this.time + 0.65;
                this.observedCommit = false;
                this.observedWhiff = false;
            }
            if (sample.state === CombatPhase.IDLE || sample.state === CombatPhase.WINDUP) {
                this.observedCommit = false;
                this.observedWhiff = false;
            }
            this.observedState = sample.state;
        }
    }

    private decide(distance: number): void {
        const injury = 1 - this.healthRatio;
        const spacing = this.profile.spacing + injury * 0.65 + this.fatigue * 0.35;
        if (this.stamina < 30 || this.fatigue > 0.72) this.catchingBreath = true;
        if (this.stamina > 72 && this.fatigue < 0.3) this.catchingBreath = false;
        if (this.catchingBreath) {
            this.chooseIntent(distance < spacing + 0.4 ? 'retreat' : 'rest', 0.6);
            return;
        }
        if (this.intentValue === 'retreat' && this.intentTimer > 0) return;
        const threatening = this.observedState === CombatPhase.WINDUP || this.observedState === CombatPhase.COMMITMENT || this.observedState === CombatPhase.IMPACT;
        if (distance < 1.2 || (threatening && distance < spacing)) {
            this.chooseIntent('retreat', 0.6 + injury * 0.4);
            return;
        }
        const opportunity = this.whiffUntil > this.time;
        const patient = this.pressure >= this.profile.patience * (1 + injury * 0.8);
        const facing = distance > 0.001 && (Math.sin(this.rotation.y) * this.toPlayer.x + Math.cos(this.rotation.y) * this.toPlayer.z) / distance > 0.93;
        if (this.attackCooldown <= 0 && !threatening && this.stamina >= 30 && facing && distance <= this.attackRange + 0.08 &&
            (opportunity || (patient && this.observedState !== CombatPhase.PARRYING))) {
            this.beginAttack();
            return;
        }
        if (opportunity && distance > 1.7 && !threatening && this.attackCooldown <= 0) {
            this.chooseIntent('probe', 0.65);
            return;
        }
        if (this.intentTimer > 0) return;
        if (patient && distance > 1.7 && !threatening) {
            this.chooseIntent('probe', 0.65 + this.roll() * 0.35);
        } else if (distance < spacing - 0.15) {
            this.chooseIntent('retreat', 0.6 + this.roll() * 0.4);
        } else if (this.intentValue !== 'observe' && this.intentValue !== 'rest') {
            this.chooseIntent('observe', this.profile.pause + this.roll() * 0.6);
        } else {
            this.circleDirection = this.roll() < 0.5 ? -1 : 1;
            this.chooseIntent(distance > spacing + 0.7 ? 'probe' : 'circle', 0.65 + this.roll() * 0.65);
        }
    }

    private steer(distance: number): void {
        const spacing = this.profile.spacing + (1 - this.healthRatio) * 0.65 + this.fatigue * 0.35;
        const speed = this.profile.speed * (1 - this.fatigue * 0.3);
        this.moveDirection.copy(this.toPlayer).normalize();
        if (this.intentValue === 'probe') {
            const pressing = this.pressure >= this.profile.patience * (1 + (1 - this.healthRatio) * 0.8) || this.whiffUntil > this.time;
            this.desiredVelocity.copy(this.moveDirection).multiplyScalar(Math.min(speed, Math.max(0, distance - (pressing ? 1.72 : spacing)) * 2.5));
        } else if (this.intentValue === 'retreat') {
            this.desiredVelocity.copy(this.moveDirection).multiplyScalar(-Math.min(speed * 1.15, Math.max(0, spacing + 0.35 - distance) * 3));
        } else if (this.intentValue === 'circle') {
            this.desiredVelocity.set(this.moveDirection.z, 0, -this.moveDirection.x).multiplyScalar(this.circleDirection * speed * 0.45);
            this.desiredVelocity.addScaledVector(this.moveDirection, THREE.MathUtils.clamp(distance - spacing, -0.5, 0.5));
        }
    }

    private integrate(dt: number, playerPosition: THREE.Vector3): void {
        this.velocity.lerp(this.desiredVelocity, 1 - Math.exp(-12 * dt));
        if (this.velocity.lengthSq() < 0.0001) this.velocity.set(0, 0, 0);
        this.move(this.velocity, dt, playerPosition);
        const travel = this.position.distanceTo(this.previousPosition);
        this.travelSpeed = travel / dt;
        this.stride += travel * 8;
        this.animate(dt, this.travelSpeed > 0.02);
    }

    private tick(dt: number, playerPosition: THREE.Vector3, onAttackPlayer: (damage: number) => void, playerCombatPhase: CombatPhase): void {
        this.time += dt;
        this.phaseTimer += dt;
        this.flashTimer = Math.max(0, this.flashTimer - dt);
        this.previousPosition.copy(this.position);
        this.desiredVelocity.set(0, 0, 0);
        if (this.isDead) {
            this.intentValue = 'dead';
            this.animate(dt, false);
            return;
        }
        this.attackCooldown = Math.max(0, this.attackCooldown - dt);
        this.stunGrace = Math.max(0, this.stunGrace - dt);
        this.intentTimer = Math.max(0, this.intentTimer - dt);
        this.decisionTimer -= dt;
        const exerting = this.phaseValue === 'windup' || this.phaseValue === 'commitment' || this.phaseValue === 'impact';
        if (!exerting) {
            const resting = this.intentValue === 'rest' || this.intentValue === 'waiting' || this.intentValue === 'observe' || this.intentValue === 'return';
            this.fatigue = Math.max(0, this.fatigue - dt * (resting ? 0.09 : 0.015));
            this.stamina = Math.min(100, this.stamina + dt * this.profile.regen * (1 - this.fatigue * 0.5) * (resting ? 1.3 : 0.45));
        }
        if (this.travelSpeed > 0.05) this.stamina = Math.max(0, this.stamina - this.travelSpeed * dt * 1.5);
        const safe = Math.hypot(playerPosition.x, playerPosition.z) < 12;
        const outside = Math.hypot(playerPosition.x - this.spawnPosition.x, playerPosition.z - this.spawnPosition.z) > this.leash + 2;
        if (safe || outside) {
            if (this.engaged || this.intentValue !== 'return' && this.intentValue !== 'waiting') {
                this.engaged = false;
                this.impactResolved = true;
                this.pressure = 0;
                this.whiffUntil = 0;
                this.observations = [];
                this.observationReady = false;
                this.observedState = CombatPhase.IDLE;
                this.observedCommit = false;
                this.observedWhiff = false;
                this.chooseIntent('return', 1);
            }
            this.toPlayer.subVectors(this.spawnPosition, this.position);
            this.toPlayer.y = 0;
            const homeDistance = this.toPlayer.length();
            if (homeDistance > 0.08) {
                this.intentValue = 'return';
                this.facePlayer(dt, 1.5);
                this.desiredVelocity.copy(this.toPlayer).normalize().multiplyScalar(Math.min(this.profile.speed, homeDistance * 2));
            } else {
                this.intentValue = 'waiting';
                if (this.phaseValue !== 'idle') this.setPhase('idle', 1);
            }
            this.integrate(dt, playerPosition);
            return;
        }
        this.observe(playerPosition, playerCombatPhase);
        if (!this.engaged) {
            this.engaged = true;
            this.openingRemaining = this.profile.opening + this.roll() * 0.3;
            this.chooseIntent('standoff', this.openingRemaining);
        }
        this.toPlayer.subVectors(this.observedPosition, this.position);
        this.toPlayer.y = 0;
        const distance = this.toPlayer.length();
        this.openingRemaining = Math.max(0, this.openingRemaining - dt);
        if (this.openingRemaining > 0 && !this.isVulnerable) {
            if (this.observationReady) this.facePlayer(dt, 1.2);
            this.integrate(dt, playerPosition);
            return;
        }
        switch (this.phaseValue) {
            case 'windup':
                if (this.phaseProgress < 0.55) this.facePlayer(dt, 0.9);
                if (this.feintAttack && this.phaseProgress >= 0.35) {
                    this.impactResolved = true;
                    this.intentValue = 'recover';
                    this.setPhase('recovery', 0.55);
                } else if (this.phaseTimer >= this.phaseDuration) {
                    this.attackDirection.set(Math.sin(this.rotation.y), 0, Math.cos(this.rotation.y));
                    this.intentValue = 'cut';
                    this.setPhase('commitment', 0.16);
                }
                break;
            case 'commitment':
                this.desiredVelocity.copy(this.attackDirection).multiplyScalar(0.85);
                if (this.phaseTimer >= this.phaseDuration) this.setPhase('impact', 0.16);
                break;
            case 'impact':
                if (!this.impactResolved && this.phaseTimer >= 0.055) {
                    this.impactResolved = true;
                    this.moveDirection.subVectors(playerPosition, this.position);
                    this.moveDirection.y = 0;
                    const actualDistance = this.moveDirection.length();
                    const inArc = actualDistance < 0.001 || this.moveDirection.normalize().dot(this.attackDirection) >= 0.72;
                    const height = playerPosition.y - this.position.y;
                    if (actualDistance <= this.attackRange && inArc && height > 0.3 && height < 2.6) onAttackPlayer(this.heavyAttack ? 24 : 14);
                    else combatFeedback('Rival missed · counter', 'miss');
                }
                if (this.phaseValue === 'impact' && this.phaseTimer >= this.phaseDuration) {
                    this.intentValue = 'recover';
                    this.setPhase('recovery', this.profile.recovery + (this.heavyAttack ? 0.25 : 0) + this.fatigue * 0.3);
                }
                break;
            case 'recovery':
            case 'staggered':
                if (this.phaseTimer >= this.phaseDuration) {
                    if (this.phaseValue === 'staggered') this.stunGrace = 0.3;
                    this.attackCooldown = this.profile.pause;
                    this.chooseIntent('retreat', this.profile.pause + 0.5);
                }
                break;
            default:
                if (!this.observationReady) break;
                this.facePlayer(dt, 1.7 * (1 - this.fatigue * 0.25));
                this.pressure += dt;
                if (this.decisionTimer <= 0) {
                    this.decisionTimer = this.profile.decision + this.roll() * 0.025;
                    this.decide(distance);
                }
                if (!this.isTelegraphing) this.steer(distance);
                break;
        }
        this.integrate(dt, playerPosition);
    }

    private pose(position: THREE.Vector3, quaternion: THREE.Quaternion, progress: number): void {
        const t = THREE.MathUtils.smoothstep(progress, 0, 1);
        this.sword.position.lerpVectors(this.poseStart, position, t);
        this.sword.quaternion.slerpQuaternions(this.poseQuaternion, quaternion, t);
    }

    private animate(dt: number, moving: boolean): void {
        const progress = this.phaseProgress;
        if (this.isDead) {
            this.meshGroup.rotation.x = -THREE.MathUtils.smoothstep(progress, 0, 1) * Math.PI * 0.47;
            this.meshGroup.position.y = -Math.sin(progress * Math.PI / 2) * 0.15;
        } else {
            const strideWeight = Math.min(1, this.travelSpeed / this.profile.speed);
            this.meshGroup.position.y = moving ? Math.sin(this.stride * 2) * 0.018 * strideWeight : Math.sin(this.time * 2.5) * 0.003;
            const gathering = this.phaseValue === 'windup' ? Math.sin(Math.min(1, progress / 0.7) * Math.PI / 2) : 0;
            const isStaggered = this.phaseValue === 'staggered';
            this.meshGroup.rotation.x = isStaggered ? -Math.sin(progress * Math.PI) * 0.38 : -gathering * (this.heavyAttack ? 0.12 : 0.06);
            this.meshGroup.rotation.y = isStaggered ? Math.sin(progress * Math.PI) * this.flinchYaw : gathering * (this.windupPosition.x < 0 ? -0.16 : 0.16);
            this.meshGroup.rotation.z = isStaggered ? Math.sin(progress * Math.PI) * 0.18 : gathering * 0.035;
            if (this.phaseValue === 'windup') this.pose(this.windupPosition, this.windupQuaternion, Math.min(1, progress / 0.75));
            else if (this.phaseValue === 'commitment') this.pose(this.endPosition, this.endQuaternion, progress * 0.25);
            else if (this.phaseValue === 'impact') this.pose(this.endPosition, this.endQuaternion, progress);
            else if (this.phaseValue === 'recovery' || this.phaseValue === 'staggered') this.pose(this.guardPosition, this.guardQuaternion, progress);
            else {
                this.sword.position.lerp(this.guardPosition, 1 - Math.exp(-8 * dt));
                this.sword.quaternion.slerp(this.guardQuaternion, 1 - Math.exp(-8 * dt));
            }
        }
        if (this.flashTimer > 0) {
            const flashColor = this.flashTimer > 0.14 ? 0xffffff : 0xb82222;
            this.torsoMaterial.emissive.setHex(flashColor);
            this.skinMaterial.emissive.setHex(flashColor);
        } else {
            this.torsoMaterial.emissive.setHex(0x000000);
            this.skinMaterial.emissive.setHex(0x000000);
        }
        this.bladeMaterial.emissive.setHex(0x000000);
        for (let i = 0; i < 2; i++) {
            this.legs[i].rotation.x = moving ? Math.sin(this.stride + i * Math.PI) * 0.3 * Math.min(1, this.travelSpeed / this.profile.speed) : 0;
            const side = i === 0 ? -1 : 1;
            this.shoulderPosition.set(side * 0.26, 1.43, 0);
            this.handPosition.set(0, i === 0 ? -0.2 : -0.055, 0).applyQuaternion(this.sword.quaternion).add(this.sword.position);
            this.hands[i].position.copy(this.handPosition);
            this.elbowPosition.lerpVectors(this.shoulderPosition, this.handPosition, 0.5);
            this.elbowPosition.x += side * 0.12;
            this.elbowPosition.y -= 0.16;
            this.connectArm(this.armSegments[i * 2], this.shoulderPosition, this.elbowPosition);
            this.connectArm(this.armSegments[i * 2 + 1], this.elbowPosition, this.handPosition);
        }
    }

    private connectArm(mesh: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3): void {
        this.segmentDirection.subVectors(end, start);
        mesh.position.lerpVectors(start, end, 0.5);
        mesh.scale.y = this.segmentDirection.length();
        mesh.quaternion.setFromUnitVectors(this.armUp, this.segmentDirection.normalize());
    }
}
