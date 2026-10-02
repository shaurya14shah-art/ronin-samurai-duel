import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Vagabond Manga Post: cinematic grade — inky vignette, film grain,
 *  chromatic aberration, cool desaturated night palette, damage & deflect flashes.
 *  Directly inspired by GLM realism sample.
 * ------------------------------------------------------------------ */

export const MangaGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 1.15 },
    uGrain: { value: 0.055 },
    uDamage: { value: 0 },
    uFlash: { value: 0 },
    uFocus: { value: 0 },
    uSat: { value: 0.82 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uDamage, uFlash, uFocus, uSat;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      // Chromatic aberration grows toward the edges
      float ca = (0.0016 + uFocus * 0.004) * (0.25 + r2 * 3.2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ca).b;

      // Inky contrast & cool desaturation
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, uSat);

      // Deep cool inky shadows, subtle moonlight highlights
      col *= mix(vec3(0.82, 0.92, 1.12), vec3(1.08, 1.02, 0.94), smoothstep(0.05, 0.75, lum));
      col = pow(col, vec3(1.04, 1.0, 0.98));

      // Vignette
      float v = smoothstep(0.95, 0.22, r2 * uVignette * 2.0);
      col *= mix(0.30, 1.0, v);

      // Damage: inky dark crimson creeping from the edges
      if (uDamage > 0.001) {
        float edge = smoothstep(0.02, 0.42, r2);
        col = mix(col, vec3(0.42, 0.02, 0.03), edge * uDamage * 0.85);
        col.r += uDamage * 0.05;
      }

      // Deflect / clash flash
      col += vec3(0.85, 0.95, 1.2) * uFlash * (0.35 + 0.65 * (1.0 - r2 * 2.0));

      // Film grain (manga ink texture)
      float g = hash(uv * vec2(1920.0, 1080.0) + uTime);
      col += (g - 0.5) * uGrain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
