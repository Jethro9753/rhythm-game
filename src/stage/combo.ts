import * as THREE from 'three'
import { SUN } from './fx'
import { box, clamp, col, damp, flat, hitEnv, Many, mat, out, paint, TAU, type Hex } from './kit'

const FONT = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100110010001000011111', '11110000010000101110000010000111110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100']
const N = 105, BITS = 120
interface Cell { on: boolean; s: number; t: number; fall: number; x: number; y: number; vx: number; vy: number; vz: number; r: number }
interface Bit { t: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; r: number; s: number }
const V = new THREE.Vector3(), W = new THREE.Vector3()

/** 连击数，一格一格的方块搭的。镜头怎么动它都在画面正上方，布景挡不住；按中一下崩一把碎块，断了就散架 */
export class Combo {
  readonly root = new THREE.Group()
  private many: Many
  private edge: Many
  private bits: Many
  /** 数字背后压暗一块，花哨的布景也抢不走 */
  private dark: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private cells: Cell[] = []
  private bit: Bit[] = []
  private last = 0
  private m: THREE.MeshStandardMaterial
  private cold: THREE.Color
  private hot: THREE.Color
  private value = 0
  private digits = ''
  private pop = 9
  private spin = 9
  private up = 0
  private drip = 0
  private fit = 1
  /** 数字中心离镜头多远、深度上算它离镜头多远 */
  private deep = { uMid: { value: 8 }, uAt: { value: 7 } }

  constructor(color: Hex, hot: Hex, private size = 0.17, edge: Hex = '#1c1210', private home: [number, number, number] = [0, 1.55, -1.5], private shade = 0.4) {
    this.cold = col(color); this.hot = col(hot)
    this.m = this.ahead(mat('#ffffff', { rough: 0.42 })); this.m.fog = false
    this.many = new Many(box(1, 1, 1, 0.12, 2), this.m, N)
    this.edge = new Many(box(1, 1, 1, 0.12, 1), this.ahead(flat(edge, 1, { side: THREE.BackSide, fog: false })), N, false)
    this.bits = new Many(box(1, 1, 1, 0.12, 1), this.ahead(flat('#ffffff', 1, { fog: false })), BITS, false)
    for (let i = 0; i < N; i++) { this.cells.push({ on: false, s: 0, t: 9, fall: -1, x: 0, y: 0, vx: 0, vy: 0, vz: 0, r: 0 }); this.many.tint(i, this.cold) }
    for (let i = 0; i < BITS; i++) { this.bit.push({ t: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, r: 0, s: 0 }); this.bits.tint(i, this.hot) }
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ahead(flat('#000000', 1, { opacity: 0, fog: false, map: paint(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#000'); r.addColorStop(0.45, 'rgba(0,0,0,.72)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64) }) })))
    this.dark.position.set(0, 3, -1.4)
    this.root.add(this.dark, this.many, this.edge, this.bits)
  }

  /** 看着在远处，比前后的时候却当它就站在主角身后：这样布景挡不住它，它也挡不住主角 */
  private ahead<T extends THREE.Material>(m: T): T {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.deep)
      s.vertexShader = 'uniform float uAt,uMid;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{float q=uAt+(-mvPosition.z-uMid)*.3;vec4 p=projectionMatrix*vec4(0.,0.,-q,1.);gl_Position.z=p.z/p.w*gl_Position.w;}')
    }
    return m
  }

  set(n: number, hot: number) {
    if (n === this.value) return
    const old = this.value, round = n >= 10 && n % 10 === 0
    this.value = n
    if (n < 3) { if (old >= 3) this.crash(); this.digits = ''; return }
    this.digits = String(Math.min(999, n)); this.pop = 0; this.up = hot
    if (round) this.spin = 0
    const w = this.digits.length * 6 - 1
    for (let d = 0; d < 3; d++) for (let i = 0; i < 35; i++) {
      const c = this.cells[d * 35 + i], on = d < this.digits.length && FONT[+this.digits[d]][i] === '1'
      if (c.fall >= 0) { c.fall = -1; c.s = 0 }
      if (on !== c.on) { c.on = on; c.t = -(i % 5) * 0.012 - d * 0.03 }
      c.x = d * 6 + (i % 5) - w / 2 + 0.5; c.y = 6 - Math.floor(i / 5)
    }
    const q = this.cold.clone().lerp(this.hot, [0, 0.4, 0.85, 1, 1][hot] ?? 1)
    for (let i = 0; i < N; i++) this.many.tint(i, q)
    this.m.emissive.copy(q)
    this.burst(round ? 70 : 8 + Math.min(26, n), round ? 1.5 : 1)
  }

  /** 从数字上崩下来一把碎块 */
  private burst(n: number, power: number) {
    const on = this.cells.filter(c => c.on)
    for (let k = 0; k < n && on.length; k++) {
      const c = on[(Math.random() * on.length) | 0], a = Math.atan2(c.y - 3, c.x) + (Math.random() - 0.5) * 1.2, v = (7 + Math.random() * 13) * power
      this.throw(c.x, c.y, Math.cos(a) * v * 1.25, Math.sin(a) * v * 0.8 + 3, 3 + Math.random() * 9, 34, 0.45 + Math.random() * 0.5, 0.28 + Math.random() * 0.34)
    }
  }
  private throw(x: number, y: number, vx: number, vy: number, vz: number, g: number, life: number, s: number) {
    const i = this.last++ % BITS
    Object.assign(this.bit[i], { t: 0, life, x, y, z: 0.7, vx, vy, vz, g, r: (Math.random() - 0.5) * 14, s })
    this.bits.tint(i, V.random().x < 0.4 ? col('#fff6e0').multiplyScalar(1.5) : this.hot.clone().multiplyScalar(1.7))
  }

  private crash() {
    for (const c of this.cells) if (c.on || c.s > 0.05) { c.fall = 0; c.on = false; c.vx = (Math.random() - 0.5) * 9; c.vy = 3 + Math.random() * 9; c.vz = 4 + Math.random() * 12; c.r = (Math.random() - 0.5) * 9 }
  }

  update(dt: number, kick: number, beat = 0) {
    this.pop += dt; this.spin += dt
    const hit = hitEnv(this.pop, 6), wave = this.up >= 2 ? (this.up - 1) * 0.13 : 0
    this.root.scale.setScalar(this.size * this.fit * (1 + (this.spin < 0.5 ? 0.32 : 0.24) * hitEnv(this.pop, 7) + 0.02 * kick))
    this.m.emissiveIntensity = 0.2 + 0.035 * this.up * (1 + kick) + 1.5 * hit
    // 场子热起来以后，数字上一直往上飘火星
    if (this.digits && this.up >= 2) for (this.drip += dt * (this.up - 1) * 9; this.drip > 1; this.drip--) {
      const c = this.cells[(Math.random() * this.digits.length * 35) | 0]
      if (c.on) this.throw(c.x, c.y, (Math.random() - 0.5) * 3, 5 + Math.random() * 6, 1 + Math.random() * 3, -4, 0.7 + Math.random() * 0.6, 0.16 + Math.random() * 0.2)
    }
    this.dark.material.opacity = damp(this.dark.material.opacity, this.digits ? this.shade : 0, 8, dt)
    if (this.digits) this.dark.scale.set(this.digits.length * 6 + 9, 15, 1)
    let any = this.dark.material.opacity > 0.01
    this.cells.forEach((c, i) => {
      if (c.fall >= 0) {
        c.fall += dt
        const t = c.fall, y = c.y + c.vy * t - 26 * t * t, k = Math.max(0, 1 - t / 1.1)
        if (k <= 0) { c.fall = -1; c.s = 0 }
        const s = Math.max(0.0001, k * 0.94), r = c.r * t
        this.many.put(i, c.x + c.vx * t, y, c.vz * t, r, r * 0.7, 0, s); this.edge.put(i, c.x + c.vx * t, y, c.vz * t, r, r * 0.7, 0, s * 1.3); any = true; return
      }
      c.t += dt
      c.s += ((c.on ? 1 : 0) - c.s) * (1 - Math.exp(-(c.t < 0 ? 0 : 20) * dt))
      if (c.s > 0.01) any = true
      const z = 0.5 * hitEnv(this.pop - (i % 35) * 0.002, 9) + wave * Math.sin(beat * TAU / 2 - c.x * 0.55 + c.y * 0.3), r = c.on ? (1 - c.s) * 1.5 : 0, s = Math.max(0.0001, c.s * 0.94)
      this.many.put(i, c.x, c.y, z, r, 0, 0, s, s, s * 1.5); this.edge.put(i, c.x, c.y, z, r, 0, 0, s * 1.36, s * 1.36, s * 1.5)
    })
    this.bit.forEach((b, i) => {
      if (b.t < b.life) { b.t += dt; any = true }
      const t = b.t, k = Math.max(0, 1 - t / b.life)
      this.bits.put(i, b.x + b.vx * t, b.y + b.vy * t - b.g * t * t * 0.5, b.z + b.vz * t, b.r * t, b.r * t * 0.7, 0, Math.max(0.0001, b.s * Math.min(1, k * 2)))
    })
    this.root.visible = any
    this.many.flush(); this.edge.flush(); this.bits.flush()
  }

  /** 镜头摆好以后，把数字挪到画面正上方、整个露出来的地方；镜头推近了它也不跟着变得太大 */
  place(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld()
    const [x, y, z] = this.home, h = 3.5 * this.size, tan = Math.tan((cam.fov * Math.PI) / 360)
    const mid = -W.set(x, y + h, z).applyMatrix4(cam.matrixWorldInverse).z
    this.fit = clamp((0.2 * mid * tan) / h, 0.7, 1)
    const half = (h * this.fit) / (mid * tan), top = 0.94 - half * 1.12
    V.set(x, y + h, z).project(cam)
    V.x = clamp(V.x, -0.16, 0.16); V.y = clamp(V.y, Math.min(0.68, top), top)
    const wide = this.digits ? ((this.digits.length * 3 + 0.6) * this.size * this.fit) / (mid * tan * cam.aspect) : 0
    SUN.uBoard.value.set(V.x, V.y, wide * 1.15, half * 1.25)
    V.unproject(cam)
    this.root.position.set(V.x, V.y - h * this.fit, V.z)
    this.root.rotation.y = Math.atan2(cam.position.x, cam.position.z) * 0.6 - (this.spin < 0.8 ? TAU * (1 - out(this.spin / 0.8)) : 0)
    this.deep.uMid.value = mid
    this.deep.uAt.value = -W.set(0, 0.9, 0).applyMatrix4(cam.matrixWorldInverse).z + 0.8
    SUN.uBoardAt.value = this.deep.uAt.value + 0.3
  }
}
