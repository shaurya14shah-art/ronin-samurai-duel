import * as THREE from 'three';
import { createProceduralSwordMesh } from '../forge/mesh-generator';
import { BladeGeometry } from '../forge/physics';
import { BlendedMetallurgy } from '../forge/materials';
import { Trail } from './Trail';
import { makeClothTexture } from '../world/textures';

export enum WeaponState {
    IDLE,
    WINDUP,
    SWINGING,
    RECOVERING,
    PARRYING,
    BLOCKING,
    DRAWING,
    SHEATHING,
}

export enum AttackDirection {
    LEFT = 0,
    RIGHT = 1,
    OVERHEAD = 2,
    THRUST = 3,
    LOW = 4,
}

type V3 = [number, number, number];

interface Keyframe {
    t: number;
    pos: THREE.Vector3;
    rot: THREE.Quaternion;
    lpos: THREE.Vector3;
    lrot: THREE.Quaternion;
}

interface SwingTrack {
    name: string;
    keys: Keyframe[];
}

export interface StancePose {
    name: string;
    styleName: string;
    rigPos: V3;
    rigRot: V3;
    rigLPos: V3;
    rigLRot: V3;
}

export const STANCE_POSES: Record<number, StancePose> = {
    // 0: HIGH / JODAN -> Tiger Style (Heaven)
    0: {
        name: 'High',
        styleName: '🐅 Tiger Style (High)',
        rigPos: [0.18, 0.06, -0.30],
        rigRot: [-1.15, -0.35, 0.35],
        rigLPos: [0.10, -0.02, -0.28],
        rigLRot: [-1.0, 0.20, 0.40],
    },
    // 1: MIDDLE / CHUDAN -> Crane Style (Centerline)
    1: {
        name: 'Middle',
        styleName: '🪶 Crane Style (Center)',
        rigPos: [0.08, -0.22, -0.46],
        rigRot: [-0.08, -0.02, 0.02],
        rigLPos: [0.00, -0.25, -0.42],
        rigLRot: [-0.12, 0.18, 0.22],
    },
    // 2: LOW / GEDAN -> Serpent Style (Snake)
    2: {
        name: 'Low',
        styleName: '🐍 Serpent Style (Snake)',
        rigPos: [0.08, -0.42, -0.42],
        rigRot: [0.22, -0.06, 0.05],
        rigLPos: [0.02, -0.44, -0.38],
        rigLRot: [0.25, 0.12, 0.20],
    },
    // 3: FLUID / HASSO -> Dragon Style (Fluid)
    3: {
        name: 'Fluid',
        styleName: '🐉 Dragon Style (Fluid)',
        rigPos: [0.20, -0.10, -0.28],
        rigRot: [-1.52, -0.12, 0.22],
        rigLPos: [0.12, -0.18, -0.26],
        rigLRot: [-1.20, 0.25, 0.35],
    },
    // 4: EMPTY / WAKI -> Shadow Style (Mist)
    4: {
        name: 'Empty',
        styleName: '🌑 Shadow Style (Mist)',
        rigPos: [0.28, -0.38, -0.16],
        rigRot: [-1.45, 0.28, -0.32],
        rigLPos: [0.18, -0.36, -0.20],
        rigLRot: [-0.80, 0.35, 0.40],
    },
};

function mkKey(
    t: number,
    pos: V3,
    rot: V3,
    lpos: V3 = [0.02, -0.44, -0.30],
    lrot: V3 = [-0.4, 0.4, 0.5]
): Keyframe {
    return {
        t,
        pos: new THREE.Vector3(pos[0], pos[1], pos[2]),
        rot: new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
        lpos: new THREE.Vector3(lpos[0], lpos[1], lpos[2]),
        lrot: new THREE.Quaternion().setFromEuler(new THREE.Euler(lrot[0], lrot[1], lrot[2])),
    };
}

export class WeaponModel {
    public mesh = new THREE.Group();
    public weaponWrapper = new THREE.Group();
    public bladeMesh!: THREE.Object3D;
    public state = WeaponState.IDLE;
    public currentDirection = AttackDirection.LEFT;
    public currentTrajectory = 0;

    // Camera reference for pitch tracking
    private cameraRef: THREE.PerspectiveCamera | null = null;

    // Roblox-style first-person body hierarchy
    public bodyRoot = new THREE.Group();
    public torsoGroup = new THREE.Group();
    public legsGroup = new THREE.Group();
    public legR = new THREE.Group();
    public legL = new THREE.Group();
    public footR = new THREE.Group();
    public footL = new THREE.Group();

    // First-person samurai arms
    public rig = new THREE.Group();
    public rigL = new THREE.Group();
    private foreR!: THREE.Group;
    private foreL!: THREE.Group;
    private handR!: THREE.Mesh;
    private handL!: THREE.Mesh;
    private sayaGroup!: THREE.Group;
    private sayaMesh!: THREE.Mesh;

    // Shoulder anchor pivots (attached to torso)
    public shoulderAnchorR = new THREE.Object3D();
    public shoulderAnchorL = new THREE.Object3D();

    // Visual effects
    public trail!: Trail;

    // Active fighting stance guard pose (interpolates smoothly between styles)
    public currentStance = 1;
    private restPos = new THREE.Vector3(0.08, -0.22, -0.46);
    private restRot = new THREE.Euler(-0.08, -0.02, 0.02);
    private restLPos = new THREE.Vector3(0.00, -0.25, -0.42);
    private restLRot = new THREE.Euler(-0.12, 0.18, 0.22);

    private targetRestPos = new THREE.Vector3(0.08, -0.22, -0.46);
    private targetRestRot = new THREE.Euler(-0.08, -0.02, 0.02);
    private targetRestLPos = new THREE.Vector3(0.00, -0.25, -0.42);
    private targetRestLRot = new THREE.Euler(-0.12, 0.18, 0.22);

    // Sheathed hip pose (blade tucked in saya on left hip)
    private sheathedPos = new THREE.Vector3(-0.10, -0.36, -0.10);
    private sheathedRot = new THREE.Euler(-0.85, -0.20, 0.25);
    private sheathedLPos = new THREE.Vector3(-0.16, -0.38, -0.08);
    private sheathedLRot = new THREE.Euler(-0.40, 0.30, 0.45);

    private animationTime = 0;
    private duration = 0.3;
    private bladeLength = 0.95;

    private currentSway = new THREE.Vector2();
    private targetSway = new THREE.Vector2();
    private breatheTimer = 0;
    private walkPhase = 0;
    private walkWeight = 0;
    private activeTrack: SwingTrack | null = null;

    private prevBladeTip = new THREE.Vector3();
    private bladeSpeed = 0;

    // Swing track library
    private swingTracks: Map<AttackDirection, SwingTrack> = new Map();
    private parryTrack!: SwingTrack;
    private blockTrack!: SwingTrack;
    private drawTrack!: SwingTrack;
    private sheathTrack!: SwingTrack;

    constructor() {
        this.mesh.name = 'FirstPersonSamuraiBody';
        this.buildSamuraiBody();
        this.initSwingTracks();
        this.createDefaultMesh();
        this.reset();
    }

    private buildSamuraiBody(): void {
        const skinMat = new THREE.MeshStandardMaterial({
            color: 0xd9b38c,
            roughness: 0.65,
            metalness: 0.05,
            emissive: 0x1f160e,
            emissiveIntensity: 0.25,
        });

        // Woven inky cloth textures (pure procedural, zero AI photos)
        const kimonoTex = makeClothTexture('#161a20', '#0a0d10');
        const hakamaTex = makeClothTexture('#12151a', '#080a0d');

        const kimonoMat = new THREE.MeshStandardMaterial({
            map: kimonoTex,
            color: 0x242d3b, // Deep inky indigo samurai gi
            roughness: 0.72,
            metalness: 0.04,
            emissive: 0x0a1018,
            emissiveIntensity: 0.35,
        });

        const collarTrimMat = new THREE.MeshStandardMaterial({
            color: 0xf4eee2, // Crisp linen off-white inner kimono collar (eri)
            roughness: 0.55,
            metalness: 0.05,
            emissive: 0x383025,
            emissiveIntensity: 0.35,
        });

        const obiMat = new THREE.MeshStandardMaterial({
            color: 0x2a1d13, // Dark cord leather sash
            roughness: 0.65,
            metalness: 0.15,
            emissive: 0x0d0906,
            emissiveIntensity: 0.30,
        });

        const hakamaMat = new THREE.MeshStandardMaterial({
            map: hakamaTex,
            color: 0x1a212c, // Dark pleated hakama
            roughness: 0.80,
            metalness: 0.02,
            emissive: 0x080c14,
            emissiveIntensity: 0.30,
        });

        const tabiMat = new THREE.MeshStandardMaterial({
            color: 0xf5f1e8, // Clean white tabi socks
            roughness: 0.70,
            metalness: 0.02,
            emissive: 0x282420,
            emissiveIntensity: 0.25,
        });

        const sandalMat = new THREE.MeshStandardMaterial({
            color: 0xaa8458, // Straw waraji sandals
            roughness: 0.85,
            metalness: 0.05,
            emissive: 0x1c1409,
            emissiveIntensity: 0.25,
        });

        const cuffMat = new THREE.MeshStandardMaterial({
            color: 0x1c222b,
            roughness: 0.82,
            metalness: 0.08,
        });

        // 1. Body Root: pivoted at the base of the neck
        this.bodyRoot.position.set(0, -0.21, 0.05);
        this.mesh.add(this.bodyRoot);

        // Dedicated soft fill light so player's kimono, collar, hands, and sandals have rich 3D shading
        const bodyLight = new THREE.PointLight(0xdce7f5, 1.8, 3.5);
        bodyLight.position.set(0, -0.10, -0.38);
        this.bodyRoot.add(bodyLight);

        // 2. Torso (Slim rectangular samurai chest & crossed collar lapels)
        const chestGeo = new THREE.BoxGeometry(0.28, 0.36, 0.14);
        const chestMesh = new THREE.Mesh(chestGeo, kimonoMat);
        chestMesh.position.set(0, -0.18, -0.02);
        this.torsoGroup.add(chestMesh);

        // Kimono crossed collar lapels with crisp white inner lining (eri)
        const lapelGeoR = new THREE.BoxGeometry(0.032, 0.34, 0.012);
        lapelGeoR.rotateZ(0.22);
        const lapelMeshR = new THREE.Mesh(lapelGeoR, kimonoMat);
        lapelMeshR.position.set(0.038, -0.16, -0.092);
        this.torsoGroup.add(lapelMeshR);

        const trimGeoR = new THREE.BoxGeometry(0.014, 0.34, 0.007);
        trimGeoR.rotateZ(0.22);
        const trimMeshR = new THREE.Mesh(trimGeoR, collarTrimMat);
        trimMeshR.position.set(0.026, -0.16, -0.098);
        this.torsoGroup.add(trimMeshR);

        const lapelGeoL = new THREE.BoxGeometry(0.032, 0.34, 0.014);
        lapelGeoL.rotateZ(-0.22);
        const lapelMeshL = new THREE.Mesh(lapelGeoL, kimonoMat);
        lapelMeshL.position.set(-0.035, -0.16, -0.095);
        this.torsoGroup.add(lapelMeshL);

        const trimGeoL = new THREE.BoxGeometry(0.014, 0.34, 0.007);
        trimGeoL.rotateZ(-0.22);
        const trimMeshL = new THREE.Mesh(trimGeoL, collarTrimMat);
        trimMeshL.position.set(-0.024, -0.16, -0.100);
        this.torsoGroup.add(trimMeshL);

        // Obi (wide cord sash around waist)
        const obiMesh = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.08, 0.15), obiMat);
        obiMesh.position.set(0, -0.36, -0.02);
        this.torsoGroup.add(obiMesh);

        const obiBuckle = new THREE.Mesh(
            new THREE.BoxGeometry(0.05, 0.035, 0.015),
            new THREE.MeshStandardMaterial({ color: 0xc89d45, roughness: 0.35, metalness: 0.85 })
        );
        obiBuckle.position.set(0, -0.36, -0.102);
        this.torsoGroup.add(obiBuckle);

        // Shoulder anchors for procedural arm IK
        this.shoulderAnchorR.position.set(0.14, -0.06, 0.0);
        this.torsoGroup.add(this.shoulderAnchorR);
        this.shoulderAnchorL.position.set(-0.14, -0.06, 0.0);
        this.torsoGroup.add(this.shoulderAnchorL);

        this.bodyRoot.add(this.torsoGroup);

        // 3. Hakama & Legs: full-length legs extending down to ground level
        this.legsGroup.position.set(0, -0.40, -0.04);

        // Right Leg
        this.legR.position.set(0.10, 0, 0);
        const thighR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.15), hakamaMat);
        thighR.position.set(0, -0.23, 0);
        this.legR.add(thighR);

        const shinR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.13), hakamaMat);
        shinR.position.set(0, -0.66, -0.02);
        this.legR.add(shinR);

        this.footR.position.set(0, -0.92, -0.06);
        const tabiR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), tabiMat);
        this.footR.add(tabiR);

        const sandalR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.24), sandalMat);
        sandalR.position.set(0, -0.04, -0.04);
        this.footR.add(sandalR);

        const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.06), cuffMat);
        strapR.position.set(0, -0.02, -0.05);
        this.footR.add(strapR);
        this.legR.add(this.footR);
        this.legsGroup.add(this.legR);

        // Left Leg
        this.legL.position.set(-0.10, 0, 0);
        const thighL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.15), hakamaMat);
        thighL.position.set(0, -0.23, 0);
        this.legL.add(thighL);

        const shinL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.13), hakamaMat);
        shinL.position.set(0, -0.66, -0.02);
        this.legL.add(shinL);

        this.footL.position.set(0, -0.92, -0.06);
        const tabiL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), tabiMat);
        this.footL.add(tabiL);

        const sandalL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.24), sandalMat);
        sandalL.position.set(0, -0.04, -0.04);
        this.footL.add(sandalL);

        const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.06), cuffMat);
        strapL.position.set(0, -0.02, -0.05);
        this.footL.add(strapL);
        this.legL.add(this.footL);
        this.legsGroup.add(this.legL);

        this.bodyRoot.add(this.legsGroup);

        // 4. Scabbard (Saya) on left hip
        this.sayaGroup = new THREE.Group();
        this.sayaMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.014, 0.98, 8),
            new THREE.MeshStandardMaterial({
                color: 0x0a0a0f,
                roughness: 0.20,
                metalness: 0.30,
            })
        );
        this.sayaGroup.add(this.sayaMesh);
        this.sayaGroup.position.set(-0.16, -0.36, 0.02);
        this.sayaGroup.rotation.set(-0.45, 0.10, 0.50);
        this.bodyRoot.add(this.sayaGroup);
        this.sayaGroup.visible = false;

        // 5. Forearms & Kimono Sleeves
        this.foreR = new THREE.Group();
        const sleeveGeoR = new THREE.CylinderGeometry(0.042, 0.065, 1, 10);
        sleeveGeoR.rotateX(Math.PI / 2);
        const sleeveMeshR = new THREE.Mesh(sleeveGeoR, kimonoMat);
        this.foreR.add(sleeveMeshR);

        const cuffGeoR = new THREE.TorusGeometry(0.044, 0.007, 6, 16);
        const cuffMeshR = new THREE.Mesh(cuffGeoR, cuffMat);
        cuffMeshR.position.set(0, 0, 0.46);
        this.foreR.add(cuffMeshR);
        this.mesh.add(this.foreR);

        this.foreL = new THREE.Group();
        const sleeveGeoL = new THREE.CylinderGeometry(0.040, 0.063, 1, 10);
        sleeveGeoL.rotateX(Math.PI / 2);
        const sleeveMeshL = new THREE.Mesh(sleeveGeoL, kimonoMat);
        this.foreL.add(sleeveMeshL);

        const cuffGeoL = new THREE.TorusGeometry(0.042, 0.007, 6, 16);
        const cuffMeshL = new THREE.Mesh(cuffGeoL, cuffMat);
        cuffMeshL.position.set(0, 0, 0.46);
        this.foreL.add(cuffMeshL);
        this.mesh.add(this.foreL);

        // 6. Right Hand & Katana Rig
        this.mesh.add(this.rig);
        this.handR = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.046, 0.070), skinMat);
        this.handR.position.set(0, 0.008, -0.024);
        this.rig.add(this.handR);

        for (let i = 0; i < 4; i++) {
            const fingerGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.050, 8);
            fingerGeo.rotateZ(Math.PI / 2);
            const finger = new THREE.Mesh(fingerGeo, skinMat);
            finger.position.set(0, 0.024, -0.012 - i * 0.015);
            this.rig.add(finger);
        }

        const thumbGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.036, 8);
        thumbGeo.rotateX(Math.PI / 3);
        const thumb = new THREE.Mesh(thumbGeo, skinMat);
        thumb.position.set(-0.024, 0.004, -0.032);
        this.rig.add(thumb);

        // Katana is mounted inside the right hand rig
        this.rig.add(this.weaponWrapper);

        // 7. Left Hand Rig (two-handed grip)
        this.mesh.add(this.rigL);
        this.handL = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.044, 0.066), skinMat);
        this.handL.position.set(0, 0.008, -0.024);
        this.rigL.add(this.handL);

        for (let i = 0; i < 4; i++) {
            const fingerGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.048, 8);
            fingerGeo.rotateZ(Math.PI / 2);
            const finger = new THREE.Mesh(fingerGeo, skinMat);
            finger.position.set(0, 0.022, -0.012 - i * 0.014);
            this.rigL.add(finger);
        }
    }

    private initSwingTracks(): void {
        const rPos: [number, number, number] = [0.12, -0.26, -0.34];
        const rRot: [number, number, number] = [-0.42, -0.12, 0.08];
        const rLPos: [number, number, number] = [0.04, -0.30, -0.30];
        const rLRot: [number, number, number] = [-0.38, 0.22, 0.38];

        const sPos: [number, number, number] = [-0.10, -0.36, -0.10];
        const sRot: [number, number, number] = [-0.85, -0.20, 0.25];
        const sLPos: [number, number, number] = [-0.16, -0.38, -0.08];
        const sLRot: [number, number, number] = [-0.40, 0.30, 0.45];

        // OVERHEAD: Kiri-otoshi (raises overhead from waist guard, then cleaves downward)
        this.swingTracks.set(AttackDirection.OVERHEAD, {
            name: 'Kiri-otoshi',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.28, [0.20, 0.16, -0.36], [0.92, -0.5, 0.3], [0.06, 0.0, -0.3], [-1.3, 0.4, 0.8]),
                mkKey(0.50, [0.05, -0.22, -0.68], [-1.45, 0.12, -0.1], [-0.06, -0.25, -0.46], [-0.5, 0.3, 0.3]),
                mkKey(0.72, [0.02, -0.38, -0.58], [-1.85, 0.2, -0.2], [-0.1, -0.36, -0.40], [-0.35, 0.3, 0.2]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        });

        // RIGHT: Kesa-giri (diagonal right-to-left downward cut across chest)
        this.swingTracks.set(AttackDirection.RIGHT, {
            name: 'Kesa-giri',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.26, [0.38, -0.10, -0.30], [-0.55, 1.15, -1.5], [0.20, -0.14, -0.28], [-1.0, 0.3, 0.5]),
                mkKey(0.52, [-0.28, -0.18, -0.62], [-1.15, -0.9, 1.35], [-0.18, -0.24, -0.38], [-0.5, 0.2, 0.3]),
                mkKey(0.74, [-0.36, -0.26, -0.46], [-1.4, -0.7, 1.5], [-0.22, -0.30, -0.36], [-0.45, 0.3, 0.35]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        });

        // LEFT: Gyaku-kesa (diagonal left-to-right rising cut)
        this.swingTracks.set(AttackDirection.LEFT, {
            name: 'Gyaku-kesa',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.26, [-0.32, -0.30, -0.30], [-1.3, -1.1, 1.45], [-0.22, -0.32, -0.28], [-0.6, -0.3, 0.4]),
                mkKey(0.52, [0.28, -0.10, -0.58], [-0.65, 0.9, -1.2], [0.16, -0.14, -0.40], [-0.8, 0.4, 0.5]),
                mkKey(0.74, [0.38, -0.08, -0.44], [-0.5, 0.8, -1.1], [0.20, -0.14, -0.34], [-0.8, 0.4, 0.5]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        });

        // THRUST: Tsuki (impaling thrust through centerline)
        this.swingTracks.set(AttackDirection.THRUST, {
            name: 'Tsuki',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.25, [0.16, -0.18, -0.22], [-1.52, -0.05, 0.02], [0.02, -0.22, -0.20], [-0.9, 0.4, 0.5]),
                mkKey(0.50, [0.06, -0.12, -0.80], [-1.55, 0.0, 0.0], [-0.04, -0.16, -0.60], [-0.7, 0.3, 0.3]),
                mkKey(0.72, [0.05, -0.14, -0.75], [-1.55, 0.0, 0.0], [-0.04, -0.16, -0.55], [-0.7, 0.3, 0.3]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        });

        // LOW: Kiri-age (rising scoop cut)
        this.swingTracks.set(AttackDirection.LOW, {
            name: 'Kiri-age',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.26, [0.08, -0.46, -0.28], [-1.9, 0.2, -0.25], [-0.04, -0.44, -0.26], [-0.55, 0.4, 0.5]),
                mkKey(0.52, [0.12, 0.02, -0.60], [-0.85, -0.2, 0.2], [0.02, -0.06, -0.44], [-0.9, 0.4, 0.5]),
                mkKey(0.74, [0.14, 0.10, -0.50], [-0.75, -0.25, 0.25], [0.04, 0.0, -0.38], [-0.95, 0.4, 0.5]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        });

        // PARRY: Deflective blade snap across the chest
        this.parryTrack = {
            name: 'Parry',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.35, [0.02, -0.14, -0.36], [-0.95, -0.6, 0.85], [-0.10, -0.18, -0.30], [-0.65, 0.4, 0.6]),
                mkKey(0.70, [0.05, -0.16, -0.38], [-0.90, -0.5, 0.75], [-0.08, -0.20, -0.32], [-0.65, 0.4, 0.6]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        };

        // BLOCK: Steady angled guard posture in front of chest
        this.blockTrack = {
            name: 'Block',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.30, [0.04, -0.18, -0.34], [-1.05, -0.45, 0.65], [-0.08, -0.22, -0.30], [-0.70, 0.4, 0.6]),
                mkKey(0.70, [0.04, -0.18, -0.34], [-1.05, -0.45, 0.65], [-0.08, -0.22, -0.30], [-0.70, 0.4, 0.6]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        };

        // DRAW: Battojutsu quick-draw from hip saya
        this.drawTrack = {
            name: 'Draw',
            keys: [
                mkKey(0, sPos, sRot, sLPos, sLRot),
                mkKey(0.40, [-0.08, -0.38, -0.26], [-0.95, -0.6, 0.8], [-0.14, -0.42, -0.18], [-0.3, 0.3, 0.5]),
                mkKey(0.75, [0.24, -0.18, -0.45], [-0.65, 0.85, -1.05], [0.10, -0.22, -0.34], [-0.8, 0.4, 0.5]),
                mkKey(1.0, rPos, rRot, rLPos, rLRot),
            ],
        };

        // SHEATH: Noto fluid resheathing into saya
        this.sheathTrack = {
            name: 'Sheath',
            keys: [
                mkKey(0, rPos, rRot, rLPos, rLRot),
                mkKey(0.35, [-0.04, -0.32, -0.30], [-1.4, -0.1, 0.2], [-0.12, -0.40, -0.20], [-0.3, 0.3, 0.5]),
                mkKey(0.70, [-0.08, -0.38, -0.26], [-1.1, -0.2, 0.2], [-0.12, -0.42, -0.18], [-0.3, 0.3, 0.5]),
                mkKey(1.0, sPos, sRot, sLPos, sLRot),
            ],
        };
    }

    private clearWeapon(): void {
        this.weaponWrapper.traverse(object => {
            if (object instanceof THREE.Mesh) {
                object.geometry.dispose();
                const materials = Array.isArray(object.material) ? object.material : [object.material];
                for (const material of materials) material.dispose();
            }
        });
        this.weaponWrapper.clear();
        this.weaponWrapper.scale.setScalar(1);
    }

    public attachToCamera(camera: THREE.PerspectiveCamera): void {
        this.cameraRef = camera;
        camera.add(this.mesh);
        if (!this.trail) {
            this.trail = new Trail(camera, 0xd4ecff, 0.12, 20);
        }
        this.reset();
    }

    private createDefaultMesh(): void {
        this.clearWeapon();

        // Default: Traditional Shinogi-zukuri Katana
        const defaultGeometry: BladeGeometry = {
            bladeLength: 74,
            curvature: 1.8,
            baseWidth: 3.2,
            tipWidth: 2.2,
            baseThickness: 0.75,
            tipThickness: 0.45,
            tsukaLength: 26,
            balanceShift: 0.0,
            hamonPattern: 'gunome',
            tsubaStyle: 'iron_mokko',
            tsukaWrapColor: 'charcoal',
        };

        const defaultMetallurgy: BlendedMetallurgy = {
            density: 7.85,
            carbonContent: 0.75,
            tensileStrength: 1250,
            toughness: 80,
            hardnessHRC: 62,
            resonanceDampening: 78,
            baseColor: '#dce4ed',
            luster: 0.85,
            grainTexture: 'folded',
            foldCount: 10,
            effectiveLayers: 1024,
        };

        const sword = createProceduralSwordMesh(defaultGeometry, defaultMetallurgy);
        this.weaponWrapper.add(sword);
        this.bladeMesh = sword.children[0] || sword;
        this.bladeLength = 0.95;
    }

    public setWeaponScale(type: string): void {
        const lengthScale = type === 'wpn_nodachi' ? 1.45 : type === 'wpn_wakizashi' ? 0.65 : 1;
        this.weaponWrapper.scale.set(1, lengthScale, 1);
        this.bladeLength = 0.95 * lengthScale;
    }

    public replaceWeaponMesh(geometry: BladeGeometry, metallurgy: BlendedMetallurgy): void {
        this.clearWeapon();
        const sword = createProceduralSwordMesh(geometry, metallurgy);
        this.weaponWrapper.add(sword);
        this.bladeMesh = sword.children[0] || sword;
        this.bladeLength = Math.max(0.35, geometry.bladeLength / 100);

        if (this.trail) {
            this.trail.setColor(metallurgy.baseColor || 0xd4ecff);
        }
    }

    public setStance(stance: number): void {
        this.currentStance = stance;
        const pose = STANCE_POSES[stance] ?? STANCE_POSES[1];
        this.targetRestPos.set(pose.rigPos[0], pose.rigPos[1], pose.rigPos[2]);
        this.targetRestRot.set(pose.rigRot[0], pose.rigRot[1], pose.rigRot[2]);
        this.targetRestLPos.set(pose.rigLPos[0], pose.rigLPos[1], pose.rigLPos[2]);
        this.targetRestLRot.set(pose.rigLRot[0], pose.rigLRot[1], pose.rigLRot[2]);
    }

    public reset(): void {
        this.state = WeaponState.IDLE;
        this.animationTime = 0;
        this.breatheTimer = 0;
        this.currentSway.set(0, 0);
        this.targetSway.set(0, 0);
        this.activeTrack = null;

        this.setStance(this.currentStance);
        this.restPos.copy(this.targetRestPos);
        this.restRot.copy(this.targetRestRot);
        this.restLPos.copy(this.targetRestLPos);
        this.restLRot.copy(this.targetRestLRot);

        this.rig.position.copy(this.restPos);
        this.rig.rotation.copy(this.restRot);
        this.rigL.position.copy(this.restLPos);
        this.rigL.rotation.copy(this.restLRot);

        if (this.sayaGroup) this.sayaGroup.visible = false;
        if (this.trail) this.trail.clear();
    }

    public setSheathed(sheathed: boolean): void {
        if (this.sayaGroup) this.sayaGroup.visible = sheathed;
        if (sheathed) {
            this.rig.position.copy(this.sheathedPos);
            this.rig.rotation.copy(this.sheathedRot);
            this.rigL.position.copy(this.sheathedLPos);
            this.rigL.rotation.copy(this.sheathedLRot);
        } else {
            this.rig.position.copy(this.restPos);
            this.rig.rotation.copy(this.restRot);
            this.rigL.position.copy(this.restLPos);
            this.rigL.rotation.copy(this.restLRot);
        }
    }

    public playWindup(direction: AttackDirection, duration: number): void {
        this.state = WeaponState.WINDUP;
        this.currentDirection = direction;
        this.duration = Math.max(0.18, duration);
        this.animationTime = 0;

        const track = this.swingTracks.get(direction) || this.swingTracks.get(AttackDirection.OVERHEAD)!;
        track.keys[0].pos.copy(this.rig.position);
        track.keys[0].rot.copy(this.rig.quaternion);
        track.keys[0].lpos.copy(this.rigL.position);
        track.keys[0].lrot.copy(this.rigL.quaternion);

        const lastKey = track.keys[track.keys.length - 1];
        lastKey.pos.copy(this.restPos);
        lastKey.rot.setFromEuler(this.restRot);
        lastKey.lpos.copy(this.restLPos);
        lastKey.lrot.setFromEuler(this.restLRot);

        this.activeTrack = track;
    }

    public playSwing(duration: number): void {
        this.state = WeaponState.SWINGING;
        this.duration = Math.max(0.26, duration);
        if (!this.activeTrack) {
            this.activeTrack = this.swingTracks.get(this.currentDirection) || this.swingTracks.get(AttackDirection.OVERHEAD)!;
        }
    }

    public playRecovery(duration: number): void {
        this.state = WeaponState.RECOVERING;
        this.duration = Math.max(0.1, duration);
    }

    public cancelAttack(recoveryDuration = 0.15): void {
        this.state = WeaponState.RECOVERING;
        this.duration = recoveryDuration;
        this.animationTime = this.duration * 0.75;
    }

    public playParryAnimation(): void {
        this.state = WeaponState.PARRYING;
        this.duration = 0.24;
        this.animationTime = 0;
        this.activeTrack = this.parryTrack;
    }

    public playBlockAnimation(): void {
        this.state = WeaponState.BLOCKING;
        this.duration = 0.28;
        this.animationTime = 0;
        this.activeTrack = this.blockTrack;
    }

    public playDrawAnimation(duration = 0.35): void {
        this.state = WeaponState.DRAWING;
        this.duration = Math.max(0.15, duration);
        this.animationTime = 0;
        this.activeTrack = this.drawTrack;
        if (this.sayaGroup) this.sayaGroup.visible = true;
    }

    public playSheathAnimation(duration = 0.40): void {
        this.state = WeaponState.SHEATHING;
        this.duration = Math.max(0.2, duration);
        this.animationTime = 0;
        this.activeTrack = this.sheathTrack;
        if (this.sayaGroup) this.sayaGroup.visible = true;
    }

    public playCriticalHit(trajectory: number, targetPart: string, intensity: number): void {
        this.currentSway.x += (Math.random() - 0.5) * 0.04 * intensity;
        this.currentSway.y += (Math.random() - 0.5) * 0.04 * intensity;
    }

    public getBladeTipPosition(): THREE.Vector3 {
        const v = new THREE.Vector3(0, 0, this.bladeLength);
        this.weaponWrapper.localToWorld(v);
        return v;
    }

    public getBladeSegmentPoints(): [THREE.Vector3, THREE.Vector3] {
        const base = new THREE.Vector3(0, 0, 0.05);
        const tip = new THREE.Vector3(0, 0, this.bladeLength);
        this.weaponWrapper.localToWorld(base);
        this.weaponWrapper.localToWorld(tip);
        return [base, tip];
    }

    public getCollisionPoints(outBase: THREE.Vector3, outTip: THREE.Vector3): void {
        const [base, tip] = this.getBladeSegmentPoints();
        outBase.copy(base);
        outTip.copy(tip);
    }

    public getBladeSegments(): { base: THREE.Vector3; tip: THREE.Vector3 } {
        const [base, tip] = this.getBladeSegmentPoints();
        return { base, tip };
    }

    public update(dt: number, mouseDelta?: THREE.Vector2, isMoving = false): void {
        if (!Number.isFinite(dt) || dt <= 0) return;
        dt = Math.min(dt, 0.05);

        // Roblox-Style Look-Down Immersion:
        // Neck is fixed at (0, -0.21, +0.05) relative to the eye in upright world space.
        // As the camera pitches, rotate neck position by R_X(-pitch) so bodyRoot stays
        // physically anchored to the player's neck and remains upright with respect to gravity.
        if (this.cameraRef) {
            const pitch = this.cameraRef.rotation.x;
            // The neck is at the base of the skull, fixed at (0, -0.18, +0.08) in head/camera space.
            // As the head pitches down, the neck joint flexes naturally:
            const down = Math.max(0, -pitch);
            this.bodyRoot.position.set(0, -0.18 - down * 0.04, 0.08 - down * 0.02);
            // Counter-pitch body so the torso and legs remain upright relative to gravity
            this.bodyRoot.rotation.x = -pitch;
        }

        // Mouse sway: drag weapon gently behind camera turning
        if (mouseDelta) {
            const sens = 0.0003;
            this.targetSway.x = -THREE.MathUtils.clamp(mouseDelta.x * sens, -0.04, 0.04);
            this.targetSway.y = THREE.MathUtils.clamp(mouseDelta.y * sens, -0.03, 0.03);
        } else {
            this.targetSway.set(0, 0);
        }
        this.currentSway.lerp(this.targetSway, Math.min(1, 12 * dt));

        // Breathing & Walking Animation
        this.breatheTimer += dt * 1.5;
        const breathY = Math.sin(this.breatheTimer) * 0.002;

        // Dynamic Walking Leg Animation (Roblox-style visible stepping)
        if (isMoving) {
            this.walkWeight = Math.min(1, this.walkWeight + dt * 8.0);
            this.walkPhase += dt * 6.0;
        } else {
            this.walkWeight = Math.max(0, this.walkWeight - dt * 6.0);
        }

        const legSwing = Math.sin(this.walkPhase) * 0.32 * this.walkWeight;
        this.legR.rotation.x = legSwing;
        this.legL.rotation.x = -legSwing;
        // Natural step foot lift
        this.footR.position.y = -0.92 + Math.max(0, -legSwing) * 0.06;
        this.footL.position.y = -0.92 + Math.max(0, legSwing) * 0.06;

        if (this.activeTrack) {
            this.animationTime += dt;
            const p = Math.min(1, this.animationTime / this.duration);
            this.sampleTrack(this.activeTrack, p);

            if (p >= 1) {
                if (this.state === WeaponState.SWINGING || this.state === WeaponState.RECOVERING || this.state === WeaponState.DRAWING || this.state === WeaponState.SHEATHING) {
                    this.state = WeaponState.IDLE;
                    this.activeTrack = null;
                }
            }
        } else {
            // Smoothly transition active guard pose toward the stance target
            const stanceLerpK = Math.min(1, 8.0 * dt);
            this.restPos.lerp(this.targetRestPos, stanceLerpK);
            const curQ = new THREE.Quaternion().setFromEuler(this.restRot);
            const tgtQ = new THREE.Quaternion().setFromEuler(this.targetRestRot);
            curQ.slerp(tgtQ, stanceLerpK);
            this.restRot.setFromQuaternion(curQ);

            this.restLPos.lerp(this.targetRestLPos, stanceLerpK);
            const curLQ = new THREE.Quaternion().setFromEuler(this.restLRot);
            const tgtLQ = new THREE.Quaternion().setFromEuler(this.targetRestLRot);
            curLQ.slerp(tgtLQ, stanceLerpK);
            this.restLRot.setFromQuaternion(curLQ);

            // Settle to stance rest guard with breathing and mouse sway
            const settleK = Math.min(1, 12 * dt);
            this.rig.position.lerp(this.restPos, settleK);
            this.rig.quaternion.slerp(curQ, settleK);
            this.rig.position.y += breathY + this.currentSway.y;
            this.rig.position.x += this.currentSway.x;

            this.rigL.position.lerp(this.restLPos, settleK);
            this.rigL.quaternion.slerp(curLQ, settleK);
            this.rigL.position.y += breathY + this.currentSway.y;
            this.rigL.position.x += this.currentSway.x;
        }

        // Procedural Forearms: stretch dynamically from shoulders to wrists
        this.mesh.updateMatrixWorld(true);

        const shoulderWorldR = new THREE.Vector3();
        this.shoulderAnchorR.getWorldPosition(shoulderWorldR);
        const wristWorldR = new THREE.Vector3();
        this.rig.getWorldPosition(wristWorldR);

        const midWorldR = shoulderWorldR.clone().add(wristWorldR).multiplyScalar(0.5);
        this.mesh.worldToLocal(midWorldR);
        this.foreR.position.copy(midWorldR);
        this.foreR.lookAt(wristWorldR);
        const distR = Math.max(0.05, shoulderWorldR.distanceTo(wristWorldR));
        this.foreR.scale.set(1, 1, distR);

        const shoulderWorldL = new THREE.Vector3();
        this.shoulderAnchorL.getWorldPosition(shoulderWorldL);
        const wristWorldL = new THREE.Vector3();
        this.rigL.getWorldPosition(wristWorldL);

        const midWorldL = shoulderWorldL.clone().add(wristWorldL).multiplyScalar(0.5);
        this.mesh.worldToLocal(midWorldL);
        this.foreL.position.copy(midWorldL);
        this.foreL.lookAt(wristWorldL);
        const distL = Math.max(0.05, shoulderWorldL.distanceTo(wristWorldL));
        this.foreL.scale.set(1, 1, distL);

        // Blade trail generation
        if (this.trail) {
            const [base, tip] = this.getBladeSegmentPoints();
            const d = tip.distanceTo(this.prevBladeTip) / Math.max(0.0001, dt);
            this.bladeSpeed = this.bladeSpeed * 0.7 + d * 0.3;
            this.prevBladeTip.copy(tip);

            if (this.state === WeaponState.SWINGING && this.bladeSpeed > 2.0) {
                this.trail.push(base, tip);
            }
            this.trail.update(dt);
        }
    }

    private sampleTrack(track: SwingTrack, progress: number): void {
        const keys = track.keys;
        if (keys.length < 2) return;

        let i0 = 0;
        for (let i = 0; i < keys.length - 1; i++) {
            if (progress >= keys[i].t) i0 = i;
        }
        const k0 = keys[i0];
        const k1 = keys[Math.min(keys.length - 1, i0 + 1)];
        const span = Math.max(0.0001, k1.t - k0.t);
        let u = THREE.MathUtils.clamp((progress - k0.t) / span, 0, 1);
        // Hermite smoothstep
        u = u * u * (3 - 2 * u);

        this.rig.position.lerpVectors(k0.pos, k1.pos, u);
        this.rig.quaternion.slerpQuaternions(k0.rot, k1.rot, u);

        this.rigL.position.lerpVectors(k0.lpos, k1.lpos, u);
        this.rigL.quaternion.slerpQuaternions(k0.lrot, k1.lrot, u);
    }
}