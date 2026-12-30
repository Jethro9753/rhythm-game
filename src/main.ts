import './ui/fonts.css'
import './ui/app.css'
import data from './data/songs.json'
import { takeKey } from './core/key'
import { makeLibrary } from './core/library'
import { makePlayer } from './core/player'
import { loadSettings } from './core/settings'
import type { Song } from './core/types'
import { Keys } from './hud/keys'
import { Gl } from './stage/gl'
import { Stage } from './stage/stage'
import { still } from './still'
import { startApp } from './ui/app'

const songs = data as unknown as Song[]
const canvas = document.querySelector<HTMLCanvasElement>('#gl')!
// 招牌、棋子、标题的字都要先有，再搭布景
await Promise.all([...document.fonts].map(f => f.load().catch(() => null)))
const gl = new Gl(canvas, loadSettings().quality === 'low' ? 0 : 4)
const stage = new Stage(gl), keys = new Keys(gl)

if (new URLSearchParams(location.search).has('still')) {
  // 截图用：tools/shot.mjs
  gl.resize(innerWidth, innerHeight, devicePixelRatio); stage.resize(innerWidth, innerHeight); keys.resize(innerWidth, innerHeight)
  let game: Awaited<ReturnType<typeof still>>, at = 0
  Object.assign(window, {
    __stage: stage,
    /** 接着上一张往后走 dt 秒再画一张，连拍看动作 */
    __next: (dt: number) => { for (let q = 0; q < dt - 1e-6; q += dt / 4) { at += dt / 4; game.tick(at); keys.tick(stage.tick(at, dt / 4, game).beat, dt / 4, game.song, game) } stage.render(); gl.over(keys.scene, keys.cam) },
    __still: async (o: Parameters<typeof still>[3]) => {
      game = await still(stage, keys, songs, o); at = o.at
      await stage.ready
      const t = performance.now()
      gl.renderer.info.autoReset = false; gl.renderer.info.reset()
      const before = gl.renderer.info.programs!.map(p => p.cacheKey)
      stage.render()
      const { calls, triangles } = gl.renderer.info.render
      gl.over(keys.scene, keys.cam)
      const px = new Uint8Array(4), c = gl.renderer.getContext(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px)
      // 第二遍不含编译，用来比哪场更重
      const t2 = performance.now(); stage.render(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); const again = Math.round(performance.now() - t2); gl.over(keys.scene, keys.cam)
      return { ms: Math.round(t2 - t), again, calls, triangles, late: gl.renderer.info.programs!.filter(p => !before.includes(p.cacheKey)).map(p => p.name) }
    },
  })
} else {
  const library = makeLibrary(songs, takeKey())
  // 网页开着的时候又点了带钥匙的链接：重新来一遍
  addEventListener('hashchange', () => { if (location.hash.includes('k=')) location.reload() })
  Object.assign(window, { __app: startApp({ songs, gl, stage, keys, library, player: makePlayer(library) }) })
}
