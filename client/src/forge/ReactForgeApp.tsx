import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import ForgeApp from './glm/ForgeApp';
import { ForgedWeapon, BladeGeometry, CalculatedWeaponStats } from './physics';
import { BlendedMetallurgy } from './materials';

let root: Root | null = null;
let host: HTMLElement | null = null;
let removeKeys: (() => void) | null = null;
let returnFocus: HTMLElement | null = null;

export function toHexColor(color: string | undefined): string {
    if (!color) return '#dce4ed';
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    if (/^#[0-9a-f]{3}$/i.test(color)) {
        return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
    }
    const match = color.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (match) {
        const r = Math.min(255, parseInt(match[1], 10)).toString(16).padStart(2, '0');
        const g = Math.min(255, parseInt(match[2], 10)).toString(16).padStart(2, '0');
        const b = Math.min(255, parseInt(match[3], 10)).toString(16).padStart(2, '0');
        return `#${r}${g}${b}`;
    }
    return '#dce4ed';
}

export function glmToForgedWeapon(data: any): ForgedWeapon {
    const { arch, ev, profile, parts, name, colour } = data || {};
    const bladeLength = arch?.bladeLen ? Math.round(arch.bladeLen * 100) : (arch?.reach ? Math.round(arch.reach * 0.75) : 74);
    const curvature = arch?.curve ? Number((arch.curve * 100).toFixed(1)) : 1.8;
    const massKg = Number(arch?.mass ?? 1.2);
    const twoHand = arch?.twoHand ?? true;

    // Hammered Billet Profile Mapping: Real player craftsmanship dictates 3D geometry
    const profileArr: number[] = Array.isArray(profile) && profile.length > 0 ? profile : [];
    let baseThickness = 0.75;
    let tipThickness = 0.45;
    let baseWidth = 3.2;
    let tipWidth = 2.2;
    let dynamicCurvature = curvature;
    let profileFactor = 1.0;

    if (profileArr.length > 0) {
        const n = profileArr.length;
        const baseAvg = profileArr.slice(0, Math.max(1, Math.floor(n * 0.25))).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(n * 0.25));
        const tipAvg = profileArr.slice(Math.floor(n * 0.75)).reduce((a, b) => a + b, 0) / Math.max(1, n - Math.floor(n * 0.75));
        profileFactor = profileArr.reduce((a, b) => a + b, 0) / n;

        // Thicknesses derived from hammer draw
        baseThickness = Number((0.75 * Math.max(0.5, Math.min(1.3, baseAvg))).toFixed(2));
        tipThickness = Number((0.45 * Math.max(0.4, Math.min(1.2, tipAvg))).toFixed(2));

        // Drawing out steel widens the cutting edge
        baseWidth = Number((3.2 * (1 + (1 - baseAvg) * 0.5)).toFixed(2));
        tipWidth = Number((2.2 * (1 + (1 - tipAvg) * 0.65)).toFixed(2));

        // Differential forging curvature (sori)
        const curveDelta = (baseAvg - tipAvg) * 1.5;
        dynamicCurvature = Number(Math.max(0.4, Math.min(4.5, curvature + curveDelta)).toFixed(2));
    }

    // Guard mapping
    let tsubaStyle: BladeGeometry['tsubaStyle'] = 'iron_mokko';
    if (parts?.guard === 'crane') tsubaStyle = 'sukashi_crane';
    else if (parts?.guard === 'dragon') tsubaStyle = 'dragon_maru';
    else if (parts?.guard === 'octa') tsubaStyle = 'octagonal';
    else if (parts?.guard === 'plain') tsubaStyle = 'minimal_plain';

    // Wrap color mapping
    let tsukaWrapColor = 'charcoal';
    if (parts?.grip === 'crimson' || parts?.grip === 'red') tsukaWrapColor = 'crimson';
    else if (parts?.grip === 'indigo' || parts?.grip === 'blue') tsukaWrapColor = 'indigo';
    else if (parts?.grip === 'leather') tsukaWrapColor = 'leather';
    else if (parts?.grip === 'white' || parts?.grip === 'silk') tsukaWrapColor = 'unbleached';

    const geometry: BladeGeometry = {
        bladeLength: Math.min(140, Math.max(35, bladeLength)),
        curvature: Math.min(4.5, Math.max(0, dynamicCurvature)),
        baseWidth: Math.min(5.0, Math.max(2.4, baseWidth)),
        tipWidth: Math.min(4.0, Math.max(1.4, tipWidth)),
        baseThickness: Math.min(1.2, Math.max(0.45, baseThickness)),
        tipThickness: Math.min(0.8, Math.max(0.25, tipThickness)),
        tsukaLength: twoHand ? 26 : 20,
        balanceShift: ev?.stats?.pob ? (ev.stats.pob - 15) / 15 : 0,
        hamonPattern: (ev?.grades?.quench ?? 0.8) > 0.82 ? 'notare' : 'gunome',
        tsubaStyle,
        tsukaWrapColor,
    };

    const metallurgy: BlendedMetallurgy = {
        density: 7.85,
        carbonContent: 0.75,
        tensileStrength: 1250,
        toughness: Math.round(75 + (ev?.grades?.temper ?? 0.8) * 20),
        hardnessHRC: Math.round(58 + (ev?.grades?.quench ?? 0.8) * 8),
        resonanceDampening: 78,
        baseColor: toHexColor(colour),
        luster: 0.85,
        grainTexture: 'folded',
        foldCount: 10,
        effectiveLayers: 1024,
    };

    const effectiveMassKg = Number((massKg * Math.max(0.65, Math.min(1.35, profileFactor))).toFixed(2));

    const stats: CalculatedWeaponStats = {
        weightKg: effectiveMassKg,
        inertia: effectiveMassKg * Math.pow(geometry.bladeLength / 100, 2) * 0.33,
        balancePointCm: ev?.stats?.pob ?? 14,
        sweetSpotStartCm: geometry.bladeLength * 0.65,
        sweetSpotEndCm: geometry.bladeLength * 0.85,
        tipReachCm: geometry.bladeLength + geometry.tsukaLength,
        swingSpeedMs: Math.round((280 / ((ev?.stats?.speed ?? 80) / 75)) * (effectiveMassKg / massKg)),
        recoveryMs: Math.round(220 * (effectiveMassKg / 1.1)),
        staminaCost: Math.round(18 * (effectiveMassKg / 1.1)),
        composureDamage: Math.round((ev?.stats?.poise ?? 25) * (baseThickness / 0.75)),
        cuttingEfficiency: Math.round((ev?.stats?.cut ?? 85) * (0.45 / Math.max(0.25, tipThickness))),
        parryWindowMs: Math.round(140 * ((ev?.stats?.handling ?? 75) / 75)),
        clashStability: Math.round((ev?.stats?.poise ?? 70) * (baseThickness / 0.75)),
        feintRecoveryMs: Math.round(95 / ((ev?.stats?.speed ?? 80) / 75)),
        bladeCategory: geometry.bladeLength > 100 ? 'nodachi' : geometry.bladeLength < 60 ? 'wakizashi' : 'katana',
    };

    return {
        name: name || arch?.name || 'Forged Katana',
        geometry,
        metallurgy,
        stats,
    };
}

export function mountForge(container: HTMLElement, onComplete: (weapon: ForgedWeapon) => void, onCancel?: () => void): void {
    unmountForge();
    returnFocus = document.activeElement as HTMLElement | null;
    host = container;
    container.style.display = 'block';
    container.style.pointerEvents = 'auto';
    if (document.pointerLockElement) document.exitPointerLock();
    root = createRoot(container);
    let settled = false;

    const cancel = () => {
        if (settled) return;
        settled = true;
        unmountForge();
        onCancel?.();
    };

    const complete = (weapon: ForgedWeapon) => {
        if (settled) return;
        settled = true;
        unmountForge();
        onComplete(weapon);
    };

    const handleKey = (event: KeyboardEvent) => {
        // Tab trap for accessibility inside forge UI
        if (event.code === 'Tab') {
            const controls = Array.from(container.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
            if (controls.length > 0) {
                const index = controls.indexOf(document.activeElement as HTMLElement);
                event.preventDefault();
                controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
            }
        }
    };
    window.addEventListener('keydown', handleKey, true);
    removeKeys = () => window.removeEventListener('keydown', handleKey, true);

    root.render(
        <React.StrictMode>
            <ForgeApp
                onEquip={(weaponData) => {
                    const forged = glmToForgedWeapon(weaponData);
                    complete(forged);
                }}
                onClose={cancel}
            />
        </React.StrictMode>
    );
}

export function unmountForge(): void {
    removeKeys?.();
    removeKeys = null;
    const previousRoot = root;
    root = null;
    previousRoot?.unmount();
    if (host) {
        host.style.pointerEvents = 'none';
        host.style.display = 'none';
        host = null;
    }
    returnFocus?.focus();
    returnFocus = null;
}
