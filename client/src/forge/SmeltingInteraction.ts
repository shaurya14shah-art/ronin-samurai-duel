import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';

export class SmeltingInteraction {
    private scene: THREE.Scene;
    private temperature: number = 20;
    private isBellowsActive: boolean = false;
    
    constructor(scene: THREE.Scene) {
        this.scene = scene;
    }
    
    public update(dt: number, input: InputSystem): void {
        if (input.isMouseDown) {
            this.isBellowsActive = true;
            this.temperature += dt * 100;
        } else {
            this.isBellowsActive = false;
            this.temperature -= dt * 20;
        }
        this.temperature = Math.max(20, Math.min(this.temperature, 1500));
    }
    
    public getTemperature(): number {
        return this.temperature;
    }
}
