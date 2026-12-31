import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SUN } from '../fx'
import { box, col, mat, NOISE, type Hex, type MatOptions } from '../kit'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()

/** 把很多不动的小东西拼成一个模型，一次画完。每件自己一个颜色 */
export class Bits {
  private list: THREE.BufferGeometry[] = []
  /** color 给 null 就用模型自己带的颜色 */
  put(g: THREE.BufferGeometry, color: Hex | null, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const q = g.index ? g.toNonIndexed() : g.clone(), n = q.attributes.position.count
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', color === null ? 'color' : ''].includes(k)) q.deleteAttribute(k)
    q.morphAttributes = {}
    if (color !== null) {
      const c = col(color), a = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
      q.setAttribute('color', new THREE.BufferAttribute(a, 3))
    }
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

/** 一圈环形的面，贴图绕着圈贴，字头朝外。立着，面朝 +z */
export function dial(r0: number, r1: number, seg = 96) {
  const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], u: number[] = [], q: number[] = []
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI / 2 - (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    p.push(c * r0, s * r0, 0, c * r1, s * r1, 0); n.push(0, 0, 1, 0, 0, 1); u.push(i / seg, 0, i / seg, 1)
    if (i < seg) { const k = i * 2; q.push(k, k + 3, k + 2, k, k + 1, k + 3) }
  }
  // 顺时针走，面要翻过来朝前
  for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]]
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(q)
  return g
}

/** 一条烟：路径每帧给，宽窄随高度变，丝丝缕缕往上走 */
export class Smoke extends THREE.Mesh {
  readonly u: Record<string, THREE.IUniform>
  private p: THREE.BufferAttribute
  constructor(color: Hex, readonly n = 72, private w0 = 0.03, private w1 = 0.34, power = 1) {
    const g = new THREE.BufferGeometry(), u: number[] = [], q: number[] = []
    for (let i = 0; i <= n; i++) { u.push(0, i / n, 1, i / n); if (i < n) { const k = i * 2; q.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } }
    const p = new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3); p.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', p); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(q)
    const un = { uTime: SUN.uTime, c: { value: col(color).multiplyScalar(power) }, on: { value: 1 }, s: { value: Math.random() * 40 }, tip: { value: 1 } }
    super(g, new THREE.ShaderMaterial({
      uniforms: un, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: NOISE + `varying vec2 v;uniform vec3 c;uniform float on,s,uTime,tip;void main(){float y=v.y,x=v.x-.5;float t=uTime*.55;
 float w=(vn(vec2(y*5.-t*1.4,s))-.5)*.5*y;float a=0.;
 for(int i=0;i<4;i++){float f=float(i);float o=(f-1.5)*.2*smoothstep(.0,.5,y)+.13*sin(y*(9.+f*3.)-t*(3.+f)+f*2.1+s)*smoothstep(.05,.6,y)+w*.4;float d=abs(x-o);a+=smoothstep(.16-.02*f,0.,d)*(.38+.3*vn(vec2(y*9.-t*4.+f*7.,s+f)));}
 a+=.16*smoothstep(.5,.0,abs(x));a*=smoothstep(0.,.03,y)*(1.-smoothstep(tip-.3,tip,y))*smoothstep(.5,.36,abs(x));gl_FragColor=vec4(c,clamp(a*on,0.,1.));}`,
    }))
    this.u = un; this.p = p
    this.frustumCulled = false; this.renderOrder = 3
  }
  /** at(t) 给出 t（0 根部，1 末端）处的位置，写进 o */
  shape(at: (t: number, o: THREE.Vector3) => void) {
    const a = P, b = S, p = this.p
    for (let i = 0; i <= this.n; i++) {
      const t = i / this.n
      at(t, a); at(Math.min(1, t + 0.01), b); if (t >= 1) { b.copy(a); at(0.99, V); b.add(a).sub(V) }
      let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l
      const w = (this.w0 + (this.w1 - this.w0) * Math.sqrt(t)) * 0.5
      p.setXYZ(i * 2, a.x + dy * w, a.y - dx * w, a.z); p.setXYZ(i * 2 + 1, a.x - dy * w, a.y + dx * w, a.z)
    }
    p.needsUpdate = true
  }
}
const V = new THREE.Vector3()

/** 双卡录音机：两个喇叭跟着鼓点往外顶，中间一排灯跟着音量跳 */
export class Boombox extends THREE.Group {
  private cones: THREE.Mesh[] = []
  private bars: THREE.InstancedMesh
  constructor(body: Hex = '#a8221c', trim: Hex = '#d9d4c8') {
    super()
    const b = new Bits(), W = 1.7, H = 0.86, D = 0.42, tube = (x: number) => b.put(new THREE.TorusGeometry(0.29, 0.03, 10, 36), trim, x, 0.41, D / 2 + 0.01)
    b.put(box(W, H, D, 0.06, 3), body, 0, H / 2, 0).put(box(W * 0.985, 0.17, 0.03, 0.012), '#1b1716', 0, H - 0.12, D / 2 + 0.004).put(box(0.44, 0.3, 0.03, 0.02), '#241f1d', 0, 0.3, D / 2 + 0.006)
    tube(-0.52); tube(0.52)
    for (const x of [-0.11, 0.11]) b.put(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), '#cfc8b8', x, 0.32, D / 2 + 0.026, Math.PI / 2)
    for (let i = 0; i < 6; i++) b.put(box(0.1, 0.035, 0.05, 0.01), i === 1 ? '#e0452a' : trim, -0.28 + i * 0.112, H + 0.015, 0.1)
    for (const x of [-0.6, 0.6]) b.bar(trim, [x, H - 0.05, 0], [x, H + 0.2, 0], 0.022, 8)
    b.bar(trim, [-0.61, H + 0.2, 0], [0.61, H + 0.2, 0], 0.03, 8).bar('#cfd3d4', [0.68, H, -0.12], [1.02, H + 0.72, -0.2], 0.009, 5)
    this.add(b.mesh({ rough: 0.42 }))
    const cone = lathe([[0, 0.05], [0.09, 0.045], [0.1, 0.0], [0.24, 0.085], [0.265, 0.075]], 30); cone.rotateX(Math.PI / 2)
    for (const x of [-0.52, 0.52]) { const c = new THREE.Mesh(cone, mat('#2a2524', { rough: 0.7, side: THREE.DoubleSide })); c.position.set(x, 0.41, D / 2 - 0.03); this.cones.push(c); this.add(c) }
    this.bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.022), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 60); this.bars.frustumCulled = false; this.add(this.bars)
    for (let i = 0; i < 60; i++) { this.bars.setMatrixAt(i, M.makeTranslation(-0.66 + (i % 20) * 0.0695, H - 0.165 + Math.floor(i / 20) * 0.036, D / 2 + 0.022)); this.bars.setColorAt(i, col('#ffffff')) }
  }
  step(low: number, mid: number, high: number, kick: number) {
    for (const c of this.cones) { c.position.z = 0.18 + 0.075 * Math.max(low, kick * 0.8); c.scale.setScalar(1 + 0.05 * kick) }
    for (let i = 0; i < 60; i++) { const x = i % 20, y = Math.floor(i / 20), v = x < 7 ? low : x < 14 ? mid : high, on = v * (0.75 + 0.25 * Math.sin(x * 5.1 + kick * 3)) > (y + 0.5) / 3.2; this.bars.setColorAt(i, C.set(on ? (y === 2 ? '#ff4a2a' : y === 1 ? '#ffc23a' : '#6fe07a') : '#1e2a20').multiplyScalar(on ? 1.7 : 1)) }
    this.bars.instanceColor!.needsUpdate = true
    this.scale.set(1 + 0.02 * kick, 1 - 0.035 * kick, 1)
  }
}
const C = new THREE.Color()

/** 从 0 走到 1 再回到 0 的一段戏：go() 开始，每帧 step()，v 是现在有多强 */
export class Beat {
  t = 1e3
  constructor(private hold = 1.5, private rise = 0.25, private fall = 1.2) {}
  go() { this.t = 0 }
  step(dt: number) { this.t += dt; return this.v }
  get v() { const t = this.t; return t < this.rise ? t / this.rise : t < this.rise + this.hold ? 1 : Math.max(0, 1 - (t - this.rise - this.hold) / this.fall) }
}
