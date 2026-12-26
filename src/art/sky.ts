/** A small procedural sky used for the backdrop and for reflections. */
import * as T from 'three'

export function environment(renderer: T.WebGLRenderer): T.WebGLRenderTarget {
  const scene = new T.Scene()
  const dome = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; void main() {
      vec3 ground = vec3(0.16, 0.17, 0.13), horizon = vec3(0.95, 0.97, 1.0), zenith = vec3(0.22, 0.45, 0.85);
      vec3 c = vDir.y < 0.0 ? mix(horizon * 0.55, ground, smoothstep(0.0, 0.25, -vDir.y)) : mix(horizon, zenith, smoothstep(0.0, 0.6, vDir.y));
      c += vec3(6.0, 5.2, 3.8) * pow(max(dot(vDir, normalize(vec3(-0.35, 0.82, 0.45))), 0.0), 180.0);
      gl_FragColor = vec4(c, 1.0); }`,
  }))
  scene.add(dome)
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.03)
  pmrem.dispose()
  dome.geometry.dispose()
  dome.material.dispose()
  return target
}

/** Screen-space gradient behind the town. */
export function backdrop(top: string, bottom: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 4; canvas.height = 256
  const c = canvas.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, top); g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(0, 0, 4, 256)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  return t
}
