import * as THREE from 'three';
import type { AttackKind, Duelist, Line, Stance } from '@ronin/combat';
import { AttackDirection, WeaponModel } from '../combat/WeaponModel';

// First-person blade and arms. Pure presentation: it watches the player's duelist and plays
// the matching motion. It never decides whether anything happened.

const STANCE_INDEX: Record<Stance, number> = { high: 0, middle: 1, low: 2, fluid: 3, empty: 4 };
const GUARD_INDEX: Record<Line, number> = { high: 0, center: 1, low: 2, left: 3, right: 3 };

function direction(kind: AttackKind): AttackDirection {
    switch (kind) {
        case 'overhead': return AttackDirection.OVERHEAD;
        case 'thrust': case 'wind_step': return AttackDirection.THRUST;
        case 'low': return AttackDirection.LOW;
        // diag_l / horiz_l / draw_cut start on the left shoulder and travel right.
        case 'diag_l': case 'horiz_l': case 'draw_cut': return AttackDirection.LEFT;
        default: return AttackDirection.RIGHT;
    }
}

export class PlayerSword {
    public readonly weapon = new WeaponModel();
    private lastPhase = '';
    private lastStance: Stance | null = null;
    private lastGuard = false;
    private lastLine: Line = 'center';
    private sway = new THREE.Vector2();

    constructor(camera: THREE.PerspectiveCamera) {
        this.weapon.attachToCamera(camera);
    }

    public get bladeLength(): number {
        return this.weapon.bladeLength;
    }

    public sync(d: Duelist, dt: number, mouseDelta: THREE.Vector2, moving: boolean): void {
        if (d.phase !== this.lastPhase) this.enter(d, this.lastPhase);
        if (d.stance !== this.lastStance && d.phase !== 'stance_change') {
            this.lastStance = d.stance;
            this.weapon.setStance(STANCE_INDEX[d.stance]);
        }
        if (d.phase === 'ready' && (d.guarding !== this.lastGuard || (d.guarding && d.guardLine !== this.lastLine))) {
            this.weapon.setStance(d.guarding ? GUARD_INDEX[d.guardLine] : STANCE_INDEX[d.stance]);
            this.lastGuard = d.guarding;
            this.lastLine = d.guardLine;
        }
        // Low composure shows as an unsteady blade, never as a number.
        const tremor = (1 - d.composure) * 0.6 + (d.stamina < 20 ? 0.4 : 0);
        this.sway.copy(mouseDelta);
        if (tremor > 0.05) this.sway.x += Math.sin(performance.now() * 0.031) * tremor * 6;
        this.weapon.update(dt, this.sway, moving);
    }

    private enter(d: Duelist, from: string): void {
        this.lastPhase = d.phase;
        const w = this.weapon;
        const a = d.attack;
        switch (d.phase) {
            case 'windup':
                if (from === 'sheathed') w.setSheathed(false);
                if (a) w.playWindup(direction(a.kind), a.windup);
                break;
            case 'active':
                if (a) {
                    w.playSwing(a.active + 0.08);
                    window.dispatchEvent(new CustomEvent('combat-swing', { detail: { heavy: a.committed } }));
                }
                break;
            case 'recover':
                if (from === 'windup') w.cancelAttack(d.phaseDur);
                else w.playRecovery(d.phaseDur);
                break;
            case 'parry':
                w.playParryAnimation();
                break;
            case 'stagger':
                w.playRecovery(d.phaseDur);
                break;
            case 'drawing':
                w.playDrawAnimation(d.phaseDur);
                window.dispatchEvent(new CustomEvent('sword-state', { detail: { state: 'drawing' } }));
                break;
            case 'sheathing':
                w.playSheathAnimation(d.phaseDur);
                window.dispatchEvent(new CustomEvent('sword-state', { detail: { state: 'sheathing' } }));
                break;
            case 'sheathed':
                w.setSheathed(true);
                break;
            case 'ready':
                if (from === 'drawing') w.setSheathed(false);
                if (from === 'parry' || from === 'step') w.playRecovery(0.12);
                break;
        }
    }

    public reset(sheathed: boolean): void {
        this.weapon.reset();
        this.weapon.setSheathed(sheathed);
        this.lastPhase = sheathed ? 'sheathed' : 'ready';
    }
}
