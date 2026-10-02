import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';
import { BilletMesh } from './BilletMesh';
import { SteamSystem } from './ForgeParticles';
import { AudioManager } from '../core/AudioManager';

export class QuenchInteraction {
    private scene: THREE.Scene;
    private billet: BilletMesh;
    private steam: SteamSystem;
    private isQuenching: boolean = false;
    
    constructor(scene: THREE.Scene, billet: BilletMesh, steam: SteamSystem) {
        this.scene = scene;
        this.billet = billet;
        this.steam = steam;
    }
    
    public update(dt: number, input: InputSystem): void {
        if (input.isMouseDown && !this.isQuenching) {
            this.isQuenching = true;
            this.billet.position.set(3, 0.4, -1);
            this.steam.spawn(new THREE.Vector3(3, 0.6, -1), 100, {
                velocity: new THREE.Vector3(0, 1, 0),
                color: new THREE.Color(0.8, 0.8, 0.8),
                size: 0.2
            });
            AudioManager.getInstance().play('sizzle');
            
            setTimeout(() => {
                this.billet.setTemperature(20);
                this.isQuenching = false;
            }, 1000);
        }
    }
}
