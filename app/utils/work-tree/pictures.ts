// Still pictures of work trees (work-tree, v0.44.0): the team list, the forest and the species picker. A browser only
// allows a few WebGL canvases at once, so a single hidden one draws them all, one per frame, and each is copied into
// its own plain canvas.
import { levelGrowth, type SharedTree } from '#shared/utils/work-tree'
import { createRenderer, frameTree, orbitCamera, sizeToScreen, START_VIEW, type Renderer } from './gl'
import { paletteFor, schemeBehind } from './palette'
import { buildTree, frameAmongOthers } from './scene'
import { planTree } from './species'

export type Picture = { canvas: HTMLCanvasElement, tree: SharedTree, sameScale: number }

type Studio = { canvas: HTMLCanvasElement, renderer: Renderer }
let studio: Studio | null = null
function openStudio(): Studio | null {
  if (studio) return studio
  const canvas = document.createElement('canvas'), renderer = createRenderer(canvas)
  if (!renderer) return null
  canvas.addEventListener('webglcontextlost', () => { studio = null }, { once: true })
  studio = { canvas, renderer }
  return studio
}

/** Below this height in pixels nobody can tell the crown is made of fewer pieces. */
const SMALL = 200
function draw({ canvas, tree, sameScale }: Picture) {
  const studio = sizeToScreen(canvas) ? openStudio() : null, target = canvas.getContext('2d')
  if (!studio || !target) return
  const { width, height } = canvas, aspect = width / height
  const plan = planTree(tree.species, tree.seed), scheme = schemeBehind(canvas)
  const { mesh, frame } = buildTree(plan, levelGrowth(tree.level), 0, paletteFor(tree.species, scheme), height < SMALL ? 0.6 : 1)
  Object.assign(studio.canvas, { width, height })
  studio.renderer.load(mesh)
  studio.renderer.draw(orbitCamera(frameTree(frameAmongOthers(frame, plan, sameScale), aspect), START_VIEW.yaw, START_VIEW.pitch, aspect), scheme)
  target.clearRect(0, 0, width, height)
  target.drawImage(studio.canvas, 0, 0)
}

const waiting = new Map<HTMLCanvasElement, Picture>()
function drawNext() {
  const next = waiting.values().next().value
  if (!next) return
  waiting.delete(next.canvas)
  draw(next)
  if (waiting.size) requestAnimationFrame(drawNext)
}
/** Draws it in one of the next frames; asked again before that, only the last one counts. */
export function requestPicture(picture: Picture) {
  if (!waiting.size) requestAnimationFrame(drawNext)
  waiting.set(picture.canvas, picture)
}
export const forgetPicture = (canvas: HTMLCanvasElement) => { waiting.delete(canvas) }
