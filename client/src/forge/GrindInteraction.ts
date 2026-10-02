import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';
import { SparkSystem } from './ForgeParticles';
import { AudioManager } from '../core/AudioManager';

export class GrindInteraction {
    private wheelMesh: THREE.Mesh;
    private scene: THREE.Scene;
    private sparks: SparkSystem;
    
    constructor(scene: THREE.Scene, sparks: SparkSystem) {
        this.scene = scene;
        this.sparks = sparks;
        
        const geo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32);
        geo.rotateZ(Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 1 });
        this.wheelMesh = new THREE.Mesh(geo, mat);
        this.wheelMesh.position.set(-4, 1, 1);
        this.scene.add(this.wheelMesh);
    }
    
    public update(dt: number, input: InputSystem): void {
        this.wheelMesh.rotation.x += dt * 10;
        
        if (input.isMouseDown) {
            this.sparks.spawn(new THREE.Vector3(-3.5, 1, 1), 10, {
                velocity: new THREE.Vector3(2, -1, 0),
                color: new THREE.Color(1, 1, 0.8),
                size: 0.02
            });
        }
    }
}
