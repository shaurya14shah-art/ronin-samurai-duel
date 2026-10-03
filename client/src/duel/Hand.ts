import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A right hand closed around a katana grip, sculpted procedurally.
//
// Frame (the sword's): the grip runs along z (toward the blade at +z), the spine side is +y,
// the flat is ±x. The grip's axis passes through the origin. Fingers are single smooth tubes
// swept around the grip (proximal, middle and distal phalanges, with knuckle swellings and
// joint creases). The back of the hand is a loft from the knuckle row to the wrist, with the
// metacarpal heads standing out; the thumb comes over from the palm side and rests on the index
// finger. Skin: a physical material with sheen, pore relief and colour that reddens at the
// knuckles and darkens in the creases (vertex colours).

// The back of the hand lies over the top of the grip: from the knuckle row (on the +x upper
// side, where the fingers begin) it runs up over the grip toward the thumb side, and a little
// back along it, to the wrist.
export const WRIST = new THREE.Vector3(-0.04, 0.068, -0.022);

const GRIP_R = 0.0158;

/** A cross-section: centre, tangent, radius across (b), optional radius through (n), palm-side flattening, colour tone. */
interface Ring { c: THREE.Vector3; t: THREE.Vector3; r: number; rn?: number; flat: number; tone: number }

/** A tube through rings (centre, tangent, radius, flattening, colour tone), capped round at the end. */
function sweep(rings: Ring[], radial = 18, capStart = false): THREE.BufferGeometry {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const up = new THREE.Vector3(0, 0, 1);
    let prevN = new THREE.Vector3();
    const frames = rings.map((ring, i) => {
        const t = ring.t.clone().normalize();
        let n = i === 0 ? new THREE.Vector3().crossVectors(t, Math.abs(t.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize() : prevN.clone().sub(t.clone().multiplyScalar(prevN.dot(t))).normalize();
        if (n.lengthSq() < 1e-6) n = new THREE.Vector3(1, 0, 0);
        prevN = n;
        const b = new THREE.Vector3().crossVectors(t, n).normalize();
        return { n, b };
    });
    // Close the tip: add shrinking rings past the last one.
    const last = rings[rings.length - 1];
    const tipRings: Ring[] = [];
    for (let k = 1; k <= 4; k++) {
        const f = k / 4;
        const k2 = Math.cos(f * Math.PI / 2);
        const reach = Math.min(last.r, last.rn ?? last.r) * 0.9 * Math.sin(f * Math.PI / 2);
        tipRings.push({ c: last.c.clone().addScaledVector(last.t.clone().normalize(), reach), t: last.t, r: last.r * k2 + 1e-5, rn: last.rn !== undefined ? last.rn * k2 + 1e-5 : undefined, flat: last.flat, tone: last.tone });
    }
    const all = [...rings, ...tipRings];
    const allFrames = [...frames, ...tipRings.map(() => frames[frames.length - 1])];
    all.forEach((ring, i) => {
        const { n, b } = allFrames[i];
        for (let k = 0; k <= radial; k++) {
            const a = (k / radial) * Math.PI * 2;
            // Flattened on the palm side (-n): fingers are not round tubes.
            const ca = Math.cos(a), sa = Math.sin(a);
            const rn = (ring.rn ?? ring.r) * (ca < 0 ? 1 - ring.flat : 1);
            const p = ring.c.clone().addScaledVector(n, ca * rn).addScaledVector(b, sa * ring.r);
            pos.push(p.x, p.y, p.z);
            col.push(ring.tone, ring.tone * 0.97, ring.tone * 0.96);
            if (i > 0 && k < radial) {
                const p0 = (i - 1) * (radial + 1) + k, p1 = i * (radial + 1) + k;
                idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1);
            }
        }
    });
    if (capStart) {
        const c0 = all[0].c, center = pos.length / 3;
        pos.push(c0.x, c0.y, c0.z); col.push(all[0].tone, all[0].tone, all[0].tone);
        for (let k = 0; k < radial; k++) idx.push(center, k, k + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Point on a circle around the grip axis at angle φ (from +x toward +y), radius r, along z. */
const around = (phi: number, r: number, z: number) => new THREE.Vector3(Math.cos(phi) * r, Math.sin(phi) * r, z);

/**
 * One finger wrapping the grip: from its knuckle (MCP) around the grip to the tip.
 * `len` scales the phalanges; `curl` is how far around (radians) the finger reaches.
 */
function finger(z: number, width: number, len: number, curl: number, spread: number): THREE.BufferGeometry {
    const rings: Ring[] = [];
    const R = GRIP_R + width * 0.95;
    // Phalanx lengths (proximal, middle, distal) as fractions; joints swell, creases darken.
    const joints = [0, 0.48, 0.79, 1];
    const steps = 40;
    const start = 0.95; // MCP angle (rad), on the back-top of the grip
    for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const phi = start - curl * s;
        // The knuckle sits a little proud of the wrap; the tip presses into the grip.
        const r = R + 0.004 * (1 - s) - 0.0015 * s;
        const c = around(phi, r, z + spread * s);
        const t = new THREE.Vector3(Math.sin(phi), -Math.cos(phi), spread / (curl * R)).normalize();
        let rad = width * (1 - 0.22 * s);
        let tone = 0.98;
        for (const j of joints.slice(1, 3)) {
            const d = Math.abs(s - j);
            rad *= 1 + 0.12 * Math.exp(-(d * d) / 0.0012);      // knuckle swelling
            tone -= 0.1 * Math.exp(-(d * d) / 0.0004);            // crease
        }
        if (s < 0.08) tone = 0.96 + s;                            // base of the finger
        rings.push({ c, t, r: rad, flat: 0.28, tone });
    }
    void len;
    return sweep(rings, 16);
}

/**
 * Back of the hand and palm: a swept volume from the wrist to the knuckle row, wide across the
 * hand (z) and thinner through it, rounded closed over the knuckles. The fingers grow from its
 * knuckle end; its wrist end disappears into the forearm.
 */
export const KNUCKLES = new THREE.Vector3(0.015, 0.024, 0.001);

function palm(): THREE.BufferGeometry {
    const rings: Ring[] = [];
    const n = 20;
    const dir = new THREE.Vector3().subVectors(KNUCKLES, WRIST);
    for (let i = 0; i <= n; i++) {
        const s = i / n;
        // A slight arch: the back of the hand rises between wrist and knuckles.
        const c = new THREE.Vector3().lerpVectors(WRIST, KNUCKLES, s).add(new THREE.Vector3(0.003, 0.004, 0).multiplyScalar(Math.sin(Math.PI * s)));
        const across = THREE.MathUtils.lerp(0.027, 0.04, Math.pow(s, 0.7));   // half-width across the hand
        const through = THREE.MathUtils.lerp(0.019, 0.013, s);                 // half-thickness
        const tone = 0.97 + (s > 0.85 ? (s - 0.85) * 0.25 : 0);              // knuckles a touch redder
        rings.push({ c, t: dir, r: across, rn: through, flat: 0.15, tone });
    }
    return sweep(rings, 32, true);
}

/** The thumb: from the base of the palm, over the top of the grip, resting on the index finger. */
function thumb(): THREE.BufferGeometry {
    // From the ball of the thumb behind the grip, round the far side, its tip resting on the
    // ends of the index and middle fingers.
    const pts = [
        new THREE.Vector3(-0.03, 0.05, -0.02),
        new THREE.Vector3(-0.036, 0.031, -0.004),
        new THREE.Vector3(-0.034, 0.011, 0.012),
        new THREE.Vector3(-0.028, -0.006, 0.024),
        new THREE.Vector3(-0.02, -0.016, 0.031),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const rings: Ring[] = [];
    for (let i = 0; i <= 30; i++) {
        const s = i / 30;
        const crease = Math.exp(-((s - 0.62) ** 2) / 0.0006);
        rings.push({ c: curve.getPoint(s), t: curve.getTangent(s), r: THREE.MathUtils.lerp(0.0122, 0.0088, s) * (1 + 0.08 * crease), flat: 0.25, tone: 0.98 - crease * 0.08 });
    }
    return sweep(rings, 16, true);
}

function skinTextures(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
    const S = 256;
    const heights = new Float32Array(S * S);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 2600; i++) {
        const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S);
        heights[y * S + x] -= 0.6 + rnd() * 0.4; // pores
    }
    for (let l = 0; l < 60; l++) {
        // Fine skin lines.
        let x = rnd() * S, y = rnd() * S;
        const a = rnd() * Math.PI;
        for (let k = 0; k < 40; k++) { x += Math.cos(a); y += Math.sin(a) * 0.4; heights[((Math.floor(y) % S + S) % S) * S + ((Math.floor(x) % S + S) % S)] -= 0.3; }
    }
    const n = document.createElement('canvas'), r = document.createElement('canvas');
    n.width = n.height = r.width = r.height = S;
    const ng = n.getContext('2d')!, rg = r.getContext('2d')!;
    const ni = ng.createImageData(S, S), ri = rg.createImageData(S, S);
    const at = (x: number, y: number) => heights[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 0.6, dy = (at(x, y + 1) - at(x, y - 1)) * 0.6;
        const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        ni.data[i] = (-dx / l * 0.5 + 0.5) * 255; ni.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; ni.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
        const rough = 0.5 + Math.max(-0.2, at(x, y)) * -0.3 + rnd() * 0.06;
        ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rough * 255; ri.data[i + 3] = 255;
    }
    ng.putImageData(ni, 0, 0); rg.putImageData(ri, 0, 0);
    const normalMap = new THREE.CanvasTexture(n), roughnessMap = new THREE.CanvasTexture(r);
    for (const t of [normalMap, roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); }
    return { normalMap, roughnessMap };
}

let skinMaps: ReturnType<typeof skinTextures> | null = null;

/** Physical skin: sheen for the soft scattering at grazing angles, pores, slight oil. */
export function skinMaterial(tone: number, vertexColors = true): THREE.MeshPhysicalMaterial {
    if (!skinMaps && typeof document !== 'undefined') skinMaps = skinTextures();
    return new THREE.MeshPhysicalMaterial({
        color: tone, vertexColors, roughness: 0.72, roughnessMap: skinMaps?.roughnessMap ?? null,
        normalMap: skinMaps?.normalMap ?? null, normalScale: new THREE.Vector2(0.45, 0.45),
        sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xb05a40),
    });
}

/** UVs from position (the skin maps are tiny-scale noise; any smooth mapping serves). */
function boxUV(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i)) * 30; uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.5) * 30; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
}

/** A right fist around the grip; mirror with scale.x = -1 for the left. */
export function makeHand(skin: THREE.Material, cover: THREE.Material = skin): THREE.Group {
    const g = new THREE.Group();
    // Index at +z (toward the tsuba), little finger at -z: widths and reach taper.
    const fingers = [
        { z: 0.028, w: 0.0088, curl: 3.55 },
        { z: 0.009, w: 0.0092, curl: 3.7 },
        { z: -0.0095, w: 0.0087, curl: 3.6 },
        { z: -0.0265, w: 0.0076, curl: 3.35 },
    ];
    for (const f of fingers) g.add(new THREE.Mesh(boxUV(finger(f.z, f.w, 1, f.curl, -0.002)), skin));
    // The back of the hand: bare, or under the tekko.
    g.add(new THREE.Mesh(boxUV(palm()), cover));
    g.add(new THREE.Mesh(boxUV(thumb()), skin));
    return g;
}

/** Colour a forearm (lathe along y, elbow at 0): paler on the inside, weathered toward the back of the wrist. */
export function tintForearm(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const a = Math.atan2(z, x);
        const inside = Math.max(0, Math.sin(a));              // the inner forearm sees less sun
        const vein = Math.exp(-((a - 1.2) ** 2) / 0.02) * Math.max(0, Math.sin(y * 9)) * 0.04;
        const k = 0.94 + inside * 0.08 - vein - (1 - y) * 0.03;
        col.set([k * 1.0, k * 0.97, k * 0.95], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 6);
    return g;
}

/**
 * Tekko: the cloth guards swordsmen bound over the forearm and the back of the hand. Indigo
 * cotton quilted with sashiko stitches, worn soft at the edges.
 */
export function tekkoMaterial(): THREE.MeshPhysicalMaterial {
    const S = 256;
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    let map: THREE.CanvasTexture | null = null, bump: THREE.CanvasTexture | null = null;
    if (c) {
        c.width = c.height = S;
        const g = c.getContext('2d')!;
        g.fillStyle = '#1d2433'; g.fillRect(0, 0, S, S);
        let seed = 3;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        // Weave: fine cross-hatching of slightly different blues.
        for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${40 + rnd() * 30},${50 + rnd() * 30},${80 + rnd() * 40},0.25)`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1); }
        // Sashiko: a grid of short running stitches with small crosses (jūji-zashi).
        g.strokeStyle = 'rgba(220,214,196,0.85)'; g.lineWidth = 1.6; g.setLineDash([5, 4]);
        for (let k = 8; k < S; k += 32) {
            g.beginPath(); g.moveTo(0, k); g.lineTo(S, k); g.stroke();
            g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.stroke();
        }
        g.setLineDash([]);
        map = new THREE.CanvasTexture(c);
        map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(2, 3);
        const b = document.createElement('canvas'); b.width = b.height = S;
        const bg = b.getContext('2d')!;
        bg.fillStyle = '#808080'; bg.fillRect(0, 0, S, S);
        bg.strokeStyle = '#303030'; bg.lineWidth = 2; bg.setLineDash([5, 4]);
        for (let k = 8; k < S; k += 32) { bg.beginPath(); bg.moveTo(0, k); bg.lineTo(S, k); bg.stroke(); bg.beginPath(); bg.moveTo(k, 0); bg.lineTo(k, S); bg.stroke(); }
        bump = new THREE.CanvasTexture(b);
        bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
        bump.repeat.copy(map.repeat);
    }
    return new THREE.MeshPhysicalMaterial({ color: 0x9096a6, map, bumpMap: bump, bumpScale: 1.5, roughness: 0.92, sheen: 0.5, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x4a5a80) });
}
