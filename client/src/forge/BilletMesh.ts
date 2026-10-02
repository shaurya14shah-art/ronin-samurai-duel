import * as THREE from 'three';

export class BilletMesh extends THREE.Group {
    private width: number = 8;
    private height: number = 4;
    private length: number = 32;
    private controlPoints: Float32Array;
    private temperatures: Float32Array;
    private hardness: Float32Array;
    
    private geometry: THREE.BufferGeometry;
    private material: THREE.MeshStandardMaterial;
    private mesh: THREE.Mesh;
    
    constructor() {
        super();
        
        const numPoints = this.width * this.height * this.length;
        this.controlPoints = new Float32Array(numPoints * 3);
        this.temperatures = new Float32Array(numPoints);
        this.hardness = new Float32Array(numPoints);
        
        // Initialize control points as a rectangular block
        let i = 0;
        for (let z = 0; z < this.length; z++) {
            for (let y = 0; y < this.height; y++) {
                for (let x = 0; x < this.width; x++) {
                    const idx = i * 3;
                    this.controlPoints[idx] = (x - this.width / 2) * 0.05;
                    this.controlPoints[idx + 1] = (y - this.height / 2) * 0.05;
                    this.controlPoints[idx + 2] = (z - this.length / 2) * 0.05;
                    this.temperatures[i] = 20; // Ambient temp
                    this.hardness[i] = 0.5;
                    i++;
                }
            }
        }
        
        this.geometry = new THREE.BufferGeometry();
        this.material = new THREE.MeshStandardMaterial({
            color: 0x333333,
            metalness: 0.9,
            roughness: 0.4,
            emissive: 0x000000,
            emissiveIntensity: 0
        });
        
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.add(this.mesh);
        
        this.rebuildGeometry();
    }
    
    public setTemperature(temp: number): void {
        for (let i = 0; i < this.temperatures.length; i++) {
            this.temperatures[i] = temp;
        }
        this.updateEmissive();
    }
    
    private updateEmissive(): void {
        const avgTemp = this.temperatures.reduce((a, b) => a + b, 0) / this.temperatures.length;
        
        if (avgTemp > 1200) {
            this.material.emissive.setRGB(0.95, 0.9, 0.7);
            this.material.emissiveIntensity = 2.0;
        } else if (avgTemp > 1000) {
            this.material.emissive.setRGB(0.95, 0.6, 0.2);
            this.material.emissiveIntensity = 1.5;
        } else if (avgTemp > 800) {
            this.material.emissive.setRGB(0.9, 0.3, 0.1);
            this.material.emissiveIntensity = 1.0;
        } else if (avgTemp > 600) {
            this.material.emissive.setRGB(0.5, 0.1, 0.05);
            this.material.emissiveIntensity = 0.5;
        } else {
            this.material.emissive.setHex(0x000000);
            this.material.emissiveIntensity = 0;
        }
    }
    
    public applyStrike(position: THREE.Vector3, force: number, direction: THREE.Vector3, temperature: number): void {
        // Find nearest control points and deform them
        const localPos = this.mesh.worldToLocal(position.clone());
        let hit = false;
        
        for (let i = 0; i < this.controlPoints.length / 3; i++) {
            const idx = i * 3;
            const pt = new THREE.Vector3(
                this.controlPoints[idx],
                this.controlPoints[idx + 1],
                this.controlPoints[idx + 2]
            );
            
            const dist = pt.distanceTo(localPos);
            if (dist < 0.2) {
                // Deform based on force and distance
                const effect = force * (1.0 - dist / 0.2) * (temperature / 1200); // Hotter = easier to deform
                pt.add(direction.clone().multiplyScalar(effect * 0.05));
                
                this.controlPoints[idx] = pt.x;
                this.controlPoints[idx + 1] = pt.y;
                this.controlPoints[idx + 2] = pt.z;
                hit = true;
            }
        }
        
        if (hit) {
            this.rebuildGeometry();
        }
    }
    
    private rebuildGeometry(): void {
        const vertices = [];
        const normals = [];
        const uvs = [];
        
        const tempGeo = new THREE.BoxGeometry(
            this.width * 0.05,
            this.height * 0.05,
            this.length * 0.05,
            this.width - 1,
            this.height - 1,
            this.length - 1
        );
        
        const posAttribute = tempGeo.attributes.position;
        for (let i = 0; i < posAttribute.count; i++) {
            const x = posAttribute.getX(i);
            const y = posAttribute.getY(i);
            const z = posAttribute.getZ(i);
            
            vertices.push(x, y, z);
            normals.push(0, 1, 0); // Placeholder normal
            uvs.push(0, 0);
        }
        
        this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        this.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        
        if (tempGeo.index) {
            this.geometry.setIndex(tempGeo.index);
        }
        this.geometry.computeVertexNormals();
    }
    
    public getBladeProfile(): any {
        return {}; // For UI
    }
    
    public getMesh(): THREE.Mesh {
        return this.mesh;
    }
}
