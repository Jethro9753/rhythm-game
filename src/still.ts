import { makeChart } from './core/chart'
import { makeGame } from './core/game'
import type { Level, Song } from './core/types'
import { SUN } from './stage/fx'
import type { Keys } from './hud/keys'
import type { Stage } from './stage/stage'

/** 截图用：从头自动打到第 at 秒，停在那一帧。画面和真玩时一模一样，只是不出声 */
export async function still(stage: Stage, hud: Keys, songs: Song[], o: { song: number; at: number; level?: Level; play?: boolean; seed?: number; from?: number }) {
  const s = songs[o.song - 1]
  let a = o.seed ?? 1
  const random = Math.random
  Math.random = () => { a = (a * 16807) % 2147483647; return a / 2147483647 }
  SUN.uTime.value = 0
  stage.load(s)
  stage.play = o.play === false ? 0 : 1
  hud.reset(); hud.theme(stage.set.look.ring ?? stage.set.look.key[0], stage.set.look.keys); hud.visible = !!stage.play
  const game = makeGame(s, makeChart(s, o.level ?? 'normal'), { auto: true })
  const off = game.on(e => { stage.on(e); hud.on(e, s) })
  const dt = 1 / 30
  for (let t = 0; t <= o.at; t += dt) { if (stage.play) game.tick(t); if (t >= (o.from ?? 0)) { const k = stage.tick(t, dt, stage.play ? game : undefined); hud.tick(k.beat, dt, s, stage.play ? game : null) } if (t % 8 < dt) await new Promise(r => setTimeout(r, 0)) }
  off()
  Math.random = random
  return game
}
