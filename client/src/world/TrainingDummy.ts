import * as THREE from 'three';

export class TrainingDummy extends THREE.Group {
    private head: THREE.Mesh;
    private body: THREE.Mesh;
    
    private maxHealth: number = 100;
    private currentHealth: number = 100;
    private isDead: boolean = false;
    
    // Visual feedback
    private originalHeadColor: THREE.Color;
    private originalBodyColor: THREE.Color;
    private headMaterial: THREE.MeshStandardMaterial;
    private bodyMaterial: THREE.MeshStandardMaterial;
    private flashTimer: number = 0;
    private isFlashing: boolean = false;
    
    // Knockback & spring recoil
    private velocity: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    private drag: number = 10.0; // Knockback drag
    private basePosition: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    private wobbleAmp = 0;
    private wobbleTime = 0;

    constructor() {
        super();
        
        // Materials
        this.originalHeadColor = new THREE.Color(0xd2b48c); // Tan
        this.originalBodyColor = new THREE.Color(0x8b4513); // SaddleBrown
        
        this.headMaterial = new THREE.MeshStandardMaterial({ color: this.originalHeadColor.getHex() });
        this.bodyMaterial = new THREE.MeshStandardMaterial({ color: this.originalBodyColor.getHex() });
        
        // Body (Cylinder)
        const bodyGeo = new THREE.CylinderGeometry(0.3, 0.3, 1.5, 16);
        this.body = new THREE.Mesh(bodyGeo, this.bodyMaterial);
        this.body.position.y = 0.75;
        this.body.castShadow = true;
        this.body.receiveShadow = true;
        
        // Head (Sphere)
        const headGeo = new THREE.SphereGeometry(0.25, 16, 16);
        this.head = new THREE.Mesh(headGeo, this.headMaterial);
        this.head.position.y = 1.65;
        this.head.castShadow = true;
        this.head.receiveShadow = true;
        
        this.add(this.body);
        this.add(this.head);
    }
    
    public setPosition(x: number, y: number, z: number): void {
        this.position.set(x, y, z);
        this.basePosition.copy(this.position);
    }

    public takeDamage(amount: number, hitDirection?: THREE.Vector3, knockbackForce: number = 5): void {
        if (this.isDead) return;
        
        this.currentHealth -= amount;
        this.wobbleAmp = 0.42;
        this.wobbleTime = 0;
        
        // Flash bright white then crimson
        this.flashRed();
        
        // Apply knockback
        if (hitDirection && hitDirection.lengthSq() > 0) {
            const force = hitDirection.clone().normalize().multiplyScalar(knockbackForce);
            this.velocity.add(force);
        }
        
        if (this.currentHealth <= 0) {
            this.die();
        }
    }
    
    private flashRed(): void {
        this.headMaterial.color.setHex(0xffffff);
        this.bodyMaterial.color.setHex(0xff2222);
        this.headMaterial.emissive.setHex(0xffffff);
        this.bodyMaterial.emissive.setHex(0xdd1111);
        this.isFlashing = true;
        this.flashTimer = 0.22;
    }
    
    private resetColor(): void {
        this.headMaterial.color.copy(this.originalHeadColor);
        this.bodyMaterial.color.copy(this.originalBodyColor);
        this.headMaterial.emissive.setHex(0x000000);
        this.bodyMaterial.emissive.setHex(0x000000);
        this.isFlashing = false;
    }
    
    private die(): void {
        this.isDead = true;
        this.currentHealth = 0;
        
        // Tip over backwards
        this.rotation.x = Math.PI / 2;
        this.position.y = 0.3; // Lower to ground
        
        // Make grey
        this.headMaterial.color.setHex(0x555555);
        this.bodyMaterial.color.setHex(0x555555);
        this.headMaterial.emissive.setHex(0x000000);
        this.bodyMaterial.emissive.setHex(0x000000);
    }
    
    public update(dt: number): void {
        if (this.isDead) return;
        
        // Handle flashing timer
        if (this.isFlashing) {
            this.flashTimer -= dt;
            if (this.flashTimer <= 0) {
                this.resetColor();
            } else if (this.flashTimer <= 0.11) {
                this.headMaterial.color.setHex(0xff2222);
                this.headMaterial.emissive.setHex(0xcc1111);
            }
        }
        
        // Handle knockback physics
        if (this.velocity.lengthSq() > 0.001) {
            const movement = this.velocity.clone().multiplyScalar(dt);
            this.position.add(movement);
            
            const dragForce = this.velocity.clone().multiplyScalar(this.drag * dt);
            this.velocity.sub(dragForce);
        } else {
            this.velocity.set(0, 0, 0);
            this.position.lerp(this.basePosition, dt * 5);
        }

        // Spring wobble recoil
        if (this.wobbleAmp > 0.005) {
            this.wobbleTime += dt;
            this.rotation.x = -Math.sin(this.wobbleTime * 16) * this.wobbleAmp;
            this.rotation.z = Math.cos(this.wobbleTime * 12) * (this.wobbleAmp * 0.35);
            this.wobbleAmp = Math.max(0, this.wobbleAmp - dt * 2.2);
        } else {
            this.rotation.x = THREE.MathUtils.lerp(this.rotation.x, 0, dt * 8);
            this.rotation.z = THREE.MathUtils.lerp(this.rotation.z, 0, dt * 8);
        }
    }
}
