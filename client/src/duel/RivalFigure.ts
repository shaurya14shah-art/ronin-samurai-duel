import * as THREE from 'three';
import { attackPose, type AttackKind, type Duelist, type Line } from '@ronin/combat';

// A swordsman whose every visible movement is read from sim state. Nothing here decides
// outcomes; it only has to make the state legible: which side the blade is gathering on,
// how deep the commitment, whether the guard is up and where.
//
// Local frame: the figure faces +z. Its own right hand side is -x.

type Pose = { p: [number, number, number]; r: [number, number, number] };

const GUARD: Record<Line, Pose> = {
    center: { p: [0, 1.1, 0.38], r: [1.1, 0, 0] },
    high: { p: [0.08, 1.62, 0.16], r: [-0.35, 0, 0.1] },
    low: { p: [0, 0.86, 0.36], r: [1.95, 0, 0] },
    left: { p: [0.3, 1.2, 0.3], r: [0.55, 0, -0.55] },
    right: { p: [-0.3, 1.2, 0.3], r: [0.55, 0, 0.55] },
};
const EMPTY: Pose = { p: [-0.2, 0.92, 0.22], r: [2.5, 0, 0.25] };
const SHEATHED: Pose = { p: [0.24, 0.95, 0.12], r: [1.75, 0, -1.25] };

const WINDUP: Record<AttackKind, Pose> = {
    overhead: { p: [0.05, 1.86, 0.02], r: [-0.55, 0, 0] },
    diag_l: { p: [0.42, 1.62, 0.08], r: [-0.2, 0, -0.95] },
    diag_r: { p: [-0.42, 1.62, 0.08], r: [-0.2, 0, 0.95] },
    horiz_l: { p: [0.5, 1.25, 0.02], r: [1.2, 0, -1.35] },
    horiz_r: { p: [-0.5, 1.25, 0.02], r: [1.2, 0, 1.35] },
    thrust: { p: [0, 1.15, -0.02], r: [1.57, 0, 0] },
    low: { p: [0.36, 0.78, 0.04], r: [2.4, 0, -0.55] },
    draw_cut: { p: [0.3, 0.98, 0.1], r: [1.6, 0, -1.4] },
    wind_step: { p: [0, 1.12, -0.06], r: [1.57, 0, 0] },
};
const STRIKE_END: Record<AttackKind, Pose> = {
    overhead: { p: [0, 0.95, 0.6], r: [1.9, 0, 0] },
    diag_l: { p: [-0.36, 0.86, 0.52], r: [1.65, 0, 0.75] },
    diag_r: { p: [0.36, 0.86, 0.52], r: [1.65, 0, -0.75] },
    horiz_l: { p: [-0.5, 1.2, 0.42], r: [1.5, 0, 1.1] },
    horiz_r: { p: [0.5, 1.2, 0.42], r: [1.5, 0, -1.1] },
    thrust: { p: [0, 1.2, 0.78], r: [1.57, 0, 0] },
    low: { p: [-0.25, 1.25, 0.55], r: [0.95, 0, 0.55] },
    draw_cut: { p: [-0.5, 1.2, 0.45], r: [1.5, 0, 1.1] },
    wind_step: { p: [0, 1.2, 0.8], r: [1.57, 0, 0] },
};

const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();

function poseTarget(p: Pose, pos: THREE.Vector3, quat: THREE.Quaternion): void {
    pos.set(p.p[0], p.p[1], p.p[2]);
    quat.setFromEuler(tmpE.set(p.r[0], p.r[1], p.r[2]));
}

export class RivalFigure extends THREE.Group {
    private body = new THREE.Group();
    private sword = new THREE.Group();
    private chest: THREE.Mesh;
    private legs: THREE.Mesh[] = [];
    private arms: THREE.Mesh[] = [];
    private hands: THREE.Mesh[] = [];
    private stride = 0;
    private time = 0;
    private fromPos = new THREE.Vector3();
    private fromQuat = new THREE.Quaternion();
    private toPos = new THREE.Vector3();
    private toQuat = new THREE.Quaternion();
    private midPos = new THREE.Vector3();
    private midQuat = new THREE.Quaternion();
    private lastPhase = '';
    private hand = new THREE.Vector3();
    private elbow = new THREE.Vector3();
    private shoulder = new THREE.Vector3();
    private seg = new THREE.Vector3();
    private yAxis = new THREE.Vector3(0, 1, 0);

    constructor(robeColor = 0x2a3346) {
        super();
        const robe = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.86 });
        const hakama = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.92 });
        const skin = new THREE.MeshStandardMaterial({ color: 0xa47b5c, roughness: 0.7 });
        const straw = new THREE.MeshStandardMaterial({ color: 0x8a7246, roughness: 0.95 });
        const steel = new THREE.MeshStandardMaterial({ color: 0xc9d0d6, metalness: 0.85, roughness: 0.28 });
        const dark = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 });

        this.chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 0.28), robe);
        this.chest.position.y = 1.22;
        const pants = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 10), hakama);
        pants.position.y = 0.62;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin);
        head.position.set(0, 1.66, 0.02);
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.13, 18), straw);
        hat.position.y = 1.79;
        const obi = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.3), dark);
        obi.position.y = 0.93;
        const saya = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.06), dark);
        saya.position.set(0.27, 0.92, 0.05);
        saya.rotation.set(0.35, 0, -0.25);
        this.body.add(this.chest, pants, head, hat, obi, saya);
        for (const side of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.18), hakama);
            leg.position.set(side * 0.15, 0.25, 0);
            this.legs.push(leg);
            this.body.add(leg);
            for (let i = 0; i < 2; i++) {
                const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 8), robe);
                this.arms.push(arm);
                this.body.add(arm);
            }
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skin);
            this.hands.push(hand);
            this.body.add(hand);
        }
        const bladeGeo = new THREE.BoxGeometry(0.03, 0.95, 0.06);
        bladeGeo.translate(0, 0.475, 0);
        const blade = new THREE.Mesh(bladeGeo, steel);
        const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), dark);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.27, 8), dark);
        grip.position.y = -0.135;
        this.sword.add(blade, tsuba, grip);
        this.body.add(this.sword);
        this.body.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
        this.add(this.body);
        poseTarget(SHEATHED, this.sword.position, this.sword.quaternion);
    }

    /** Place and pose the figure from the duelist's state. `groundY` comes from the terrain. */
    public sync(d: Duelist, groundY: number, dt: number): void {
        this.time += dt;
        this.position.set(d.pos.x, groundY, d.pos.z);
        this.rotation.y = d.facing;
        if (d.phase !== this.lastPhase) {
            this.fromPos.copy(this.sword.position);
            this.fromQuat.copy(this.sword.quaternion);
            this.lastPhase = d.phase;
        }
        const t = d.phaseDur > 0 ? Math.min(1, d.phaseTime / d.phaseDur) : 1;
        const a = d.attack;
        const ease = (x: number) => x * x * (3 - 2 * x);

        // Body: lean into commitment, sag with spent posture and stamina, breathe.
        const effort = 1 - d.stamina / 100;
        const breath = Math.sin(this.time * (1.6 + effort * 3.2)) * (0.004 + effort * 0.012);
        this.chest.scale.set(1, 1 + breath * 2, 1 + breath * 3);
        let lean = (d.posture / 100) * 0.12, twist = 0, drop = 0;

        switch (d.phase) {
            case 'windup': {
                if (!a) break;
                poseTarget(WINDUP[a.kind], this.toPos, this.toQuat);
                this.lerpSword(ease(Math.min(1, t / 0.8)));
                lean -= (a.committed ? 0.12 : 0.05) * t;
                twist = (WINDUP[a.kind].p[0]) * 0.35 * t;
                drop = (a.committed ? 0.05 : 0.02) * t;
                break;
            }
            case 'active': {
                if (!a) break;
                poseTarget(WINDUP[a.kind], this.midPos, this.midQuat);
                poseTarget(STRIKE_END[a.kind], this.toPos, this.toQuat);
                const s = a.extend ? attackPose(a, t).reach / a.reach : ease(t);
                this.sword.position.lerpVectors(this.midPos, this.toPos, s);
                this.sword.quaternion.slerpQuaternions(this.midQuat, this.toQuat, s);
                lean = 0.14;
                twist = -STRIKE_END[a.kind].p[0] * 0.4;
                drop = 0.05;
                break;
            }
            case 'recover':
            case 'ready':
            case 'parry':
            case 'stance_change': {
                const target = !d.drawn ? SHEATHED : d.stance === 'empty' ? EMPTY : GUARD[d.guarding ? d.guardLine : defaultLine(d)];
                poseTarget(target, this.toPos, this.toQuat);
                if (d.phase === 'parry') {
                    // A sharp outward beat of the blade.
                    this.toPos.z += 0.18;
                    this.toQuat.multiply(tmpQ.setFromEuler(tmpE.set(-0.5, 0, 0)));
                }
                const rate = d.phase === 'parry' ? 30 : d.phase === 'recover' ? 6 : 10;
                this.sword.position.lerp(this.toPos, 1 - Math.exp(-rate * dt));
                this.sword.quaternion.slerp(this.toQuat, 1 - Math.exp(-rate * dt));
                if (d.phase === 'recover' && a) lean = 0.1 * (1 - t);
                break;
            }
            case 'stagger':
                lean = -Math.sin(t * Math.PI) * 0.3;
                twist = Math.sin(t * Math.PI) * 0.25;
                break;
            case 'drawing':
            case 'sheathing': {
                poseTarget(d.phase === 'drawing' ? GUARD.center : SHEATHED, this.toPos, this.toQuat);
                this.lerpSword(ease(t));
                break;
            }
            case 'sheathed':
                poseTarget(SHEATHED, this.toPos, this.toQuat);
                this.sword.position.lerp(this.toPos, 1 - Math.exp(-8 * dt));
                this.sword.quaternion.slerp(this.toQuat, 1 - Math.exp(-8 * dt));
                break;
            case 'step':
                lean = 0.06;
                drop = Math.sin(t * Math.PI) * 0.06;
                break;
            case 'dead':
                this.body.rotation.x = -ease(Math.min(1, d.phaseTime / 0.7)) * Math.PI * 0.47;
                this.body.position.y = -Math.min(1, d.phaseTime / 0.7) * 0.12;
                this.updateArms();
                return;
        }
        this.body.rotation.x += (lean - this.body.rotation.x) * Math.min(1, dt * 14);
        this.body.rotation.y += (twist - this.body.rotation.y) * Math.min(1, dt * 14);
        this.body.position.y += (-drop - this.body.position.y) * Math.min(1, dt * 14);

        // Feet follow actual ground speed so they never slide.
        const speed = Math.hypot(d.vel.x, d.vel.z);
        this.stride += speed * dt * 7.5;
        const w = Math.min(1, speed / 1.6);
        this.legs[0].rotation.x = Math.sin(this.stride) * 0.32 * w;
        this.legs[1].rotation.x = Math.sin(this.stride + Math.PI) * 0.32 * w;
        this.updateArms();
    }

    private lerpSword(t: number): void {
        this.sword.position.lerpVectors(this.fromPos, this.toPos, t);
        this.sword.quaternion.slerpQuaternions(this.fromQuat, this.toQuat, t);
    }

    private updateArms(): void {
        for (let i = 0; i < 2; i++) {
            const side = i === 0 ? -1 : 1;
            this.shoulder.set(side * 0.25, 1.44, 0);
            this.hand.set(0, i === 0 ? -0.2 : -0.06, 0).applyQuaternion(this.sword.quaternion).add(this.sword.position);
            this.hands[i].position.copy(this.hand);
            this.elbow.lerpVectors(this.shoulder, this.hand, 0.5);
            this.elbow.x += side * 0.12;
            this.elbow.y -= 0.14;
            this.connect(this.arms[i * 2], this.shoulder, this.elbow);
            this.connect(this.arms[i * 2 + 1], this.elbow, this.hand);
        }
    }

    private connect(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
        this.seg.subVectors(b, a);
        mesh.position.lerpVectors(a, b, 0.5);
        mesh.scale.y = this.seg.length();
        mesh.quaternion.setFromUnitVectors(this.yAxis, this.seg.normalize());
    }
}

function defaultLine(d: Duelist): Line {
    return d.stance === 'high' ? 'high' : d.stance === 'low' ? 'low' : 'center';
}
