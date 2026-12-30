import * as THREE from 'three'
import { box, col, hitEnv, Many, mat, type Hex } from './kit'

const FONT = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100110010001000011111', '11110000010000101110000010000111110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100']
interface Cell { on: boolean; s: number; t: number; fall: number; x: number; y: number; vx: number; vy: number; vz: number; r: number }

/** 立在舞台后面的连击数，一格一格的方块搭的。断了就散架 */
export class Combo {
  readonly root = new THREE.Group()
  private many: Many
  private cells: Cell[] = []
  private m: THREE.MeshStandardMaterial
  private cold: THREE.Color
  private hot: THREE.Color
  private value = 0
  private digits = ''
  private pop = 9
  private up = 0
  constructor(color: Hex, hot: Hex, private size = 0.17) {
    this.cold = col(color); this.hot = col(hot)
    this.m = mat('#ffffff', { rough: 0.42 }); this.m.emissive = this.hot.clone(); this.m.emissiveIntensity = 0
    this.many = new Many(box(1, 1, 1, 0.12, 2), this.m, 105)
    for (let i = 0; i < 105; i++) { this.cells.push({ on: false, s: 0, t: 9, fall: -1, x: 0, y: 0, vx: 0, vy: 0, vz: 0, r: 0 }); this.many.setColorAt(i, this.cold) }
    this.root.add(this.many)
  }
  set(n: number, hot: number) {
    if (n === this.value) return
    const old = this.value
    this.value = n
    if (n < 3) { if (old >= 3) this.crash(); this.digits = ''; return }
    this.digits = String(Math.min(999, n)); this.pop = 0; this.up = hot
    const w = this.digits.length * 6 - 1
    for (let d = 0; d < 3; d++) for (let i = 0; i < 35; i++) {
      const c = this.cells[d * 35 + i], on = d < this.digits.length && FONT[+this.digits[d]][i] === '1'
      if (c.fall >= 0) { c.fall = -1; c.s = 0 }
      if (on !== c.on) { c.on = on; c.t = -(i % 5) * 0.012 - d * 0.03 }
      c.x = d * 6 + (i % 5) - w / 2 + 0.5; c.y = 6 - Math.floor(i / 5)
    }
    const k = Math.min(1, hot / 4), q = this.cold.clone().lerp(this.hot, k)
    for (let i = 0; i < 105; i++) this.many.setColorAt(i, q)
  }
  private crash() {
    for (const c of this.cells) if (c.on || c.s > 0.05) { c.fall = 0; c.on = false; c.vx = (Math.random() - 0.5) * 9; c.vy = 3 + Math.random() * 9; c.vz = 4 + Math.random() * 12; c.r = (Math.random() - 0.5) * 9 }
  }
  update(dt: number, kick: number) {
    this.pop += dt
    const z = this.size, bump = 1 + 0.22 * hitEnv(this.pop, 7) + 0.02 * kick
    this.root.scale.setScalar(z * bump)
    this.m.emissiveIntensity = 0.12 * this.up + 1.6 * hitEnv(this.pop, 6)
    let any = false
    this.cells.forEach((c, i) => {
      if (c.fall >= 0) {
        c.fall += dt
        const t = c.fall, y = c.y + c.vy * t - 26 * t * t, k = Math.max(0, 1 - t / 1.1)
        if (k <= 0) { c.fall = -1; c.s = 0 }
        this.many.put(i, c.x + c.vx * t, y, c.vz * t, c.r * t, c.r * t * 0.7, 0, Math.max(0.0001, k * 0.94)); any = true; return
      }
      c.t += dt
      c.s += ((c.on ? 1 : 0) - c.s) * (1 - Math.exp(-(c.t < 0 ? 0 : 20) * dt))
      if (c.s > 0.01) any = true
      this.many.put(i, c.x, c.y, 0.5 * hitEnv(this.pop - (i % 35) * 0.002, 9), c.on ? (1 - c.s) * 1.5 : 0, 0, 0, Math.max(0.0001, c.s * 0.94))
    })
    this.root.visible = any
    this.many.flush()
  }
}
