import * as THREE from 'three';

/**
 * Additive ribbon slash trail that connects blade base and tip points in 3D space,
 * producing visceral, hyper-realistic anime/cinema sword arcs.
 */
export class Trail {
    public mesh: THREE.Mesh;
    private pts: { b: THREE.Vector3; t: THREE.Vector3; age: number }[] = [];
    private max = 18;
    private fade: number;
    private col: THREE.Color;
    private geo: THREE.BufferGeometry;

    constructor(parent: THREE.Object3D, color = 0xd4ecff, fade = 0.12, max = 18) {
        this.fade = fade;
        this.max = max;
        this.col = new THREE.Color(color);

        const pos = new Float32Array(max * 2 * 3);
        const colArr = new Float32Array(max * 2 * 3);
        const uv = new Float32Array(max * 2 * 2);
        const idx: number[] = [];

        for (let i = 0; i < max - 1; i++) {
            const a = i * 2;
            const b = i * 2 + 1;
            const c = (i + 1) * 2;
            const d = (i + 1) * 2 + 1;
            idx.push(a, b, c, b, d, c);
        }

        this.geo = new THREE.BufferGeometry();
        this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        this.geo.setIndex(idx);

        this.mesh = new THREE.Mesh(
            this.geo,
            new THREE.MeshBasicMaterial({
                vertexColors: true,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
                fog: false,
            })
        );
        this.mesh.frustumCulled = false;
        parent.add(this.mesh);
        this.mesh.visible = false;
    }

    public clear(): void {
        this.pts.length = 0;
        this.mesh.visible = false;
    }

    public setColor(hex: number | string): void {
        this.col.set(hex as any);
    }

    public push(b: THREE.Vector3, t: THREE.Vector3): void {
        this.pts.unshift({ b: b.clone(), t: t.clone(), age: 0 });
        if (this.pts.length > this.max) this.pts.pop();
    }

    public update(dt: number): void {
        for (const p of this.pts) p.age += dt;
        while (this.pts.length && this.pts[this.pts.length - 1].age > this.fade * 2.2) {
            this.pts.pop();
        }

        const n = this.pts.length;
        this.mesh.visible = n > 1;
        if (!this.mesh.visible) return;

        const pos = this.geo.attributes.position as THREE.BufferAttribute;
        const col = this.geo.attributes.color as THREE.BufferAttribute;
        const uv = this.geo.attributes.uv as THREE.BufferAttribute;

        for (let i = 0; i < n; i++) {
            const p = this.pts[i];
            const k = Math.exp(-p.age / this.fade);
            const edge = i === 0 ? 1.25 : 1;

            pos.setXYZ(i * 2, p.b.x, p.b.y, p.b.z);
            pos.setXYZ(i * 2 + 1, p.t.x, p.t.y, p.t.z);
            uv.setXY(i * 2, 0.05, i / n);
            uv.setXY(i * 2 + 1, 0.95, i / n);

            for (const o of [0, 1]) {
                const f = k * edge * (o ? 0.9 : 0.35);
                col.setXYZ(i * 2 + o, this.col.r * f, this.col.g * f, this.col.b * f);
            }
        }

        pos.needsUpdate = true;
        col.needsUpdate = true;
        uv.needsUpdate = true;
    }

    public dispose(): void {
        this.geo.dispose();
        if (Array.isArray(this.mesh.material)) {
            this.mesh.material.forEach(m => m.dispose());
        } else {
            this.mesh.material.dispose();
        }
        if (this.mesh.parent) {
            this.mesh.parent.remove(this.mesh);
        }
    }
}
