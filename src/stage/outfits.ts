import * as THREE from 'three'
import type { Dir, Judge } from '../core/types'
import { floral, peony, RED_CLOTH } from './cloth'
import type { Tick } from './conductor'
import { box, col, flat, hitEnv, mat, mesh, paint, TAU } from './kit'
import { heartGeo, type Robot } from './robot'

export interface Outfit {
  remove(): void
  update?(k: Tick, r: Robot): void
  hit?(j: Judge): void
  key?(d: Dir): void
  cue?(name: string): void
  crewHat?: { geo: THREE.BufferGeometry; mat: THREE.Material; y?: number }
}

const W = new THREE.Vector3()
/** 会甩的小东西：跟着身子的动作惯性摆 */
export class Bob {
  x = 0; z = 0
  private vx = 0; private vz = 0
  private p = new THREE.Vector3(); private v = new THREE.Vector3(); private fresh = true
  constructor(private stiff = 90, private drag = 6, private gain = 0.9) {}
  update(o: THREE.Object3D, dt: number) {
    if (dt <= 0) return
    o.getWorldPosition(W)
    if (this.fresh) { this.p.copy(W); this.fresh = false }
    const ax = (W.x - this.p.x) / dt - this.v.x, ay = (W.y - this.p.y) / dt - this.v.y, az = (W.z - this.p.z) / dt - this.v.z
    this.v.set(this.v.x + ax, this.v.y + ay, this.v.z + az); this.p.copy(W)
    this.vx += (-this.stiff * this.x - this.drag * this.vx) * dt + Math.max(-4, Math.min(4, ax)) * this.gain
    this.vz += (-this.stiff * this.z - this.drag * this.vz) * dt + Math.max(-4, Math.min(4, az + ay * 0.5)) * this.gain
    this.x = Math.max(-1.2, Math.min(1.2, this.x + this.vx * dt)); this.z = Math.max(-1.2, Math.min(1.2, this.z + this.vz * dt))
  }
}

const g = (...o: THREE.Object3D[]) => { const q = new THREE.Group(); if (o.length) q.add(...o); return q }
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o }
const cyl = (a: number, b: number, h: number, n = 24) => new THREE.CylinderGeometry(a, b, h, n)
const ball = (r: number, n = 20) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7))
const lathe = (p: [number, number][], n = 28) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n)
/** 绕身子一圈的带子 */
const band = (y: number, h: number, m: THREE.Material, grow = 0.03) => mesh(box(1.2 + grow, h, 0.72 + grow, 0.05, 3), m, 0, y - 0.4, 0)

export const beer = () => { const b = g(mesh(lathe([[0, 0], [0.07, 0], [0.075, 0.02], [0.075, 0.2], [0.03, 0.29], [0.026, 0.37], [0.032, 0.375], [0.032, 0.395], [0, 0.395]]), new THREE.MeshPhysicalMaterial({ color: '#1f6b3c', roughness: 0.08, clearcoat: 1, emissive: '#0c3a1c', emissiveIntensity: 0.5 })), mesh(cyl(0.077, 0.077, 0.1), mat('#efe2c0', { rough: 0.8 }), 0, 0.11, 0)); return b }
export const mic = (metal = '#2a2a2e') => g(mesh(cyl(0.035, 0.026, 0.26), mat(metal, { rough: 0.35, metal: 0.4 }), 0, 0, 0), mesh(ball(0.06), mat('#b9bec4', { rough: 0.3, metal: 0.9 }), 0, 0.17, 0), mesh(cyl(0.045, 0.045, 0.03), mat('#c8322b', { rough: 0.4 }), 0, 0.12, 0))

type Make = (r: Robot, wear: (slot: keyof Robot['on'], ...o: THREE.Object3D[]) => void) => Omit<Outfit, 'remove'>

const MAKE: Record<number, Make> = {
  // 半生愚昧半生醉：领带系脑袋上，手里一瓶酒，脸红
  1: (_r, wear) => {
    const tie = paint(64, 256, (c, w, h) => { c.fillStyle = '#7d1f24'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9a441'; c.lineWidth = 9; for (let y = -40; y < h + 40; y += 36) { c.beginPath(); c.moveTo(0, y + 30); c.lineTo(w, y - 10); c.stroke() } })
    const m = mat('#ffffff', { rough: 0.6, map: tie }), knot = at(g(mesh(box(0.14, 0.13, 0.12, 0.03), m), at(g(mesh(box(0.16, 0.44, 0.03, 0.012), m, 0, -0.24, 0)), 0, -0.02, 0.02)), 0.47, 0.33, 0.4)
    wear('body', band(0.72, 0.12, mat('#7d1f24', { rough: 0.6 }), 0.05), knot)
    const blush = flat('#ff5f4a', 1, { opacity: 0.42 })
    for (const s of [-1, 1]) wear('face', at(mesh(new THREE.CircleGeometry(0.1, 24), blush, 0, 0, 0, false), s * 0.42, -0.2, 0.008))
    wear('handR', at(beer(), 0.06, -0.06, 0.02, 0, 0, -0.5))
    const b = new Bob(70, 4)
    return { update: k => { b.update(knot, k.dt); knot.rotation.set(-b.z * 0.6, 0, b.x + 0.1) } }
  },
  // 聚财咒：道士帽、桃木剑
  2: (_r, wear) => {
    const black = mat('#17120f', { rough: 0.7 }), gold = mat('#d9a63c', { rough: 0.3, metal: 0.85 })
    const hat = g(mesh(box(0.86, 0.26, 0.6, 0.08, 4), black, 0, 0.12, 0), mesh(box(0.9, 0.07, 0.64, 0.03), gold, 0, 0.02, 0), mesh(box(0.2, 0.2, 0.04, 0.02), gold, 0, 0.14, 0.31), mesh(box(0.09, 0.09, 0.03, 0.01), mat('#c8322b', { rough: 0.3, glow: 0.4 }), 0, 0.14, 0.335))
    for (const s of [-1, 1]) hat.add(at(mesh(box(0.05, 0.5, 0.03, 0.012), black), s * 0.5, -0.12, -0.1, 0, 0, s * 0.12))
    wear('head', hat)
    const wood = mat('#8a4a22', { rough: 0.55 }), sword = g(mesh(box(0.05, 0.92, 0.11, 0.02), wood, 0, 0.56, 0), mesh(box(0.07, 0.05, 0.26, 0.02), wood, 0, 0.09, 0), mesh(cyl(0.028, 0.028, 0.2, 12), mat('#c8322b', { rough: 0.7 }), 0, -0.03, 0))
    const tassel = at(mesh(box(0.05, 0.26, 0.05, 0.02), mat('#d3321d', { rough: 0.8 }), 0, -0.13, 0), 0, -0.13, 0); sword.add(tassel)
    wear('handR', at(sword, 0.1, 0.02, 0.02, 0.2, 0, -0.35))
    let t = 9
    return { crewHat: { geo: box(0.7, 0.22, 0.5, 0.07, 3), mat: black, y: 0.09 }, cue: n => { if (n === 'sword' || n === 'slash') t = 0 }, update: k => { t += k.dt; sword.rotation.z = -0.35 - 1.6 * hitEnv(t, 4); (sword.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.emissive.set('#ff5a1c'); wood.emissiveIntensity = k.fever * 0.12 + 1.2 * hitEnv(t, 3) } }
  },
  // 窝囊的前半生：安全帽，路边的话筒
  3: (_r, wear) => {
    const y = mat('#f2b51d', { rough: 0.35 }), hat = g(mesh(lathe([[0.5, 0], [0.5, 0.05], [0.42, 0.24], [0.24, 0.37], [0, 0.41]], 32), y), at(mesh(cyl(0.58, 0.6, 0.035, 36), y), 0, 0.01, 0.05), mesh(box(0.1, 0.42, 0.9, 0.05, 3), mat('#f7c945', { rough: 0.35 }), 0, 0.2, 0))
    hat.scale.set(1, 0.95, 0.72)
    wear('head', at(hat, 0, 0.0, 0))
    wear('handR', at(mic(), 0.1, 0.05, 0.1, 0.5, 0, -0.5))
    return { crewHat: { geo: lathe([[0.55, 0], [0.5, 0.05], [0.38, 0.22], [0, 0.36]], 20), mat: y, y: -0.01 } }
  },
  // 青春一阵风：红秋裤、保温杯、白眉毛白胡子
  4: (r, wear) => {
    const red = mat('#c9262c', { rough: 0.9 }), white = mat('#f3efe6', { rough: 0.95 })
    wear('body', band(0.13, 0.27, red, 0.035), band(0.27, 0.05, mat('#e9d9b8', { rough: 0.9 }), 0.05))
    for (const s of [-1, 1]) wear('face', at(mesh(box(0.26, 0.07, 0.05, 0.025, 3), white), s * 0.35, 0.2, 0.03, 0, 0, s * -0.22), at(mesh(box(0.2, 0.07, 0.06, 0.03, 3), white), s * 0.1, -0.2, 0.03, 0, 0, s * -0.3))
    const cup = g(mesh(cyl(0.075, 0.07, 0.3), mat('#2d5f73', { rough: 0.25, metal: 0.5 })), mesh(cyl(0.06, 0.06, 0.08), mat('#c9ced2', { rough: 0.2, metal: 0.9 }), 0, 0.19, 0), mesh(cyl(0.077, 0.077, 0.03), mat('#c9ced2', { rough: 0.2, metal: 0.9 }), 0, 0.1, 0))
    wear('handL', at(cup, -0.12, 0.05, 0.04, 0, 0, 0.3))
    void r
    return {}
  },
  // 爱情嘛咪哄：绿帽子、念珠
  5: (_r, wear) => {
    const green = mat('#1f9d55', { rough: 0.85 }), hat = g(mesh(lathe([[0.62, 0], [0.63, 0.03], [0.4, 0.05], [0.37, 0.3], [0.28, 0.36], [0, 0.34]], 36), green), mesh(cyl(0.395, 0.405, 0.08, 36), mat('#0f5c36', { rough: 0.6 }), 0, 0.09, 0))
    hat.scale.z = 0.72
    wear('head', at(hat, 0, 0, 0, 0, 0, -0.08))
    const bead = new THREE.InstancedMesh(ball(0.045, 12), mat('#6b2f1a', { rough: 0.25 }), 25), beads = g(bead), T = new THREE.Matrix4()
    bead.castShadow = bead.receiveShadow = true
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, e = 0.5, x = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e * 0.64, y = -0.12 - 0.12 * Math.cos(a), z = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e * 0.4; if (i) bead.setMatrixAt(i - 1, T.makeTranslation(x, y, z)); else beads.add(mesh(ball(0.07, 12), mat('#e85a7a', { rough: 0.3 }), x, y, z)) }
    wear('body', beads)
    return { crewHat: { geo: lathe([[0.6, 0], [0.4, 0.04], [0.36, 0.28], [0, 0.32]], 24), mat: green } }
  },
  // 来财咒：改名叫旺财，耷拉耳朵、项圈、尾巴
  6: (_r, wear) => {
    const fur = mat('#8a4b2a', { rough: 0.95 }), ears: THREE.Object3D[] = []
    for (const s of [-1, 1]) { const e = at(g(mesh(box(0.24, 0.42, 0.12, 0.06, 4), fur, 0, -0.16, 0)), s * 0.56, 0.02, 0.05); ears.push(e); wear('head', e) }
    const bell = at(mesh(cyl(0.11, 0.11, 0.035, 28), mat('#f0b93c', { rough: 0.2, metal: 0.95, glow: 0.15 }), 0, 0, 0), 0, -0.3, 0.4, Math.PI / 2)
    wear('body', band(0.12, 0.08, mat('#d42a22', { rough: 0.5 }), 0.05), bell)
    const tail = at(g(mesh(box(0.13, 0.13, 0.36, 0.06, 3), fur, 0, 0, -0.18)), 0, -0.15, -0.36, 0.7)
    wear('body', tail)
    const b = [new Bob(80, 5), new Bob(80, 5)]
    return { update: k => { ears.forEach((e, i) => { b[i].update(e, k.dt); e.rotation.set(-b[i].z, 0, (i ? 1 : -1) * 0.28 + b[i].x * 1.2) }); tail.rotation.y = 0.8 * Math.sin(k.beat * TAU) } }
  },
  // 东北粤语歌：大背头、墨镜、老式话筒、白领子
  7: (_r, wear) => {
    const hair = mat('#0e0d10', { rough: 0.25 }), q = g(mesh(box(1.06, 0.2, 0.66, 0.09, 4), hair, 0, 0.06, -0.02), at(mesh(box(0.8, 0.28, 0.4, 0.13, 5), hair), 0.06, 0.2, 0.16, -0.35, 0, -0.1), at(mesh(box(0.5, 0.2, 0.3, 0.1, 5), hair), 0.16, 0.33, 0.2, -0.5, 0, -0.15))
    wear('head', q)
    const lens = new THREE.MeshPhysicalMaterial({ color: '#08090c', roughness: 0.05, clearcoat: 1, metalness: 0.4 }), gold = mat('#d8b25a', { rough: 0.2, metal: 1 }), sh = g(mesh(box(0.94, 0.035, 0.03, 0.01), gold, 0, 0.08, 0.05))
    for (const s of [-1, 1]) sh.add(mesh(box(0.36, 0.25, 0.05, 0.1, 5), lens, s * 0.3, -0.02, 0.05))
    wear('face', sh)
    const white = mat('#f4f1ea', { rough: 0.8 })
    for (const s of [-1, 1]) wear('body', at(mesh(box(0.42, 0.12, 0.06, 0.03, 3), white), s * 0.2, -0.27, 0.38, 0, 0, s * 0.55))
    wear('handR', at(mic('#c9ced2'), 0.1, 0.05, 0.12, 0.6, 0, -0.5))
    return {}
  },
  // 大东北我的家乡：雷锋帽、花棉袄
  8: (_r, wear) => {
    const cloth = mat('#4d5b3a', { rough: 0.9 }), fur = mat('#7a5230', { rough: 1 }), hat = g(mesh(box(1.12, 0.3, 0.72, 0.12, 5), cloth, 0, 0.12, 0), mesh(box(1.1, 0.24, 0.12, 0.06, 4), fur, 0, 0.12, 0.38))
    for (const s of [-1, 1]) hat.add(at(mesh(box(0.13, 0.5, 0.42, 0.06, 4), fur), s * 0.66, -0.1, 0.02, 0, 0, s * 0.1))
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.035 : 0.085; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -Math.sin(a) * r) }
    hat.add(at(mesh(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: false }), mat('#e0241f', { rough: 0.3, glow: 0.3 })), 0, 0.13, 0.44))
    wear('head', hat)
    const coat = mat('#ffffff', { rough: 0.95, map: floral(RED_CLOTH, 512, [1, 1]) })
    wear('body', band(0.15, 0.32, coat, 0.07), band(0.31, 0.05, mat('#1f5c40', { rough: 0.9 }), 0.09))
    return { crewHat: { geo: box(1.12, 0.26, 0.74, 0.1, 3), mat: fur, y: 0.1 } }
  },
  // 爱情呦呦呦：猫耳朵、尾巴、胡子
  9: (_r, wear) => {
    const dark = mat('#2a2023', { rough: 0.8 }), pink = mat('#f08a86', { rough: 0.7 }), ears: THREE.Object3D[] = []
    const tri = (w: number, h: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.quadraticCurveTo(-w * 0.1, h * 0.75, 0, h); s.quadraticCurveTo(w * 0.1, h * 0.75, w / 2, 0); s.closePath(); return s }
    for (const s of [-1, 1]) {
      const e = at(g(mesh(new THREE.ExtrudeGeometry(tri(0.34, 0.34), { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), dark, 0, 0, -0.04), mesh(new THREE.ExtrudeGeometry(tri(0.2, 0.21), { depth: 0.01, bevelEnabled: false }), pink, 0, 0.02, 0.065)), s * 0.4, -0.01, 0.12, 0, 0, s * -0.16)
      ears.push(e); wear('head', e)
      for (const y of [0, 1]) wear('face', at(mesh(box(0.2, 0.014, 0.012, 0), dark, 0, 0, 0, false), s * 0.5, -0.16 - y * 0.07, 0.03, 0, 0, s * (0.12 - y * 0.24)))
    }
    wear('body', band(0.1, 0.06, mat('#d8342c', { rough: 0.5 }), 0.045), at(mesh(ball(0.065), mat('#f0b93c', { rough: 0.2, metal: 0.9 })), 0, -0.33, 0.4, 0))
    const tail: THREE.Object3D[] = []; let p: THREE.Object3D = at(g(), 0.1, -0.2, -0.36)
    wear('body', p)
    for (let i = 0; i < 7; i++) { const q = g(mesh(ball(0.075 - i * 0.004, 12), i > 5 ? mat('#f3e8d8', { rough: 0.9 }) : dark, 0, 0.06, 0)); q.position.y = i ? 0.11 : 0; p.add(q); tail.push(q); p = q }
    const b = [new Bob(140, 7, 0.6), new Bob(140, 7, 0.6)]
    return { update: k => { tail.forEach((q, i) => { q.rotation.set(i ? 0.12 : -1.1, 0, 0.3 * Math.sin(k.beat * Math.PI - i * 0.55)) }); ears.forEach((e, i) => { b[i].update(e, k.dt); e.rotation.z = (i ? -0.16 : 0.16) + b[i].x * 0.5; e.rotation.x = -b[i].z * 0.4 }) } }
  },
  // 东北武术：红头带、黑腰带
  10: (_r, wear) => {
    const red = mat('#c8291f', { rough: 0.7 }), tails: THREE.Object3D[] = []
    wear('body', band(0.7, 0.11, red, 0.045), band(0.12, 0.09, mat('#141214', { rough: 0.7 }), 0.05), at(mesh(box(0.1, 0.22, 0.04, 0.015), mat('#141214', { rough: 0.7 })), 0.08, -0.38, 0.4, 0, 0, 0.2))
    for (const s of [0, 1]) { const t = at(g(mesh(box(0.42, 0.1, 0.025, 0.01), red, 0.2, 0, 0)), 0.6, 0.3 - s * 0.03, -0.2, 0, 0.4 + s * 0.3); tails.push(t); wear('body', t) }
    const b = [new Bob(40, 3, 1.2), new Bob(50, 3, 1.2)]
    return { crewHat: { geo: box(1.25, 0.12, 0.77, 0.04, 2), mat: red, y: -0.14 }, update: k => tails.forEach((t, i) => { b[i].update(t, k.dt); t.rotation.z = -0.35 - b[i].z + 0.18 * Math.sin(k.now * 6 + i * 2); t.rotation.y = 0.4 + i * 0.3 - b[i].x * 1.4 }) }
  },
  // 别让小人反了天儿：紫金冠、两根翎子、金箍棒
  11: (_r, wear) => {
    const gold = mat('#e3ab3a', { rough: 0.22, metal: 0.95 }), crown = g(mesh(box(0.8, 0.12, 0.6, 0.05, 3), gold, 0, 0.05, 0), mesh(box(0.34, 0.26, 0.1, 0.05, 3), gold, 0, 0.18, 0.26), mesh(ball(0.07), mat('#d8342c', { rough: 0.15, glow: 0.5 }), 0, 0.2, 0.33))
    for (const s of [-1, 1]) crown.add(at(mesh(cyl(0.02, 0.05, 0.2, 10), gold), s * 0.3, 0.2, 0.2, 0, 0, s * -0.4))
    wear('head', crown)
    const plume: THREE.Object3D[][] = []
    for (const s of [-1, 1]) {
      let p: THREE.Object3D = at(g(), s * 0.22, 0.2, 0.02, -0.25, 0, s * -0.35); wear('head', p); const list: THREE.Object3D[] = []
      for (let i = 0; i < 12; i++) { const q = g(mesh(box(0.05 - i * 0.002, 0.13, 0.02, 0.008), mat(i % 2 ? '#3a2416' : '#c9803a', { rough: 0.7 }), 0, 0.06, 0)); q.position.y = i ? 0.115 : 0; p.add(q); list.push(q); p = q }
      plume.push(list)
    }
    const rod = g(mesh(cyl(0.035, 0.035, 1.5, 16), mat('#b3261e', { rough: 0.35, metal: 0.4 })), ...[-1, 1].map(s => mesh(cyl(0.045, 0.045, 0.22, 16), gold, 0, s * 0.66, 0)))
    wear('handR', at(rod, 0.1, 0, 0.06, 0, 0, -0.2))
    const b = [new Bob(30, 2.4, 0.7), new Bob(30, 2.4, 0.7)]; let t = 9
    return { hit: j => { if (j === 'perfect') t = 0 }, update: k => { t += k.dt; rod.rotation.z = -0.2 + TAU * 1.5 * (1 - Math.exp(-t * 4)); plume.forEach((l, i) => { b[i].update(l[0], k.dt); l.forEach((q, j) => { q.rotation.x = -0.1 - b[i].z * 0.12 + 0.02 * Math.sin(k.now * 3 - j * 0.5); q.rotation.z = (i ? -1 : 1) * 0.06 + b[i].x * 0.13 }) }) } }
  },
  // 半生尽在不言中：前进帽；脚下的棋子由布景来做
  12: (_r, wear) => {
    // 八片布拼的帽子，前面一道硬帽檐
    const m = mat('#7a7263', { rough: 0.95 }), seam = mat('#4e483d', { rough: 0.95 }), hat = g(mesh(lathe([[0.52, 0], [0.66, 0.09], [0.6, 0.21], [0.34, 0.31], [0, 0.33]], 40), m), mesh(ball(0.05), seam, 0, 0.34, 0), mesh(new THREE.TorusGeometry(0.53, 0.035, 8, 48).rotateX(Math.PI / 2), seam, 0, 0.02, 0))
    for (let i = 0; i < 4; i++) { const q = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.55, 0.03], [0.665, 0.1], [0.605, 0.22], [0.34, 0.317], [0, 0.337], [-0.34, 0.317], [-0.605, 0.22], [-0.665, 0.1], [-0.55, 0.03]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 40, 0.009, 5); q.rotateY((i / 4) * Math.PI + 0.39); hat.add(mesh(q, seam)) }
    const peak = new THREE.CylinderGeometry(0.5, 0.52, 0.045, 40, 1, false, -Math.PI / 2, Math.PI); hat.add(at(mesh(peak, seam), 0, 0.015, 0.33, 0.2))
    hat.scale.z = 0.8
    wear('head', at(hat, 0, 0, 0, 0, 0, 0.06))
    return { crewHat: { geo: lathe([[0.5, 0], [0.6, 0.1], [0.3, 0.28], [0, 0.29]], 20), mat: mat('#7a7263', { rough: 0.95 }) } }
  },
  // 一呼嗨儿那呼嗨儿：头上一朵大花，两手转手绢
  13: (_r, wear) => {
    const tex = paint(256, 256, (c, w) => { c.clearRect(0, 0, w, w); peony(c, w / 2, w / 2, w * 0.47, ['#8f1230', '#d2294a', '#f0708a', '#ffc9cc'], 5) }), f = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 })
    const fl = g(); for (let i = 0; i < 3; i++) { const q = mesh(new THREE.PlaneGeometry(0.62 - i * 0.14, 0.62 - i * 0.14), f, 0, 0, i * 0.05); q.rotation.z = i * 0.7; fl.add(q) }
    wear('head', at(fl, 0.34, 0.12, 0.3, -0.25, 0.25, 0))
    const hk = paint(256, 256, (c, w) => { c.clearRect(0, 0, w, w); c.beginPath(); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; c.lineTo(w / 2 + Math.cos(a) * w * 0.5, w / 2 + Math.sin(a) * w * 0.5) } c.closePath(); c.fillStyle = '#c81e3a'; c.fill(); c.lineWidth = 14; c.strokeStyle = '#f2c14e'; c.stroke(); peony(c, w / 2, w / 2, w * 0.27, ['#e05a7c', '#f59db0', '#ffd6d6', '#fff0ea'], 2) })
    const hm = new THREE.MeshStandardMaterial({ map: hk, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }), hs = [0, 1].map(() => { const q = mesh(new THREE.CircleGeometry(0.36, 8), hm); return q })
    wear('handL', at(g(hs[0]), -0.12, 0.05, 0.1, -0.5)); wear('handR', at(g(hs[1]), 0.12, 0.05, 0.1, -0.5))
    wear('body', band(0.12, 0.1, mat('#1f7a4d', { rough: 0.8 }), 0.05))
    return { update: k => { hs.forEach((q, i) => { q.rotation.z = (i ? 1 : -1) * k.beat * TAU * 1.0 }) } }
  },
  // 嘟嘟的一天：厨师帽、一双筷子
  14: (_r, wear) => {
    const w = mat('#fbf8f1', { rough: 0.9 }), hat = g(mesh(cyl(0.4, 0.38, 0.22, 32), w, 0, 0.1, 0))
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; hat.add(mesh(ball(0.2), w, Math.cos(a) * 0.27, 0.33, Math.sin(a) * 0.27)) }
    hat.add(mesh(ball(0.3), w, 0, 0.36, 0)); hat.scale.z = 0.8
    wear('head', at(hat, 0, 0, 0, 0, 0, 0.1))
    const wood = mat('#b5743a', { rough: 0.5 }), st = [-1, 1].map(s => at(mesh(cyl(0.013, 0.024, 0.9, 10), wood), 0.1 + s * 0.04, 0.24, 0.04, 0, 0, -0.45 + s * 0.06))
    wear('handR', ...st)
    wear('body', at(mesh(box(0.62, 0.4, 0.03, 0.05, 3), mat('#e0452f', { rough: 0.85 }), 0, 0, 0), 0, -0.18, 0.37), at(mesh(heartGeo(0.08, 0.02), mat('#fff3d6', { rough: 0.6 })), 0, -0.17, 0.395))
    return { crewHat: { geo: ball(0.34, 16), mat: w, y: 0.16 }, update: k => { st.forEach((s, i) => { s.rotation.z = -0.45 + (i ? 1 : -1) * (0.05 + 0.09 * k.kick) }) } }
  },
}

/** 按歌给主角换行头 */
export function dress(r: Robot, n: number): Outfit {
  const worn: THREE.Object3D[] = []
  const o = MAKE[n](r, (slot, ...list) => { r.on[slot].add(...list); worn.push(...list) })
  return { ...o, remove() { for (const w of worn) { w.removeFromParent(); w.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh) { if (!m.geometry.userData.keep) m.geometry.dispose(); const t = m.material as THREE.MeshStandardMaterial; t.map?.dispose(); t.dispose() } }) } } }
}
export { col }
