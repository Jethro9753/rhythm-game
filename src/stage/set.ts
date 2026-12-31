import * as THREE from 'three'
import type { Judge } from '../core/types'
import type { Tick } from './conductor'
import type { Drift } from './fx'
import type { Grade } from './gl'
import { free, Many, type Hex } from './kit'
import type { MoveName } from './moves'
import type { Stage } from './stage'

type V3 = [number, number, number]
export interface Look {
  /** 天：顶、中、底 */
  sky: [Hex, Hex, Hex]
  /** 中间那层颜色在多高（方向的 y，-1..1） */
  skyMid?: number
  /** 天上再加点什么。能用 d（方向）、uTime、uBeat、uFever、uHit、fbm()，改 c */
  skyExtra?: string
  fog: [Hex, number, number]
  /** 主光：颜色、强度、从哪来 */
  key: [Hex, number, V3]
  /** 轮廓光 */
  rim: [Hex, number, V3]
  /** 天光、地光、强度 */
  fill: [Hex, Hex, number]
  /** 反射的强弱 */
  env?: number
  grade?: Partial<Omit<Grade, 'lo' | 'hi'>> & { lo?: Hex; hi?: Hex }
  /** low：镜头最低能压到多少（弧度），前头有草有栏杆挡着的场子别太低 */
  cam?: { az?: number; el?: number; dist?: number; y?: number; fov?: number; low?: number }
  /** 头顶六道光柱的颜色，热度够了才开。亮堂的场子不要给 */
  rig?: { colors: Hex[]; y?: number; z?: number; power?: number }
  /** 伴舞穿什么色、站的地面比台子低多少 */
  crew?: Hex[]
  floor?: number
  /** 伴舞往两边再让开多少，台子大的场子用 */
  spread?: number
  /** 连击大字：刚开始的颜色、连高了的颜色、描边、放哪、每格多大、背后压多暗（亮堂的场子给 0） */
  combo?: { color: Hex; hot?: Hex; edge?: Hex; at?: V3; size?: number; shade?: number }
  /** 地面光环 */
  ring?: Hex
  /** 键帽：底色、箭头色、下面压多暗（0..1）。亮堂的场子用深色键帽更清楚 */
  keys?: { base?: Hex; ink?: Hex; dim?: number }
  /** 平时跳这些、连击高了跳那些 */
  moves?: { easy?: MoveName[]; hot?: MoveName[] }
}

/** 一首歌一场戏 */
export abstract class Set {
  readonly root = new THREE.Group()
  abstract look: Look
  private drifts: Drift[] = []
  constructor(readonly st: Stage) {}
  abstract build(): void
  update(_k: Tick): void {}
  /** 每拍一次，n 从 0 数 */
  beat(_n: number, _k: Tick): void {}
  /** 每小节一次 */
  bar(_n: number, _k: Tick): void {}
  /** 唱到了什么 */
  cue(_name: string, _k: Tick): void {}
  hit(_j: Judge, _combo: number, _k: Tick): void {}
  fever(_level: number, _k: Tick): void {}
  /** 副歌一进来，来个大动静 */
  chorus(_k: Tick): void {}

  add<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T { if (x || y || z) o.position.set(x, y, z); this.root.add(o); return o }
  many(g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true) { return this.add(new Many(g, m, n, shadow)) }
  drift(d: Drift) { this.drifts.push(d); this.root.add(d); return d }
  tickDrifts(dt: number) { for (const d of this.drifts) d.update(dt) }
  dispose() { free(this.root) }
}
