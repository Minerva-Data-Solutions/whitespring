// L'arbre de la feina (work-tree, v0.42.0): a tiny WebGL renderer, no library. One mesh, one shader with soft sky and
// sun light (the shade is already in the mesh). It draws only when asked: the caller decides when something changed.
import { SUN } from './crown'
import { VERTEX_SIZE, type Mesh } from './mesh'
import type { Scheme } from './palette'
import type { Frame } from './scene'
import { cross, dot, normalize, subtract, type Vec } from './vector'

type Matrix = Float32Array
const FIELD_OF_VIEW = 0.52
/** How the tree is seen until someone turns it. */
export const START_VIEW = { yaw: 0.6, pitch: 0.3 }

function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Float32Array(16)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) out[i * 4 + j]! += a[k * 4 + j]! * b[i * 4 + k]!
  return out
}
function perspective(aspect: number, near: number, far: number): Matrix {
  const zoom = 1 / Math.tan(FIELD_OF_VIEW / 2), out = new Float32Array(16)
  out[0] = zoom / aspect; out[5] = zoom; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = 2 * far * near / (near - far)
  return out
}
function lookAt(eye: Vec, target: Vec): Matrix {
  const z = normalize(subtract(eye, target)), x = normalize([z[2], 0, -z[0]]), y = cross(z, x)
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1])
}

/** Where the camera looks (`y`) and from how far, so the whole tree fits. */
export type Framing = { y: number, distance: number }
export function frameTree(frame: Frame, aspect: number): Framing {
  const tilt = Math.cos(START_VIEW.pitch), top = frame.height * tilt + 0.06, bottom = -frame.base * Math.sin(START_VIEW.pitch) - frame.depth
  const half = Math.max((top - bottom) / 2, frame.halfWidth / aspect, 0.42) * 1.14
  return { y: (top + bottom) / 2 / tilt, distance: half / Math.tan(FIELD_OF_VIEW / 2) + 0.35 }
}

export type Camera = { eye: Vec, viewProjection: Matrix }
/** A camera turning around the tree: `yaw` around it, `pitch` above the horizon. */
export function orbitCamera({ y, distance }: Framing, yaw: number, pitch: number, aspect: number): Camera {
  const eye: Vec = [Math.sin(yaw) * Math.cos(pitch) * distance, y + Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance]
  return { eye, viewProjection: multiply(perspective(aspect, 0.1, 60), lookAt(eye, [0, y, 0])) }
}

/** Where a point of the tree falls on a canvas of that size, and how far it is from the camera. */
export function toScreen({ viewProjection: m }: Camera, [x, y, z]: Vec, width: number, height: number) {
  const distance = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!
  return {
    x: ((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / distance * 0.5 + 0.5) * width,
    y: (0.5 - (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / distance * 0.5) * height,
    distance,
  }
}

const VERTEX = `attribute vec3 aAt, aNormal, aColour, aLight; uniform mat4 uView; varying vec3 vAt, vNormal, vColour, vLight;
void main(){ vAt = aAt; vNormal = aNormal; vColour = aColour; vLight = aLight; gl_Position = uView * vec4(aAt, 1.); }`
// vLight: how open the sky is, how much sun arrives, and softness (light through a leaf). The last line is a faint rim.
const FRAGMENT = `precision mediump float; varying vec3 vAt, vNormal, vColour, vLight; uniform vec3 uSky, uGround, uSun, uSunAt, uEye;
void main(){
  vec3 normal = normalize(vNormal), eye = normalize(uEye - vAt);
  float facing = dot(normal, uSunAt), sun = mix(max(facing, 0.), max(facing * .62 + .38, 0.), .45 + .35 * vLight.z);
  vec3 ambient = mix(uGround, uSky, normal.y * .5 + .5) * mix(.6, 1., vLight.x);
  vec3 colour = vColour * (ambient * .74 + uSun * sun * vLight.y * .42);
  colour = mix(colour, colour * colour * (3. - 2. * colour), .08);
  colour += vColour * uSun * pow(1. - max(dot(normal, eye), 0.), 3.) * .1 * vLight.x;
  gl_FragColor = vec4(colour, 1.);
}`
const ATTRIBUTES = ['aAt', 'aNormal', 'aColour', 'aLight']

const LIGHTS: Record<Scheme, { sky: Vec, ground: Vec, sun: Vec }> = {
  light: { sky: [1, 0.985, 0.95], ground: [0.66, 0.66, 0.6], sun: [1, 0.955, 0.86] },
  dark: { sky: [0.93, 0.95, 0.98], ground: [0.5, 0.51, 0.5], sun: [1, 0.95, 0.86] },
}

/** Gives the canvas as many pixels as it shows on this screen; false while it is not on it. */
export function sizeToScreen(canvas: HTMLCanvasElement) {
  const density = Math.min(devicePixelRatio, 2), width = Math.round(canvas.clientWidth * density), height = Math.round(canvas.clientHeight * density)
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  return width > 0 && height > 0
}

export type Renderer = NonNullable<ReturnType<typeof createRenderer>>
/** A renderer on `canvas`, or null where WebGL is not available (the tree's text still says everything). */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true })
  if (!gl) return null
  const compile = (type: number, source: string) => { const shader = gl.createShader(type)!; gl.shaderSource(shader, source); gl.compileShader(shader); return shader }
  const program = gl.createProgram()
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const at = { view: uniform('uView'), eye: uniform('uEye'), sky: uniform('uSky'), ground: uniform('uGround'), sun: uniform('uSun'), sunAt: uniform('uSunAt') }
  gl.uniform3fv(at.sunAt, SUN)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  ATTRIBUTES.forEach((name, i) => {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, VERTEX_SIZE * 4, i * 3 * 4)
  })
  let indexCount = 0

  return {
    load({ vertices, indices }: Mesh) {
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
      indexCount = indices.length
    },
    draw({ eye, viewProjection }: Camera, scheme: Scheme) {
      const light = LIGHTS[scheme]
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(at.view, false, viewProjection)
      gl.uniform3fv(at.eye, eye); gl.uniform3fv(at.sky, light.sky); gl.uniform3fv(at.ground, light.ground); gl.uniform3fv(at.sun, light.sun)
      gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0)
    },
    /** Right after `draw`, before the browser shows it: whether nothing was drawn at that point (0…1, from the top left). */
    isClear(x: number, y: number) {
      const pixel = new Uint8Array(4)
      gl.readPixels(Math.floor(x * canvas.width), Math.floor((1 - y) * canvas.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return !pixel[3]
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
