import * as THREE from 'three';

export enum EnemyState {
    IDLE,
    CHASE,
    ATTACK,
    DEAD
}

export class Enemy extends THREE.Group {
    private body: THREE.Mesh;
    private head: THREE.Mesh;
    
    private maxHealth: number = 100;
    private currentHealth: number = 100;
    
    public state: EnemyState = EnemyState.IDLE;
    
    // Visuals
    private originalColor: THREE.Color;
    private bodyMaterial: THREE.MeshStandardMaterial;
    private headMaterial: THREE.MeshStandardMaterial;
    private flashTimer: number = 0;
    private isFlashing: boolean = false;
    
    // Movement
    private velocity: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    private speed: number = 3.0;
    
    // Combat
    private attackCooldown: number = 0;
    private attackRate: number = 1.5; // seconds between attacks
    private attackDamage: number = 10;
    
    constructor() {
        super();
        
        // Materials (Red Hostile Samurai shape)
        this.originalColor = new THREE.Color(0xaa1111); // Red
        
        this.bodyMaterial = new THREE.MeshStandardMaterial({ color: this.originalColor.getHex() });
        this.headMaterial = new THREE.MeshStandardMaterial({ color: 0x222222 }); // Dark head
        
        // Body (Box)
        const bodyGeo = new THREE.BoxGeometry(0.6, 1.2, 0.6);
        this.body = new THREE.Mesh(bodyGeo, this.bodyMaterial);
        this.body.position.y = 0.6;
        this.body.castShadow = true;
        this.body.receiveShadow = true;
        
        // Head (Sphere)
        const headGeo = new THREE.SphereGeometry(0.25, 16, 16);
        this.head = new THREE.Mesh(headGeo, this.headMaterial);
        this.head.position.y = 1.45;
        this.head.castShadow = true;
        this.head.receiveShadow = true;
        
        this.add(this.body);
        this.add(this.head);
    }
    
    public setPosition(x: number, y: number, z: number): void {
        this.position.set(x, y, z);
    }

    public takeDamage(amount: number, hitDirection?: THREE.Vector3, knockbackForce: number = 5): void {
        if (this.state === EnemyState.DEAD) return;
        
        this.currentHealth -= amount;
        
        // Flash white on hit
        this.flashWhite();
        
        // Apply knockback
        if (hitDirection && hitDirection.lengthSq() > 0) {
            const force = hitDirection.clone().normalize().multiplyScalar(knockbackForce * 2); // Less knockback than dummy maybe? Let's just use it
            this.velocity.add(force);
        }
        
        if (this.currentHealth <= 0) {
            this.die();
        } else if (this.state === EnemyState.IDLE) {
            // Wake up if hit
            this.state = EnemyState.CHASE;
        }
    }
    
    private flashWhite(): void {
        this.bodyMaterial.color.setHex(0xffffff);
        this.isFlashing = true;
        this.flashTimer = 0.1;
    }
    
    private resetColor(): void {
        this.bodyMaterial.color.copy(this.originalColor);
        this.isFlashing = false;
    }
    
    private die(): void {
        this.state = EnemyState.DEAD;
        this.currentHealth = 0;
        
        // Tip over backwards
        this.rotation.x = Math.PI / 2;
        this.position.y = 0.3; // Lower to ground
        
        // Make grey
        this.bodyMaterial.color.setHex(0x333333);
        this.headMaterial.color.setHex(0x333333);
    }
    
    public update(dt: number, playerPosition: THREE.Vector3, onAttackPlayer: (damage: number) => void): void {
        if (this.state === EnemyState.DEAD) return;
        
        // Visual flashing
        if (this.isFlashing) {
            this.flashTimer -= dt;
            if (this.flashTimer <= 0) {
                this.resetColor();
            }
        }
        
        // Knockback physics
        if (this.velocity.lengthSq() > 0.001) {
            this.position.add(this.velocity.clone().multiplyScalar(dt));
            const dragForce = this.velocity.clone().multiplyScalar(10.0 * dt);
            this.velocity.sub(dragForce);
        } else {
            this.velocity.set(0, 0, 0);
        }
        
        // AI Logic
        // Calculate distance to player (ignore Y for distance)
        const toPlayer = new THREE.Vector3().subVectors(playerPosition, this.position);
        toPlayer.y = 0;
        const distToPlayer = toPlayer.length();
        
        if (this.attackCooldown > 0) {
            this.attackCooldown -= dt;
        }
        
        if (distToPlayer < 15 && distToPlayer >= 2 && this.state !== EnemyState.ATTACK) {
            this.state = EnemyState.CHASE;
        } else if (distToPlayer < 2) {
            this.state = EnemyState.ATTACK;
        } else if (distToPlayer >= 15) {
            this.state = EnemyState.IDLE;
        }
        
        switch (this.state) {
            case EnemyState.CHASE:
                // Move towards player
                if (distToPlayer > 0.1) {
                    toPlayer.normalize();
                    this.position.add(toPlayer.multiplyScalar(this.speed * dt));
                    // Look at player
                    const targetRotation = Math.atan2(toPlayer.x, toPlayer.z);
                    this.rotation.y = targetRotation;
                }
                break;
                
            case EnemyState.ATTACK:
                // Look at player
                if (distToPlayer > 0.1) {
                    const dir = toPlayer.clone().normalize();
                    this.rotation.y = Math.atan2(dir.x, dir.z);
                }
                
                if (this.attackCooldown <= 0) {
                    // Attack
                    onAttackPlayer(this.attackDamage);
                    this.attackCooldown = this.attackRate;
                    
                    // Simple attack animation (lunge forward slightly)
                    this.velocity.add(toPlayer.clone().normalize().multiplyScalar(5));
                }
                break;
                
            case EnemyState.IDLE:
                // Do nothing
                break;
        }
    }
}
