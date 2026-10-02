import { Howl, Howler } from 'howler';
import * as THREE from 'three';

export enum SoundCategory {
    AMBIENT = 'ambient',
    SFX = 'sfx',
    UI = 'ui'
}

export class AudioManager {
    private static instance: AudioManager;
    private sounds: Map<string, Howl> = new Map();
    private listener: THREE.AudioListener;
    private volumes: Map<SoundCategory, number> = new Map([
        [SoundCategory.AMBIENT, 0.5],
        [SoundCategory.SFX, 0.8],
        [SoundCategory.UI, 0.6]
    ]);

    private constructor() {
        this.listener = new THREE.AudioListener();
    }

    public static getInstance(): AudioManager {
        if (!AudioManager.instance) {
            AudioManager.instance = new AudioManager();
        }
        return AudioManager.instance;
    }

    public init(camera: THREE.Camera): void {
        camera.add(this.listener);
    }

    public loadSound(id: string, url: string, category: SoundCategory, loop: boolean = false): void {
        // In a real app we'd load the url. For now we use placeholder empty audio.
        const howl = new Howl({
            src: ['data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='], // 1 sample silent wav
            loop: loop,
            volume: this.volumes.get(category) || 1.0,
            onloaderror: () => console.warn(`Could not load audio: ${url}`)
        });
        this.sounds.set(id, howl);
    }

    public play(id: string, position?: THREE.Vector3): void {
        const sound = this.sounds.get(id);
        if (sound) {
            const soundId = sound.play();
            if (position) {
                sound.pos(position.x, position.y, position.z, soundId);
            }
        }
    }

    public stop(id: string): void {
        const sound = this.sounds.get(id);
        if (sound) {
            sound.stop();
        }
    }

    public setVolume(category: SoundCategory, volume: number): void {
        this.volumes.set(category, volume);
    }

    public crossfade(idOut: string, idIn: string, duration: number): void {
        const sOut = this.sounds.get(idOut);
        const sIn = this.sounds.get(idIn);
        
        if (sOut) sOut.fade(sOut.volume(), 0, duration);
        if (sIn) {
            sIn.play();
            sIn.fade(0, this.volumes.get(SoundCategory.AMBIENT) || 1.0, duration);
        }
    }
}
