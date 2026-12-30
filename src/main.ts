import data from './data/songs.json'
import type { Song } from './core/types'
import { Gl } from './stage/gl'
import { Stage } from './stage/stage'
import { still } from './still'

const songs = data as unknown as Song[]
const canvas = document.querySelector<HTMLCanvasElement>('#gl')!
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'
canvas.style.cssText = 'display:block;width:100vw;height:100vh'
const gl = new Gl(canvas)
const stage = new Stage(gl)
gl.resize(innerWidth, innerHeight, devicePixelRatio)
stage.resize(innerWidth, innerHeight)
;(window as unknown as { __still: unknown }).__still = async (o: Parameters<typeof still>[3]) => {
  await still(stage, gl, songs, o)
  const t = performance.now()
  stage.render()
  const px = new Uint8Array(4); const c = gl.renderer.getContext(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px)
  return { ms: Math.round(performance.now() - t), calls: gl.renderer.info.render.calls, tris: gl.renderer.info.render.triangles }
}
