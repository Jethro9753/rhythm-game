import './ui/fonts.css'
import data from './data/songs.json'
import type { Song } from './core/types'
import { Keys } from './hud/keys'
import { Gl } from './stage/gl'
import { Stage } from './stage/stage'
import { still } from './still'

const songs = data as unknown as Song[]
const canvas = document.querySelector<HTMLCanvasElement>('#gl')!
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'
canvas.style.cssText = 'display:block;width:100vw;height:100vh'
const gl = new Gl(canvas)
await Promise.all(['GSong', 'GBrush', 'GWild', 'GGrass', 'GCute', 'GFat', 'GWei', 'GLub', 'GHei', 'GNum', 'GNum2'].map(f => document.fonts.load(`40px ${f}`, '空').catch(() => [])))
const stage = new Stage(gl), keys = new Keys(gl)
gl.resize(innerWidth, innerHeight, devicePixelRatio)
stage.resize(innerWidth, innerHeight); keys.resize(innerWidth, innerHeight)
;(window as unknown as { __still: unknown }).__still = async (o: Parameters<typeof still>[3]) => {
  await still(stage, keys, songs, o)
  const t = performance.now()
  gl.renderer.info.autoReset = false; gl.renderer.info.reset()
  stage.render()
  const { calls, triangles } = gl.renderer.info.render
  gl.over(keys.scene, keys.cam)
  const px = new Uint8Array(4), c = gl.renderer.getContext(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px)
  return { ms: Math.round(performance.now() - t), calls, triangles }
}
