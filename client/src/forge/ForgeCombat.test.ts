import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatSystem, CombatPhase } from '../combat/CombatSystem';
import { PlayerStats } from '../player/PlayerStats';
import { CombatTarget } from '../combat/CollisionSystem';
import { InputSystem } from '../core/InputSystem';
import {
    createForgedWeapon,
    BladeGeometry,
} from './physics';
import {
    computeBlendedMetallurgy,
    MaterialBlendEntry,
} from './materials';
import { forgedWeaponToInventory } from '../inventory/InventorySystem';

(globalThis as any).CustomEvent = class {
    public type: string;
    public detail: any;
    constructor(type: string, init?: any) {
        this.type = type;
        this.detail = init?.detail;
    }
};
(globalThis as any).window = { dispatchEvent: () => true };
(globalThis as any).document = {
    createElement: (tag: string) => {
        if (tag === 'canvas') {
            const canvas: any = { width: 0, height: 0 };
            canvas.getContext = () => ({
                fillStyle: '',
                globalAlpha: 1,
                strokeStyle: '',
                lineWidth: 1,
                beginPath() {},
                moveTo() {},
                lineTo() {},
                closePath() {},
                fill() {},
                stroke() {},
                fillRect() {},
                arc() {},
            });
            return canvas;
        }
        return {};
    },
};

const GEOMETRY: BladeGeometry = {
    bladeLength: 110,
    curvature: 2.8,
    baseWidth: 3.6,
    tipWidth: 2.4,
    baseThickness: 0.85,
    tipThickness: 0.5,
    tsukaLength: 30,
    balanceShift: 0.5,
    hamonPattern: 'choji',
    tsubaStyle: 'iron_mokko',
    tsukaWrapColor: 'charcoal',
};

function buildForgedWeapon() {
    const blend: MaterialBlendEntry[] = [
        { materialId: 'meteoric_iron', ratio: 0.6 },
        { materialId: 'tamahagane', ratio: 0.4 },
    ];
    const metallurgy = computeBlendedMetallurgy(blend, 14);
    return createForgedWeapon('Akatsuki', GEOMETRY, metallurgy);
}

class FakeAttacker extends THREE.Object3D implements CombatTarget {
    public parried = 0;
    public hitCount = 0;
    public lastHitForce = 0;
    public attackRange = 2.15;
    takeDamage(amount: number, _hitDirection?: THREE.Vector3, knockbackForce?: number): void {
        this.hitCount++;
        this.lastHitForce = knockbackForce ?? 0;
    }
    onParried(): void {
        this.parried++;
    }
}

class FakeInput implements Partial<InputSystem> {
    public mouseDelta = new THREE.Vector2();
    public isPointerLocked = true;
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
        return new THREE.Vector3();
    }
    on(event: string, fn: (...args: any[]) => void): void {
        if (!this.listeners.has(event)) this.listeners.set(event, []);
        this.listeners.get(event)!.push(fn);
    }
}

function makeCombat(): { combat: CombatSystem; stats: PlayerStats; attacker: FakeAttacker; input: FakeInput } {
    const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 1000);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, 0, 0);
    camera.position.set(0, 0, 0);
    const stats = new PlayerStats();
    stats.currentHp = stats.maxHp;
    stats.currentStamina = stats.maxStamina;
    stats.currentComposure = stats.maxComposure;
    const attacker = new FakeAttacker();
    attacker.updateMatrixWorld(true);
    const input = new FakeInput();
    const combat = new CombatSystem(camera, input as unknown as InputSystem, [], stats);
    combat.drawn = true;
    combat.weapon.mesh.visible = true;
    return { combat, stats, attacker, input };
}

test('forgedWeaponToInventory carries full forge physics into weapon stats', () => {
    const forged = buildForgedWeapon();
    const weapon = forgedWeaponToInventory(forged);
    assert.equal(weapon.ability, 'none');
    assert.equal(weapon.stats.damage, Math.floor(forged.stats.cuttingEfficiency));
    assert.equal(
        weapon.stats.speed,
        Math.min(1.35, Math.max(0.75, 300 / forged.stats.swingSpeedMs)),
    );
    assert.equal(weapon.stats.weight, forged.stats.weightKg);
    assert.equal(weapon.stats.reachCm, forged.stats.tipReachCm);
    assert.equal(weapon.stats.recoveryMs, forged.stats.recoveryMs);
    assert.equal(weapon.stats.staminaCost, forged.stats.staminaCost);
    assert.equal(weapon.stats.parryWindowMs, forged.stats.parryWindowMs);
    assert.equal(weapon.stats.composureDamage, forged.stats.composureDamage);
    assert.equal(weapon.stats.clashStability, forged.stats.clashStability);
    assert.equal(weapon.stats.inertia, forged.stats.inertia);
    assert.equal(weapon.stats.balancePointCm, forged.stats.balancePointCm);
    assert.equal(weapon.stats.feintRecoveryMs, forged.stats.feintRecoveryMs);
    assert.ok(weapon.stats.reachCm! > 0 && weapon.stats.staminaCost! > 0);
});

test('equipWeapon builds sword physics and tuning from forge stats', () => {
    const { combat } = makeCombat();
    const forged = buildForgedWeapon();
    const s = forged.stats;
    combat.equipWeapon({
        id: 'wpn_forge',
        ability: 'none',
        geometry: forged.geometry,
        metallurgy: forged.metallurgy,
        stats: {
            damage: 60,
            speed: 1,
            durability: 90,
            weight: 1.6,
            reachCm: s.tipReachCm,
            recoveryMs: 300,
            staminaCost: 32,
            parryWindowMs: 200,
            composureDamage: 72,
            clashStability: 90,
            inertia: 0.08,
            balancePointCm: 18,
            feintRecoveryMs: 130,
        },
    });

    const sp = (combat as any).swordPhysics;
    assert.ok(Math.abs(sp.swordState.totalLength - forged.geometry.bladeLength / 100) < 1e-6, 'blade length feeds sword physics');
    assert.equal(sp.swordState.mass, 1.6, 'forge weight feeds sword physics mass');
    assert.ok(Math.abs(sp.swordState.balancePoint - 0.18) < 1e-6, 'forge balance point feeds sword physics');
    assert.equal(sp.clashStabilityMod, THREE.MathUtils.clamp(90 / 70, 0.6, 1.4), 'clash stability wired');

    assert.equal((combat as any).forgeParryWindowMs, 200);
    assert.ok(Math.abs((combat as any).forgeStaminaMod - THREE.MathUtils.clamp(32 / 24, 0.7, 1.5)) < 1e-6);
    assert.ok(Math.abs((combat as any).forgeRecoveryMod - THREE.MathUtils.clamp(300 / 240, 0.85, 1.3)) < 1e-6);
    assert.ok(Math.abs((combat as any).forgeComposureForce - THREE.MathUtils.clamp(72 / 50, 0.8, 1.5)) < 1e-6);
    assert.ok(Math.abs((combat as any).forgeFeintRecoveryMod - THREE.MathUtils.clamp(130 / 100, 0.85, 1.3)) < 1e-6);
});

test('forge parry window extends the deflection window', () => {
    const forged = buildForgedWeapon();
    const bladeStat = {
        damage: 60,
        speed: 1,
        durability: 90,
        weight: 1.6,
        reachCm: forged.stats.tipReachCm,
        recoveryMs: 240,
        staminaCost: 24,
        parryWindowMs: 200,
        composureDamage: 50,
        clashStability: 70,
        inertia: forged.stats.inertia,
        balancePointCm: forged.stats.balancePointCm,
        feintRecoveryMs: 100,
    };
    const weapon = { id: 'wpn_forge', ability: 'none' as const, geometry: forged.geometry, metallurgy: forged.metallurgy, stats: bladeStat };

    // Control: default 80ms window misses a parry at t=0.1s.
    const control = makeCombat();
    control.input.setKey('KeyT', true);
    (control.combat as any).onParryIntent(false);
    control.combat.update(0.05);
    control.combat.update(0.05);
    control.attacker.position.set(0, 0, -2);
    control.attacker.updateMatrixWorld(true);
    const controlHp = control.stats.currentHp;
    control.combat.onIncomingAttack(20, control.attacker);
    assert.equal(control.attacker.parried, 0, 'default 80ms window is past by t=0.1s');
    assert.equal(control.stats.currentHp, controlHp - 20);

    // Forged 200ms window catches the same parry.
    const forgedCombat = makeCombat();
    forgedCombat.combat.equipWeapon(weapon);
    forgedCombat.input.setKey('KeyT', true);
    (forgedCombat.combat as any).onParryIntent(false);
    forgedCombat.combat.update(0.05);
    forgedCombat.combat.update(0.05);
    forgedCombat.attacker.position.set(0, 0, -2);
    forgedCombat.attacker.updateMatrixWorld(true);
    const forgedHp = forgedCombat.stats.currentHp;
    forgedCombat.combat.onIncomingAttack(20, forgedCombat.attacker);
    assert.equal(forgedCombat.attacker.parried, 1, 'forged 200ms window catches late parry');
    assert.equal(forgedCombat.stats.currentHp, forgedHp);
});

test('heavier forged blades cost more stamina on committed strikes and recover slower', () => {
    const forged = buildForgedWeapon();
    const defaultCombat = makeCombat();
    const heavyCombat = makeCombat();

    const controlStamina = defaultCombat.stats.currentStamina;
    defaultCombat.combat.update(0.01);
    (defaultCombat.combat as any).onAttackIntent(true);
    assert.ok(defaultCombat.stats.currentStamina <= controlStamina - 25, 'default committed strike costs 25 stamina');

    heavyCombat.combat.equipWeapon({
        id: 'wpn_forge',
        ability: 'none',
        geometry: forged.geometry,
        metallurgy: forged.metallurgy,
        stats: {
            damage: 60,
            speed: 1,
            durability: 90,
            weight: 1.9,
            reachCm: forged.stats.tipReachCm,
            recoveryMs: 312,
            staminaCost: 36,
            parryWindowMs: 90,
            composureDamage: 60,
            clashStability: 60,
            inertia: forged.stats.inertia,
            balancePointCm: forged.stats.balancePointCm,
            feintRecoveryMs: 100,
        },
    });
    const heavyStamina = heavyCombat.stats.currentStamina;
    heavyCombat.combat.update(0.01);
    (heavyCombat.combat as any).onAttackIntent(true);
    assert.ok(heavyCombat.stats.currentStamina <= heavyStamina - 37.5, '36/24 stamina mod scales committed cost to 38');

    const defaultRecovery = (defaultCombat.combat as any).getRecoveryDuration((defaultCombat.combat as any).currentTrajectory, true);
    const heavyRecovery = (heavyCombat.combat as any).getRecoveryDuration((heavyCombat.combat as any).currentTrajectory, true);
    const expectedMod = THREE.MathUtils.clamp(312 / 240, 0.85, 1.3);
    assert.ok(Math.abs(heavyRecovery - defaultRecovery * expectedMod) < 1e-6, 'forge recovery ms scales recovery');
});