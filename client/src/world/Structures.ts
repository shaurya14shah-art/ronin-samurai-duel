import * as THREE from 'three';
import type { Terrain } from './Terrain';

type Batch = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; matrices: THREE.Matrix4[]; shadow: boolean };

export class Structures {
    private readonly root = new THREE.Group();
    private readonly geometries = new Set<THREE.BufferGeometry>();
    private readonly materials = new Set<THREE.Material>();
    private readonly batches = new Map<THREE.Group, Map<string, Batch>>();
    private readonly casters: { mesh: THREE.Mesh; center: THREE.Vector3 }[] = [];
    private readonly transform = new THREE.Object3D();
    private readonly bellPivot = new THREE.Group();
    private readonly box = this.geometry(new THREE.BoxGeometry(1, 1, 1));
    private readonly stoneShape = this.geometry(new THREE.DodecahedronGeometry(1, 0));
    private water?: THREE.MeshStandardMaterial;
    private elapsed = 0;
    private bellTime = 4;
    private built = false;
    private disposed = false;

    constructor(private scene: THREE.Scene, private terrain: Terrain) {}

    private rand(x: number, z: number, salt = 0): number {
        let h = Math.imul(Math.round(x * 100), 374761393) ^ Math.imul(Math.round(z * 100), 668265263) ^ Math.imul(salt, 2246822519);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    private geometry<T extends THREE.BufferGeometry>(geometry: T): T {
        this.geometries.add(geometry);
        return geometry;
    }

    private material(color: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
        const material = new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
        this.materials.add(material);
        return material;
    }

    private anchor(x: number, z: number, imperfect = true): THREE.Group {
        const group = new THREE.Group();
        group.position.set(x, this.terrain.sampleHeight(x, z), z);
        if (imperfect) {
            group.rotation.set((this.rand(x, z, 1) - 0.5) * 0.04, (this.rand(x, z, 2) - 0.5) * 0.08, (this.rand(x, z, 3) - 0.5) * 0.04);
            group.scale.setScalar(0.98 + this.rand(x, z, 4) * 0.04);
        }
        this.root.add(group);
        this.batches.set(group, new Map());
        return group;
    }

    private part(group: THREE.Group, material: THREE.MeshStandardMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, geometry: THREE.BufferGeometry = this.box, shadow = true): void {
        const batches = this.batches.get(group)!;
        const key = `${material.id}:${geometry.id}:${shadow}`;
        let batch = batches.get(key);
        if (!batch) {
            batch = { geometry, material, matrices: [], shadow };
            batches.set(key, batch);
        }
        this.transform.position.set(x, y, z);
        this.transform.rotation.set(rx, ry, rz);
        this.transform.scale.set(sx, sy, sz);
        this.transform.updateMatrix();
        batch.matrices.push(this.transform.matrix.clone());
    }

    private ground(group: THREE.Group, x: number, z: number): number {
        return this.terrain.sampleHeight(group.position.x + x, group.position.z + z) - group.position.y;
    }

    public build(): void {
        if (this.built || this.disposed) return;
        this.built = true;
        const wood = this.material(0x513623, { roughness: 0.9 });
        const roof = this.material(0x34352d, { roughness: 0.95 });
        const stone = this.material(0x847a64);
        const moss = this.material(0x4d5b3a);
        const warm = this.material(0xd8c9a0, { emissive: 0xffb95e, emissiveIntensity: 0.3, roughness: 0.8 });
        this.buildShrine(wood, roof, stone, moss, warm);
        this.buildHamlet(wood, roof, warm);
        this.buildBattlefield(wood, stone, moss);
        this.buildBridge(stone, moss);
        this.buildBamboo();
        this.buildPaths();
        this.root.updateMatrixWorld(true);
        for (const [group, batches] of this.batches) {
            for (const batch of batches.values()) {
                const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.matrices.length);
                batch.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
                mesh.instanceMatrix.needsUpdate = true;
                mesh.computeBoundingSphere();
                mesh.receiveShadow = true;
                group.add(mesh);
                if (batch.shadow) this.casters.push({ mesh, center: group.position.clone() });
            }
        }
        this.batches.clear();
        this.scene.add(this.root);
    }

    private buildShrine(wood: THREE.MeshStandardMaterial, roof: THREE.MeshStandardMaterial, stone: THREE.MeshStandardMaterial, moss: THREE.MeshStandardMaterial, warm: THREE.MeshStandardMaterial): void {
        const hall = this.anchor(-70, 6);
        const red = this.material(0x9c4934, { roughness: 0.85 });
        for (let i = 0; i < 3; i++) this.part(hall, stone, 0, 0.25 + i * 0.45, 0, 10 - i, 0.5, 8 - i);
        for (const x of [-2.5, 2.5]) {
            for (const z of [-2, 2]) this.part(hall, wood, x, 3, z, 0.28, 3.4, 0.28);
        }
        this.part(hall, wood, 0, 2.65, -2, 5, 2.7, 0.16);
        this.part(hall, wood, -2.5, 2.65, 0, 0.16, 2.7, 4);
        this.part(hall, wood, 2.5, 2.65, 0, 0.16, 2.7, 4);
        this.part(hall, wood, 0, 4.5, 2, 5.5, 0.3, 0.3);
        for (let layer = 0; layer < 3; layer++) {
            for (const side of [-1, 1]) {
                this.part(hall, roof, side * (2.1 - layer * 0.65), 4.7 + layer * 0.36, 0, 2.6 - layer * 0.4, 0.18, 5.4 - layer * 0.2, 0, 0, -side * (0.12 + layer * 0.09));
            }
        }
        this.part(hall, roof, 0, 5.65, 0, 0.4, 0.2, 5.3);
        const grounds = this.anchor(-70, 6, false);
        for (let i = 0; i < 5; i++) {
            const z = 4 + i * 0.8;
            const bottom = this.ground(grounds, 0, z) - 0.15;
            const top = Math.max(bottom + 0.2, 1.3 - i * 0.24);
            this.part(grounds, stone, 0, (bottom + top) / 2, z, 3.6, top - bottom, 0.86);
            if (i % 3 === 0) this.part(grounds, moss, -1, top + 0.015, z, 0.65, 0.025, 0.4, 0, 0.1, 0, this.box, false);
        }
        const gate = this.anchor(-70, -2);
        for (const x of [-2.4, 2.4]) {
            const h = this.ground(gate, x, 0);
            this.part(gate, stone, x, h + 0.18, 0, 0.6, 0.36, 0.6);
            this.part(gate, red, x, h + 2.4, 0, 0.32, 4.8, 0.32);
        }
        this.part(gate, red, 0, 4, 0, 5.4, 0.26, 0.32);
        this.part(gate, red, 0, 4.85, 0, 6.2, 0.3, 0.5);
        this.part(gate, roof, 0, 5.1, 0, 6.7, 0.16, 0.7);
        for (const [x, z] of [[-4, 3], [5, -3]]) {
            const h = this.ground(grounds, x, z);
            const tilt = (this.rand(x, z, 30) - 0.5) * 0.08;
            this.part(grounds, stone, x, h + 0.5, z, 0.35, 1, 0.35, tilt);
            this.part(grounds, stone, x, h + 1.1, z, 0.7, 0.16, 0.7, tilt);
            this.part(grounds, warm, x, h + 1.35, z, 0.28, 0.32, 0.28, tilt, 0, 0, this.box, false);
            this.part(grounds, stone, x, h + 1.6, z, 0.8, 0.16, 0.8, tilt);
        }
        this.bellPivot.position.set(0, 4.3, 1.2);
        const bronze = this.material(0x6f5a30, { roughness: 0.5, metalness: 0.6 });
        const bell = new THREE.Mesh(this.geometry(new THREE.CylinderGeometry(0.4, 0.55, 0.8, 12, 1, true)), bronze);
        bell.position.y = -0.55;
        const rim = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(0.55, 0.055, 6, 16)), bronze);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = -0.95;
        this.bellPivot.add(bell, rim);
        hall.add(this.bellPivot);
        for (const mesh of [bell, rim]) this.casters.push({ mesh, center: hall.position.clone() });
    }

    private buildHamlet(wood: THREE.MeshStandardMaterial, roof: THREE.MeshStandardMaterial, warm: THREE.MeshStandardMaterial): void {
        for (const [cx, cz, small] of [[55, -55, 0], [63, -49, 1]]) {
            const house = this.anchor(cx, cz);
            const w = small ? 2 : 3.5;
            const d = small ? 1.5 : 2.5;
            this.part(house, wood, 0, 0.2, 0, w * 2 + 0.5, 0.4, d * 2 + 0.5);
            for (const x of [-w, 0, w]) {
                for (const z of [-d, d]) this.part(house, wood, x, 1.9, z, 0.24, 3.4, 0.24);
            }
            for (const z of [-d, d]) this.part(house, wood, 0, 3.5, z, w * 2 + 0.5, 0.25, 0.3);
            this.part(house, wood, 0, 1.8, -d, w * 2, 2.8, 0.12);
            for (const x of [-w, w]) this.part(house, wood, x, 1.8, 0, 0.12, 2.8, d * 2);
            for (const side of [-1, 1]) {
                this.part(house, roof, side * w * 0.5, 3.95, 0, w + 1, 0.18, d * 2 + 1, 0, 0, -side * 0.28);
            }
            this.part(house, roof, small ? -0.7 : 0, 4.52, 0, small ? 1.5 : 2, 0.16, d * 2 + 1.2, small ? 0.04 : 0);
            if (small) this.part(house, roof, 1.4, 0.5, 2, 0.8, 0.12, 1.3, 0.15, 0.3, 0.2);
            for (const x of [-w * 0.55, w * 0.55]) this.part(house, warm, x, 1.9, -d - 0.08, w * 0.55, 1.3, 0.045);
            if (!small) {
                this.part(house, wood, 0, 3.2, d + 0.7, w * 2 + 1, 0.035, 0.035);
                for (let i = 0; i < 12; i++) {
                    const x = -3.4 + i * 0.62;
                    const sag = Math.sin(i / 11 * Math.PI) * 0.35;
                    this.part(house, wood, x, 3.05 - sag / 2, d + 0.7, 0.025, 0.3 + sag, 0.025);
                    this.part(house, warm, x, 2.75 - sag, d + 0.7, 0.22, 0.32, 0.22, 0, 0, (this.rand(cx, i, 4) - 0.5) * 0.08);
                }
            }
        }
        const fields = this.anchor(48, -48, false);
        const earth = this.material(0x5f4b33);
        this.water = this.material(0x5a7d6a, { roughness: 0.15, metalness: 0.1, emissive: 0x24402f, emissiveIntensity: 0.12 });
        for (let i = 0; i < 4; i++) {
            const x = -i * 4.5, z = i * 4;
            const bottom = this.ground(fields, x, z) - 0.1;
            const top = bottom + 0.5 + i * 0.25;
            this.part(fields, earth, x, (bottom + top) / 2, z, 8.2, top - bottom, 3.8, 0, (this.rand(x, z, 7) - 0.5) * 0.04);
            this.part(fields, this.water, x, top + 0.025, z, 7.7, 0.05, 3.25, 0, 0, 0, this.box, false);
        }
    }

    private buildBattlefield(wood: THREE.MeshStandardMaterial, stone: THREE.MeshStandardMaterial, moss: THREE.MeshStandardMaterial): void {
        const field = this.anchor(0, 78, false);
        const rust = this.material(0x5d5348, { roughness: 1 });
        const cloth = this.material(0x6e4438);
        for (let i = 0; i < 12; i++) {
            const x = (this.rand(0, 78, i + 1) - 0.5) * 24;
            const z = (this.rand(0, 78, i + 20) - 0.5) * 24;
            const h = this.ground(field, x, z);
            const tilt = (this.rand(x, z, 1) - 0.5) * 0.32;
            const height = 1.2 + this.rand(x, z, 2) * 0.4;
            this.part(field, rust, x, h + height / 2 - 0.1, z, 0.065, height, 0.025, tilt, i, tilt);
            this.part(field, rust, x - Math.sin(tilt) * height * 0.4, h + height * 0.8, z, 0.28, 0.055, 0.07, tilt, i, tilt);
        }
        for (let i = 0; i < 6; i++) {
            const x = (this.rand(0, 78, i + 40) - 0.5) * 26;
            const z = (this.rand(0, 78, i + 50) - 0.5) * 26;
            const h = this.ground(field, x, z);
            const height = 1 + this.rand(x, z, 3) * 1.8;
            const tilt = (this.rand(x, z, 4) - 0.5) * 0.3;
            this.part(field, wood, x, h + height / 2, z, 0.08, height, 0.08, tilt, 0, tilt);
            this.part(field, wood, x + 0.6, h + 0.1, z + 0.5, 0.08, 1.1, 0.08, 1.48, i, tilt);
            this.part(field, cloth, x + 0.3, h + height - 0.4, z, 0.55, 0.6, 0.025, tilt, i * 0.3, tilt);
        }
        for (let i = 0; i < 9; i++) {
            const x = (this.rand(0, 78, i + 60) - 0.5) * 26;
            const z = (this.rand(0, 78, i + 70) - 0.5) * 26;
            const h = this.ground(field, x, z);
            for (let j = 0; j < 3; j++) {
                const size = 0.5 - j * 0.1;
                const dx = (this.rand(x, z, j) - 0.5) * 0.16;
                this.part(field, stone, x + dx, h + 0.25 + j * 0.34, z, size, size * 0.65, size, 0.04 * Math.sin(i), i + j, 0.04 * Math.cos(i), this.stoneShape);
                if ((i * 3 + j) % 3 === 0) this.part(field, moss, x + dx, h + 0.25 + j * 0.34 + size * 0.55, z, size * 0.8, 0.035, size * 0.7, 0, i, 0, this.box, false);
            }
        }
    }

    private buildBridge(stone: THREE.MeshStandardMaterial, moss: THREE.MeshStandardMaterial): void {
        const bridge = this.anchor(70, 10, false);
        const bed = this.material(0x766a53);
        for (let i = -4; i <= 4; i++) {
            const z = i * 3;
            const h = this.ground(bridge, 0, z);
            this.part(bridge, bed, 0, h + 0.015, z, 3.5, 0.03, 3.1, 0, 0, 0, this.box, false);
            for (const side of [-1, 1]) this.part(bridge, stone, side * 1.8, this.ground(bridge, side * 1.8, z) + 0.15, z, 0.5, 0.3, 0.7, 0.04, i, 0.04, this.stoneShape);
        }
        for (const i of [-1, 0, 1]) {
            const x = i * 3;
            const h = this.ground(bridge, x, 0);
            const y = h + (i === 0 ? 1.55 : 0.9);
            const tilt = -i * 0.34;
            this.part(bridge, stone, x, y, 0, 3.2, 0.35, 3.4, 0, 0, tilt);
            for (const z of [-1.55, 1.55]) {
                this.part(bridge, stone, x, y + 0.55, z, 0.18, 1.1, 0.18, 0.02);
                this.part(bridge, stone, x, y + 1.1, z, 3.2, 0.14, 0.18, 0, 0, tilt);
            }
            if (i !== 0) this.part(bridge, stone, x, h + 0.3, 0, 0.8, 0.6, 3);
            if (i === 0) this.part(bridge, moss, x, y + 0.195, 0.7, 0.65, 0.03, 0.55, 0, 0.2, 0, this.box, false);
        }
    }

    private buildBamboo(): void {
        const grove = this.anchor(0, -76, false);
        const bamboo = this.material(0x505738);
        const leaves = this.material(0x465236);
        const cylinder = this.geometry(new THREE.CylinderGeometry(0.1, 0.14, 1, 5));
        const crown = this.geometry(new THREE.IcosahedronGeometry(1, 0));
        for (let i = 0; i < 64; i++) {
            const angle = i * 2.399963;
            const radius = 3 + this.rand(0, -76, i) * 11;
            const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
            const h = this.ground(grove, x, z);
            const height = 7 + this.rand(x, z, 3) * 6;
            const tilt = (this.rand(x, z, 4) - 0.5) * 0.08;
            this.part(grove, bamboo, x, h + height / 2, z, 1, height, 1, tilt, angle, tilt, cylinder);
            this.part(grove, leaves, x, h + height - 0.6, z, 1.3, 0.65, 1.6, tilt, angle, tilt, crown);
        }
    }

    private buildPaths(): void {
        const path = this.anchor(0, 0, false);
        const dirt = this.material(0x8a7355);
        const routes = ROUTES;
        for (const route of routes) {
            for (let j = 1; j < route.length; j++) {
                const [ax, az] = route[j - 1], [bx, bz] = route[j];
                const length = Math.hypot(bx - ax, bz - az);
                const count = Math.ceil(length / 4);
                for (let i = 0; i < count; i++) {
                    const t = (i + 0.5) / count;
                    const x = THREE.MathUtils.lerp(ax, bx, t), z = THREE.MathUtils.lerp(az, bz, t);
                    const half = 0.5 / count;
                    const a = this.terrain.sampleHeight(THREE.MathUtils.lerp(ax, bx, t - half), THREE.MathUtils.lerp(az, bz, t - half));
                    const b = this.terrain.sampleHeight(THREE.MathUtils.lerp(ax, bx, t + half), THREE.MathUtils.lerp(az, bz, t + half));
                    this.part(path, dirt, x, this.terrain.sampleHeight(x, z) + 0.02, z, 2.4, 0.035, length / count + 0.15, -Math.atan2(b - a, length / count), Math.atan2(bx - ax, bz - az), 0, this.box, false);
                }
            }
        }
    }

    public getBellPosition(): THREE.Vector3 {
        this.root.updateMatrixWorld(true);
        return this.bellPivot.getWorldPosition(new THREE.Vector3());
    }

    public ringBell(): void {
        if (!this.built || this.disposed) return;
        this.bellTime = 0;
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('bell-rung'));
    }

    public get isRinging(): boolean {
        return this.bellTime < 4;
    }

    public update(playerPos: THREE.Vector3, dt: number): void {
        if (!this.built || this.disposed || !Number.isFinite(dt) || dt < 0) return;
        this.elapsed += dt;
        this.bellTime = Math.min(4, this.bellTime + dt);
        this.bellPivot.rotation.z = this.isRinging ? Math.sin(this.bellTime * 7.5) * 0.35 * Math.exp(-this.bellTime) * (1 - this.bellTime / 4) : 0;
        if (this.water) this.water.emissiveIntensity = 0.12 + (Math.sin(this.elapsed * 1.2) + 1) * 0.06;
        for (const { mesh, center } of this.casters) mesh.castShadow = Math.hypot(playerPos.x - center.x, playerPos.z - center.z) < 80;
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.bellTime = 4;
        this.scene.remove(this.root);
        this.root.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose(); });
        for (const geometry of this.geometries) geometry.dispose();
        for (const material of this.materials) material.dispose();
        this.geometries.clear();
        this.materials.clear();
        this.batches.clear();
        this.casters.length = 0;
        this.root.clear();
    }
}

/** Worn footpaths from the courtyard (x, z waypoints). Also drawn on the map. */
export const ROUTES: number[][][] = [[[0, -10], [-4, -26], [-38, -24], [-70, -2]], [[10, 0], [28, -3], [44, -24], [55, -51]]];
