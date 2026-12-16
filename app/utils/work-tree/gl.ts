// L'arbre de la feina (work-tree, v0.42.0): a tiny WebGL renderer, no library. Four shapes (a smooth ball, a tapered
// log, the island's soil and a flat disc for the soft shadow), one shader with soft sky and sun light. It draws only
// when asked: the caller decides when something changed.
import type { Item, Quat, Shape, Vec } from './scene'
import { norm } from './scene'

type Mat = Float32Array

function compose(p: Vec, q: Quat, s: Vec): Mat {
  const [x, y, z, w] = q, o = new Float32Array(16)
  o[0] = (1 - 2 * (y * y + z * z)) * s[0]; o[1] = 2 * (x * y + w * z) * s[0]; o[2] = 2 * (x * z - w * y) * s[0]
  o[4] = 2 * (x * y - w * z) * s[1]; o[5] = (1 - 2 * (x * x + z * z)) * s[1]; o[6] = 2 * (y * z + w * x) * s[1]
  o[8] = 2 * (x * z + w * y) * s[2]; o[9] = 2 * (y * z - w * x) * s[2]; o[10] = (1 - 2 * (x * x + y * y)) * s[2]
  o[12] = p[0]; o[13] = p[1]; o[14] = p[2]; o[15] = 1
  return o
}
/** Normals turn with the shape and scale by the inverse: R · S⁻¹. */
function normalMatrix(q: Quat, s: Vec) {
  const m = compose([0, 0, 0], q, [1 / s[0], 1 / s[1], 1 / s[2]])
  return new Float32Array([m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!])
}
function multiply(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0
    for (let k = 0; k < 4; k++) s += a[k * 4 + j]! * b[i * 4 + k]!
    o[i * 4 + j] = s
  }
  return o
}
function perspective(fov: number, aspect: number, near: number, far: number): Mat {
  const t = 1 / Math.tan(fov / 2), o = new Float32Array(16)
  o[0] = t / aspect; o[5] = t; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far)
  return o
}
function lookAt(eye: Vec, at: Vec): Mat {
  const z = norm([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]])
  const x = norm([z[2], 0, -z[0]]) // up × z, with up = +Y
  const y: Vec = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
  const dot = (a: Vec) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1])
}

/** A camera turning around the tree: `yaw` around it, `pitch` above the horizon, looking at height `y`. */
export function orbitCamera(f: { y: number, dist: number }, yaw: number, pitch: number, aspect: number) {
  const eye: Vec = [Math.sin(yaw) * Math.cos(pitch) * f.dist, f.y + Math.sin(pitch) * f.dist, Math.cos(yaw) * Math.cos(pitch) * f.dist]
  return { eye, viewProjection: multiply(perspective(0.52, aspect, 0.1, 60), lookAt(eye, [0, f.y, 0])) }
}

interface Geometry { p: number[], n: number[], i: number[] }
function ball(lat = 14, lon = 22): Geometry {
  const g: Geometry = { p: [], n: [], i: [] }
  for (let a = 0; a <= lat; a++) for (let b = 0; b <= lon; b++) {
    const t = a * Math.PI / lat, f = b * 2 * Math.PI / lon, v = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]
    g.p.push(...v); g.n.push(...v)
  }
  for (let a = 0; a < lat; a++) for (let b = 0; b < lon; b++) { const k = a * (lon + 1) + b; g.i.push(k, k + lon + 1, k + 1, k + 1, k + lon + 1, k + lon + 2) }
  return g
}
/** A tube from y = 0 (radius 1) to y = 1 (radius `top`), open at both ends. */
function tube(top: number, seg = 18): Geometry {
  const g: Geometry = { p: [], n: [], i: [] }
  for (let b = 0; b <= seg; b++) {
    const f = b * 2 * Math.PI / seg, c = Math.cos(f), s = Math.sin(f), n = norm([c, 1 - top, s])
    g.p.push(c, 0, s, c * top, 1, s * top); g.n.push(...n, ...n)
  }
  for (let b = 0; b < seg; b++) { const k = b * 2; g.i.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) }
  return g
}
const DISC: Geometry = { p: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], i: [0, 2, 1, 0, 3, 2] }

const VERTEX = `attribute vec3 aP; attribute vec3 aN; uniform mat4 uVP, uM; uniform mat3 uNm; varying vec3 vN, vW, vL;
void main(){ vec4 w = uM * vec4(aP, 1.); vW = w.xyz; vN = uNm * aN; vL = aP; gl_Position = uVP * w; }`
// Soft light: sky from above, warm ground from below, a wrapped sun (no hard terminator) and a faint rim.
const FRAGMENT = `precision mediump float; uniform vec3 uC, uSky, uGnd, uSun, uL, uEye; uniform float uShadow; varying vec3 vN, vW, vL;
void main(){
  if (uShadow > 0.) { float a = smoothstep(1., 0., length(vL.xz)); gl_FragColor = vec4(uC, a * a * uShadow); return; }
  vec3 n = normalize(vN), v = normalize(uEye - vW);
  float wrap = max(dot(n, uL) * .5 + .5, 0.); wrap *= wrap;
  vec3 col = uC * (mix(uGnd, uSky, n.y * .5 + .5) * .6 + uSun * wrap * .62);
  col += uSky * pow(1. - max(dot(n, v), 0.), 3.) * .07;
  gl_FragColor = vec4(col, 1.);
}`

export interface Light { sky: string, ground: string, sun: string }
export const LIGHTS: Record<'light' | 'dark', Light> = {
  light: { sky: '#fff8ec', ground: '#9a8b74', sun: '#fff1dc' },
  dark: { sky: '#f3f1e6', ground: '#6d6455', sun: '#fff0da' },
}
const rgb = (hex: string) => [Number.parseInt(hex.slice(1, 3), 16) / 255, Number.parseInt(hex.slice(3, 5), 16) / 255, Number.parseInt(hex.slice(5, 7), 16) / 255]
const SUN_DIR = norm([0.5, 1, 0.45])

/** A renderer on `canvas`, or null where WebGL is not available (the tree's text still says everything). */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true })
  if (!gl) return null
  const compile = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const program = gl.createProgram()
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = { vp: at('uVP'), m: at('uM'), nm: at('uNm'), c: at('uC'), sky: at('uSky'), gnd: at('uGnd'), sun: at('uSun'), l: at('uL'), eye: at('uEye'), shadow: at('uShadow') }
  const aP = gl.getAttribLocation(program, 'aP'), aN = gl.getAttribLocation(program, 'aN')
  gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const buffer = (target: number, data: Float32Array | Uint16Array) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b }
  const shapes = Object.fromEntries((Object.entries({ ball: ball(), log: tube(0.72), soil: tube(1.1, 40), disc: DISC }) as [Shape, Geometry][]).map(([k, g]) => [k, {
    p: buffer(gl.ARRAY_BUFFER, new Float32Array(g.p)), n: buffer(gl.ARRAY_BUFFER, new Float32Array(g.n)), i: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i)), count: g.i.length,
  }])) as Record<Shape, { p: WebGLBuffer, n: WebGLBuffer, i: WebGLBuffer, count: number }>

  return {
    draw(items: Item[], camera: { eye: Vec, viewProjection: Mat }, light: Light) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(u.vp, false, camera.viewProjection)
      gl.uniform3fv(u.eye, camera.eye)
      gl.uniform3fv(u.sky, rgb(light.sky)); gl.uniform3fv(u.gnd, rgb(light.ground)); gl.uniform3fv(u.sun, rgb(light.sun)); gl.uniform3fv(u.l, SUN_DIR)
      for (const it of items) {
        const g = shapes[it.shape], q = it.q ?? [0, 0, 0, 1]
        gl.bindBuffer(gl.ARRAY_BUFFER, g.p); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, g.n); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.i)
        gl.uniformMatrix4fv(u.m, false, compose(it.p, q, it.s))
        gl.uniformMatrix3fv(u.nm, false, normalMatrix(q, it.s))
        gl.uniform3fv(u.c, rgb(it.c))
        gl.uniform1f(u.shadow, it.shadow ?? 0)
        // The shadow lies on the grass without fighting it for depth; everything else is solid.
        if (it.shadow) { gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST) }
        else { gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST) }
        gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0)
      }
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
