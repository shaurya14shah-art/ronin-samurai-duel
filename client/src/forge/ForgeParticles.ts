import * as THREE from 'three';

// TODO: Import from @ronin/shared when available
interface ParticleOptions {
    velocity?: THREE.Vector3;
    color?: THREE.Color;
    size?: number;
    lifetime?: number;
}

export class ParticleSystem {
    protected geometry: THREE.BufferGeometry;
    protected material: THREE.ShaderMaterial;
    protected mesh: THREE.Points;
    
    protected maxParticles: number;
    protected positions: Float32Array;
    protected velocities: Float32Array;
    protected colors: Float32Array;
    protected lifetimes: Float32Array;
    protected ages: Float32Array;
    protected sizes: Float32Array;
    
    protected activeCount: number = 0;

    constructor(maxParticles: number = 1000) {
        this.maxParticles = maxParticles;
        this.geometry = new THREE.BufferGeometry();
        
        this.positions = new Float32Array(maxParticles * 3);
        this.velocities = new Float32Array(maxParticles * 3);
        this.colors = new Float32Array(maxParticles * 3);
        this.lifetimes = new Float32Array(maxParticles);
        this.ages = new Float32Array(maxParticles);
        this.sizes = new Float32Array(maxParticles);
        
        this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
        this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
        this.geometry.setAttribute('age', new THREE.BufferAttribute(this.ages, 1));
        this.geometry.setAttribute('lifetime', new THREE.BufferAttribute(this.lifetimes, 1));
        
        this.material = new THREE.ShaderMaterial({
            uniforms: {
                time: { value: 0 }
            },
            vertexShader: `
                attribute float size;
                attribute float age;
                attribute float lifetime;
                attribute vec3 color;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    vColor = color;
                    vAlpha = 1.0 - (age / lifetime);
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = size * (300.0 / -mvPosition.z);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    float dist = length(gl_PointCoord - vec2(0.5));
                    if (dist > 0.5) discard;
                    float intensity = 1.0 - (dist * 2.0);
                    gl_FragColor = vec4(vColor, vAlpha * intensity);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        
        this.mesh = new THREE.Points(this.geometry, this.material);
    }

    public getMesh(): THREE.Points {
        return this.mesh;
    }

    public spawn(position: THREE.Vector3, count: number, options: ParticleOptions = {}): void {
        const toSpawn = Math.min(count, this.maxParticles - this.activeCount);
        
        for (let i = 0; i < toSpawn; i++) {
            const idx = this.activeCount + i;
            const idx3 = idx * 3;
            
            this.positions[idx3] = position.x + (Math.random() - 0.5) * 0.1;
            this.positions[idx3 + 1] = position.y + (Math.random() - 0.5) * 0.1;
            this.positions[idx3 + 2] = position.z + (Math.random() - 0.5) * 0.1;
            
            const vel = options.velocity || new THREE.Vector3(0, 1, 0);
            this.velocities[idx3] = vel.x + (Math.random() - 0.5) * 0.5;
            this.velocities[idx3 + 1] = vel.y + Math.random() * 0.5;
            this.velocities[idx3 + 2] = vel.z + (Math.random() - 0.5) * 0.5;
            
            const color = options.color || new THREE.Color(1, 0.5, 0);
            this.colors[idx3] = color.r;
            this.colors[idx3 + 1] = color.g;
            this.colors[idx3 + 2] = color.b;
            
            this.sizes[idx] = options.size || (Math.random() * 0.05 + 0.02);
            this.lifetimes[idx] = options.lifetime || (Math.random() * 1.5 + 0.5);
            this.ages[idx] = 0;
        }
        
        this.activeCount += toSpawn;
        this.updateAttributes();
    }

    public update(dt: number): void {
        let aliveCount = 0;
        
        for (let i = 0; i < this.activeCount; i++) {
            this.ages[i] += dt;
            
            if (this.ages[i] < this.lifetimes[i]) {
                const i3 = i * 3;
                const alive3 = aliveCount * 3;
                
                // Update position based on velocity
                this.positions[alive3] = this.positions[i3] + this.velocities[i3] * dt;
                this.positions[alive3 + 1] = this.positions[i3 + 1] + this.velocities[i3 + 1] * dt;
                this.positions[alive3 + 2] = this.positions[i3 + 2] + this.velocities[i3 + 2] * dt;
                
                // Copy other properties if shifted
                if (i !== aliveCount) {
                    this.velocities[alive3] = this.velocities[i3];
                    this.velocities[alive3 + 1] = this.velocities[i3 + 1];
                    this.velocities[alive3 + 2] = this.velocities[i3 + 2];
                    
                    this.colors[alive3] = this.colors[i3];
                    this.colors[alive3 + 1] = this.colors[i3 + 1];
                    this.colors[alive3 + 2] = this.colors[i3 + 2];
                    
                    this.sizes[aliveCount] = this.sizes[i];
                    this.lifetimes[aliveCount] = this.lifetimes[i];
                    this.ages[aliveCount] = this.ages[i];
                }
                
                aliveCount++;
            }
        }
        
        this.activeCount = aliveCount;
        if(this.material.uniforms) this.material.uniforms.time.value += dt;
        this.updateAttributes();
    }
    
    private updateAttributes(): void {
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.color.needsUpdate = true;
        this.geometry.attributes.size.needsUpdate = true;
        this.geometry.attributes.age.needsUpdate = true;
        this.geometry.setDrawRange(0, this.activeCount);
    }

    public dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export class EmberSystem extends ParticleSystem {
    constructor() {
        super(500);
        this.material.blending = THREE.AdditiveBlending;
    }
}

export class SparkSystem extends ParticleSystem {
    constructor() {
        super(2000);
        this.material.blending = THREE.AdditiveBlending;
    }
}

export class SteamSystem extends ParticleSystem {
    constructor() {
        super(1000);
        this.material.blending = THREE.NormalBlending;
        this.material.opacity = 0.5;
    }
}

export class SmokeSystem extends ParticleSystem {
    constructor() {
        super(500);
        this.material.blending = THREE.NormalBlending;
    }
}
