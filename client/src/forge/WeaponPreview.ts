import * as THREE from 'three';

export class WeaponPreview {
    private scene: THREE.Scene;
    private previewGroup: THREE.Group;
    
    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.previewGroup = new THREE.Group();
        this.previewGroup.position.set(0, 1.5, 0);
        this.scene.add(this.previewGroup);
    }
    
    public update(dt: number): void {
        this.previewGroup.rotation.y += dt;
    }
}
