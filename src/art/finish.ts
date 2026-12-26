/** Surface finish: reflections for glass, paint and metal, and procedural wall, leaf and ground detail. */
import * as T from 'three'

/** gloss 0..1, metal 0..1, detail: 0 none, 1 plaster, 2 brick, 3 leaves. Zero is the plain matte toy look. */
export type Finish = [gloss: number, metal: number, detail: number]

const glass: Finish = [1, 0.25, 0], paint: Finish = [0.72, 0.12, 0], metal: Finish = [0.55, 1, 0]
const byColor: Record<string, Finish> = {
  '#163a56': glass, '#3f7fa8': glass, '#69bddd': glass, '#275e85': glass, '#306080': glass, '#ccfcff': glass, '#9fe3e0': glass, '#c5f2ee': glass, '#1fc6fc': glass,
  '#50637a': metal, '#536882': metal, '#bccddd': metal,
  // Police paints and passing cars.
  '#1165ef': paint, '#00ab94': paint, '#ff6736': paint, '#9a4ff4': paint, '#ef4480': paint, '#233757': paint, '#86d61f': paint, '#1565e8': paint,
}
export const finishFor = (color: string): Finish => byColor[color] ?? [0, 0, 0]

/** Tileable value noise. Red: soft patches, green: fine grain. */
export const noise = (() => {
  const n = 256, data = new Uint8Array(n * n * 4)
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const lattice = (cells: number) => {
    const v = Array.from({ length: cells * cells }, rnd)
    return (x: number, y: number) => {
      const fx = x / n * cells, fy = y / n * cells, i = Math.floor(fx), j = Math.floor(fy)
      const s = (t: number) => t * t * (3 - 2 * t), u = s(fx - i), w = s(fy - j)
      const at = (a: number, b: number) => v[(b % cells) * cells + (a % cells)]
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w
    }
  }
  const big = lattice(8), mid = lattice(32), fine = lattice(128)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.set([(big(x, y) * 0.6 + mid(x, y) * 0.4) * 255, (mid(x, y) * 0.35 + fine(x, y) * 0.65) * 255, 0, 255], (y * n + x) * 4)
  const t = new T.DataTexture(data, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
})()

/** Read the per-vertex finish written by bake(). Detail uses object space so that it follows moving things. */
export function applyFinish(m: T.MeshStandardMaterial) {
  m.onBeforeCompile = shader => {
    shader.uniforms.uNoise = { value: noise }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf; varying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vObj = position; vObjN = normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec3 vSurf; varying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vSurf.z > 0.5) {
          float u = abs(vObjN.x) > abs(vObjN.z) ? vObj.z : vObj.x;
          if (vSurf.z < 2.5) {
            float wall = 1.0 - step(0.6, abs(vObjN.y));
            diffuseColor.rgb *= mix(1.0, mix(0.72, 1.06, smoothstep(0.2, 4.0, vObj.y)), wall);
            vec2 q = vec2(u / 0.66, vObj.y / 0.3);
            q.x += 0.5 * mod(floor(q.y), 2.0);
            vec2 f = abs(fract(q) - 0.5), w = fwidth(q);
            float grain = texture2D(uNoise, vec2(u, vObj.y) * 0.19).g;
            if (vSurf.z > 1.5) {
              float mortar = max(smoothstep(0.45 - w.x, 0.45 + w.x, f.x), smoothstep(0.39 - w.y, 0.39 + w.y, f.y));
              float tone = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
              float near = 1.0 - smoothstep(0.3, 0.7, max(w.x, w.y));
              diffuseColor.rgb *= 1.0 + wall * near * (mortar * 0.28 + (1.0 - mortar) * (tone - 0.6) * 0.26);
            } else diffuseColor.rgb *= 1.0 + wall * (grain - 0.5) * 0.2;
          } else {
            diffuseColor.rgb *= 0.55 + 0.9 * texture2D(uNoise, vec2(u + vObj.z * 0.3, vObj.y + vObj.x * 0.3) * 0.42).g;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, vSurf.x);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.7, vSurf.y);')
  }
}

/** Paving, asphalt, grass and water detail for the static ground. aKind follows the order of the surface list in city.ts. */
export function applyGroundFinish(m: T.MeshStandardMaterial) {
  m.onBeforeCompile = shader => {
    shader.uniforms.uNoise = { value: noise }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind; varying float vKind; varying vec2 vXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vXZ = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying float vKind; varying vec2 vXZ;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec4 fine = texture2D(uNoise, vXZ * 0.21), broad = texture2D(uNoise, vXZ * 0.023);
          if (vKind < 0.5) diffuseColor.rgb *= (0.72 + 0.56 * fine.g) * (0.86 + 0.28 * broad.r);
          else if (vKind < 1.5 || (vKind > 3.5 && vKind < 4.5)) {
            vec2 q = vXZ / (vKind < 1.5 ? 1.5 : 0.8);
            q.x += 0.5 * mod(floor(q.y), 2.0);
            vec2 f = abs(fract(q) - 0.5), w = fwidth(q);
            float joint = max(smoothstep(0.47 - w.x, 0.47 + w.x, f.x), smoothstep(0.47 - w.y, 0.47 + w.y, f.y));
            float tone = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
            float near = 1.0 - smoothstep(0.15, 0.45, max(w.x, w.y));
            diffuseColor.rgb *= (0.9 + 0.2 * fine.g) * (1.0 + near * ((tone - 0.5) * 0.09 - joint * 0.2));
          } else if (vKind < 2.5) {
            diffuseColor.rgb *= (0.78 + 0.44 * fine.g) * (0.93 + 0.14 * fine.r);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.04, 0.8), smoothstep(0.46, 0.76, broad.r));
          } else if (vKind < 3.5) diffuseColor.rgb *= (0.86 + 0.28 * fine.g) * (0.93 + 0.14 * broad.r);
          else diffuseColor.rgb *= 0.8 + 0.4 * texture2D(uNoise, vXZ * 0.06).r;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vKind > 4.5) roughnessFactor = 0.12;')
  }
}
