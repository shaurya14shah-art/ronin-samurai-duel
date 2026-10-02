import * as THREE from 'three';
import { FirstPersonController } from '../player/FirstPersonController';
import { InputSystem } from '../core/InputSystem';
import { EnvironmentManager } from './EnvironmentManager';
import { InteractableForge } from './InteractableForge';
import { CombatSystem, CombatPhase } from '../combat/CombatSystem';
import { PlayerStats } from '../player/PlayerStats';
import { PlayerHUD } from '../player/PlayerHUD';
import { TrainingDummy } from './TrainingDummy';
import { AdaptiveRival } from './AdaptiveRival';
import { Terrain } from './Terrain';
import { Structures } from './Structures';
import { Atmosphere } from './Atmosphere';
import { InventorySystem } from '../inventory/InventorySystem';
import { InventoryUI } from '../inventory/InventoryUI';
import { SkillTreeSystem } from '../player/SkillTreeSystem';
import { SkillTreeUI } from '../player/SkillTreeUI';
import { SwordSchoolSystem, SwordSchool } from '../progression/SwordSchools';
import { mountForge } from '../forge/ReactForgeApp';

import { Soundscape } from '../audio/Soundscape';
import { soundEngine } from '../audio/SoundEngine';
import { freshJourney, loadJourney, storeJourney, restoreSkills, unmodifiedBase, JOURNEY_KEY, type JourneyState, type RivalId, type RivalMemory } from './JourneySave';
import { makeGroundMaps, makeBambooTexture, makeSkyTexture, mulberry } from './textures';

const LANDMARKS: { id: RivalId; name: string; rivalName: string; x: number; z: number; profile: number }[] = [
    { id: 'shrine', name: 'Evening Bell Shrine', rivalName: 'Ren of the Bell', x: -70, z: 16, profile: 0 },
    { id: 'hamlet', name: 'Reed Hamlet', rivalName: 'Aya of the Reeds', x: 55, z: -44, profile: 1 },
    { id: 'bridge', name: 'Old Stone Crossing', rivalName: 'Jiro of the Crossing', x: 76, z: 10, profile: 2 },
    { id: 'battlefield', name: 'Field of Quiet Banners', rivalName: 'Sora of the Banners', x: 0, z: 78, profile: 0 },
    { id: 'bamboo', name: 'Whispering Bamboo', rivalName: 'Kaede of the Grove', x: 0, z: -70, profile: 2 }
];
type Encounter = { id: RivalId; rival: AdaptiveRival; spawn: THREE.Vector3; profile: number; memory: RivalMemory; engaged: boolean; aggressive: boolean; lastHealth: number };
type Chunk = { root: THREE.Group; colliders: { x: number; z: number; radius: number }[] };
type Outcome = 'death';

export class WorldScene {
    private firstPersonController: FirstPersonController;
    private environmentManager: EnvironmentManager;
    private interactableForge: InteractableForge;
    private combatSystem: CombatSystem;
    private playerStats: PlayerStats;
    private playerHUD: PlayerHUD;
    private inventorySystem: InventorySystem;
    private inventoryUI: InventoryUI;
    private skillTreeSystem: SkillTreeSystem;
    private skillTreeUI: SkillTreeUI;
    private targets: (TrainingDummy | AdaptiveRival)[] = [];
    private encounters: Encounter[] = [];
    private journey = loadJourney() ?? freshJourney();
    private savedJourney = loadJourney() !== null;
    private totalWorldTime = 0;
    private saveTimer = 0;
    private restoring = false;
    private soundscape = new Soundscape();
    private audioVolume = 0.8;
    private stepDistance = 0;
    private previousPlayer = new THREE.Vector3();
    private peacefulPosition = new THREE.Vector3();

    private isPlaying(): boolean {
        return this.isInitialized && !this.forgeOpen && !this.outcome && this.playerStats.currentHp > 0;
    }
    private forgeOpen = false;
    private outcome: Outcome | null = null;
    private outcomeDialog?: HTMLDialogElement;
    private pointerTarget: HTMLElement | null = null;
    private isInitialized = false;
    private lastStatus = '';
    private leavesSystem?: THREE.Points;
    private firefliesSystem?: THREE.Points;
    private grassMesh?: THREE.InstancedMesh;
    private grassUniforms = { uTime: { value: 0 }, uWind: { value: 0.85 } };
    private terrain = new Terrain(20260917);
    private terrainChunks = new Map<string, Chunk>();
    private chunkTimer = 0;
    private structures?: Structures;
    private atmosphere?: Atmosphere;
    private swordSchoolSystem?: SwordSchoolSystem;

    constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private renderer?: THREE.WebGLRenderer) {
        this.environmentManager = new EnvironmentManager(scene);
        this.playerStats = new PlayerStats();
        this.playerHUD = new PlayerHUD(this.playerStats);
        this.firstPersonController = this.createPlayerController();
        window.addEventListener('keydown', this.onWorldKeyDown, true);

        const input = InputSystem.getInstance();
        this.combatSystem = new CombatSystem(camera, input, this.targets, this.playerStats);
        this.combatSystem.cameraEffects = this.firstPersonController;
        input.on('pointerlockchange', locked => {
            if (locked && (this.forgeOpen || this.outcome)) {
                input.exitPointerLock();
                return;
            }
            if (locked) {
                this.pointerTarget = document.pointerLockElement as HTMLElement;
                this.lastStatus = '';
                this.updateObjective();
            }
        });

        this.inventorySystem = new InventorySystem();
        this.inventoryUI = new InventoryUI(this.inventorySystem, weapon => {
            this.combatSystem.equipWeapon(weapon);
        });
        this.inventoryUI.init();
        for (const weapon of this.journey.weapons) this.inventorySystem.addWeapon(weapon);
        this.inventorySystem.equipWeapon(this.journey.activeIndex);

        this.skillTreeSystem = restoreSkills(this.playerStats, this.journey, null);
        this.swordSchoolSystem = new SwordSchoolSystem(this.playerStats, this.skillTreeSystem);
        this.skillTreeUI = new SkillTreeUI(this.skillTreeSystem, this.playerStats);
        this.skillTreeUI.init();
        this.interactableForge = new InteractableForge(() => this.openForge());
        this.interactableForge.getMesh().position.set(0, 0, 0);
        this.skillTreeSystem.onChange(() => this.saveJourney());
        (window as any).__worldScene = this;
        window.addEventListener('pagehide', () => { this.saveJourney(); this.soundscape.setMuted(true); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { this.saveJourney(); this.soundscape.setMuted(true); }
        });
        document.addEventListener('pointerlockchange', () => this.soundscape.setMuted(!this.isPlaying()));
        window.addEventListener('bell-rung', () => { if (this.isPlaying()) this.soundscape.templeBell(); });
        window.addEventListener('combat-feedback', event => {
            if (!this.isPlaying()) return;
            const kind = (event as CustomEvent<{ kind: string }>).detail?.kind;
            if (kind === 'parry' || kind === 'clash') {
                this.soundscape.parryClash(0.85);
                soundEngine.playParryClash(1.0, 85);
            } else if (kind === 'block') {
                this.soundscape.blockClank(0.7);
                soundEngine.playBlock();
            } else if (kind === 'hit' || kind === 'damage') {
                this.soundscape.hitFlesh(kind === 'damage' ? 0.85 : 0.6);
                soundEngine.playSlashHit(kind === 'damage');
            }
        });
        window.addEventListener('sword-state', event => {
            if (!this.isPlaying()) return;
            const state = (event as CustomEvent<{ state: string }>).detail?.state;
            if (state === 'drawing') {
                this.soundscape.drawSword();
                soundEngine.playDraw();
            } else if (state === 'sheathing') {
                this.soundscape.sheathSword();
            }
        });
        window.addEventListener('combat-swing', event => {
            if (!this.isPlaying()) return;
            const heavy = (event as CustomEvent<{ heavy: boolean }>).detail?.heavy;
            this.soundscape.swingWhoosh(heavy ? 1 : 0.6);
            soundEngine.playSwing(heavy ? 0.85 : 0.6, heavy ? 320 : 220);
            const player = this.firstPersonController.object.position;
            for (const encounter of this.encounters) {
                if (!encounter.rival.isDead && Math.hypot(player.x - encounter.rival.position.x, player.z - encounter.rival.position.z) < 4) {
                    encounter.aggressive = true;
                }
            }
        });
    }

    private createPlayerController(): FirstPersonController {
        const controller = new FirstPersonController(this.camera);
        controller.stats = this.playerStats;
        controller.playerHeight = 1.7;
        controller.bobAmount = 0.035;
        controller.groundSample = (x, z) => this.terrain.sampleHeight(x, z);
        controller.object.position.set(0, controller.playerHeight, 8);
        this.camera.rotation.set(0, 0, 0, 'YXZ');
        return controller;
    }

    private buildChunk(cx: number, cz: number): Chunk {
        const root = new THREE.Group();
        const mesh = new THREE.Mesh(this.terrain.buildGeometry(cx, cz), new THREE.MeshStandardMaterial({ color: 0x6d7a4f, roughness: 1 }));
        mesh.position.set(cx * this.terrain.chunkSize, 0, cz * this.terrain.chunkSize);
        mesh.receiveShadow = true;
        root.add(mesh);
        const props = this.terrain.vegetation(cx, cz);
        if (props.length) {
            const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.55, 1, 6), new THREE.MeshStandardMaterial({ color: 0x2c2721, roughness: 0.95 }), props.length);
            const lowerCanopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({ color: 0x232e22, roughness: 0.9, flatShading: true }), props.length);
            const upperCanopy = new THREE.InstancedMesh(new THREE.ConeGeometry(0.8, 1, 7), new THREE.MeshStandardMaterial({ color: 0x2d3b2b, roughness: 0.9, flatShading: true }), props.length);
            const transform = new THREE.Object3D();
            props.forEach((prop, index) => {
                const ground = this.terrain.sampleHeight(prop.x, prop.z);
                transform.position.set(prop.x, ground + prop.height * 0.4, prop.z);
                transform.scale.set(prop.radius * 0.8, prop.height * 0.8, prop.radius * 0.8);
                transform.rotation.set(0, (prop.x * 13) % (Math.PI * 2), 0);
                transform.updateMatrix();
                trunks.setMatrixAt(index, transform.matrix);
                transform.position.y = ground + prop.height * 0.65;
                transform.scale.set(prop.radius * 3.6, prop.height * 0.45, prop.radius * 3.6);
                transform.updateMatrix();
                lowerCanopy.setMatrixAt(index, transform.matrix);
                transform.position.y = ground + prop.height * 0.95;
                transform.scale.set(prop.radius * 2.6, prop.height * 0.4, prop.radius * 2.6);
                transform.updateMatrix();
                upperCanopy.setMatrixAt(index, transform.matrix);
            });
            trunks.castShadow = true;
            trunks.receiveShadow = true;
            trunks.computeBoundingSphere();
            root.add(trunks);

            lowerCanopy.castShadow = false;
            lowerCanopy.receiveShadow = true;
            lowerCanopy.computeBoundingSphere();
            root.add(lowerCanopy);

            upperCanopy.castShadow = false;
            upperCanopy.receiveShadow = true;
            upperCanopy.computeBoundingSphere();
            root.add(upperCanopy);
        }
        return { root, colliders: props };
    }

    private unloadChunk(chunk: Chunk): void {
        this.scene.remove(chunk.root);
        chunk.root.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return;
            if (object instanceof THREE.InstancedMesh) object.dispose();
            object.geometry.dispose();
            for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        });
        chunk.colliders.length = 0;
        chunk.root.clear();
    }

    private updateTerrain(initial = false): void {
        const player = this.firstPersonController.object.position;
        // Optimized 3x3 chunk radius (9 chunks instead of 25) to eliminate lag and foliage draw calls
        const ordered = this.terrain.wantedChunks(player.x, player.z, 1);
        const wanted = new Set(ordered.map(([x, z]) => `${x},${z}`));
        for (const [key, chunk] of this.terrainChunks) {
            if (!wanted.has(key)) {
                this.unloadChunk(chunk);
                this.terrainChunks.delete(key);
            }
        }
        let budget = initial ? 9 : 2;
        const cx = Math.floor(player.x / this.terrain.chunkSize + 0.5), cz = Math.floor(player.z / this.terrain.chunkSize + 0.5);
        for (const [x, z] of ordered) {
            const key = `${x},${z}`;
            if (this.terrainChunks.has(key)) continue;
            const near = Math.abs(x - cx) <= 1 && Math.abs(z - cz) <= 1;
            if (!near && budget <= 0) continue;
            const chunk = this.buildChunk(x, z);
            this.terrainChunks.set(key, chunk);
            this.scene.add(chunk.root);
            budget--;
        }
    }

    private resolveProps(): void {
        const player = this.firstPersonController.object.position;
        for (const chunk of this.terrainChunks.values()) {
            for (const prop of chunk.colliders) {
                const dx = player.x - prop.x, dz = player.z - prop.z;
                const distance = Math.hypot(dx, dz), radius = prop.radius * 1.25 + 0.3;
                if (distance >= radius) continue;
                player.x = prop.x + (distance > 0.0001 ? dx / distance : 1) * radius;
                player.z = prop.z + (distance > 0.0001 ? dz / distance : 0) * radius;
            }
        }
    }

    private isNearForge(): boolean {
        const player = this.firstPersonController.object.position;
        const forge = this.interactableForge.getMesh().position;
        return Math.hypot(player.x - forge.x, player.z - forge.z) <= 3;
    }

    private onWorldKeyDown = (event: KeyboardEvent): void => {
        if (this.outcome) {
            event.stopImmediatePropagation();
            if (event.code === 'Escape' || event.code === 'Tab') {
                event.preventDefault();
                this.outcomeDialog?.querySelector('button')?.focus();
            }
            return;
        }
        if (!this.isInitialized || this.forgeOpen) return;
        const input = InputSystem.getInstance();
        if (event.code === 'KeyE' && this.isNearForge()) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) this.openForge();
        } else if (event.code === 'KeyG' && this.swordSchoolSystem) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) this.cycleSchool();
        } else if (event.key === 'Alt' && !event.repeat && input.isPointerLocked) {
            event.preventDefault();
            input.exitPointerLock();
        }
    };

    private openForge(): void {
        if (!this.isInitialized || this.forgeOpen || this.outcome || this.playerStats.currentHp <= 0) return;
        const input = InputSystem.getInstance();
        if (!this.isNearForge()) return;
        let root = document.getElementById('react-forge-root');
        if (!root) {
            root = document.createElement('div');
            root.id = 'react-forge-root';
            root.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;pointer-events:none;';
            document.body.appendChild(root);
        }
        this.forgeOpen = true;
        this.pointerTarget = document.pointerLockElement as HTMLElement | null;
        this.combatSystem.reset();
        this.combatSystem.weapon.mesh.visible = false;
        input.exitPointerLock();
        this.notify('At the forge · the world is paused. Finish your blade or cancel to return.');
        mountForge(root, forgedWeapon => {
            const weapon = this.inventorySystem.addForgedWeapon(forgedWeapon);
            this.inventorySystem.equipWeapon(this.inventorySystem.getWeapons().length - 1);
            const geo = weapon.geometry;
            const stats = weapon.stats;
            const details = geo ? `Sori: ${geo.curvature}cm · Cut: ${stats.damage} · Speed: ${stats.speed.toFixed(2)}x` : `Cut: ${stats.damage}`;
            window.dispatchEvent(new CustomEvent('combat-feedback', {
                detail: { text: `⚔️ ${weapon.name.toUpperCase()} EQUIPPED · ${details}`, kind: 'forge' }
            }));
            this.notify(`Equipped ${weapon.name}: ${details}`);
            this.closeForge();
        }, () => this.closeForge());
    }

    private closeForge(): void {
        this.forgeOpen = false;
        this.combatSystem.reset();
        this.combatSystem.weapon.mesh.visible = true;
        this.updateObjective();
        this.resumePointerLock();
    }

    private cycleSchool(): void {
        this.resumePointerLock();
        return;
    }
    


    private resumePointerLock(): void {
        try {
            const result = this.pointerTarget?.requestPointerLock();
            if (result) result.catch(() => this.notify('Paused · click Resume to return to the courtyard.'));
        } catch {
            this.notify('Paused · click Resume to return to the courtyard.');
        }
    }

    public async init(): Promise<void> {
        if (this.isInitialized) return;
        await this.environmentManager.init();
        this.playerHUD.init();
        this.buildVagabondAtmosphere();
        this.buildCourtyard();
        this.buildGrove();
        this.buildLeaves();
        this.buildGrass();
        this.structures = new Structures(this.scene, this.terrain);
        this.structures.build();
        this.atmosphere = new Atmosphere(this.scene, this.renderer, this.camera, this.terrain);
        this.atmosphere.setTimeOfDay(this.journey.time);
        if (this.renderer) {
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.toneMappingExposure = 1.05;
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        }
        for (const x of [-5, 5]) {
            const dummy = new TrainingDummy();
            dummy.setPosition(x, 0, -5);
            this.scene.add(dummy);
            this.targets.push(dummy);
        }
        this.updateTerrain(true);
        this.spawnEncounters();
        this.scene.add(this.interactableForge.getMesh(), this.camera);
        this.buildOutcomeDialog();
        this.applySavedLighting();
        this.isInitialized = true;
        this.updateObjective();
    }

    private applySavedLighting(): void {
        if (!this.atmosphere || !this.renderer) return;
        this.atmosphere.update(0, this.firstPersonController.object.position);
        const sun = this.atmosphere.getSunState(), moon = this.atmosphere.getMoonState();
        const light = moon.intensity > sun.intensity ? moon : sun;
        this.environmentManager.applyExternalLighting(light.color, light.intensity, light.position, this.atmosphere.getNightFactor(), this.firstPersonController.object.position);
        const fog = this.atmosphere.getFogState();
        this.environmentManager.applyExternalFog(fog.color, fog.density, fog.background);
        this.renderer.render(this.scene, this.camera);
    }

    private spawnEncounters(): void {
        for (const landmark of LANDMARKS) {
            const memory = this.journey.rivals[landmark.id];
            const rival = new AdaptiveRival();
            const ground = this.terrain.sampleHeight(landmark.x, landmark.z);
            const spawn = new THREE.Vector3(landmark.x, ground, landmark.z);
            rival.configureEncounter(landmark.profile);
            rival.reset(spawn);
            rival.position.y = ground;
            this.scene.add(rival);
            this.encounters.push({ id: landmark.id, rival, spawn, profile: landmark.profile, memory, engaged: false, aggressive: false, lastHealth: rival.health });
        }
        this.refreshDormancy();
    }

    private refreshDormancy(): void {
        for (const encounter of this.encounters) {
            const defeated = this.totalWorldTime < encounter.memory.defeatedUntil;
            encounter.rival.visible = !defeated;
            encounter.rival.position.y = this.terrain.sampleHeight(encounter.rival.position.x, encounter.rival.position.z);
            if (defeated && encounter.rival.position.distanceTo(encounter.spawn) > 0.5) encounter.rival.reset(encounter.spawn);
        }
        this.targets = this.targets.filter(target => target instanceof TrainingDummy || this.encounters.some(encounter => encounter.rival === target));
    }

    public getPlayerHpRatio(): number {
        return Math.max(0, Math.min(1, this.playerStats.currentHp / this.playerStats.maxHp));
    }

    private buildVagabondAtmosphere(): void {
        // Inky procedural night sky dome
        const skyMat = new THREE.MeshBasicMaterial({
            map: makeSkyTexture(),
            side: THREE.BackSide,
            fog: false,
            depthWrite: false,
        });
        const skyDome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), skyMat);
        skyDome.renderOrder = -30;
        this.scene.add(skyDome);

        // Glowing Moon
        const moon = new THREE.Mesh(
            new THREE.CircleGeometry(14, 48),
            new THREE.MeshBasicMaterial({ color: 0xdfe9f5, fog: false, transparent: true, opacity: 0.95, depthWrite: false })
        );
        moon.position.set(-85, 80, -320);
        moon.lookAt(0, 4, 0);
        moon.renderOrder = -25;
        this.scene.add(moon);

        // Additive Moon Halo
        const halo = new THREE.Mesh(
            new THREE.CircleGeometry(48, 48),
            new THREE.MeshBasicMaterial({
                color: 0x7d93b0,
                fog: false,
                transparent: true,
                opacity: 0.18,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        halo.position.copy(moon.position).multiplyScalar(0.995);
        halo.lookAt(0, 4, 0);
        halo.renderOrder = -24;
        this.scene.add(halo);

        // Far Sumi-e Mountain Ridge Silhouettes (Directly from GLM Realism Sample)
        for (let i = 0; i < 3; i++) {
            const pts: THREE.Vector2[] = [];
            const r = mulberry(400 + i);
            for (let x = -400; x <= 400; x += 20) {
                pts.push(new THREE.Vector2(x, 26 + i * 15 + Math.sin(x * 0.007 + i) * 16 + r() * 10));
            }
            const shape = new THREE.Shape();
            shape.moveTo(-400, -60);
            pts.forEach(p => shape.lineTo(p.x, p.y));
            shape.lineTo(400, -60);
            const ridgeMat = new THREE.MeshBasicMaterial({
                color: new THREE.Color().setHSL(0.58, 0.16, 0.04 + i * 0.02),
                fog: false,
                depthWrite: false,
            });
            const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), ridgeMat);
            m.position.set(0, 0, -250 + i * 42);
            m.renderOrder = -20 + i;
            this.scene.add(m);
        }
    }

    private buildCourtyard(): void {
        const { map: groundMap, rough: groundRough, normal: groundNormal } = makeGroundMaps(1337);
        groundMap.repeat.set(24, 24);
        groundRough.repeat.set(24, 24);
        groundNormal.repeat.set(24, 24);
        const wetMud = new THREE.MeshStandardMaterial({
            map: groundMap,
            roughnessMap: groundRough,
            normalMap: groundNormal,
            normalScale: new THREE.Vector2(0.85, 0.85),
            roughness: 0.94,
            metalness: 0.05,
            color: 0x8a887b,
        });
        const sand = new THREE.MeshStandardMaterial({ color: 0xb79a70, roughness: 1 });
        const wood = new THREE.MeshStandardMaterial({ color: 0x513623, roughness: 0.9 });
        const vermilion = new THREE.MeshStandardMaterial({ color: 0x9c4934, roughness: 0.85 });
        const roof = new THREE.MeshStandardMaterial({ color: 0x34352d, roughness: 0.95 });
        const stone = new THREE.MeshStandardMaterial({ color: 0x847a64, roughness: 1 });
        const box = new THREE.BoxGeometry(1, 1, 1);
        const beam = (material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
            const mesh = new THREE.Mesh(box, material);
            mesh.position.set(x, y, z);
            mesh.scale.set(sx, sy, sz);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            this.scene.add(mesh);
            return mesh;
        };
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), wetMud);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        const clearing = new THREE.Mesh(new THREE.CircleGeometry(11.8, 48), sand);
        clearing.rotation.x = -Math.PI / 2;
        clearing.position.y = 0.015;
        clearing.receiveShadow = true;
        this.scene.add(clearing);
        beam(sand, 0, 0.01, -14, 3.5, 0.04, 34).castShadow = false;
        const arena = new THREE.Mesh(new THREE.CircleGeometry(7, 40), sand);
        arena.rotation.x = -Math.PI / 2;
        arena.position.set(0, 0.04, -20);
        arena.receiveShadow = true;
        this.scene.add(arena);

        for (const x of [-3, 3]) {
            beam(vermilion, x, 2.6, -12, 0.38, 5.2, 0.38);
            beam(stone, x, 0.18, -12, 0.7, 0.36, 0.7);
        }
        beam(vermilion, 0, 4.25, -12, 7, 0.28, 0.35);
        beam(vermilion, 0, 5.2, -12, 8, 0.38, 0.6);
        beam(roof, 0, 5.45, -12, 8.5, 0.16, 0.8);
        beam(wood, 0, 4.7, -12, 0.5, 0.65, 0.15);

        for (const x of [-3.5, 3.5]) {
            for (const z of [-2.5, 2.5]) beam(wood, x, 1.8, z, 0.25, 3.6, 0.25);
            beam(wood, x, 3.45, 0, 0.3, 0.3, 6);
        }
        for (const z of [-2.5, 2.5]) beam(wood, 0, 3.45, z, 7.4, 0.3, 0.3);
        for (const side of [-1, 1]) {
            const slope = beam(roof, side * 2, 3.95, 0, 4.5, 0.18, 6.8);
            slope.rotation.z = side * -0.24;
        }
        beam(wood, 0, 4.48, 0, 0.28, 0.22, 7);
        beam(wood, -2.8, 0.7, 0, 1, 0.16, 2.8);
        for (const z of [-1, 1]) beam(wood, -2.8, 0.35, z, 0.22, 0.7, 0.22);
        beam(stone, 2.5, 0.3, -1.4, 1.2, 0.6, 1.2);
        const embers = new THREE.MeshStandardMaterial({ color: 0x9a3920, emissive: 0xe85c20, emissiveIntensity: 1.4 });
        beam(embers, 2.5, 0.62, -1.4, 0.85, 0.05, 0.85).castShadow = false;
        const forgeLight = new THREE.PointLight(0xffae65, 8, 7, 2);
        forgeLight.position.set(2.5, 1.3, -1.4);
        this.scene.add(forgeLight, new THREE.HemisphereLight(0xffd5a1, 0x725038, 2.2));

        const lanternPositions = [-8, -3, 5];
        for (const z of lanternPositions) {
            for (const x of [-3.9, 3.9]) {
                beam(stone, x, 0.55, z, 0.35, 1.1, 0.35);
                beam(stone, x, 1.25, z, 0.7, 0.15, 0.7);
                beam(embers, x, 1.45, z, 0.26, 0.25, 0.26).castShadow = false;
                beam(roof, x, 1.67, z, 0.8, 0.15, 0.8);
            }
        }

        const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), stone, 64);
        const transform = new THREE.Object3D();
        for (let i = 0; i < stones.count; i++) {
            const angle = i * Math.PI * 2 / stones.count;
            const radius = 10.8 + (i % 3) * 0.22;
            transform.position.set(Math.cos(angle) * radius, 0.12, Math.sin(angle) * radius);
            transform.rotation.set(i * 0.7, i * 1.3, 0);
            transform.scale.set(0.25 + (i % 3) * 0.08, 0.18, 0.32);
            transform.updateMatrix();
            stones.setMatrixAt(i, transform.matrix);
        }
        stones.castShadow = true;
        stones.receiveShadow = true;
        this.scene.add(stones);

        // Courtyard Japanese Black Pines framing the sanctuary (Sumi-e ink style)
        const pineWood = new THREE.MeshStandardMaterial({ color: 0x1f1914, roughness: 0.95 });
        const pineNeedles1 = new THREE.MeshStandardMaterial({ color: 0x18241b, roughness: 0.88, flatShading: true });
        const pineNeedles2 = new THREE.MeshStandardMaterial({ color: 0x141f17, roughness: 0.90, flatShading: true });
        
        for (const [sx, sz, scale] of [[-8.5, 4.5, 1.1], [8.2, -5.2, 0.95], [-7.8, -8.0, 1.05]]) {
            const treeGroup = new THREE.Group();
            treeGroup.position.set(sx, 0, sz);
            
            // Trunk
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.52 * scale, 4.5 * scale, 7), pineWood);
            trunk.position.y = 2.2 * scale;
            trunk.rotation.z = (sx > 0 ? -0.08 : 0.08);
            trunk.castShadow = true;
            trunk.receiveShadow = true;
            treeGroup.add(trunk);
            
            // Tiered pine foliage pads
            for (let b = 0; b < 5; b++) {
                const angle = b * (Math.PI * 2 / 5);
                const foliage = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(1.6 * scale, 1),
                    b % 2 === 0 ? pineNeedles1 : pineNeedles2
                );
                foliage.position.set(Math.cos(angle) * 1.4 * scale, (3.8 + (b % 3) * 0.5) * scale, Math.sin(angle) * 1.4 * scale);
                foliage.castShadow = true;
                treeGroup.add(foliage);
            }
            const topFoliage = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 * scale, 1), pineNeedles1);
            topFoliage.position.y = 5.2 * scale;
            topFoliage.castShadow = true;
            treeGroup.add(topFoliage);
            
            this.scene.add(treeGroup);
        }

        const mountains = new THREE.InstancedMesh(
            new THREE.ConeGeometry(1, 1, 5),
            new THREE.MeshStandardMaterial({ color: 0x615d50, roughness: 1, flatShading: true }),
            14
        );
        for (let i = 0; i < mountains.count; i++) {
            const angle = i * Math.PI * 2 / mountains.count;
            const height = 30 + (i % 4) * 12;
            transform.position.set(Math.cos(angle) * 135, height / 2 - 3, Math.sin(angle) * 135);
            transform.rotation.set(0, i * 0.8, 0);
            transform.scale.set(30 + (i % 3) * 9, height, 28 + (i % 4) * 6);
            transform.updateMatrix();
            mountains.setMatrixAt(i, transform.matrix);
        }
        this.scene.add(mountains);
        this.scene.traverse(object => {
            if (object instanceof THREE.DirectionalLight) {
                object.color.setHex(0xffdfb3);
                object.shadow.mapSize.set(1024, 1024);
                object.shadow.camera.left = -35;
                object.shadow.camera.right = 35;
                object.shadow.camera.top = 35;
                object.shadow.camera.bottom = -35;
                object.shadow.camera.updateProjectionMatrix();
            }
        });
    }

    private createCircleTexture(r: number, g: number, b: number): THREE.CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
            grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
            grad.addColorStop(0.5, `rgba(${r},${g},${b},0.8)`);
            grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 64, 64);
        }
        return new THREE.CanvasTexture(canvas);
    }

    private buildGrove(): void {
        const bambooTex = makeBambooTexture();
        bambooTex.repeat.set(1, 3);
        const bambooMat = new THREE.MeshStandardMaterial({
            map: bambooTex,
            roughness: 0.55,
            metalness: 0.04,
            color: 0x9ca886,
        });
        const bamboo = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.08, 0.13, 1, 6),
            bambooMat,
            240
        );
        const trunks = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.35, 0.55, 1, 6),
            new THREE.MeshStandardMaterial({ color: 0x2c2721, roughness: 0.95 }),
            40
        );
        const lowerCrowns = new THREE.InstancedMesh(
            new THREE.ConeGeometry(1, 1, 7),
            new THREE.MeshStandardMaterial({ color: 0x223322, roughness: 0.9, flatShading: true }),
            trunks.count
        );
        const upperCrowns = new THREE.InstancedMesh(
            new THREE.ConeGeometry(0.8, 1, 7),
            new THREE.MeshStandardMaterial({ color: 0x2d3e2b, roughness: 0.9, flatShading: true }),
            trunks.count
        );
        const transform = new THREE.Object3D();
        for (let i = 0; i < bamboo.count; i++) {
            const angle = i * 2.399963;
            const radius = 32 + (i * 17 % 67);
            const height = 9 + (i % 7);
            transform.position.set(Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius);
            transform.rotation.set(0, angle, (i % 3 - 1) * 0.035);
            transform.scale.set(1, height, 1);
            transform.updateMatrix();
            bamboo.setMatrixAt(i, transform.matrix);
        }
        for (let i = 0; i < trunks.count; i++) {
            const angle = i * 2.399963;
            const radius = 35 + (i * 13 % 55);
            const height = 7 + (i % 5);
            transform.position.set(Math.cos(angle) * radius, height * 0.4, Math.sin(angle) * radius);
            transform.rotation.set(0, angle, 0);
            transform.scale.set(1, height * 0.8, 1);
            transform.updateMatrix();
            trunks.setMatrixAt(i, transform.matrix);
            transform.position.y = height * 0.65;
            transform.scale.set(3.8, height * 0.45, 3.8);
            transform.updateMatrix();
            lowerCrowns.setMatrixAt(i, transform.matrix);
            transform.position.y = height * 0.95;
            transform.scale.set(2.8, height * 0.4, 2.8);
            transform.updateMatrix();
            upperCrowns.setMatrixAt(i, transform.matrix);
        }
        bamboo.castShadow = true;
        bamboo.receiveShadow = true;
        this.scene.add(bamboo);

        trunks.castShadow = true;
        trunks.receiveShadow = true;
        this.scene.add(trunks);

        lowerCrowns.castShadow = false;
        lowerCrowns.receiveShadow = true;
        this.scene.add(lowerCrowns);

        upperCrowns.castShadow = false;
        upperCrowns.receiveShadow = true;
        this.scene.add(upperCrowns);
    }

    private buildLeaves(): void {
        const leafTexture = this.createCircleTexture(195, 85, 35);
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(160 * 3);
        for (let i = 0; i < positions.length; i += 3) {
            positions[i] = Math.random() * 50 - 25;
            positions[i + 1] = Math.random() * 14;
            positions[i + 2] = Math.random() * 50 - 35;
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        this.leavesSystem = new THREE.Points(geometry, new THREE.PointsMaterial({
            color: 0xb9652a, size: 0.1, map: leafTexture, transparent: true, opacity: 0.85, depthWrite: false
        }));
        this.scene.add(this.leavesSystem);

        const fireflyTexture = this.createCircleTexture(254, 240, 138);
        const fireflyGeo = new THREE.BufferGeometry();
        const fireflyPositions = new Float32Array(100 * 3);
        for (let i = 0; i < fireflyPositions.length; i += 3) {
            fireflyPositions[i] = (Math.random() - 0.5) * 36;
            fireflyPositions[i + 1] = 0.5 + Math.random() * 4.5;
            fireflyPositions[i + 2] = (Math.random() - 0.5) * 36 - 8;
        }
        fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3));
        this.firefliesSystem = new THREE.Points(fireflyGeo, new THREE.PointsMaterial({
            color: 0xfde047, size: 0.08, map: fireflyTexture, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        this.scene.add(this.firefliesSystem);
    }

    private buildGrass(): void {
        const count = 2400;
        const grassGeo = new THREE.PlaneGeometry(0.08, 0.45, 1, 3);
        const grassMat = new THREE.MeshStandardMaterial({
            color: 0x505738,
            roughness: 1,
            side: THREE.DoubleSide,
        });
        grassMat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = this.grassUniforms.uTime;
            shader.uniforms.uWind = this.grassUniforms.uWind;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uWind;`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat sway = sin(uTime * 1.6 + instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.5);\ntransformed.x += sway * uWind * 0.35 * max(position.y + 0.2, 0.0);`);
        };
        const mesh = new THREE.InstancedMesh(grassGeo, grassMat, count);
        const transform = new THREE.Object3D();
        for (let i = 0; i < count; i++) {
            const angle = (i * 2.399963) % (Math.PI * 2);
            const radius = 6.5 + ((i * 19) % 35);
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            const y = this.terrain.sampleHeight(x, z);
            transform.position.set(x, y + 0.2, z);
            transform.rotation.set(0, angle + (i % 5) * 0.4, (i % 3 - 1) * 0.1);
            transform.scale.set(0.9 + (i % 4) * 0.15, 0.8 + (i % 3) * 0.25, 1);
            transform.updateMatrix();
            mesh.setMatrixAt(i, transform.matrix);
        }
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        this.grassMesh = mesh;
        this.scene.add(mesh);
    }

    private buildOutcomeDialog(): void {
        const dialog = document.createElement('dialog');
        dialog.id = 'world-outcome';
        dialog.setAttribute('aria-labelledby', 'world-outcome-title');
        dialog.setAttribute('aria-describedby', 'world-outcome-description');
        dialog.setAttribute('aria-modal', 'true');
        dialog.style.cssText = 'padding:0;border:1px solid #ad9270;background:#28221c;color:#f4e5ca;width:min(480px,90vw);max-height:90vh;overflow:auto;font:18px Georgia,serif;';
        const style = document.createElement('style');
        style.textContent = '#world-outcome::backdrop{background:rgba(17,15,12,.82)}#world-outcome button{padding:14px 22px;min-height:48px;border:1px solid #c8ac82;background:#b79160;color:#211b15;font:600 16px Georgia,serif;cursor:pointer}#world-outcome button:focus-visible{outline:3px solid #fff2d4;outline-offset:4px}';
        document.head.appendChild(style);
        dialog.addEventListener('cancel', event => event.preventDefault());
        for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) {
            dialog.addEventListener(type, event => event.stopPropagation());
        }
        document.body.appendChild(dialog);
        this.outcomeDialog = dialog;
    }

    private showOutcome(outcome: Outcome): void {
        if (this.outcome || !this.outcomeDialog) return;
        this.outcome = outcome;
        this.pointerTarget = document.pointerLockElement as HTMLElement | null || this.pointerTarget;
        this.combatSystem.reset();
        this.combatSystem.weapon.mesh.visible = false;
        InputSystem.getInstance().exitPointerLock();
        const panel = document.createElement('div');
        panel.style.cssText = 'padding:36px;display:grid;gap:20px;';
        const title = document.createElement('h2');
        title.id = 'world-outcome-title';
        title.style.cssText = 'margin:0;font-size:32px;font-weight:400;';
        title.textContent = 'Rise again';
        const description = document.createElement('p');
        description.id = 'world-outcome-description';
        description.style.cssText = 'margin:0;line-height:1.6;';
        description.textContent = 'You fell. Respawn at the forge with full health; your blades and learned skills remain.';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Respawn at forge';
        button.addEventListener('click', () => this.resetEncounter(outcome));
        panel.append(title, description, button);
        this.outcomeDialog.replaceChildren(panel);
        this.outcomeDialog.showModal();
        button.focus();
        this.notify('Defeated · respawn to continue your journey.');
    }

    private resetEncounter(outcome: Outcome): void {
        if (this.outcome !== outcome) return;
        this.firstPersonController = this.createPlayerController();
        this.playerStats.currentHp = this.playerStats.maxHp;
        this.playerStats.currentStamina = this.playerStats.maxStamina;
        this.playerStats.currentComposure = this.playerStats.maxComposure;
        this.combatSystem.reset();
        this.combatSystem.weapon.mesh.visible = true;
        this.outcomeDialog?.close();
        this.outcome = null;
        this.playerHUD.update();
        this.updateObjective();
        this.resumePointerLock();
    }

    private notify(text: string): void {
        if (text === this.lastStatus) return;
        this.lastStatus = text;
        window.dispatchEvent(new CustomEvent('world-status', { detail: { text } }));
    }

    private updateObjective(): void {
        if (!this.isInitialized || this.forgeOpen || this.outcome) return;
        const player = this.firstPersonController.object.position;
        if (this.isNearForge()) this.notify(`${this.getLocationName()} · E: forge a blade. B: ring the shrine bell when near it.`);
        else if (Math.hypot(player.x, player.z) < 12) {
            this.notify(`${this.getLocationName()} · Follow a path beyond the torii to roam. Forge at the shelter; practice on the straw dummies.`);
        } else {
            let nearest = '';
            let nearestDistance = Infinity;
            for (const encounter of this.encounters) {
                const distance = Math.hypot(player.x - encounter.rival.position.x, player.z - encounter.rival.position.z);
                if (distance < nearestDistance) { nearest = encounter.rival.temperament; nearestDistance = distance; }
            }
            const status = nearestDistance < 6 ? `A rival watches · ${nearest}` : 'The road is quiet';
            this.notify(`${this.getLocationName()} · ${status}. T: parry · F: guard · Q: step.`);
        }
    }

    public getPlayerController(): { getStats: () => PlayerStats['baseStats'] } {
        return { getStats: () => this.playerStats.baseStats };
    }

    public handleInput(inputSystem: InputSystem): void {
        if (!this.isInitialized || this.forgeOpen || this.outcome || this.playerStats.currentHp <= 0) return;
        this.interactableForge.update(this.firstPersonController.object.position, 0);
        this.interactableForge.handleInput(inputSystem);
    }

    public update(dt: number): void {
        if (!this.isInitialized) return;
        this.playerHUD.update();
        if (this.playerStats.currentHp <= 0) {
            this.showOutcome('death');
            return;
        }
        const input = InputSystem.getInstance();
        if (this.forgeOpen || this.outcome || !Number.isFinite(dt) || dt <= 0) {
            this.soundscape.setMuted(true);
            return;
        }
        this.soundscape.setMuted(false);
        dt = Math.min(dt, 0.05);
        this.totalWorldTime += dt;
        this.firstPersonController.update(dt, input);
        this.combatSystem.update(dt);
        this.firstPersonController.movementScale = this.combatSystem.isActing ? 0.45 : 1;
        if (this.structures) this.structures.update(this.firstPersonController.object.position, dt);
        if (this.atmosphere) this.atmosphere.update(dt, this.firstPersonController.object.position);
        this.resolveProps();
        this.updateEncounters(dt);
        if (this.playerStats.currentHp <= 0) {
            this.playerHUD.update();
            this.showOutcome('death');
            return;
        }
        this.playerStats.update(dt);
        this.playerHUD.update();
        this.interactableForge.update(this.firstPersonController.object.position, dt);
        this.environmentManager.setLightingState('ethereal');
        if (this.atmosphere) {
            const sun = this.atmosphere.getSunState(), moon = this.atmosphere.getMoonState();
            const light = moon.intensity > sun.intensity ? moon : sun;
            this.environmentManager.applyExternalLighting(light.color, light.intensity, light.position, this.atmosphere.getNightFactor(), this.firstPersonController.object.position);
            const fog = this.atmosphere.getFogState();
            this.environmentManager.applyExternalFog(fog.color, fog.density, fog.background);
        } else {
            this.environmentManager.update(dt);
        }
        if (this.grassMesh) {
            this.grassUniforms.uTime.value += dt;
        }
        if (this.firefliesSystem) {
            const positions = this.firefliesSystem.geometry.attributes.position.array as Float32Array;
            for (let i = 0; i < positions.length; i += 3) {
                positions[i] += Math.sin(this.totalWorldTime * 1.2 + i) * dt * 0.25;
                positions[i + 1] += Math.cos(this.totalWorldTime * 1.5 + i) * dt * 0.15;
                positions[i + 2] += Math.sin(this.totalWorldTime * 0.9 + i) * dt * 0.25;
            }
            this.firefliesSystem.geometry.attributes.position.needsUpdate = true;
        }
        if (this.leavesSystem) {
            const positions = this.leavesSystem.geometry.attributes.position.array as Float32Array;
            for (let i = 0; i < positions.length; i += 3) {
                positions[i] += dt * 0.3;
                positions[i + 1] -= dt * (0.4 + (i % 5) * 0.1);
                if (positions[i + 1] < 0) positions[i + 1] = 14;
                if (positions[i] > 25) positions[i] = -25;
            }
            this.leavesSystem.geometry.attributes.position.needsUpdate = true;
        }
        this.chunkTimer += dt;
        if (this.chunkTimer >= 0.2) {
            this.chunkTimer = 0;
            this.updateTerrain();
        }
        this.updateAudio(dt);
        this.saveTimer += dt;
        if (this.saveTimer >= 15) {
            this.saveTimer = 0;
            this.saveJourney();
        }
        this.updateObjective();
    }

    private updateEncounters(dt: number): void {
        const player = this.firstPersonController.object.position;
        const drawn = (this.combatSystem as unknown as { isDrawn?: boolean }).isDrawn === true;
        for (const encounter of this.encounters) {
            const { rival } = encounter;
            if (!rival.visible) continue;
            const distance = Math.hypot(player.x - rival.position.x, player.z - rival.position.z);
            if (rival.isDead) {
                if (rival.health <= 0 && encounter.lastHealth > 0) {
                    encounter.lastHealth = 0;
                    encounter.memory.falls += 1;
                    encounter.memory.defeatedUntil = this.totalWorldTime + 2400;
                    this.saveJourney();
                }
                continue;
            }
            encounter.lastHealth = rival.health;
            const inSanctuary = Math.hypot(player.x, player.z) < 25;
            if (inSanctuary) {
                encounter.engaged = false;
                encounter.aggressive = false;
            } else if (distance < 22 && !encounter.engaged) {
                encounter.engaged = true;
                encounter.aggressive = drawn;
            }
            if (!inSanctuary && (encounter.aggressive || drawn)) encounter.rival.update(dt, player, damage => {
                if (this.playerStats.currentHp > 0) this.combatSystem.onIncomingAttack(damage, encounter.rival);
            }, this.combatSystem.phase);
            else encounter.rival.update(dt, player, () => {}, CombatPhase.IDLE);
            if (distance > 30) {
                encounter.engaged = false;
                encounter.aggressive = false;
                encounter.rival.reset(encounter.spawn);
            }
            encounter.rival.position.y = this.terrain.sampleHeight(encounter.rival.position.x, encounter.rival.position.z);
        }
        this.refreshDormancy();
    }

    private updateAudio(dt: number): void {
        const player = this.firstPersonController.object.position;
        const moved = Math.hypot(player.x - this.previousPlayer.x, player.z - this.previousPlayer.z);
        this.previousPlayer.copy(player);
        this.stepDistance += moved;
        if (this.stepDistance >= 1.7) {
            this.stepDistance %= 1.7;
            const material = Math.hypot(player.x, player.z) < 14 ? 'stone' : 'grass';
            this.soundscape.footstep(material, Math.min(1, moved * 2));
        }
        if (this.atmosphere) {
            this.soundscape.setWindStrength(this.atmosphere.getWindStrength());
            this.soundscape.setRainIntensity(this.atmosphere.getWeather() === 'rain' ? 0.8 : 0);
            this.soundscape.setNightFactor(this.atmosphere.getNightFactor());
            this.soundscape.setBirdActivity(1 - this.atmosphere.getNightFactor());
        }
        const stats = this.playerStats;
        const exertion = Math.max(0, 1 - stats.currentStamina / Math.max(1, stats.maxStamina));
        this.soundscape.updateBreath(exertion, true);
        let nearest = Infinity;
        let nearestExertion = 0;
        for (const encounter of this.encounters) {
            if (!encounter.rival.visible) continue;
            const distance = player.distanceTo(encounter.rival.position);
            if (distance < nearest) {
                nearest = distance;
                nearestExertion = Math.max(0, 1 - encounter.rival.staminaRatio);
            }
        }
        this.soundscape.setRivalBreath(nearestExertion, Math.max(0, 1 - nearest / 14));
    }

    public get hasSavedJourney(): boolean {
        return this.savedJourney;
    }

    public newJourney(): void {
        this.journey = freshJourney();
        this.savedJourney = false;
        this.totalWorldTime = 0;
        this.saveTimer = 0;
        this.restoring = true;
        this.playerStats.currentHp = this.playerStats.maxHp;
        this.playerStats.currentStamina = this.playerStats.maxStamina;
        this.playerStats.currentComposure = this.playerStats.maxComposure;
        try { localStorage.removeItem(JOURNEY_KEY); } catch {}
        this.restoring = false;
        storeJourney(this.journey);
    }

    public saveJourney(): boolean {
        if (this.restoring || !this.isInitialized) return false;
        const player = this.firstPersonController.object.position;
        this.journey.position = { x: player.x, y: player.y, z: player.z };
        this.journey.time = this.atmosphere?.getTimeOfDay() ?? 0.32;
        this.journey.totalWorldTime = this.totalWorldTime;
        this.journey.stats = { base: unmodifiedBase(this.playerStats, this.skillTreeSystem), level: this.playerStats.level, experience: this.playerStats.experience, hp: this.playerStats.currentHp, stamina: this.playerStats.currentStamina, composure: this.playerStats.currentComposure };
        this.journey.skills = { unlocked: this.skillTreeSystem.getUnlockedNodes(), points: this.skillTreeSystem.getAvailablePoints() };
        this.journey.weapons = this.inventorySystem.getWeapons().map(weapon => structuredClone(weapon));
        this.journey.activeIndex = this.inventorySystem.getActiveIndex();
        const ok = storeJourney(this.journey);
        if (ok) this.savedJourney = true;
        return ok;
    }

    public startAudio(): void {
        this.soundscape.setMasterVolume(this.audioVolume);
        void this.soundscape.init();
    }

    public setAudioVolume(value: number): void {
        if (!Number.isFinite(value)) return;
        this.audioVolume = THREE.MathUtils.clamp(value, 0, 1);
        this.soundscape.setMasterVolume(this.audioVolume);
    }

    public getLocationName(): string {
        const player = this.firstPersonController.object.position;
        if (Math.hypot(player.x, player.z) < 14) return 'Forge Courtyard';
        let best = 'The Wilds';
        let bestDistance = 22;
        for (const landmark of LANDMARKS) {
            const distance = Math.hypot(player.x - landmark.x, player.z - landmark.z);
            if (distance < bestDistance) { best = landmark.name; bestDistance = distance; }
        }
        return best;
    }

    public getController(): FirstPersonController {
        return this.firstPersonController;
    }

    public getCombat(): CombatSystem {
        return this.combatSystem;
    }
}
