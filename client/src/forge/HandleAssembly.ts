import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';

export class HandleAssembly {
    private scene: THREE.Scene;
    private handleMesh: THREE.Mesh;
    
    constructor(scene: THREE.Scene) {
        this.scene = scene;
        
        const geo = new THREE.CylinderGeometry(0.05, 0.05, 0.3);
        const mat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
        this.handleMesh = new THREE.Mesh(geo, mat);
        this.handleMesh.position.set(4, 1.2, -5);
        this.scene.add(this.handleMesh);
    }
    
    public update(dt: number, input: InputSystem): void {
        this.handleMesh.rotation.y += dt * 0.5;
    }
}
