import * as THREE from 'three';

export enum BladeSegment {
    BASE = 0,
    EDGE = 1,
    TIP = 2,
}

export enum AttackTrajectory {
    OVERHEAD = 0,
    LEFT_DIAGONAL = 1,
    RIGHT_DIAGONAL = 2,
    HORIZONTAL_LEFT = 3,
    HORIZONTAL_RIGHT = 4,
    THRUST = 5,
    LOW_STRIKE = 6,
}

export interface BladeSegmentData {
    start: THREE.Vector3;
    end: THREE.Vector3;
    segment: BladeSegment;
    length: number;
    center: THREE.Vector3;
    velocity: THREE.Vector3;
    angularVelocity: THREE.Vector3;
    damageMultiplier: number;
    stability: number;
    clashBehavior: 'deflect' | 'bind' | 'redirect' | 'overpower';
}

export interface SwordState {
    segments: BladeSegmentData[];
    totalLength: number;
    basePosition: THREE.Vector3;
    tipPosition: THREE.Vector3;
    bladeDirection: THREE.Vector3;
    bladeVelocity: THREE.Vector3;
    angularVelocity: THREE.Vector3;
    mass: number;
    balancePoint: number;
}

export interface AttackArc {
    trajectory: AttackTrajectory;
    startPosition: THREE.Vector3;
    startRotation: THREE.Quaternion;
    endPosition: THREE.Vector3;
    endRotation: THREE.Quaternion;
    controlPoints: THREE.Vector3[];
    duration: number;
    windupDuration: number;
    commitmentDuration: number;
    trajectoryDuration: number;
    impactDuration: number;
    recoveryDuration: number;
    committed: boolean;
    feinted: boolean;
    feintWindow: number;
}

export const SEGMENT_CONFIG = {
    [BladeSegment.BASE]: {
        range: [0.0, 0.3],
        damageMultiplier: 0.6,
        stability: 1.5,
        clashBehavior: 'bind' as const,
    },
    [BladeSegment.EDGE]: {
        range: [0.3, 0.7],
        damageMultiplier: 1.25,
        stability: 1.0,
        clashBehavior: 'deflect' as const,
    },
    [BladeSegment.TIP]: {
        range: [0.7, 1.0],
        damageMultiplier: 0.8,
        stability: 0.5,
        clashBehavior: 'redirect' as const,
    },
};

export const TRAJECTORY_CONFIG = {
    [AttackTrajectory.OVERHEAD]: {
        name: 'Overhead',
        trajectoryType: AttackTrajectory.OVERHEAD,
        arcHeight: 1.2,
        lateralShift: 0,
        reach: 1.0,
        speed: 1.0,
        postureDamage: 1.5,
        windup: 0.40,
        commitment: 0.10,
        trajectoryDuration: 0.35,
        impact: 0.10,
        recovery: 0.58,
        stanceAffinity: 'HIGH',
    },
    [AttackTrajectory.LEFT_DIAGONAL]: {
        name: 'Left Diagonal',
        trajectoryType: AttackTrajectory.LEFT_DIAGONAL,
        arcHeight: 0.6,
        lateralShift: -0.5,
        reach: 1.1,
        speed: 1.1,
        postureDamage: 1.1,
        windup: 0.34,
        commitment: 0.08,
        trajectoryDuration: 0.30,
        impact: 0.09,
        recovery: 0.48,
        stanceAffinity: 'MIDDLE',
    },
    [AttackTrajectory.RIGHT_DIAGONAL]: {
        name: 'Right Diagonal',
        trajectoryType: AttackTrajectory.RIGHT_DIAGONAL,
        arcHeight: 0.6,
        lateralShift: 0.5,
        reach: 1.1,
        speed: 1.1,
        postureDamage: 1.1,
        windup: 0.34,
        commitment: 0.08,
        trajectoryDuration: 0.30,
        impact: 0.09,
        recovery: 0.48,
        stanceAffinity: 'MIDDLE',
    },
    [AttackTrajectory.HORIZONTAL_LEFT]: {
        name: 'Horizontal Left',
        trajectoryType: AttackTrajectory.HORIZONTAL_LEFT,
        arcHeight: 0.2,
        lateralShift: -0.8,
        reach: 1.2,
        speed: 1.15,
        postureDamage: 1.0,
        windup: 0.32,
        commitment: 0.08,
        trajectoryDuration: 0.28,
        impact: 0.08,
        recovery: 0.46,
        stanceAffinity: 'FLUID',
    },
    [AttackTrajectory.HORIZONTAL_RIGHT]: {
        name: 'Horizontal Right',
        trajectoryType: AttackTrajectory.HORIZONTAL_RIGHT,
        arcHeight: 0.2,
        lateralShift: 0.8,
        reach: 1.2,
        speed: 1.15,
        postureDamage: 1.0,
        windup: 0.32,
        commitment: 0.08,
        trajectoryDuration: 0.28,
        impact: 0.08,
        recovery: 0.46,
        stanceAffinity: 'FLUID',
    },
    [AttackTrajectory.THRUST]: {
        name: 'Thrust',
        trajectoryType: AttackTrajectory.THRUST,
        arcHeight: 0,
        lateralShift: 0,
        reach: 1.4,
        speed: 1.3,
        postureDamage: 1.3,
        windup: 0.30,
        commitment: 0.07,
        trajectoryDuration: 0.24,
        impact: 0.08,
        recovery: 0.40,
        stanceAffinity: 'LOW',
    },
    [AttackTrajectory.LOW_STRIKE]: {
        name: 'Low Strike',
        trajectoryType: AttackTrajectory.LOW_STRIKE,
        arcHeight: -0.4,
        lateralShift: 0,
        reach: 0.9,
        speed: 1.05,
        postureDamage: 0.8,
        windup: 0.36,
        commitment: 0.09,
        trajectoryDuration: 0.32,
        impact: 0.09,
        recovery: 0.52,
        stanceAffinity: 'LOW',
    },
};

export class SwordPhysics {
    private swordState: SwordState;
    private currentArc: AttackArc | null = null;
    private arcProgress = 0;
    private isCommitted = false;
    private isFeinting = false;
    private previousSegments: BladeSegmentData[] = [];
    private criticalImpactActive = false;
    private criticalImpactIntensity = 0;
    private criticalImpactPart = 'torso';

    /** Forge-supplied deflection resistance (defaults to no-op). Higher = harder to overpower. */
    public clashStabilityMod = 1;

    constructor(
        bladeLength: number = 0.95,
        mass: number = 1.2,
        balancePoint: number = 0.4
    ) {
        this.swordState = this.initializeSword(bladeLength, mass, balancePoint);
    }

    private initializeSword(bladeLength: number, mass: number, balancePoint: number): SwordState {
        const segments: BladeSegmentData[] = [];
        const segmentCount = 12;

        for (let i = 0; i < segmentCount; i++) {
            const t0 = i / segmentCount;
            const t1 = (i + 1) / segmentCount;
            const segmentRatio = (t0 + t1) / 2;

            let segment: BladeSegment;
            let config;
            if (segmentRatio < 0.3) {
                segment = BladeSegment.BASE;
                config = SEGMENT_CONFIG[BladeSegment.BASE];
            } else if (segmentRatio < 0.7) {
                segment = BladeSegment.EDGE;
                config = SEGMENT_CONFIG[BladeSegment.EDGE];
            } else {
                segment = BladeSegment.TIP;
                config = SEGMENT_CONFIG[BladeSegment.TIP];
            }

            segments.push({
                start: new THREE.Vector3(),
                end: new THREE.Vector3(),
                segment,
                length: bladeLength / segmentCount,
                center: new THREE.Vector3(),
                velocity: new THREE.Vector3(),
                angularVelocity: new THREE.Vector3(),
                damageMultiplier: config.damageMultiplier,
                stability: config.stability,
                clashBehavior: config.clashBehavior,
            });
        }

        return {
            segments,
            totalLength: bladeLength,
            basePosition: new THREE.Vector3(),
            tipPosition: new THREE.Vector3(),
            bladeDirection: new THREE.Vector3(0, 1, 0),
            bladeVelocity: new THREE.Vector3(),
            angularVelocity: new THREE.Vector3(),
            mass,
            balancePoint,
        };
    }

    updateTransform(basePosition: THREE.Vector3, baseRotation: THREE.Quaternion, dt: number): void {
        this.swordState.basePosition.copy(basePosition);
        this.swordState.bladeDirection.set(0, 1, 0).applyQuaternion(baseRotation);

        const segmentLength = this.swordState.totalLength / this.swordState.segments.length;
        for (let i = 0; i < this.swordState.segments.length; i++) {
            const seg = this.swordState.segments[i];
            const t0 = i * segmentLength;
            const t1 = (i + 1) * segmentLength;

            seg.start.set(0, t0, 0).applyQuaternion(baseRotation).add(basePosition);
            seg.end.set(0, t1, 0).applyQuaternion(baseRotation).add(basePosition);
            seg.center.lerpVectors(seg.start, seg.end, 0.5);
            seg.length = segmentLength;
        }

        this.swordState.tipPosition.copy(this.swordState.segments[this.swordState.segments.length - 1].end);

        if (this.currentArc) {
            this.updateArc(dt);
        }

        this.updateSegmentVelocities(dt);
    }

    private updateSegmentVelocities(dt: number): void {
        for (let i = 0; i < this.swordState.segments.length; i++) {
            const seg = this.swordState.segments[i];
            const prevCenter = this.previousSegments[i]?.center || seg.center.clone();
            seg.velocity.subVectors(seg.center, prevCenter).multiplyScalar(1 / dt);
        }
        this.previousSegments = this.swordState.segments.map(s => ({ ...s, center: s.center.clone() }));
    }

    private updateArc(dt: number): void {
        if (!this.currentArc) return;

        this.arcProgress += dt / this.currentArc.duration;

        if (this.arcProgress >= 1) {
            this.currentArc = null;
            this.isCommitted = false;
            this.isFeinting = false;
            return;
        }

        const progress = this.arcProgress;
        const arc = this.currentArc;

        if (progress < arc.windupDuration / arc.duration) {
            this.isCommitted = false;
            this.isFeinting = arc.feinted;
        } else if (progress < (arc.windupDuration + arc.commitmentDuration) / arc.duration) {
            this.isCommitted = true;
            this.isFeinting = false;
        } else if (progress < (arc.windupDuration + arc.commitmentDuration + arc.trajectoryDuration) / arc.duration) {
            this.isCommitted = true;
        } else if (progress < (arc.windupDuration + arc.commitmentDuration + arc.trajectoryDuration + arc.impactDuration) / arc.duration) {
            this.isCommitted = true;
        } else {
            this.isCommitted = false;
        }
    }

    startAttack(
        trajectory: AttackTrajectory,
        basePosition: THREE.Vector3,
        baseRotation: THREE.Quaternion,
        isCommittedStrike: boolean = false,
        isFeint: boolean = false
    ): AttackArc {
        const config = TRAJECTORY_CONFIG[trajectory];
        const windupMult = isCommittedStrike ? 2.0 : 1.0;
        const recoveryMult = isCommittedStrike ? 2.5 : 1.0;

        const arc: AttackArc = {
            trajectory,
            startPosition: basePosition.clone(),
            startRotation: baseRotation.clone(),
            endPosition: new THREE.Vector3(),
            endRotation: new THREE.Quaternion(),
            controlPoints: this.generateControlPoints(trajectory, basePosition, baseRotation),
            duration: (config.windup + config.commitment + config.trajectoryDuration + config.impact + config.recovery) * (isCommittedStrike ? 1.8 : 1.0),
            windupDuration: config.windup * windupMult,
            commitmentDuration: config.commitment,
            trajectoryDuration: config.trajectoryDuration,
            impactDuration: config.impact,
            recoveryDuration: config.recovery * recoveryMult,
            committed: false,
            feinted: isFeint,
            feintWindow: config.windup * 0.6,
        };

        this.calculateEndTransform(arc, basePosition, baseRotation);
        this.currentArc = arc;
        this.arcProgress = 0;
        this.isFeinting = isFeint;

        return arc;
    }

    private generateControlPoints(trajectory: AttackTrajectory, basePos: THREE.Vector3, baseRot: THREE.Quaternion): THREE.Vector3[] {
        const config = TRAJECTORY_CONFIG[trajectory];
        const points: THREE.Vector3[] = [];
        const segments = 8;

        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const point = this.evaluateArc(t, config);
            point.applyQuaternion(baseRot).add(basePos);
            points.push(point);
        }
        return points;
    }

    private evaluateArc(t: number, config: typeof TRAJECTORY_CONFIG[AttackTrajectory]): THREE.Vector3 {
        const point = new THREE.Vector3();

        if (config.trajectoryType === AttackTrajectory.THRUST) {
            point.z = -config.reach * t;
            return point;
        }

        const easeOut = t * t * (3 - 2 * t);
        const easeInOut = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

        point.x = config.lateralShift * easeOut;
        point.z = -config.reach * easeInOut;
        point.y = config.arcHeight * Math.sin(t * Math.PI) * (1 - easeOut * 0.3);

        if (config.trajectoryType === AttackTrajectory.LOW_STRIKE) {
            point.y = config.arcHeight * (1 - Math.cos(t * Math.PI)) * 0.5;
        }

        return point;
    }

    private calculateEndTransform(arc: AttackArc, basePos: THREE.Vector3, baseRot: THREE.Quaternion): void {
        const endPoint = this.evaluateArc(1, TRAJECTORY_CONFIG[arc.trajectory]);
        endPoint.applyQuaternion(baseRot).add(basePos);
        arc.endPosition.copy(endPoint);

        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(baseRot);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(baseRot);
        const right = new THREE.Vector3().crossVectors(up, forward).normalize();

        const endForward = arc.endPosition.clone().sub(arc.startPosition).normalize();
        if (endForward.lengthSq() < 0.001) endForward.copy(forward);

        const endUp = new THREE.Vector3().crossVectors(right, endForward).normalize();
        const endRight = new THREE.Vector3().crossVectors(endForward, endUp).normalize();

        const matrix = new THREE.Matrix4();
        matrix.makeBasis(endRight, endUp, endForward.negate());
        arc.endRotation.setFromRotationMatrix(matrix);
    }

    feint(): boolean {
        if (!this.currentArc || this.isCommitted || this.arcProgress > this.currentArc.feintWindow / this.currentArc.duration) {
            return false;
        }
        this.currentArc.feinted = true;
        this.isFeinting = true;
        return true;
    }

    getCurrentArc(): AttackArc | null {
        return this.currentArc;
    }

    getArcProgress(): number {
        return this.arcProgress;
    }

    isAttackCommitted(): boolean {
        return this.isCommitted;
    }

    isFeint(): boolean {
        return this.isFeinting;
    }

    getSegmentData(): BladeSegmentData[] {
        return this.swordState.segments;
    }

    getTipPosition(): THREE.Vector3 {
        return this.swordState.tipPosition.clone();
    }

    getBasePosition(): THREE.Vector3 {
        return this.swordState.basePosition.clone();
    }

    getBladeDirection(): THREE.Vector3 {
        return this.swordState.bladeDirection.clone();
    }

    getBladeVelocity(): THREE.Vector3 {
        return this.swordState.bladeVelocity.clone();
    }

    calculateImpactForce(segmentIndex: number, targetVelocity: THREE.Vector3): number {
        const seg = this.swordState.segments[segmentIndex];
        const relativeVelocity = seg.velocity.clone().sub(targetVelocity);
        const speed = relativeVelocity.length();
        const effectiveMass = this.swordState.mass * (seg.length / this.swordState.totalLength) * seg.stability;
        return 0.5 * effectiveMass * speed * speed * seg.damageMultiplier * this.clashStabilityMod;
    }

    checkBladeClash(
        otherSegments: BladeSegmentData[],
        otherVelocity: THREE.Vector3,
        otherStamina: number,
        myStamina: number
    ): { clash: boolean; type: 'deflect' | 'bind' | 'redirect' | 'overpower'; mySegment: number; otherSegment: number; force: number } | null {
        for (let i = 0; i < this.swordState.segments.length; i++) {
            const mySeg = this.swordState.segments[i];
            if (mySeg.velocity.lengthSq() < 0.1) continue;

            for (let j = 0; j < otherSegments.length; j++) {
                const otherSeg = otherSegments[j];
                if (otherSeg.velocity.lengthSq() < 0.1) continue;

                const dist = mySeg.center.distanceTo(otherSeg.center);
                if (dist > 0.15) continue;

                const angle = mySeg.velocity.angleTo(otherSeg.velocity);
                const myForce = this.calculateImpactForce(i, otherVelocity);
                const otherForce = myForce * (otherStamina / Math.max(1, myStamina));
                const forceDiff = Math.abs(myForce - otherForce) / Math.max(myForce, otherForce);
                const angleDeg = THREE.MathUtils.radToDeg(angle);

                let type: 'deflect' | 'bind' | 'redirect' | 'overpower';
                if (angleDeg > 60) type = 'deflect';
                else if (angleDeg < 15) type = 'bind';
                else if (forceDiff > 0.5) type = 'overpower';
                else type = 'redirect';

                return { clash: true, type, mySegment: i, otherSegment: j, force: Math.max(myForce, otherForce) };
            }
        }
        return null;
    }

    reset(): void {
        this.currentArc = null;
        this.arcProgress = 0;
        this.isCommitted = false;
        this.isFeinting = false;
        this.criticalImpactActive = false;
    }

    triggerCriticalImpact(targetPart: string, intensity: number): void {
        this.criticalImpactActive = true;
        this.criticalImpactIntensity = intensity;
        this.criticalImpactPart = targetPart;
        
        const segmentIndex = targetPart === 'head' ? BladeSegment.TIP : targetPart === 'arm' ? BladeSegment.EDGE : BladeSegment.EDGE;
        const seg = this.swordState.segments[segmentIndex];
        
        seg.velocity.multiplyScalar(1.5 * intensity);
        seg.angularVelocity.multiplyScalar(2.0 * intensity);
        
        setTimeout(() => {
            this.criticalImpactActive = false;
            this.criticalImpactIntensity = 0;
        }, 300);
    }

    isCriticalImpactActive(): boolean {
        return this.criticalImpactActive;
    }
}

export function createSwordPhysics(bladeLength?: number, mass?: number, balancePoint?: number): SwordPhysics {
    return new SwordPhysics(bladeLength, mass, balancePoint);
}