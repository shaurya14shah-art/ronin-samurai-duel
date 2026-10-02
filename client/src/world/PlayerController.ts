import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';

export class PlayerController {
    private camera: THREE.PerspectiveCamera;
    private playerMesh!: THREE.Mesh;
    private position: THREE.Vector3 = new THREE.Vector3(0, 1, 0);
    private speed: number = 5.0;
    private sprintMultiplier: number = 2.0;
    private velocity: THREE.Vector3 = new THREE.Vector3();
    private wasSprinting: boolean = false;

    private stats = {
        strength: 5,
        agility: 5,
        vitality: 5
    };

    constructor(camera: THREE.PerspectiveCamera) {
        this.camera = camera;
    }

    public getStats() {
        return this.stats;
    }

    public getPosition(): THREE.Vector3 {
        return this.position;
    }

    public async init(scene: THREE.Scene): Promise<void> {
        
        // Player mesh
        const geometry = new THREE.CapsuleGeometry(0.5, 1, 4, 8);
        const material = new THREE.MeshStandardMaterial({ color: 0xaa2222 });
        this.playerMesh = new THREE.Mesh(geometry, material);
        this.playerMesh.position.copy(this.position);
        this.playerMesh.castShadow = true;
        scene.add(this.playerMesh);
    }

    public handleInput(inputSystem: InputSystem): void {
        const moveDir = new THREE.Vector3();
        if (inputSystem.isKeyPressed('KeyW')) moveDir.z -= 1;
        if (inputSystem.isKeyPressed('KeyS')) moveDir.z += 1;
        if (inputSystem.isKeyPressed('KeyA')) moveDir.x -= 1;
        if (inputSystem.isKeyPressed('KeyD')) moveDir.x += 1;

        if (moveDir.lengthSq() > 0) {
            moveDir.normalize();
        }

        const isSprinting = inputSystem.isKeyPressed('ShiftLeft');
        if (moveDir.lengthSq() > 0) {
            if (isSprinting && !this.wasSprinting) {
                // this.room?.send('action', { type: 'sprint', active: true });
                console.log("Action: sprint true");
            } 
        }
        
        if (!isSprinting && this.wasSprinting) {
            // this.room?.send('action', { type: 'sprint', active: false });
            console.log("Action: sprint false");
        }
        
        this.wasSprinting = isSprinting;

        // Apply movement speed
        const currentSpeed = isSprinting ? this.speed * this.sprintMultiplier : this.speed;
        this.velocity.copy(moveDir).multiplyScalar(currentSpeed);

        if (inputSystem.isMouseJustPressed) {
            // this.room?.send('action', { type: 'attack' });
            this.stats.strength += 0.5;
            this.stats.vitality -= 0.1; // attacking drains a bit of vitality conceptually
            console.log("Action: attack (Strength+", this.stats.strength, ")");
        }
    }

    public update(dt: number): void {
        this.position.addScaledVector(this.velocity, dt);
        this.playerMesh.position.copy(this.position);
        
        // Passive stat growth based on movement
        if (this.velocity.lengthSq() > 0) {
            if (this.wasSprinting) {
                this.stats.agility += 0.05 * dt;
                this.stats.vitality += 0.02 * dt;
            } else {
                this.stats.vitality += 0.01 * dt;
            }
        }
        
        // Simple camera follow (third person-ish overhead)
        this.camera.position.set(this.position.x, this.position.y + 8, this.position.z + 12);
        this.camera.lookAt(this.position);
    }
}
