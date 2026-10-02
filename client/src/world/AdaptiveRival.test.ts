import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AdaptiveRival } from './AdaptiveRival';
import { CombatPhase } from '../combat/CombatSystem';
import type { CombatTarget } from '../combat/CollisionSystem';

function random(seed = 42): () => number {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

function encounter(index = 0, seed = 42, rng = random(seed)) {
    const rival = new AdaptiveRival(rng);
    rival.configureEncounter(index);
    rival.reset(new THREE.Vector3(0, 0, 20));
    const target: CombatTarget = rival;
    const player = new THREE.Vector3(0, 1.6, 22.4);
    let hits = 0;
    let damage = 0;
    const step = (state = CombatPhase.IDLE, onHit?: () => void) => {
        rival.update(1 / 120, player, amount => {
            hits++;
            damage += amount;
            onHit?.();
        }, state);
    };
    const advance = (seconds: number, state = CombatPhase.IDLE) => {
        for (let i = 0; i < Math.ceil(seconds * 120); i++) step(state);
    };
    const until = (predicate: () => boolean, seconds = 30) => {
        for (let i = 0; i < seconds * 120 && !predicate(); i++) step();
        assert.ok(predicate(), `Timed out: ${rival.phase} / ${rival.intent}`);
    };
    return { rival, target, player, step, advance, until, get hits() { return hits; }, get damage() { return damage; } };
}

test('opening standoff is planted for at least two seconds, then eventually attacks', () => {
    for (let index = 0; index < 3; index++) {
        const e = encounter(index);
        const start = e.rival.position.clone();
        e.advance(2);
        assert.equal(e.rival.intent, 'standoff');
        assert.ok(e.rival.position.distanceTo(start) < 0.01);
        assert.equal(e.hits, 0);
        e.until(() => e.rival.phase === 'commitment');
    }
});

test('one hit per swing and a planted, vulnerable recovery', () => {
    const e = encounter(1);
    e.until(() => e.rival.phase === 'commitment');
    e.player.copy(e.rival.position).add(new THREE.Vector3(Math.sin(e.rival.rotation.y) * 1.3, 1.6, Math.cos(e.rival.rotation.y) * 1.3));
    e.until(() => e.rival.phase === 'recovery');
    assert.equal(e.hits, 1);
    const start = e.rival.position.clone();
    e.advance(0.4);
    assert.equal(e.rival.phase, 'recovery');
    assert.equal(e.rival.isVulnerable, true);
    assert.equal(e.hits, 1);
    assert.ok(e.rival.position.distanceTo(start) < 0.06);
    e.until(() => e.rival.intent === 'retreat');
});

test('committed direction cannot track a sidestep and misses', () => {
    const e = encounter();
    e.until(() => e.rival.phase === 'commitment');
    const yaw = e.rival.rotation.y;
    e.player.copy(e.rival.position).add(new THREE.Vector3(Math.sin(yaw + Math.PI / 2) * 1.4, 1.6, Math.cos(yaw + Math.PI / 2) * 1.4));
    e.until(() => e.rival.phase === 'recovery');
    assert.equal(e.rival.rotation.y, yaw);
    assert.equal(e.hits, 0);
});

test('parry during the hit callback interrupts the swing and leaves recovery', () => {
    const e = encounter(1);
    e.until(() => e.rival.phase === 'commitment');
    e.player.copy(e.rival.position).add(new THREE.Vector3(Math.sin(e.rival.rotation.y) * 1.3, 1.6, Math.cos(e.rival.rotation.y) * 1.3));
    for (let i = 0; i < 60 && e.hits === 0; i++) e.step(CombatPhase.IDLE, () => e.rival.onParried());
    assert.equal(e.hits, 1);
    assert.equal(e.rival.phase, 'staggered');
    e.advance(0.5);
    assert.equal(e.rival.isVulnerable, true);
    assert.equal(e.hits, 1);
    e.until(() => e.rival.intent === 'retreat');
});

test('stamina stays finite, is spent, and regenerates during disengagement', () => {
    const e = encounter(1);
    let minimum = 1;
    for (let i = 0; i < 120 * 90; i++) {
        e.step();
        assert.ok(Number.isFinite(e.rival.staminaRatio));
        assert.ok(e.rival.staminaRatio >= 0 && e.rival.staminaRatio <= 1);
        minimum = Math.min(minimum, e.rival.staminaRatio);
    }
    assert.ok(minimum < 0.8);
    e.player.set(0, 1.6, 0);
    e.advance(30);
    assert.equal(e.rival.staminaRatio, 1);
});

test('safe zone cancels an imminent hit and leash prevents pursuit', () => {
    const e = encounter();
    e.until(() => e.rival.phase === 'commitment');
    e.player.set(0, 1.6, 11.9);
    e.advance(4);
    assert.equal(e.hits, 0);
    e.player.set(0, 1.6, 60);
    e.advance(20);
    assert.equal(e.hits, 0);
    assert.ok(e.rival.position.distanceTo(new THREE.Vector3(0, 0, 20)) < 0.2);
});

test('reset restores health, stamina, pose, observation and one-time reward', () => {
    const e = encounter();
    e.until(() => e.rival.phase === 'commitment');
    e.target.takeDamage(100);
    assert.equal(e.rival.claimDefeatReward(), 150);
    assert.equal(e.rival.claimDefeatReward(), 0);
    e.rival.reset(new THREE.Vector3(3, 0, 20));
    assert.equal(e.rival.health, 100);
    assert.equal(e.rival.staminaRatio, 1);
    assert.equal(e.rival.phase, 'idle');
    assert.equal(e.rival.rotation.y, 0);
    assert.deepEqual(e.rival.position.toArray(), [3, 0, 20]);
    assert.equal(e.rival.claimDefeatReward(), 0);
    e.advance(2);
    assert.equal(e.rival.intent, 'standoff');
});

test('profiles produce reproducible but distinct timing and movement', () => {
    const trace = (index: number) => {
        const e = encounter(index, 17);
        const frames: string[] = [];
        for (let i = 0; i < 120 * 25; i++) {
            e.step();
            if (i % 30 === 0) frames.push(`${e.rival.phase}:${e.rival.intent}:${e.rival.position.z.toFixed(2)}:${e.rival.staminaRatio.toFixed(2)}`);
        }
        return { label: e.rival.temperament, frames };
    };
    const profiles = [0, 1, 2].map(trace);
    assert.equal(new Set(profiles.map(profile => profile.label)).size, 3);
    assert.deepEqual(trace(1), profiles[1]);
    assert.notDeepEqual(profiles[0].frames, profiles[1].frames);
    assert.notDeepEqual(profiles[1].frames, profiles[2].frames);
});

test('damage does not reset an existing stun indefinitely or grant immunity', () => {
    const e = encounter();
    e.advance(4);
    e.rival.takeDamage(1);
    for (let i = 0; i < 8; i++) {
        e.advance(0.08);
        e.rival.takeDamage(1);
    }
    assert.equal(e.rival.health, 91);
    assert.notEqual(e.rival.phase, 'staggered');
    assert.equal(e.rival.intent, 'retreat');
});

test('new windup cannot cause an immediate input-reading reaction', () => {
    const e = encounter(2);
    e.until(() => e.rival.intent === 'observe');
    const intent = e.rival.intent;
    e.advance(0.15, CombatPhase.WINDUP);
    assert.equal(e.rival.intent, intent);
    e.player.copy(e.rival.position).add(new THREE.Vector3(0, 1.6, 2));
    e.advance(0.5, CombatPhase.WINDUP);
    assert.equal(e.rival.intent, 'retreat');
});

test('feints show an early physical windup and never reach commitment', () => {
    const e = encounter(2, 4, () => 0.1);
    e.until(() => e.rival.intent === 'feint', 90);
    const spent = e.rival.staminaRatio;
    assert.ok(spent < 1);
    e.advance(0.15);
    assert.equal(e.rival.phase, 'windup');
    const body = e.rival.children[0];
    assert.ok(Math.abs(body.rotation.y) > 0.01);
    e.until(() => e.rival.phase !== 'windup');
    assert.equal(e.rival.phase, 'recovery');
    assert.ok(e.rival.phaseProgress < 0.02);
});

test('committed whiffs invite an earlier probe than an uncommitted feint', () => {
    const whiff = encounter(2, 12);
    const feint = encounter(2, 12);
    for (const e of [whiff, feint]) {
        e.player.z = 23;
        e.until(() => e.rival.intent === 'observe');
        e.advance(0.25, CombatPhase.WINDUP);
    }
    whiff.advance(0.1, CombatPhase.COMMITMENT);
    feint.advance(0.1, CombatPhase.RECOVERY);
    whiff.advance(0.16, CombatPhase.IMPACT);
    feint.advance(0.16, CombatPhase.RECOVERY);
    whiff.advance(0.5, CombatPhase.RECOVERY);
    feint.advance(0.5, CombatPhase.RECOVERY);
    assert.ok(whiff.rival.position.z > feint.rival.position.z + 0.02);
});

test('safe zone still prevents damage within the physical attack range', () => {
    const e = encounter(1);
    e.rival.reset(new THREE.Vector3(0, 0, 13));
    e.player.set(0, 1.6, 14.6);
    e.until(() => e.rival.phase === 'commitment');
    e.player.set(0, 1.6, 11.9);
    e.advance(0.5);
    assert.equal(e.hits, 0);
});

test('persistent pressure cannot move the rival beyond its home leash', () => {
    const e = encounter(1);
    e.player.set(0, 1.6, 29.5);
    for (let i = 0; i < 120 * 60; i++) {
        e.step();
        assert.ok(e.rival.position.distanceTo(new THREE.Vector3(0, 0, 20)) <= 8.00001);
    }
});
