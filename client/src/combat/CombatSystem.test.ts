import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatSystem, CombatPhase, CombatStance } from './CombatSystem';
import { PlayerStats } from '../player/PlayerStats';
import { CombatTarget } from './CollisionSystem';
import { AttackTrajectory } from './SwordPhysics';
import { InputSystem } from '../core/InputSystem';

(globalThis as any).CustomEvent = class {
    public type: string;
    public detail: any;
    constructor(type: string, init?: any) {
        this.type = type;
        this.detail = init?.detail;
    }
};
(globalThis as any).window = { dispatchEvent: () => true };

class FakeAttacker extends THREE.Object3D implements CombatTarget {
    public parried = 0;
    public hitCount = 0;
    public lastHitDirection: THREE.Vector3 | null = null;
    public lastHitForce = 0;
    public attackRange = 2.15;
    takeDamage(amount: number, hitDirection?: THREE.Vector3, knockbackForce?: number): void {
        this.hitCount++;
        this.lastHitDirection = hitDirection?.clone() ?? null;
        this.lastHitForce = knockbackForce ?? 0;
    }
    onParried(): void {
        this.parried++;
    }
}

class FakeInput implements Partial<InputSystem> {
    public mouseDelta = new THREE.Vector2();
    public isPointerLocked = true;
    public isMouseDown = false;
    public movement = new THREE.Vector3();
    private keys = new Set<string>();
    private listeners = new Map<string, ((...args: any[]) => void)[]>();
    setKey(code: string, down: boolean): void {
        if (down) this.keys.add(code);
        else this.keys.delete(code);
    }
    isKeyPressed(code: string): boolean {
        return this.keys.has(code);
    }
    getMovementVector(): THREE.Vector3 {
        return this.movement.clone();
    }
    on(event: string, fn: (...args: any[]) => void): void {
        if (!this.listeners.has(event)) this.listeners.set(event, []);
        this.listeners.get(event)!.push(fn);
    }
}

let camera: THREE.PerspectiveCamera;
let stats: PlayerStats;
let attacker: FakeAttacker;
let input: FakeInput;
let combat: CombatSystem;

beforeEach(() => {
    camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 1000);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, 0, 0);
    camera.position.set(0, 0, 0);
    stats = new PlayerStats();
    stats.currentHp = stats.maxHp;
    stats.currentStamina = stats.maxStamina;
    stats.currentComposure = stats.maxComposure;
    attacker = new FakeAttacker();
    attacker.updateMatrixWorld(true);
    input = new FakeInput();
    combat = new CombatSystem(camera, input as unknown as InputSystem, [], stats);
    combat.drawn = true;
    combat.weapon.mesh.visible = true;
});

function positionAttacker(angleDeg: number): void {
    const rad = (angleDeg * Math.PI) / 180;
    attacker.position.set(Math.sin(rad) * 2, 0, -Math.cos(rad) * 2);
    attacker.updateMatrixWorld(true);
}

function enterBlock(): void {
    input.setKey('KeyF', true);
    (combat as any).onParryIntent(true);
    assert.equal(combat.phase, CombatPhase.PARRYING);
    assert.ok((combat as any).blocking);
}

test('perfect block: zero stamina, zero damage, attacker staggered', () => {
    enterBlock();
    const stamina = stats.currentStamina;
    const hp = stats.currentHp;
    positionAttacker(0);
    combat.onIncomingAttack(20, attacker);
    assert.equal(attacker.parried, 1);
    assert.equal(stats.currentHp, hp);
    assert.ok(Math.abs(stats.currentStamina - stamina) < 0.001);
    assert.equal(attacker.hitCount, 0);
});

test('good block: 25% stamina cost, 50% damage', () => {
    positionAttacker(36);
    enterBlock();
    const stamina = stats.currentStamina;
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    const baseCost = 8 + 20 * 0.9; // 26
    const composureRatio = (stats.maxComposure - 3) / stats.maxComposure;
    const cost = baseCost * 0.25 * (1 + 0.5 * (1 - composureRatio));
    assert.ok(Math.abs(stats.currentStamina - (stamina - cost)) < 0.01, `stamina ${stats.currentStamina} vs ${stamina - cost}`);
    assert.ok(Math.abs(stats.currentHp - (hp - 10)) < 0.01, `hp ${stats.currentHp}`);
    assert.equal(attacker.parried, 0);
});

test('poor block: 75% stamina cost, 75% damage', () => {
    positionAttacker(55);
    enterBlock();
    const stamina = stats.currentStamina;
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    const baseCost = 26;
    const composureRatio = (stats.maxComposure - 3) / stats.maxComposure;
    const cost = baseCost * 0.75 * (1 + 0.5 * (1 - composureRatio));
    assert.ok(Math.abs(stats.currentStamina - (stamina - cost)) < 0.01, `stamina ${stats.currentStamina} vs ${stamina - cost}`);
    assert.ok(Math.abs(stats.currentHp - (hp - 15)) < 0.01, `hp ${stats.currentHp}`);
});

test('failed block: full damage through, guard broken', () => {
    positionAttacker(75);
    enterBlock();
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    assert.equal(stats.currentStamina, 0);
    assert.equal(stats.currentHp, hp - 15); // breakGuard deals damage * 0.75
    assert.ok(stats.currentComposure < stats.maxComposure - 30, 'composure penalty from guard break');
});

test('releasing block during an incoming attack only half-blocks', () => {
    positionAttacker(0);
    input.setKey('KeyF', true);
    (combat as any).onParryIntent(true);
    input.setKey('KeyF', false);
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    assert.equal(stats.currentHp, hp - 10);
    assert.equal(attacker.parried, 0);
});

test('EMPTY stance weakens block quality', () => {
    combat.stance = CombatStance.EMPTY;
    positionAttacker(30);
    enterBlock();
    const stamina = stats.currentStamina;
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    const composureRatio = (stats.maxComposure - 3) / stats.maxComposure;
    const cost = 26 * 0.75 * (1 + 0.5 * (1 - composureRatio));
    assert.ok(Math.abs(stats.currentStamina - (stamina - cost)) < 0.01, 'dot 0.866 * 0.75 = 0.65 should grade as POOR (75%)');
    assert.equal(stats.currentHp, hp - 15);
});

test('tap parry requires facing the attack', () => {
    positionAttacker(80);
    input.setKey('KeyT', true);
    (combat as any).onParryIntent(false);
    const hp = stats.currentHp;
    combat.onIncomingAttack(20, attacker);
    assert.equal(attacker.parried, 0);
    assert.equal(stats.currentHp, hp - 20, 'unfaced tap parry eats full damage');
});

function flick(dx: number, dy: number): void {
    input.mouseDelta.set(dx, dy);
    combat.update(1 / 60);
    input.mouseDelta.set(0, 0);
}

function attackWithFlick(dx: number, dy: number): string {
    flick(dx, dy);
    (combat as any).onAttackIntent(false);
    return combat.getTrajectoryName();
}

test('a mouse flick selects the matching attack arc', () => {
    assert.equal(attackWithFlick(24, 0), 'Right Diagonal');
});

test('an opposite flick selects the opposite arc', () => {
    assert.equal(attackWithFlick(-24, 0), 'Left Diagonal');
});

test('a vertical flick chooses overhead or thrust', () => {
    assert.equal(attackWithFlick(0, -24), 'Overhead');
    combat.reset();
    assert.equal(attackWithFlick(0, 24), 'Thrust');
});

test('with no flick, movement direction is the fallback', () => {
    input.movement.set(0, 0, -1);
    (combat as any).onAttackIntent(false);
    assert.equal(combat.getTrajectoryName(), 'Overhead');
});

test('LOW stance maps a sideways flick to a horizontal cut', () => {
    combat.stance = CombatStance.LOW;
    assert.equal(attackWithFlick(24, 0), 'Horizontal Right');
});

test('attack buffer captures the flicked direction at press time', () => {
    flick(24, 0);
    (combat as any).bufferAttack(false);
    const buffered = (combat as any).attackBuffer;
    assert.ok(buffered);
    assert.equal(buffered.trajectory, AttackTrajectory.RIGHT_DIAGONAL);
});