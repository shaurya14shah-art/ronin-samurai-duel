import * as THREE from 'three';
import { InputSystem } from '../core/InputSystem';
import { BilletMesh } from './BilletMesh';
import { EmberSystem, SparkSystem, SteamSystem, SmokeSystem } from './ForgeParticles';
import { ForgeUI } from './ForgeUI';
import { ForgeSystem } from './ForgeSystem';

export enum Station {
    FURNACE,
    ANVIL,
    QUENCH_TROUGH,
    GRINDING_WHEEL,
    WORKBENCH
}

export class ForgeScene {
    private scene: THREE.Scene;
    private camera: THREE.PerspectiveCamera;
    
    private currentStation: Station = Station.FURNACE;
    private billet: BilletMesh;
    
    // Environment
    private furnaceLight!: THREE.PointLight;
    
    // Particles
    private embers!: EmberSystem;
    private sparks!: SparkSystem;
    private steam!: SteamSystem;
    private smoke!: SmokeSystem;
    
    // UI
    private ui!: ForgeUI;
    
    private targetCameraPos: THREE.Vector3 = new THREE.Vector3();
    private targetCameraLook: THREE.Vector3 = new THREE.Vector3();

    constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
        this.scene = scene;
        this.camera = camera;
        this.billet = new BilletMesh();
    }

    public init(): void {
        this.buildEnvironment();
        this.setupLighting();
        this.setupParticles();
        
        this.scene.add(this.billet);
        this.billet.position.set(0, 1, 0); // At anvil
        
        this.ui = new ForgeUI(new ForgeSystem());
        this.ui.init();
        
        this.moveToStation(Station.FURNACE);
    }
    
    private buildEnvironment(): void {
        // Workshop floor
        const floorGeo = new THREE.PlaneGeometry(20, 20);
        const floorMat = new THREE.MeshStandardMaterial({ 
            color: 0x1a1a1a,
            roughness: 0.9,
            metalness: 0.1
        });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        this.scene.add(floor);
        
        // Furnace
        const furnaceGeo = new THREE.CylinderGeometry(1.5, 1.5, 3, 16);
        const furnaceMat = new THREE.MeshStandardMaterial({ color: 0x332211, roughness: 1 });
        const furnace = new THREE.Mesh(furnaceGeo, furnaceMat);
        furnace.position.set(-3, 1.5, -4);
        furnace.castShadow = true;
        furnace.receiveShadow = true;
        this.scene.add(furnace);
        
        // Anvil
        const anvilGeo = new THREE.BoxGeometry(0.8, 0.5, 1.5);
        const anvilMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 });
        const anvil = new THREE.Mesh(anvilGeo, anvilMat);
        anvil.position.set(0, 0.75, 0);
        anvil.castShadow = true;
        anvil.receiveShadow = true;
        this.scene.add(anvil);
        
        const stumpGeo = new THREE.CylinderGeometry(0.5, 0.6, 0.5, 8);
        const stumpMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.9 });
        const stump = new THREE.Mesh(stumpGeo, stumpMat);
        stump.position.set(0, 0.25, 0);
        stump.castShadow = true;
        stump.receiveShadow = true;
        this.scene.add(stump);
        
        // Quench Trough
        const troughGeo = new THREE.BoxGeometry(1, 0.6, 2.5);
        const troughMat = new THREE.MeshStandardMaterial({ color: 0x443322 });
        const trough = new THREE.Mesh(troughGeo, troughMat);
        trough.position.set(3, 0.3, -1);
        trough.castShadow = true;
        this.scene.add(trough);
        
        const waterGeo = new THREE.PlaneGeometry(0.8, 2.3);
        const waterMat = new THREE.MeshPhysicalMaterial({
            color: 0x112233,
            transmission: 0.9,
            opacity: 1,
            metalness: 0,
            roughness: 0.1,
            ior: 1.33
        });
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.set(3, 0.55, -1);
        this.scene.add(water);
    }
    
    private setupLighting(): void {
        this.scene.background = new THREE.Color(0x1a1a24);
        
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444455, 1.5);
        this.scene.add(hemiLight);

        const ambient = new THREE.AmbientLight(0x223344, 1.0);
        this.scene.add(ambient);
        
        this.furnaceLight = new THREE.PointLight(0xff5500, 500, 15);
        this.furnaceLight.position.set(-3, 1.5, -3);
        this.furnaceLight.castShadow = true;
        this.furnaceLight.shadow.mapSize.width = 1024;
        this.furnaceLight.shadow.mapSize.height = 1024;
        this.scene.add(this.furnaceLight);
        
        const doorLight = new THREE.DirectionalLight(0xaaccff, 2.0);
        doorLight.position.set(0, 5, 10);
        doorLight.castShadow = true;
        this.scene.add(doorLight);
    }
    
    private setupParticles(): void {
        this.embers = new EmberSystem();
        this.sparks = new SparkSystem();
        this.steam = new SteamSystem();
        this.smoke = new SmokeSystem();
        
        this.scene.add(this.embers.getMesh());
        this.scene.add(this.sparks.getMesh());
        this.scene.add(this.steam.getMesh());
        this.scene.add(this.smoke.getMesh());
    }
    
    public moveToStation(station: Station): void {
        this.currentStation = station;
        
        switch (station) {
            case Station.FURNACE:
                this.targetCameraPos.set(-3, 3, 2);
                this.targetCameraLook.set(-3, 1.5, -4);
                this.ui.updateStep("Smelting");
                break;
            case Station.ANVIL:
                this.targetCameraPos.set(0, 2.5, 2);
                this.targetCameraLook.set(0, 1, 0);
                this.ui.updateStep("Forging");
                break;
            case Station.QUENCH_TROUGH:
                this.targetCameraPos.set(3, 2, 1);
                this.targetCameraLook.set(3, 0.5, -1);
                this.ui.updateStep("Quenching");
                break;
            case Station.GRINDING_WHEEL:
                this.targetCameraPos.set(-2, 2, 2);
                this.targetCameraLook.set(-4, 1, 1);
                this.ui.updateStep("Grinding");
                break;
            case Station.WORKBENCH:
                this.targetCameraPos.set(4, 2, -3);
                this.targetCameraLook.set(4, 1, -5);
                this.ui.updateStep("Assembly");
                break;
        }
        
        // If this is the initial setup, warp instantly
        if (this.camera.position.lengthSq() === 0) {
            this.camera.position.copy(this.targetCameraPos);
            this.camera.lookAt(this.targetCameraLook);
        }
    }
    
    public handleInput(input: InputSystem): void {
        // Navigation shortcuts for testing
        if (input.isKeyPressed('Digit1')) this.moveToStation(Station.FURNACE);
        if (input.isKeyPressed('Digit2')) this.moveToStation(Station.ANVIL);
        if (input.isKeyPressed('Digit3')) this.moveToStation(Station.QUENCH_TROUGH);
        if (input.isKeyPressed('Digit4')) this.moveToStation(Station.GRINDING_WHEEL);
        if (input.isKeyPressed('Digit5')) this.moveToStation(Station.WORKBENCH);
    }
    
    public update(dt: number): void {
        // Smooth camera movement
        this.camera.position.lerp(this.targetCameraPos, dt * 5);
        
        // Smooth lookAt
        const currentLookAt = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).add(this.camera.position);
        currentLookAt.lerp(this.targetCameraLook, dt * 5);
        this.camera.lookAt(currentLookAt);
        
        // Flicker light
        this.furnaceLight.intensity = 400 + Math.sin(Date.now() * 0.01) * 50 + Math.random() * 50;
        
        // Update particles
        if (this.currentStation === Station.FURNACE && Math.random() > 0.5) {
            this.embers.spawn(new THREE.Vector3(-3, 2, -4), 5, {
                velocity: new THREE.Vector3((Math.random()-0.5)*0.5, 1+Math.random(), (Math.random()-0.5)*0.5)
            });
        }
        
        this.embers.update(dt);
        this.sparks.update(dt);
        this.steam.update(dt);
        this.smoke.update(dt);
        
        this.ui.update(dt);
    }
}
