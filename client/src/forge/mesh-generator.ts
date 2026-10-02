import * as THREE from "three";
import { BladeGeometry } from "./physics";
import { BlendedMetallurgy } from "./materials";

export function createProceduralSwordMesh(
  geo: BladeGeometry,
  metal: BlendedMetallurgy
): THREE.Group {
  const swordGroup = new THREE.Group();
  swordGroup.name = "CustomForgedSword";

  // Scale: 1 unit = 1 meter. Convert cm to meters
  const lengthM = geo.bladeLength / 100;
  const soriM = geo.curvature / 100;
  const baseWidthM = geo.baseWidth / 100;
  const tipWidthM = geo.tipWidth / 100;
  const baseThickM = geo.baseThickness / 100;
  const tipThickM = geo.tipThickness / 100;
  const tsukaLengthM = geo.tsukaLength / 100;

  // 1. Blade Geometry (Shinogi-zukuri traditional geometry with ridge line)
  const segments = 24;
  const bladeGeo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Each segment has 4 vertices around the cross section:
  // 0: Ha (cutting edge - bottom, y < 0)
  // 1: Shinogi-ji (side ridge left)
  // 2: Mune (spine top, y > 0)
  // 3: Shinogi-ji (side ridge right)
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Curvature: parabolic or torii curve along z axis
    // Sori curves the blade upward / backward (x: sideways, y: edge-to-spine, z: along blade)
    const z = t * lengthM;
    const curveOffset = Math.sin(t * Math.PI * 0.95) * soriM;

    const curWidth = (baseWidthM * (1 - t) + tipWidthM * t) * (t > 0.92 ? (1 - (t - 0.92) / 0.08 * 0.6) : 1);
    const curThick = baseThickM * (1 - t) + tipThickM * t;

    const yHa = -curWidth * 0.55 + curveOffset;
    const yMune = curWidth * 0.45 + curveOffset;
    const yRidge = curveOffset;
    const halfThick = curThick * 0.5;

    // Kissaki (tip) converges
    const isTip = i === segments;
    const effThick = isTip ? 0.0005 : halfThick;

    // 0: Edge (Ha)
    positions.push(0, yHa, z);
    // 1: Left ridge (Shinogi left)
    positions.push(-effThick, yRidge, z);
    // 2: Spine (Mune)
    positions.push(0, yMune, z);
    // 3: Right ridge (Shinogi right)
    positions.push(effThick, yRidge, z);

    // Placeholder normals (will computeVertexNormals later)
    normals.push(0, -1, 0, -1, 0, 0, 0, 1, 0, 1, 0, 0);

    // UVs
    uvs.push(0, t, 0.33, t, 0.66, t, 1, t);
  }

  // Construct triangular faces between segments
  for (let i = 0; i < segments; i++) {
    const rowA = i * 4;
    const rowB = (i + 1) * 4;

    // Ha to left ridge
    indices.push(rowA + 0, rowB + 0, rowB + 1);
    indices.push(rowA + 0, rowB + 1, rowA + 1);

    // Left ridge to mune
    indices.push(rowA + 1, rowB + 1, rowB + 2);
    indices.push(rowA + 1, rowB + 2, rowA + 2);

    // Mune to right ridge
    indices.push(rowA + 2, rowB + 2, rowB + 3);
    indices.push(rowA + 2, rowB + 3, rowA + 3);

    // Right ridge to ha
    indices.push(rowA + 3, rowB + 3, rowB + 0);
    indices.push(rowA + 3, rowB + 0, rowA + 0);
  }

  bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bladeGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  bladeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bladeGeo.setIndex(indices);
  bladeGeo.computeVertexNormals();

  // Create Hamon Procedural Texture (safe in Node.js test environment)
  let hamonTexture: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const hamonCanvas = document.createElement("canvas");
    hamonCanvas.width = 512;
    hamonCanvas.height = 128;
    const ctx = hamonCanvas.getContext("2d");
    if (ctx) {
      // Base metal polish
      ctx.fillStyle = metal.baseColor;
      ctx.fillRect(0, 0, 512, 128);

      // Differential hamon temper line along cutting edge (bottom half)
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(0, 128);

      for (let x = 0; x <= 512; x += 8) {
        let wave = 0;
        if (geo.hamonPattern === "gunome") {
          // Rounded zig-zag hills
          wave = Math.abs(Math.sin(x * 0.08)) * 32 + Math.sin(x * 0.25) * 8;
        } else if (geo.hamonPattern === "notare") {
          // Gentle undulating wave
          wave = Math.sin(x * 0.035) * 24 + 18;
        } else if (geo.hamonPattern === "choji") {
          // Clove blossom clumps
          wave = (Math.sin(x * 0.06) > 0.3 ? 36 : 14) + Math.cos(x * 0.15) * 10;
        } else if (geo.hamonPattern === "midare") {
          // Wild irregular pattern
          wave = Math.sin(x * 0.05) * 20 + Math.sin(x * 0.13) * 16 + Math.cos(x * 0.3) * 6;
        } else {
          // Suguha (straight line)
          wave = 18 + Math.sin(x * 0.2) * 2;
        }
        ctx.lineTo(x, 128 - wave);
      }
      ctx.lineTo(512, 128);
      ctx.closePath();
      ctx.fill();

      // Nie / Nioi crystalline pearl crystals
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.4;
      for (let p = 0; p < 350; p++) {
        const px = Math.random() * 512;
        const py = 85 + Math.random() * 40;
        ctx.fillRect(px, py, 1.5, 1.5);
      }
    }

    hamonTexture = new THREE.CanvasTexture(hamonCanvas);
    hamonTexture.wrapS = THREE.RepeatWrapping;
    hamonTexture.wrapT = THREE.ClampToEdgeWrapping;
  }

  const bladeMat = new THREE.MeshStandardMaterial({
    map: hamonTexture,
    color: new THREE.Color(metal.baseColor),
    metalness: 0.94,
    roughness: 0.18,
    envMapIntensity: 1.5,
  });

  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  swordGroup.add(bladeMesh);

  // 2. Habaki (Brass blade collar at base)
  const habakiGeo = new THREE.BoxGeometry(baseThickM * 1.5, baseWidthM * 1.15, 0.025);
  const habakiMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37, // Polished brass/gold
    metalness: 0.9,
    roughness: 0.25,
  });
  const habakiMesh = new THREE.Mesh(habakiGeo, habakiMat);
  habakiMesh.position.set(0, 0, 0.0125);
  swordGroup.add(habakiMesh);

  // 3. Tsuba (Handguard)
  let tsubaGeo: THREE.BufferGeometry;
  if (geo.tsubaStyle === "iron_mokko") {
    tsubaGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.005, 8);
    tsubaGeo.scale(1.15, 1, 0.85); // Mokko melon lobe shape
  } else if (geo.tsubaStyle === "sukashi_crane") {
    tsubaGeo = new THREE.TorusGeometry(0.038, 0.007, 8, 24);
  } else if (geo.tsubaStyle === "octagonal") {
    tsubaGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.005, 8);
  } else {
    // Minimal round maru-gata
    tsubaGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.005, 32);
  }

  const tsubaMat = new THREE.MeshStandardMaterial({
    color: 0x1f2421, // Aged blackened hammered iron
    metalness: 0.75,
    roughness: 0.55,
  });
  const tsubaMesh = new THREE.Mesh(tsubaGeo, tsubaMat);
  tsubaMesh.rotation.x = Math.PI / 2;
  tsubaMesh.position.set(0, 0, -0.003);
  tsubaMesh.castShadow = true;
  swordGroup.add(tsubaMesh);

  // 4. Tsuka (Handle with Ito Diamond Wrap)
  const tsukaGeo = new THREE.CylinderGeometry(0.014, 0.016, tsukaLengthM, 16);
  tsukaGeo.scale(0.85, 1, 1.25); // Oval cross-section
  const wrapColorHex = geo.tsukaWrapColor === "crimson" ? 0x7f1d1d :
                       geo.tsukaWrapColor === "indigo" ? 0x1e1b4b :
                       geo.tsukaWrapColor === "leather" ? 0x451a03 :
                       geo.tsukaWrapColor === "unbleached" ? 0xd6d3d1 : 0x18181b;

  const tsukaMat = new THREE.MeshStandardMaterial({
    color: wrapColorHex,
    roughness: 0.85,
    metalness: 0.1,
  });
  const tsukaMesh = new THREE.Mesh(tsukaGeo, tsukaMat);
  tsukaMesh.rotation.x = Math.PI / 2;
  tsukaMesh.position.set(0, 0, -tsukaLengthM * 0.5 - 0.005);
  swordGroup.add(tsukaMesh);

  // 5. Kashira (Pommel Cap at end of tsuka)
  const kashiraGeo = new THREE.CylinderGeometry(0.015, 0.014, 0.012, 16);
  const kashiraMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    metalness: 0.85,
    roughness: 0.35,
  });
  const kashiraMesh = new THREE.Mesh(kashiraGeo, kashiraMat);
  kashiraMesh.rotation.x = Math.PI / 2;
  kashiraMesh.position.set(0, 0, -tsukaLengthM - 0.006);
  swordGroup.add(kashiraMesh);

  return swordGroup;
}
