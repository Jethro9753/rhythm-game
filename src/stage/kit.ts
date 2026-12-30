import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** 按每秒的速率靠近目标，和帧率无关 */
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt)
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const fract = (v: number) => v - Math.floor(v)
export const out = (t: number) => 1 - (1 - clamp(t)) ** 3
export const back = (t: number, s = 1.7) => { const u = clamp(t) - 1; return 1 + (s + 1) * u * u * u + s * u * u }
export const inOut = (t: number) => { const u = clamp(t); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2 }
/** 一下起来、慢慢落下的包络 */
export const hitEnv = (t: number, fall = 4) => (t < 0 ? 0 : Math.exp(-t * fall))

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Hex = string | number
export const col = (c: Hex) => new THREE.Color(c)

const boxes = new Map<string, THREE.BufferGeometry>()
/** 圆角方块。同样尺寸只建一次 */
export function box(w: number, h: number, d: number, r = 0.03, seg = 2): THREE.BufferGeometry {
  const k = [w, h, d, r, seg].join()
  let g = boxes.get(k)
  if (!g) { g = r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d); g.userData.keep = true; boxes.set(k, g) }
  return g
}

export interface MatOptions { rough?: number; metal?: number; glow?: number; glowColor?: Hex; opacity?: number; side?: THREE.Side; map?: THREE.Texture; flat?: boolean; env?: number }
export function mat(color: Hex, o: MatOptions = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, flatShading: !!o.flat, side: o.side ?? THREE.FrontSide })
  if (o.glow) { m.emissive = col(o.glowColor ?? color); m.emissiveIntensity = o.glow }
  if (o.opacity !== undefined && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity }
  if (o.map) m.map = o.map
  if (o.env !== undefined) m.envMapIntensity = o.env
  return m
}
/** 不受光的纯色，适合灯、屏幕、剪影 */
export const flat = (color: Hex, power = 1, o: { opacity?: number; side?: THREE.Side; map?: THREE.Texture; fog?: boolean; add?: boolean } = {}) => {
  const m = new THREE.MeshBasicMaterial({ color: col(color).multiplyScalar(power), side: o.side ?? THREE.FrontSide, map: o.map ?? null, fog: o.fog ?? true, toneMapped: false })
  if (o.opacity !== undefined || o.add) { m.transparent = true; m.opacity = o.opacity ?? 1; m.depthWrite = false }
  if (o.add) m.blending = THREE.AdditiveBlending
  return m
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m)
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = shadow
  return o
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
/** 一次画很多个同样的东西 */
export class Many extends THREE.InstancedMesh {
  constructor(g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true) {
    super(g, m, n)
    this.castShadow = this.receiveShadow = shadow
    this.frustumCulled = false
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }
  put(i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    this.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)))
  }
  /** 挂在 base 下面的局部位置 */
  putIn(i: number, base: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    this.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)).premultiply(base))
  }
  tint(i: number, c: THREE.Color) { this.setColorAt(i, c) }
  flush() { this.instanceMatrix.needsUpdate = true; if (this.instanceColor) this.instanceColor.needsUpdate = true }
}

export const place = (m: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz))

/** 画布上写字用的字体。字体只打包用到的字，新写了字要重跑 tools/fonts.py */
export const FONT = {
  /** 宋体粗，招牌、棋子、麻将 */
  song: 'GSong, "Noto Serif SC", "Songti SC", SimSun, serif',
  /** 毛笔楷 */
  brush: 'GBrush, "Kaiti SC", KaiTi, serif',
  /** 行草 */
  wild: 'GWild, "Kaiti SC", KaiTi, serif',
  /** 圆胖 */
  cute: 'GCute, "PingFang SC", "Microsoft YaHei", sans-serif',
  /** 粗黑招牌体 */
  fat: 'GFat, "PingFang SC", "Microsoft YaHei", sans-serif',
  hei: 'GHei, "PingFang SC", "Microsoft YaHei", sans-serif',
  /** 数字 */
  num: 'GNum, "Arial Narrow", sans-serif',
}
export type FontName = keyof typeof FONT
/** 画布上要写的字都从这里过一遍：tools/fonts.py 靠它知道每种字体要打包哪些字 */
export const ink = (_font: FontName, text: string) => text
export const fontAt = (f: FontName, px: number) => `${px}px ${FONT[f]}`

/** 画在画布上的贴图 */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { repeat?: [number, number]; mip?: boolean; srgb?: boolean } = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = 8
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat) }
  return t
}

export const NOISE = /* glsl */ `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
`

/** 释放一整棵子树里自己建的几何和材质 */
export function free(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh & { isReflector?: boolean; dispose?: () => void }
    if (m.isReflector) m.dispose?.()
    if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose()
    for (const q of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      for (const v of Object.values(q)) if (v instanceof THREE.Texture && !v.userData.keep) v.dispose()
      const u = (q as THREE.ShaderMaterial).uniforms
      if (u) for (const v of Object.values(u)) if (v?.value instanceof THREE.Texture && !v.value.userData.keep) v.value.dispose()
      q.dispose()
    }
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
}
