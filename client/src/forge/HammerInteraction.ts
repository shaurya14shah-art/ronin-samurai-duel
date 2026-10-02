import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';
import { BilletMesh } from './BilletMesh';
import { SparkSystem } from './ForgeParticles';
import { AudioManager } from '../core/AudioManager';

export class HammerInteraction {
    private hammerMesh: THREE.Mesh;
    private scene: THREE.Scene;
    private billet: BilletMesh;
    private sparks: SparkSystem;
    
    private isCharging: boolean = false;
    private chargeAmount: number = 0;
    
    constructor(scene: THREE.Scene, billet: BilletMesh, sparks: SparkSystem) {
        this.scene = scene;
        this.billet = billet;
        this.sparks = sparks;
        
        const geo = new THREE.CylinderGeometry(0.1, 0.1, 0.4);
        geo.rotateZ(Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8 });
        this.hammerMesh = new THREE.Mesh(geo, mat);
        this.hammerMesh.position.set(0, 2, 0);
        this.scene.add(this.hammerMesh);
    }
    
    public update(dt: number, input: InputSystem, camera: THREE.Camera): void {
        // Move hammer with mouse
        const intersect = input.raycast([this.billet.getMesh(), this.scene]);
        let targetY = 1.2;
        let targetPos = new THREE.Vector3(0, 1.2, 0);
        
        if (intersect.length > 0) {
            targetPos.copy(intersect[0].point);
            targetPos.y += 0.5;
        }
        
        if (input.isMouseDown) {
            this.isCharging = true;
            this.chargeAmount += dt * 2;
            this.chargeAmount = Math.min(this.chargeAmount, 1);
            targetPos.y += this.chargeAmount;
        } else if (this.isCharging && input.isMouseJustReleased) {
            // Strike
            this.strike(targetPos, this.chargeAmount);
            this.isCharging = false;
            this.chargeAmount = 0;
        }
        
        this.hammerMesh.position.lerp(targetPos, dt * 10);
    }
    
    private strike(pos: THREE.Vector3, force: number): void {
        pos.y -= 0.5; // ground hit point
        this.billet.applyStrike(pos, force * 10, new THREE.Vector3(0, -1, 0), 1000);
        
        // Spawn sparks
        this.sparks.spawn(pos, 20 * force, {
            velocity: new THREE.Vector3(0, 2, 0),
            color: new THREE.Color(1, 0.8, 0.2),
            size: 0.05
        });
        
        AudioManager.getInstance().play('hammer_hit', pos);
    }
}
