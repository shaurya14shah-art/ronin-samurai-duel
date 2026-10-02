import * as THREE from 'three';
import '../index.css';
import { WorldScene } from '../world/WorldScene';
import { InputSystem } from './InputSystem';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { MangaGradeShader } from '../world/manga-grade';

class Game {
    private renderer: THREE.WebGLRenderer;
    private scene = new THREE.Scene();
    private camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 180);
    private currentScene: WorldScene;
    private inputSystem = InputSystem.getInstance();
    private clock = new THREE.Clock();
    private menu = document.createElement('section');
    private started = false;
    private composer!: EffectComposer;
    private mangaGradePass!: ShaderPass;
    private flashIntensity = 0;

    constructor() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.15));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.domElement.id = 'game-canvas';
        document.body.appendChild(this.renderer.domElement);
        this.scene.background = new THREE.Color(0x0b1017);
        this.inputSystem.init(this.renderer.domElement, this.camera, this.scene);
        this.currentScene = new WorldScene(this.scene, this.camera, this.renderer);

        // GLM-style Vagabond Manga Inky Post-Processing Pipeline (optimized half-res bloom)
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        const bloom = new UnrealBloomPass(
            new THREE.Vector2(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2)),
            0.35, // subtle moon and ember glow
            0.5,
            0.82
        );
        this.composer.addPass(bloom);
        this.mangaGradePass = new ShaderPass(MangaGradeShader);
        this.composer.addPass(this.mangaGradePass);

        window.addEventListener('combat-feedback', (e: Event) => {
            const kind = (e as CustomEvent).detail?.kind;
            if (kind === 'parry' || kind === 'clash') {
                this.flashIntensity = 0.85;
            } else if (kind === 'damage' || kind === 'hit') {
                this.flashIntensity = 0.35;
            }
        });

        this.menu.id = 'journey-menu';
        this.menu.innerHTML = `<div class="journey-copy"><p class="eyebrow">A GROUNDED SWORDSMAN’S JOURNEY</p><h1>RŌNIN<span>浪人</span></h1><p class="journey-subtitle">The mountain does not ask to be conquered.</p><p class="journey-description">A wandering swordsman. A quiet forge. Five swordsmen on the mountain roads, each remembering you.<br>Read the blade, keep your distance, and learn when not to strike.</p><button id="begin-journey" disabled>Preparing the road…</button><p id="journey-error" role="status"></p><div class="journey-controls"><span><b>W A S D</b> Walk · <b>SHIFT</b> Run · <b>X</b> Draw / sheathe</span><span>Move the mouse, then <b>CLICK</b>: the cut follows your hand · <b>R</b> Committed cut · <b>RIGHT CLICK</b> Feint</span><span>Hold <b>F</b> Guard (flick to shift it) · <b>T</b> Parry · <b>Q / SPACE</b> Step</span><span><b>V</b> Stance · <b>C</b> Wind Step · <b>E</b> Forge · <b>ESC</b> Pause</span></div><p class="journey-note">First-person samurai simulation · Option/Alt toggles mouse lock · ESC pauses</p></div>`;
        document.body.appendChild(this.menu);
        const begin = this.menu.querySelector<HTMLButtonElement>('#begin-journey')!;
        begin.addEventListener('click', () => {
            this.started = true;
            this.menu.hidden = true;
            begin.textContent = 'Resume the journey';
            this.currentScene.startAudio();
            this.inputSystem.requestPointerLock();
        });
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Escape' && this.started) {
                this.menu.hidden = !this.menu.hidden;
                if (!this.menu.hidden) {
                    begin.textContent = 'Resume the journey';
                    this.inputSystem.exitPointerLock();
                } else {
                    this.inputSystem.requestPointerLock();
                }
            }
        });
        this.inputSystem.on('pointerlockerror', () => {
            console.warn('Pointer lock request denied or not active.');
        });
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this.composer.setSize(window.innerWidth, window.innerHeight);
        });
        void this.initGame();
        (window as any).__RONIN_DEBUG__ = { scene: this.currentScene };
    }

    private async initGame(): Promise<void> {
        try {
            await this.currentScene.init();
            const begin = this.menu.querySelector<HTMLButtonElement>('#begin-journey')!;
            begin.disabled = false;
            begin.textContent = 'Begin the journey';
            this.renderer.setAnimationLoop(() => {
                const dt = Math.min(this.clock.getDelta(), 0.05);
                this.inputSystem.update(dt);
                this.currentScene.handleInput(this.inputSystem);
                this.currentScene.update(dt);
                this.inputSystem.postUpdate();

                // Dynamic Manga Post-Processing Update
                this.flashIntensity = Math.max(0, this.flashIntensity - dt * 2.8);
                const u = this.mangaGradePass.uniforms;
                u.uTime.value = this.clock.getElapsedTime();
                u.uFlash.value = this.flashIntensity;
                const hpRatio = this.currentScene.getPlayerHpRatio();
                u.uDamage.value = Math.max(0, (1 - hpRatio) * 0.45);
                u.uSat.value = 0.82 - (1 - hpRatio) * 0.22;

                try {
                    this.composer.render();
                } catch {
                    this.renderer.render(this.scene, this.camera);
                }
            });
        } catch (error) {
            console.error(error);
            this.menu.querySelector('#journey-error')!.textContent = 'The world could not load. Reload the page and check that WebGL is enabled.';
        }
    }
}

try {
    new Game();
} catch (error) {
    console.error(error);
    const message = document.createElement('div');
    message.style.cssText = 'padding:48px;color:#e3d5ba;font:20px Georgia;';
    message.textContent = 'RŌNIN needs WebGL 2. Enable hardware acceleration in your browser, then reload.';
    document.body.appendChild(message);
}
