import * as THREE from 'three'
import { box, col, damp, hitEnv, mat, mesh, rng, type Hex } from './kit'
import { chase, MOVES, Pose, rest, type Move, type MoveName } from './moves'

export type Face = 'open' | 'happy' | 'line' | 'cross' | 'heart' | 'wide' | 'sad'
const U = 0.1

function heartShape(s: number) {
  const h = new THREE.Shape()
  h.moveTo(0, -s); h.bezierCurveTo(-s * 1.7, 0, -s * 1.0, s * 1.35, 0, s * 0.45); h.bezierCurveTo(s * 1.0, s * 1.35, s * 1.7, 0, 0, -s)
  return h
}
export const heartGeo = (s: number, d: number) => { const g = new THREE.ExtrudeGeometry(heartShape(s), { depth: d, bevelEnabled: true, bevelSize: s * 0.12, bevelThickness: s * 0.12, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -d / 2); return g }

/** 主角。按 Claude Code 里那个小家伙的样子搭的：宽身子、两只竖眼睛、两条短胳膊、四条小腿 */
export class Robot {
  readonly root = new THREE.Group()
  /** 翻跟头绕这里转 */
  private flip = new THREE.Group()
  private core = new THREE.Group()
  /** 帽子、脸、脖子、后背、左右手：行头挂在这些地方 */
  readonly on = { head: new THREE.Group(), face: new THREE.Group(), body: new THREE.Group(), handL: new THREE.Group(), handR: new THREE.Group() }
  private arm = [new THREE.Group(), new THREE.Group()]
  private elbow = [new THREE.Group(), new THREE.Group()]
  private leg = [new THREE.Group(), new THREE.Group()]
  private eyes: Record<string, THREE.Object3D>[] = []
  private eyeRoot = [new THREE.Group(), new THREE.Group()]
  readonly skin: THREE.MeshPhysicalMaterial
  readonly pose = new Pose()
  private want = new Pose()
  private move: Move = MOVES.groove
  private since = 0
  private face: Face = 'open'
  private faceUntil = 0
  private blink = 1
  private rand = rng(7)
  /** 发光：连击越高越烫 */
  heat = 0
  amp = 1
  /** 蓄力 0..1：快到拍空格的时候往下蹲、绷着劲抖 */
  charge = 0
  /** 正在跳的动作 */
  get doing() { return this.move }

  constructor(color: Hex = '#de8060') {
    this.skin = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, emissive: col('#ff6a30'), emissiveIntensity: 0 })
    const dark = new THREE.MeshPhysicalMaterial({ color: '#15110f', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 })
    this.root.add(this.flip)
    this.flip.position.y = 0.6
    const lift = new THREE.Group()
    lift.position.y = -0.6
    this.flip.add(lift)
    lift.add(this.core, ...this.leg)
    this.core.position.y = 2 * U
    this.core.add(mesh(box(12 * U, 8 * U, 7.2 * U, 0.055, 4), this.skin, 0, 4 * U, 0))
    for (const s of [0, 1]) {
      const d = s ? 1 : -1
      // 胳膊
      const a = this.arm[s], e = this.elbow[s]
      a.position.set(d * 5.9 * U, 3 * U, 0.2 * U)
      a.rotation.order = 'ZYX'
      a.add(mesh(box(2.2 * U, 1.9 * U, 2.3 * U, 0.04, 3), this.skin, d * 1.0 * U, 0, 0))
      e.position.x = d * 1.8 * U
      e.add(mesh(box(2.1 * U, 2.1 * U, 2.5 * U, 0.05, 3), this.skin, d * 0.95 * U, 0, 0))
      const h = s ? this.on.handR : this.on.handL
      h.position.x = d * 1.6 * U
      e.add(h)
      a.add(e)
      this.core.add(a)
      // 腿：一边两条
      const l = this.leg[s]
      l.position.set(d * 3.5 * U, 2.2 * U, 0)
      for (const q of [-1, 1]) l.add(mesh(box(1.15 * U, 2.3 * U, 2.6 * U, 0.03, 2), this.skin, q * U, -1.1 * U, 0))
      // 眼睛
      const eye = this.eyeRoot[s]
      eye.position.set(d * 3.5 * U, 5 * U, 3.62 * U)
      const bar = (w: number, h: number, x: number, y: number, r: number) => { const m = mesh(box(w, h, 0.035, 0.014, 2), dark, x, y, 0, false); m.rotation.z = r; return m }
      const g = (...m: THREE.Object3D[]) => { const q = new THREE.Group(); q.add(...m); return q }
      const heart = mesh(heartGeo(0.085, 0.03), mat('#e23b4e', { rough: 0.3 }), 0, 0, 0, false)
      this.eyes.push({
        open: g(bar(U, 2 * U, 0, 0, 0)), wide: g(bar(1.35 * U, 2.5 * U, 0, 0.01, 0)), line: g(bar(1.7 * U, 0.42 * U, 0, -0.03, 0)),
        happy: g(bar(1.25 * U, 0.42 * U, -0.4 * U, 0, 0.72), bar(1.25 * U, 0.42 * U, 0.4 * U, 0, -0.72)), sad: g(bar(1.5 * U, 0.42 * U, 0, 0, d * -0.4)),
        cross: g(bar(1.9 * U, 0.42 * U, 0, 0, 0.78), bar(1.9 * U, 0.42 * U, 0, 0, -0.78)), heart: g(heart),
      })
      eye.add(...Object.values(this.eyes[s]))
      this.core.add(eye)
    }
    this.on.head.position.y = 8 * U
    this.on.face.position.set(0, 5 * U, 3.6 * U)
    this.on.body.position.y = 4 * U
    this.core.add(this.on.head, this.on.face, this.on.body)
    this.look('open')
  }

  /** 换表情，持续几秒；不写就一直保持 */
  look(f: Face, secs = 1e9) {
    this.face = f; this.faceUntil = secs
    for (const e of this.eyes) for (const [k, o] of Object.entries(e)) o.visible = k === f
  }

  /** 从第 beat 拍开始跳这个动作 */
  dance(m: MoveName | Move, beat: number) { this.move = typeof m === 'string' ? MOVES[m] : m; this.since = beat }

  update(beat: number, dt: number) {
    rest(this.want)
    this.move(Math.max(0, beat - this.since), this.want, this.amp)
    const c = this.charge, w = this.want
    if (c > 0.01) { w.sq = w.sq * (1 - 0.6 * c) + (0.68 + 0.02 * Math.sin(beat * 60)) * 0.6 * c; w.y *= 1 - c; w.al = w.al * (1 - c) - 0.75 * c; w.ar = w.ar * (1 - c) - 0.75 * c; w.sl -= 0.7 * c; w.sr -= 0.7 * c; w.wl += 0.22 * c; w.wr += 0.22 * c; w.pitch += 0.16 * c; w.x += 0.012 * Math.sin(beat * 85) * c }
    chase(this.pose, this.want, 20, dt)
    this.apply(this.pose)
    if ((this.faceUntil -= dt) < 0) this.look('open')
    if (this.blink > 0.4 && this.rand() < dt * 0.35) this.blink = 0
    this.blink = Math.min(1, this.blink + dt * 6)
    const y = this.face === 'open' || this.face === 'wide' ? 1 - 0.92 * hitEnv(Math.abs(this.blink - 0.35) * 6, 2) * (this.blink < 1 ? 1 : 0) : 1
    for (const e of this.eyeRoot) e.scale.y = y
    this.skin.emissiveIntensity = damp(this.skin.emissiveIntensity, this.heat, 6, dt)
  }

  apply(p: Pose) {
    this.root.position.set(p.x, p.y, p.z)
    this.root.rotation.y = p.yaw
    this.flip.rotation.set(p.fp, 0, p.fr)
    const wide = 1 / Math.sqrt(p.sq)
    this.core.position.y = 2 * U + p.h - (1 - p.sq) * 0.12
    this.core.rotation.set(p.pitch, 0, p.roll)
    this.core.scale.set(wide, p.sq, wide)
    this.arm[0].rotation.set(0, p.sl, -p.al); this.arm[1].rotation.set(0, -p.sr, p.ar)
    this.elbow[0].rotation.z = -p.el; this.elbow[1].rotation.z = p.er
    for (const s of [0, 1]) {
      const l = this.leg[s], up = s ? p.lr : p.ll, k = s ? p.kr : p.kl, w = s ? p.wr : p.wl
      l.position.y = 2.2 * U + p.h + up * 0.13
      l.rotation.set(-k, 0, (s ? 1 : -1) * w)
      l.scale.y = 1 + p.h * 4.5 - (1 - p.sq) * 0.25
    }
  }
}

/** 伴舞：一群小的，一个批次画完 */
export class Crew {
  readonly root = new THREE.Group()
  private parts: { m: THREE.InstancedMesh; at: THREE.Matrix4[] }[] = []
  private eye: THREE.InstancedMesh
  private hats: THREE.InstancedMesh | null = null
  private pose = new Pose()
  private seen: number[]
  private spot: { x: number; z: number; s: number; yaw: number }[] = []
  /** 现在该有几个 */
  want = 0
  move: Move = MOVES.groove
  since = 0
  private readonly body: THREE.InstancedMesh
  private readonly limb: THREE.InstancedMesh
  private readonly foot: THREE.InstancedMesh

  constructor(readonly max: number, colors: Hex[], hat?: { geo: THREE.BufferGeometry; mat: THREE.Material; y?: number }, spread = 0) {
    const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 })
    const mk = (g: THREE.BufferGeometry, n: number, q: THREE.Material = m) => { const i = new THREE.InstancedMesh(g, q, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; this.root.add(i); return i }
    this.body = mk(box(12 * U, 8 * U, 7.2 * U, 0.055, 3), max)
    this.limb = mk(box(2.6 * U, 2 * U, 2.4 * U, 0.045, 2), max * 2)
    this.foot = mk(box(1.15 * U, 2.3 * U, 2.6 * U, 0.03, 1), max * 4)
    this.eye = mk(box(U, 2 * U, 0.05, 0.012, 1), max * 2, mat('#15110f', { rough: 0.25 }))
    if (hat) { this.hats = mk(hat.geo, max, hat.mat); this.hats.userData.y = hat.y ?? 0 }
    this.seen = Array(max).fill(0)
    for (let i = 0; i < max; i++) {
      const c = col(colors[i % colors.length])
      this.body.setColorAt(i, c)
      for (const k of [0, 1]) this.limb.setColorAt(i * 2 + k, c)
      for (const k of [0, 1, 2, 3]) this.foot.setColorAt(i * 4 + k, c)
      // 从中间往两边、往后排
      const row = Math.floor(i / 4), side = i % 2 ? 1 : -1, n = Math.floor((i % 4) / 2)
      this.spot.push({ x: side * (1.75 + spread + n * 1.2 + row * 0.6), z: -0.5 - row * 0.95 + n * 0.25, s: 0.7 - row * 0.03, yaw: -side * (0.16 + n * 0.1) })
    }
  }
  place(i: number, x: number, z: number, s = 0.74, yaw = 0) { this.spot[i] = { x, z, s, yaw } }
  private rose = 9
  private sank = 9
  private power = 1
  /** 按中了：一个接一个往起蹦，举手 */
  cheer(power = 1) { this.rose = 0; this.sank = 9; this.power = power }
  /** 失误了：一起耷拉脑袋 */
  droop() { this.sank = 0 }

  update(beat: number, dt: number) {
    this.rose += dt; this.sank += dt
    const M = new THREE.Matrix4(), B = new THREE.Matrix4(), T = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3()
    const set = (m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = 1, sz = 1, o: THREE.EulerOrder = 'XYZ') => m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, o)), s.set(sx, sy, sz))
    for (let i = 0; i < this.max; i++) {
      this.seen[i] = damp(this.seen[i], i < this.want ? 1 : 0, i < this.want ? 7 : 5, dt)
      const p = rest(this.pose), a = this.spot[i], k = this.seen[i]
      this.move(Math.max(0, beat - this.since - 0.03 * (i % 4)), p, 0.9)
      const mir = i % 2 ? -1 : 1, t = (this.rose - Math.floor(i / 2) * 0.05) / 0.5, j = t > 0 && t < 1 ? Math.sin(Math.PI * t) * this.power : 0, low = this.sank < 1 ? Math.sin(Math.PI * Math.min(1, this.sank / 1)) : 0
      if (j) { p.y += 0.55 * j; p.al += (1.3 - p.al) * Math.min(1, j * 1.4); p.ar += (1.3 - p.ar) * Math.min(1, j * 1.4); p.sq += 0.12 * j; p.wl += 0.4 * j; p.wr += 0.4 * j }
      if (low) { p.pitch += 0.5 * low; p.al -= 0.5 * low; p.ar -= 0.5 * low; p.sq -= 0.12 * low; p.y *= 1 - low }
      const pop = k < 0.004 ? 0 : 1 + 0.35 * Math.sin(Math.min(1, k) * Math.PI)
      const S = a.s * Math.min(1, k * 1.05) * (pop ? 1 : 0)
      set(M, a.x + p.x * mir * a.s, p.y * a.s + (1 - k) * -0.7, a.z + p.z * a.s, 0, a.yaw + p.yaw * mir, 0, S || 1e-4, (S || 1e-4) * (pop || 1), S || 1e-4)
      M.multiply(set(T, 0, 0.6, 0, p.fp, 0, p.fr * mir)).multiply(set(T, 0, -0.6, 0, 0, 0, 0))
      const w = 1 / Math.sqrt(p.sq)
      B.copy(M).multiply(set(T, 0, 2 * U - (1 - p.sq) * 0.12, 0, p.pitch, 0, p.roll * mir, w, p.sq, w))
      this.body.setMatrixAt(i, T.copy(B).multiply(new THREE.Matrix4().makeTranslation(0, 4 * U, 0)))
      for (const d of [0, 1]) {
        const g = d ? 1 : -1, my = (d === 1) === (mir === 1)
        this.eye.setMatrixAt(i * 2 + d, new THREE.Matrix4().copy(B).multiply(set(T, g * 3.5 * U, 5 * U, 3.62 * U, 0, 0, 0)))
        const al = my ? p.ar : p.al, sl = my ? p.sr : p.sl
        this.limb.setMatrixAt(i * 2 + d, new THREE.Matrix4().copy(B).multiply(set(T, g * 5.9 * U, 3 * U, 0, 0, -g * sl, g * al, 1, 1, 1, 'ZYX')).multiply(new THREE.Matrix4().makeTranslation(g * 1.3 * U, 0, 0)))
        const up = my ? p.lr : p.ll, kk = my ? p.kr : p.kl, ww = my ? p.wr : p.wl
        const Lg = new THREE.Matrix4().copy(M).multiply(set(T, g * 3.5 * U, 2.2 * U + up * 0.13, 0, -kk, 0, g * ww))
        for (const c of [0, 1]) this.foot.setMatrixAt(i * 4 + d * 2 + c, new THREE.Matrix4().copy(Lg).multiply(new THREE.Matrix4().makeTranslation((c ? 1 : -1) * U, -1.1 * U, 0)))
      }
      this.hats?.setMatrixAt(i, new THREE.Matrix4().copy(B).multiply(new THREE.Matrix4().makeTranslation(0, 8 * U + (this.hats.userData.y as number), 0)))
    }
    for (const m of [this.body, this.limb, this.foot, this.eye, this.hats]) if (m) { m.instanceMatrix.needsUpdate = true; m.visible = this.seen.some(k => k > 0.01) }
  }
}
