import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { col, mat, type Hex, type MatOptions } from '../kit'
import type { Stage } from '../stage'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()

/** 把很多不动的小东西拼成一个模型，一次画完。每件自己一个颜色 */
export class Bits {
  private list: THREE.BufferGeometry[] = []
  put(g: THREE.BufferGeometry, color: Hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const q = g.index ? g.toNonIndexed() : g.clone(), n = q.attributes.position.count, c = col(color), a = new Float32Array(n * 3)
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k)
    q.morphAttributes = {}
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
    q.setAttribute('color', new THREE.BufferAttribute(a, 3))
    q.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)))
    q.userData = {}
    this.list.push(q)
    return this
  }
  /** 从 a 到 b 的一根杆 */
  bar(color: Hex, a: [number, number, number], b: [number, number, number], r: number, sides = 6) {
    const v = new THREE.Vector3(...b).sub(P.set(...a)), l = v.length(), g = new THREE.CylinderGeometry(r, r, l, sides)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()))
    return this.put(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  }
  geo() { const g = mergeGeometries(this.list)!; for (const q of this.list) q.dispose(); this.list = []; return g }
  mesh(o: MatOptions = {}, shadow = true) {
    const m = mat('#ffffff', o); m.vertexColors = true
    const r = new THREE.Mesh(this.geo(), m)
    r.castShadow = r.receiveShadow = shadow
    return r
  }
}

/** 两点之间垂下来的线，sag 是中间垂多少 */
export function wire(a: [number, number, number], b: [number, number, number], sag: number, r = 0.012, seg = 18) {
  const p: THREE.Vector3[] = []
  for (let i = 0; i <= seg; i++) p.push(new THREE.Vector3(...hang(a, b, sag, i / seg)))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), seg, r, 5)
}
export const hang = (a: [number, number, number], b: [number, number, number], sag: number, t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]

export const lathe = (p: [number, number][], n = 24) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n)

/** 舞台上的三盏大灯，给天色会变的场景用 */
export function lamps(st: Stage) {
  const c = st.scene.children, d = c.filter((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)
  return { key: d.find(l => l.castShadow)!, rim: d.find(l => !l.castShadow)!, fill: c.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)! }
}

/** 从 0 走到 1 再回到 0 的一段戏：go() 开始，每帧 step()，v 是现在有多强 */
export class Beat {
  t = 1e3
  constructor(private hold = 1.5, private rise = 0.25, private fall = 1.2) {}
  go() { this.t = 0 }
  step(dt: number) { this.t += dt; return this.v }
  get v() { const t = this.t; return t < this.rise ? t / this.rise : t < this.rise + this.hold ? 1 : Math.max(0, 1 - (t - this.rise - this.hold) / this.fall) }
}
