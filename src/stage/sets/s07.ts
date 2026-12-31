import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, steam, Steamer, Toss } from '../food'
import { beam, beamOn, Drift, LIT_HEAD, Spray, SUN, wet } from '../fx'
import { box, clamp, col, damp, flat, fontAt, ink, mat, mesh, NOISE, paint, rng, TAU, type FontName, type Many } from '../kit'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'
import { Beat, Bits, wire } from './parts'

const G = -0.24
const RED = '#ff3b30', AMB = '#ffb000', MINT = '#37f0a0', PINK = '#ffd9d2'
interface Sign { text: string; font: FontName; c: string; edge: string; across?: boolean; pic?: 'corn' | 'pear' | 'pot' | 'heart' | 'moon' | 'ask' | 'dump' | 'rack'; at: [number, number, number, number]; tag?: string; bad?: boolean }
/** 每块招牌：写什么、什么颜色、挂在哪 [x, y, z, 宽] */
const SIGNS: Sign[] = [
  { text: ink('fat', '铁锅炖'), font: 'fat', c: RED, edge: AMB, at: [-3.55, 2.02, -3.3, 0.86] },
  { text: ink('fat', '烤鸡架'), font: 'fat', c: AMB, edge: RED, at: [3.6, 2.1, -3.7, 0.86] },
  { text: ink('fat', '苞米茬子'), font: 'fat', c: MINT, edge: AMB, at: [-3.25, 2.5, -6.6, 0.92] },
  { text: ink('fat', '锅包肉'), font: 'fat', c: RED, edge: PINK, at: [3.35, 2.75, -6.9, 0.98], bad: true },
  { text: ink('fat', '大碴粥'), font: 'fat', c: AMB, edge: MINT, at: [-3.0, 3.0, -11.6, 1.05] },
  { text: ink('fat', '烧烤'), font: 'fat', c: RED, edge: AMB, at: [3.0, 3.3, -12.4, 1.2] },
  { text: ink('song', '澡堂'), font: 'song', c: MINT, edge: PINK, at: [-5.15, 2.6, -2.2, 0.9] },
  { text: ink('fat', '老铁'), font: 'fat', c: PINK, edge: RED, at: [5.3, 2.7, -2.4, 0.9] },
  { text: ink('hei', '冻梨'), font: 'hei', c: MINT, edge: MINT, at: [-2.3, 3.9, -17, 1.25], bad: true },
  { text: ink('song', '饺子'), font: 'song', c: AMB, edge: RED, at: [2.35, 4.1, -17.6, 1.3] },
  { text: ink('fat', '东北菜'), font: 'fat', c: RED, edge: MINT, across: true, at: [-2.75, 3.95, -8.9, 2.3] },
  { text: ink('fat', '嘎嘎香'), font: 'fat', c: AMB, edge: AMB, across: true, at: [2.7, 4.05, -9.6, 2.3] },
  { text: '', font: 'fat', c: AMB, edge: MINT, pic: 'dump', at: [-4.35, 3.72, -4.4, 1.25] },
  { text: '', font: 'fat', c: RED, edge: AMB, pic: 'rack', at: [4.5, 3.75, -4.6, 1.3] },
  { text: '', font: 'fat', c: PINK, edge: PINK, pic: 'heart', at: [1.95, 2.25, -13.6, 0.95], tag: 'love' },
  { text: '', font: 'fat', c: AMB, edge: AMB, pic: 'moon', at: [0, 4.15, -10.4, 1.7], tag: 'star' },
  { text: '', font: 'fat', c: MINT, edge: MINT, pic: 'ask', at: [-1.9, 2.1, -13.2, 0.9], tag: 'ask' },
  { text: '', font: 'fat', c: MINT, edge: MINT, pic: 'pear', at: [-1.95, 5.1, -21, 1.3] },
]
const LETTERS = SIGNS.filter(s => !s.tag).length

/** 东北粤语歌：老港片里的霓虹街，招牌全是东北菜，下着东北的大雪。
 *  连着按中，招牌一块块点亮；断了就跳闸 */
export class S07 extends Set {
  look: Look = {
    sky: ['#030a08', '#0a2019', '#2a5a45'], skyMid: 0.22,
    skyExtra: /* glsl */ `c+=vec3(.10,.20,.13)*exp(-abs(d.y)*6.)*(.7+.12*uFever);`,
    fog: ['#123328', 8, 40],
    key: ['#ffe8d2', 2.7, [0.35, 0.8, 0.9]],
    rim: ['#ff7a62', 2.8, [-0.6, 0.45, -1]],
    fill: ['#4d9079', '#1c1a16', 1.15],
    env: 0.55,
    grade: { exposure: 1.1, contrast: 1.14, sat: 1.06, lo: '#e2fff0', hi: '#fff2de', bloom: 0.62, focus: 6.8, range: 4, blur: 0.4, grain: 0.032 },
    cam: { el: 0.035, dist: 7.4, y: 1.17, fov: 33 },
    crew: ['#e9e2d2', '#22624d', '#b43a30', '#56635d'],
    combo: { color: '#ffe9c8', hot: '#fffaf0', edge: '#16060c', at: [0, 1.75, -2.2], size: 0.15 },
    ring: '#ff5a48',
    moves: { easy: ['groove', 'wave', 'shake', 'step', 'clap'], hot: ['pump', 'guitar', 'head', 'spin', 'slide', 'lock', 'jack', 'disco'] },
    rig: { colors: ['#ff5a48', '#37f0a0', '#ffb000'], y: 6.4, z: -3.4, power: 0.3 },
  }
  private sign!: Many
  private lit!: THREE.InstancedBufferAttribute
  private state = SIGNS.map(() => ({ on: false, v: 0, t: 9, flick: 0 }))
  private glow: THREE.PointLight[] = []
  private tram = new THREE.Group()
  private tramX = 99
  private tramDir = 1
  private disc!: THREE.Group
  private spin = 0
  private snow: Drift[] = []
  private rainy!: Drift
  private cloth!: Many
  private lamp!: THREE.Mesh
  private spark!: Spray; private puff!: Spray; private love!: Spray
  private level = 5
  private wave = 9
  private trip = 9
  private wind = new Beat(2.6, 0.3, 1.6)
  private heavy = new Beat(3, 0.4, 2)
  private rain = new Beat(3.4, 0.4, 1.4)
  private film = new Beat(3.2, 0.2, 0.8)
  private gold = new Beat(2.4, 0.2, 1.4)
  private love_ = new Beat(3.4, 0.1, 1)
  private star = new Beat(3.4, 0.1, 1)
  private ask = new Beat(2.4, 0.1, 0.6)
  private sat0 = 1
  private stack = new Steamer(4, 1.1); private stack2 = new Steamer(3, 0.95); private hooks: THREE.Group[] = []; private buddies!: Buddies; private toss!: Toss; private warm = new THREE.PointLight('#ffb45a', 0, 4.5, 1.5); private bulb!: THREE.MeshBasicMaterial; private swing = 0
  /** 路边的小吃：左边蒸饺摊，右边一辆熏鸡架小车，鸡架一只只挂着晃 */
  private makeStalls() {
    const t = new Bits().put(box(2.3, 0.06, 0.95, 0.02), '#7c5a38', 0, 0.36, 0); for (const x of [-1, 1]) for (const z of [-0.38, 0.38]) t.bar('#5c4128', [x, 0.34, z], [x * 1.05, 0, z], 0.035, 6); for (let i = 0; i < 8; i++) t.put(box(0.27, 0.22, 0.02, 0), i % 2 ? '#c8322b' : '#efe5cd', -1.0 + i * 0.286, 0.26, 0.48)
    const g = this.add(new THREE.Group(), -3.05, G, 0.7); g.rotation.y = 0.3; g.add(t.mesh({ rough: 0.8 })); this.stack.position.set(-0.55, 0.39, 0); this.stack2.position.set(0.62, 0.39, 0.05); g.add(this.stack, this.stack2); this.drift(steam(-3.3, 1.0, 0.6, 1.2, 1.9, 34, '#fff1de')); this.drift(steam(-2.4, 0.75, 0.6, 1.0, 1.6, 22, '#fff1de'))
    const c = this.add(new THREE.Group(), 3.0, G, 0.7), b = new Bits(); c.rotation.y = -0.32; b.put(box(2.1, 0.42, 0.8, 0.03), '#a3261e', 0, 0.5, 0).put(box(2.2, 0.05, 0.9, 0.015), '#d9c79a', 0, 0.73, 0).put(box(2.3, 0.06, 1.0, 0.02), '#a3261e', 0, 1.86, 0)
    for (const x of [-0.98, 0.98]) for (const z of [-0.36, 0.36]) b.bar('#c9a45a', [x, 0.72, z], [x, 1.86, z], 0.024, 6); for (const x of [-0.7, 0.7]) b.put(new THREE.TorusGeometry(0.25, 0.035, 8, 26), '#1a1d1c', x, 0.27, 0.42).put(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12), '#c9a45a', x, 0.27, 0.42, Math.PI / 2)
    for (let i = 0; i < 9; i++) b.put(box(0.255, 0.2, 0.02, 0), i % 2 ? '#efe5cd' : '#a3261e', -1.02 + i * 0.255, 1.74, 0.5); b.bar('#c9a45a', [-1, 1.62, 0.1], [1, 1.62, 0.1], 0.016, 6)
    const sign = paint(512, 128, (q, w, h) => { q.fillStyle = '#efe5cd'; q.fillRect(0, 0, w, h); q.fillStyle = '#a3261e'; q.font = fontAt('fat', 104); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(ink('fat', '熏鸡架'), w / 2, h / 2 + 6) }); c.add(b.mesh({ rough: 0.6 }), mesh(new THREE.PlaneGeometry(1.36, 0.34), mat('#ffffff', { rough: 0.7, map: sign }), 0, 0.51, 0.405, false))
    for (let i = 0; i < 4; i++) { const q = new THREE.Group(), r = dish(chickenRack({ fine: true }), 0.62, { rough: 0.24 }); q.position.set(-0.72 + i * 0.48, 1.62, 0.1); r.rotation.set(0, 1.3, 1.45); r.position.set(0.12, -0.52, 0); q.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 5), mat('#c9cfcc', { metal: 0.8, rough: 0.3 }), 0, -0.13, 0, false), r); c.add(q); this.hooks.push(q) }
    this.bulb = flat('#ffd9a0', 4); c.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), this.bulb)); c.children.at(-1)!.position.set(0, 1.68, 0.3); this.warm.position.set(0, 1.45, 0.6); c.add(this.warm)
    this.buddies = this.add(new Buddies([{ x: -1.95, y: G, z: 1.25, s: 0.42, yaw: 0.3 }, { x: 1.9, y: G, z: 1.25, s: 0.42, yaw: -0.3 }, { x: -4.5, y: G, z: 0.0, s: 0.44, yaw: 0.5 }])); this.toss = this.add(new Toss([[dumpling(), 0.33, 0.6], [chickenRack(), 0.44, 0.4]], { floor: G }))
  }
  chorus() { this.level = LETTERS; this.wave = 0; this.stack.cheer(); this.stack2.cheer(); this.buddies.cheer(1.6); this.swing = 1.6; this.toss.burst(32, 0, 0.6, -2.4, { speed: 4.4, up: 6.8, life: 2.2, spread: 3 }); if (this.tramX > 20) this.go() }
  fever(l: number) { this.level = Math.min(LETTERS, this.level + 4); this.swing = 1.3; if (l >= 3) this.toss.rain(24) }
  private stalls(k: Tick) {
    this.stack.step(k); this.stack2.step(k); this.buddies.step(k); this.swing = damp(this.swing, 0, 1.8, k.dt)
    this.hooks.forEach((h, i) => { h.rotation.z = (0.14 + 0.16 * k.energy + 0.5 * this.swing) * Math.sin(k.beat * Math.PI - i * 0.55); h.rotation.y = 0.5 * Math.sin(k.beat * Math.PI * 0.5 + i) }); this.warm.intensity = 3.6 + 2 * k.kick * k.energy + 4 * k.hit; this.bulb.color.set('#ffd9a0').multiplyScalar(3 + 2 * k.kick)
  }

  build() {
    this.makeStalls()
    this.sat0 = this.look.grade!.sat!
    this.makeStreet(); this.makeSigns(); this.makeTram(); this.makeDisc()
    const air = (n: number, size: number, b: [number, number, number], at: [number, number, number], seed: number) => this.snow.push(this.drift(new Drift({ n, shape: 'dot', color: ['#ffffff', '#dff2ea'], box: b, at, vel: [-0.4, -1, 0], size, sway: 0.3, glow: 0.35, opacity: 0.92, seed })))
    air(700, 0.036, [14, 6, 9], [0, G, 0], 2); air(1100, 0.075, [17, 9, 18], [0, G, -11], 6)
    this.rainy = this.drift(new Drift({ n: 420, shape: 'streak', color: '#bfe8d8', box: [15, 7, 12], at: [0, G, -2], vel: [-1.2, -13, 0], size: 0.012, long: 22, sway: 0, glow: 0.9, opacity: 0.5 })); this.rainy.show = 0
    this.spark = this.add(new Spray(box(0.03, 0.03, 0.1, 0), '#fff0c0', { n: 260, gravity: 6, drag: 0.4, spin: 8, glow: 5 }))
    this.puff = this.add(new Spray(new THREE.SphereGeometry(0.05, 8, 6), '#ffffff', { n: 220, gravity: 2.4, drag: 1.6, glow: 0.2 }))
    this.love = this.add(new Spray(heartGeo(0.09, 0.03), '#ff7a72', { n: 90, gravity: -0.7, drag: 1.1, spin: 2, glow: 0.9, flutter: 0.3 }))
    this.lamp = this.add(beam('#fff0c8', 13, 0.05, 1.5, 0.9), 3.6, 3.7, -5); this.lamp.lookAt(-5, 1.2, 4); this.lamp.rotateX(-Math.PI / 2)
    beamOn(this.lamp, 0)
  }

  private makeStreet() {
    const R = rng(7)
    // 路面：黑沥青，两道车辙，边上堆着雪
    const road = paint(1024, 1024, (g, w, h) => {
      g.fillStyle = '#161d1b'; g.fillRect(0, 0, w, h); const r = rng(4)
      for (let i = 0; i < 7000; i++) { g.fillStyle = r() < 0.6 ? `rgba(4,9,8,${r() * 0.5})` : `rgba(140,170,160,${r() * 0.14})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2) }
      for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, l = 24 + r() * 120, f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(226,240,235,${0.35 + r() * 0.5})`); f.addColorStop(1, 'rgba(214,232,226,0)'); g.save(); g.translate(x, y); g.scale(l, l * (0.3 + r() * 0.4)); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore() }
    }, { repeat: [3, 5] })
    const f = this.add(mesh(new THREE.PlaneGeometry(26, 44), mat('#ffffff', { rough: 0.6, map: road }), 0, G - 0.01, -14, true)); f.rotation.x = -Math.PI / 2; f.castShadow = false
    this.add(wet(13, 26, { tint: '#dffff0', power: 1.35, ripple: 0.016, scale: 0.6, rough: 1.5 }), 0, G + 0.004, -7)
    // 两边的唐楼
    const wall = paint(1024, 2048, (g, w, h) => {
      g.fillStyle = '#1b3a31'; g.fillRect(0, 0, w, h); const r = rng(12)
      g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 2); for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h)
      for (let i = 0; i < 60; i++) { const x = r() * w, l = 100 + r() * 500, y = r() * h, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(4,14,11,${0.25 + r() * 0.3})`); q.addColorStop(1, 'rgba(4,14,11,0)'); g.fillStyle = q; g.fillRect(x, y, 8 + r() * 30, l) }
      for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) {
        const x = 30 + i * 250, y = 60 + j * 262, W = 206, H = 150, on = r()
        g.fillStyle = '#0a1613'; g.fillRect(x - 8, y - 8, W + 16, H + 16)
        const q = g.createLinearGradient(0, y, 0, y + H), c = on < 0.2 ? ['#ffce78', '#b8641e'] : on < 0.3 ? ['#9ff0c8', '#2d8a64'] : ['#1c3831', '#0c1c18']; q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); g.fillStyle = q; g.fillRect(x, y, W, H)
        if (on < 0.3) { g.fillStyle = 'rgba(20,16,10,.45)'; g.fillRect(x, y, 26 + r() * 50, H); g.fillRect(x + W - 20 - r() * 40, y, 60, H) }
        g.fillStyle = '#0d1d19'; for (const a of [0.33, 0.66]) g.fillRect(x + W * a - 3, y, 6, H); g.fillRect(x, y + 44, W, 5)
        g.strokeStyle = 'rgba(120,160,146,.4)'; g.lineWidth = 3; for (let a = 0; a <= W; a += 23) { g.beginPath(); g.moveTo(x + a, y + H * 0.52); g.lineTo(x + a, y + H + 18); g.stroke() } g.strokeRect(x, y + H * 0.52, W, H * 0.48 + 18)
        g.fillStyle = '#dcebe5'; g.fillRect(x - 12, y + H + 14, W + 24, 9)
      }
    })
    const wm = mat('#ffffff', { rough: 0.8, map: wall }); wm.emissiveMap = wall; wm.emissive = col('#ffffff'); wm.emissiveIntensity = 0.62
    const bl = this.many(box(1, 1, 1, 0), wm, 13, false); let q = 0
    for (const s of [-1, 1]) for (const [z, w, d, h, x] of [[1.2, 5, 9.4, 9, 7.1], [-7.7, 5, 0.1, 9, 7.1], [-14.5, 5.4, 5.2, 11, 6.9], [-19.9, 5.4, 5.2, 9.5, 6.4], [-25.4, 6, 5.4, 13, 6.3]]) { if (d < 1) continue; bl.put(q++, s * x, G + h / 2, z, 0, 0, 0, w, h, d) }
    for (const [x, z, h, w] of [[-5, -36, 15, 6], [1, -39, 19, 6], [6.4, -35, 13, 5], [-13, -30, 12, 8], [13, -30, 14, 8]]) bl.put(q++, x, G + h / 2, z, 0, 0, 0, w, h, 4)
    // 铺面：卷帘门、暖黄的橱窗、条纹雨棚、空调外机、横过街的电线
    const b = new Bits(), shop = new Bits()
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const z = 3.6 - i * 1.25 - (i > 4 ? 6 : 0), x = s * (i > 4 ? 4.18 : 4.58), open = (i * 7 + (s > 0 ? 2 : 0)) % 3 !== 0
      if (open) { shop.put(box(0.02, 1.1, 1.05, 0), i % 2 ? '#ffb75a' : '#ff9a3c', x, G + 0.72, z); b.put(box(0.05, 0.04, 1.1, 0), '#0b1512', x - s * 0.02, G + 0.72, z); for (const e of [-0.35, 0, 0.35]) b.put(box(0.05, 1.1, 0.03, 0), '#0b1512', x - s * 0.02, G + 0.72, z + e); for (let a = 0; a < 5; a++) b.put(box(0.06, 0.1 + R() * 0.2, 0.12, 0), ['#5a2018', '#1b3a2e', '#6b4a1c'][a % 3], x - s * 0.03, G + 0.3, z - 0.42 + a * 0.2) }
      else for (let a = 0; a < 9; a++) b.put(box(0.05, 0.1, 1.05, 0), a % 2 ? '#4b6a60' : '#5c7d72', x, G + 0.24 + a * 0.12, z)
      const c = [['#9c2c24', '#d8cfb8'], ['#1d5b45', '#d8cfb8'], ['#a8731c', '#3a2a14']][(i + (s > 0 ? 1 : 0)) % 3]
      for (let a = 0; a < 6; a++) b.put(box(0.72, 0.035, 0.19, 0), c[a % 2], x - s * 0.33, G + 1.5, z - 0.48 + a * 0.192, 0, 0, s * 0.34)
      b.put(box(0.66, 0.07, 1.14, 0.035, 1), '#eaf4f0', x - s * 0.3, G + 1.56, z, 0, 0, s * 0.34)
      if (i % 2) { b.put(box(0.36, 0.34, 0.56, 0), '#9fb3aa', x - s * 0.18, G + 2.4 + (i % 4) * 0.4, z); b.put(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), '#22332d', x - s * 0.18, G + 2.4 + (i % 4) * 0.4, z + 0.285, Math.PI / 2); b.put(box(0.38, 0.06, 0.58, 0.03, 1), '#eef6f3', x - s * 0.18, G + 2.6 + (i % 4) * 0.4, z) }
    }
    for (let i = 0; i < 9; i++) { const z = -1.6 - i * 2.3, y = 4.1 + (i % 3) * 0.35; b.put(wire([-4.6, y, z], [4.6, y + 0.3, z - 0.8], 0.35 + (i % 2) * 0.2, 0.012, 14), '#060d0b') }
    // 马路牙子上的雪堆
    for (const s of [-1, 1]) for (let i = 0; i < 22; i++) b.put(new THREE.SphereGeometry(0.5, 10, 7), R() < 0.3 ? '#c2d6cf' : '#e6f2ee', s * (3.95 + R() * 0.25), G - 0.02, 3.4 - i * 1.02, 0, R() * 3, 0, 0.5 + R() * 0.5, 0.26 + R() * 0.28, 0.9 + R() * 0.5)
    this.add(b.mesh({ rough: 0.75 }))
    const sm = new THREE.Mesh(shop.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); sm.material.color.setScalar(0.85); this.add(sm)
    // 晾在竹竿上的秋裤花被
    const cg = new THREE.PlaneGeometry(0.42, 0.62, 1, 5); cg.translate(0, -0.31, 0)
    this.cloth = this.many(cg, mat('#ffffff', { rough: 0.9, side: THREE.DoubleSide }), 14)
    for (let i = 0; i < 14; i++) this.cloth.tint(i, col(['#a8322b', '#d9cfb8', '#2a6b54', '#c98a2c', '#7d9b8f'][i % 5]))
    for (const [x, y, z, c] of [[-2.6, 2.2, -4.4, RED], [2.7, 2.4, -4.8, AMB], [0, 2.8, -10, MINT]] as const) { const l = new THREE.PointLight(c, 0, 9, 1.5); this.add(l, x, y, z); this.glow.push(l) }
  }

  /** 把所有招牌画进一张大图。灯管：外面一层晕，中间一道亮芯 */
  private makeSigns() {
    const S = 2048, C = 200, pad = 28, rect: [number, number, number, number][] = [], n: number[] = []
    const size = SIGNS.map(s => s.pic ? [300, 300] : s.across ? [s.text.length * C + pad * 2, C + pad * 2] : [C + pad * 2, s.text.length * C + pad * 2])
    let x = 0, y = 0, row = 0
    for (const i of size.map((_, i) => i).sort((a, b) => size[b][1] - size[a][1])) { const [w, h] = size[i]; if (x + w > S) { x = 0; y += row; row = 0 } rect[i] = [x, y, w, h]; n[i] = Math.max(1, SIGNS[i].text.length); x += w; row = Math.max(row, h) }
    const tex = paint(S, S, g => {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineJoin = g.lineCap = 'round'
      const tube = (c: string, w: number, draw: () => void) => { g.shadowColor = c; g.shadowBlur = 20; g.strokeStyle = c; g.globalAlpha = 0.55; g.lineWidth = w * 1.9; draw(); g.shadowBlur = 0; g.globalAlpha = 1; g.lineWidth = w; draw(); g.strokeStyle = '#fff'; g.globalAlpha = 0.72; g.lineWidth = w * 0.34; draw(); g.globalAlpha = 1 }
      SIGNS.forEach((s, i) => {
        const [x, y, w, h] = rect[i]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y)
        g.fillStyle = s.c === MINT ? '#04120d' : s.c === AMB ? '#160c03' : '#170604'; g.fillRect(0, 0, w, h)
        if (!s.pic) {
          tube(s.edge, 6, () => { g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 20); g.stroke() })
          g.font = fontAt(s.font, 176); g.textAlign = 'center'; g.textBaseline = 'middle'
          ;[...s.text].forEach((t, j) => { const a = s.across ? pad + (j + 0.5) * C : w / 2, b = s.across ? h / 2 : pad + (j + 0.5) * C; g.fillStyle = s.c; g.globalAlpha = 0.62; g.fillText(t, a, b + 6); g.globalAlpha = 1; tube(s.c, 4.5, () => g.strokeText(t, a, b + 6)) })
        } else {
          g.translate(w / 2, h / 2)
          const ring = () => tube(s.edge, 6, () => { g.beginPath(); g.arc(0, 0, 134, 0, TAU); g.stroke() })
          if (s.pic === 'dump') {
            ring(); g.rotate(-0.12); tube('#fff0d0', 8, () => { g.beginPath(); g.moveTo(-98, 40); g.bezierCurveTo(-92, -34, -44, -66, 0, -66); g.bezierCurveTo(44, -66, 92, -34, 98, 40); g.bezierCurveTo(56, 66, -56, 66, -98, 40); g.stroke() })
            tube(AMB, 5, () => { g.beginPath(); for (let a = 0; a < 7; a++) { const q = Math.PI * (0.14 + a * 0.12), x = -Math.cos(q) * 92, y = 34 - Math.sin(q) * 96; g.moveTo(x, y); g.quadraticCurveTo(x * 0.86 + 5, y + 16, x * 0.76, y + 30) } g.stroke() })
          } else if (s.pic === 'rack') {
            ring(); g.rotate(-0.15); tube(RED, 9, () => { g.beginPath(); g.moveTo(-94, -14); g.bezierCurveTo(-50, -58, 40, -62, 96, -40); g.stroke() })
            tube(AMB, 7, () => { g.beginPath(); for (let a = 0; a < 5; a++) { const x = -62 + a * 31; g.moveTo(x, -38 - (a === 0 || a === 4 ? -6 : 4)); g.bezierCurveTo(x - 24, 0, x - 8, 48, x + 16, 62) } g.moveTo(-46, 62); g.quadraticCurveTo(10, 84, 84, 50); g.stroke() })
          } else if (s.pic === 'corn') {
            ring(); g.rotate(0.3); tube(AMB, 7, () => { g.beginPath(); g.ellipse(0, -14, 38, 84, 0, 0, TAU); g.stroke() })
            tube(AMB, 4, () => { g.beginPath(); for (let a = -3; a < 4; a++) { const q = Math.sqrt(Math.max(0, 1 - ((a * 21) / 84) ** 2)) * 34; g.moveTo(-q, -14 + a * 21); g.lineTo(q, -14 + a * 21) } g.moveTo(-13, -84); g.lineTo(-13, 56); g.moveTo(13, -84); g.lineTo(13, 56); g.stroke() })
            tube(MINT, 7, () => { g.beginPath(); g.moveTo(0, 104); g.bezierCurveTo(-80, 70, -70, 0, -46, -34); g.moveTo(0, 104); g.bezierCurveTo(80, 70, 70, 0, 46, -34); g.stroke() })
          } else if (s.pic === 'pot') {
            ring(); tube(RED, 8, () => { g.beginPath(); g.moveTo(-88, 2); g.lineTo(88, 2); g.moveTo(-76, 4); g.bezierCurveTo(-70, 92, 70, 92, 76, 4); g.moveTo(-88, 2); g.arc(-98, 14, 14, -1, 2.4); g.moveTo(88, 2); g.stroke() })
            tube(AMB, 6, () => { g.beginPath(); for (const a of [-40, 0, 40]) { g.moveTo(a, -18); g.bezierCurveTo(a - 24, -44, a + 24, -62, a, -92) } g.stroke() })
          } else if (s.pic === 'heart') { for (const [k, c] of [[1, '#ff5a50'], [0.68, PINK]] as const) tube(c, 7, () => { g.beginPath(); g.moveTo(0, 104 * k); g.bezierCurveTo(-170 * k, -10 * k, -96 * k, -128 * k, 0, -46 * k); g.bezierCurveTo(96 * k, -128 * k, 170 * k, -10 * k, 0, 104 * k); g.stroke() }) }
          else if (s.pic === 'moon') {
            tube(AMB, 8, () => { g.beginPath(); g.arc(-24, 0, 108, -1.05, 1.05, true); g.arc(38, 0, 92, 1.4, -1.4); g.closePath(); g.stroke() })
            for (const [a, b, r] of [[66, -52, 40], [98, 42, 24]]) tube(PINK, 6, () => { g.beginPath(); for (let q = 0; q <= 10; q++) { const t = -Math.PI / 2 + (q * Math.PI) / 5, e = q % 2 ? r * 0.42 : r; g.lineTo(a + Math.cos(t) * e, b + Math.sin(t) * e) } g.closePath(); g.stroke() })
          } else if (s.pic === 'ask') { tube(MINT, 13, () => { g.beginPath(); g.arc(0, -44, 54, Math.PI, 0.6); g.quadraticCurveTo(0, 20, 0, 48); g.moveTo(0, 92); g.lineTo(0, 93); g.stroke() }) }
          else { ring(); tube(MINT, 8, () => { g.beginPath(); g.moveTo(0, -56); g.bezierCurveTo(-40, -50, -30, -10, -58, 20); g.bezierCurveTo(-90, 92, 90, 92, 58, 20); g.bezierCurveTo(30, -10, 40, -50, 0, -56); g.stroke() }); tube(AMB, 7, () => { g.beginPath(); g.moveTo(0, -58); g.quadraticCurveTo(8, -84, 26, -94); g.stroke() }) }
        }
        g.restore()
      })
    })
    const g = box(1, 1, 1, 0).clone(), N = SIGNS.length; g.userData = {}
    const uv = new Float32Array(N * 4), inf = new Float32Array(N * 4)
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); this.lit.setUsage(THREE.DynamicDrawUsage)
    const m = new THREE.ShaderMaterial({
      uniforms: { ...SUN, map: { value: tex } },
      vertexShader: /* glsl */ `attribute vec4 aUv,aInf;attribute vec2 aLit;varying vec2 vu,vq;varying vec3 vn_;varying float vz;varying vec2 vl;varying vec4 vi;
void main(){vn_=normal;vq=position.xy+.5;if(normal.z<-.5)vq.x=1.-vq.x;vu=aUv.xy+vec2(position.x+.5,position.y+.5)*aUv.zw;if(normal.z<-.5)vu.x=aUv.x+(.5-position.x)*aUv.z;vl=aLit;vi=aInf;vec4 q=modelViewMatrix*instanceMatrix*vec4(position,1.);vz=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: NOISE + LIT_HEAD + /* glsl */ `uniform sampler2D map;varying vec2 vu,vq;varying vec3 vn_;varying float vz;varying vec2 vl;varying vec4 vi;
void main(){vec3 r;if(abs(vn_.z)>.5){vec3 t=texture2D(map,vu).rgb;float p=vi.y>.5?vq.x:1.-vq.y;float id=floor(p*vi.x);
  // 一个字一个字地亮；坏了的那个字一直半明不明
  float on=smoothstep(id/vi.x,(id+.3)/vi.x,vl.y);if(vi.z>.5&&abs(id-vi.z+1.)<.5)on*=.12+.5*step(.72,vn(vec2(uTime*9.,vi.z)));
  float l=max(t.r,max(t.g,t.b));r=t*(.07+2.5*vl.x*on)+vec3(.02,.03,.027);r+=t*l*1.1*vl.x*on;}
 else r=lit(vec3(.10,.14,.13),vn_)+vec3(.0);
 gl_FragColor=vec4(foggy(r,vz*.62),1.);}`,
    })
    const o = this.many(g, m, N, false), cap = this.many(box(1, 1, 1, 0.3, 2), mat('#f0f8f5', { rough: 1 }), N), arm = new Bits()
    SIGNS.forEach((s, i) => {
      const [a, b, w, h] = rect[i], [px, py, pz, W] = s.at, H = (W * h) / w
      uv.set([a / S, 1 - (b + h) / S, w / S, h / S], i * 4); inf.set([n[i], s.across ? 1 : 0, s.bad ? 2 : 0, 0], i * 4)
      o.put(i, px, py, pz, 0, 0, 0, W, H, s.pic ? 0.07 : 0.16); cap.put(i, px, py + H / 2 + 0.035, pz, 0, 0, 0, s.pic ? 0.0001 : W + 0.05, 0.12, 0.26)
      const e = Math.sign(px) || 1, wx = e * 4.6
      if (px) for (const y of [py + H * 0.36, py - H * 0.36]) arm.bar('#22332d', [px + (e * W) / 2, y, pz], [wx, y + 0.02, pz], 0.022, 5); else { arm.bar('#0b1512', [px - W * 0.4, py + H * 0.3, pz], [-4.6, py + 0.9, pz], 0.012, 4); arm.bar('#0b1512', [px + W * 0.4, py + H * 0.3, pz], [4.6, py + 0.9, pz], 0.012, 4) }
      if (px) arm.bar('#22332d', [px, py + H / 2, pz], [wx, py + H / 2 + 0.55, pz], 0.012, 4)
    })
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); g.setAttribute('aInf', new THREE.InstancedBufferAttribute(inf, 4)); g.setAttribute('aLit', this.lit)
    this.add(arm.mesh({ rough: 0.6 }, false))
  }

  /** 双层叮叮车 */
  private makeTram() {
    const b = new Bits(), w = new Bits(), L = 6.4, gr = '#1c6a4d', cr = '#e2d8bc'
    b.put(box(L, 1.25, 1.5, 0.12, 3), gr, 0, 0.85, 0); b.put(box(L, 1.2, 1.5, 0.12, 3), gr, 0, 2.08, 0); b.put(box(L + 0.06, 0.12, 1.56, 0.04), cr, 0, 1.47, 0); b.put(box(L + 0.1, 0.16, 1.56, 0.07, 3), cr, 0, 2.72, 0); b.put(box(L, 0.13, 1.4, 0.06, 3), '#f2faf7', 0, 2.84, 0)
    b.put(box(L - 0.5, 0.24, 1.3, 0.03), '#121b18', 0, 0.14, 0); for (const x of [-1.7, -0.9, 0.9, 1.7]) b.put(new THREE.CylinderGeometry(0.2, 0.2, 1.36, 18), '#26302c', x, 0.1, 0, Math.PI / 2)
    b.bar('#1b2723', [0.3, 2.85, 0], [-0.9, 3.75, 0], 0.025, 5)
    for (const y of [1.08, 2.24]) for (let i = 0; i < 8; i++) for (const z of [-1, 1]) w.put(box(0.6, y > 2 ? 0.5 : 0.56, 0.02, 0), i === 2 || i === 5 ? '#ffd58a' : '#ffbe62', -L / 2 + 0.55 + i * 0.755, y, z * 0.752)
    for (const s of [-1, 1]) { w.put(box(0.02, 0.5, 1.1, 0), '#ffd58a', s * (L / 2 + 0.002), 2.24, 0); w.put(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16), '#fff6dc', s * (L / 2 + 0.01), 0.62, 0, 0, 0, Math.PI / 2) }
    this.tram.add(b.mesh({ rough: 0.4 }, false)); const wm = new THREE.Mesh(w.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); wm.material.color.setScalar(1.35); this.tram.add(wm)
    // 车身上的站牌：从东北开到广东
    const t = paint(1024, 96, (g, W, H) => { g.fillStyle = '#e8dcb8'; g.fillRect(0, 0, W, H); g.fillStyle = '#a3261e'; g.font = fontAt('fat', 74); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(ink('fat', '东北'), 190, H / 2 + 5); g.fillText(ink('fat', '广东'), 834, H / 2 + 5); g.lineWidth = 7; g.strokeStyle = '#1c6a4d'; g.beginPath(); g.moveTo(330, H / 2); g.lineTo(690, H / 2); g.moveTo(664, H / 2 - 20); g.lineTo(692, H / 2); g.lineTo(664, H / 2 + 20); g.stroke() })
    this.tram.add(mesh(new THREE.PlaneGeometry(4.2, 0.36), mat('#ffffff', { rough: 0.6, map: t, glow: 0.12 }), 0, 1.66, 0.79, false))
    this.tram.position.set(99, G, -8.6); this.tram.visible = false; this.add(this.tram)
    const rail = new Bits(); for (const z of [-9.1, -8.1]) rail.put(box(30, 0.02, 0.07, 0), '#8fa39a', 0, G + 0.01, z); this.add(rail.mesh({ rough: 0.25, metal: 0.8 }, false))
  }

  /** 黑胶唱片当舞台 */
  private makeDisc() {
    const o = new THREE.Group(), base = new Bits()
    base.put(new THREE.CylinderGeometry(1.62, 1.66, 0.14, 80), '#2b3431', 0, G + 0.07, 0); base.put(new THREE.CylinderGeometry(1.6, 1.62, 0.03, 80), '#c3cdc8', 0, G + 0.15, 0)
    this.add(base.mesh({ rough: 0.3, metal: 0.7 }))
    const g = paint(1024, 1024, (g, w) => {
      g.fillStyle = '#0b0d0d'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2)
      for (let r = 190; r < 506; r += 3) { const gap = r % 78 < 8; g.strokeStyle = gap ? '#050606' : `rgba(${r % 2 ? '96,108,104' : '30,35,34'},.55)`; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke() }
      // 沟纹上扫过的两道反光
      for (const a of [0.5, 0.5 + Math.PI]) for (let q = -12; q <= 12; q++) { g.fillStyle = `rgba(190,226,212,${0.02 * (1 - Math.abs(q) / 13)})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 504, a - 0.02 * (13 - Math.abs(q)), a + 0.02 * (13 - Math.abs(q))); g.fill() }
      g.fillStyle = '#b3271f'; g.beginPath(); g.arc(0, 0, 180, 0, TAU); g.fill(); g.strokeStyle = '#e8c06a'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 168, 0, TAU); g.stroke()
      g.fillStyle = '#f3d892'; g.font = fontAt('song', 60); g.textAlign = 'center'; g.textBaseline = 'middle'; [...ink('song', '东北金曲')].forEach((t, i) => { g.save(); g.rotate((i / 4) * TAU); g.fillText(t, 0, -118); g.restore() })
      g.fillStyle = '#0b0d0d'; g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.fill()
    })
    const top = mesh(new THREE.CircleGeometry(1.55, 96), new THREE.MeshPhysicalMaterial({ map: g, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.3 }), 0, 0, 0); top.rotation.x = -Math.PI / 2
    const side = mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.06, 96, 1, true), mat('#131716', { rough: 0.35 }), 0, -0.031, 0)
    o.add(top, side); this.add(o); this.disc = o
  }

  bar(n: number) { if (n % 16 === 4 && this.tramX > 20) this.go() }
  private go() { this.tramDir *= -1; this.tramX = -15 }

  hit(j: Judge, combo: number) {
    if (j === 'miss') this.buddies.flop(); else if (j !== 'bad') { this.buddies.cheer(1.1); this.swing = Math.max(this.swing, 0.9); if (combo % 2) this.stack.cheer(); else this.stack2.cheer() }
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.9, 0.7, 0.6, { speed: 1.7, up: 5.8 }); this.toss.burst(n, 2.9, 0.8, 0.6, { speed: 1.7, up: 5.6 }) }
    if (j === 'miss') { this.trip = 0; this.level = 2; this.state.forEach(s => { s.on = false }); return }
    if (j === 'bad') { this.level = Math.max(3, this.level - 2); return }
    this.level = Math.min(LETTERS, this.level + 1)
    if (j !== 'perfect') return
    this.wave = 0
    // 新点着的那块冒火花，雪从招牌上震下来
    const lit = SIGNS.filter((_, i) => this.state[i].on)
    for (let q = 0; q < 1 + Math.min(4, combo / 6); q++) { const s = lit[(Math.random() * lit.length) | 0] ?? SIGNS[0], [x, y, z, w] = s.at; this.spark.burst(16, x, y - 0.3, z + 0.2, { speed: 1.6, up: 1.4, life: 0.8, size: 1.3, spread: w }); this.puff.burst(14, x, y + 0.9, z + 0.15, { speed: 0.5, up: 0.5, life: 1.3, size: 1, spread: w }) }
  }
  cue(n: string) {
    const m: Record<string, Beat> = { snow: this.heavy, wind: this.wind, rain: this.rain, film: this.film, song: this.gold, love: this.love_, star: this.star, ask: this.ask }
    m[n]?.go()
    if (n === 'road') this.go()
    if (n === 'love') this.love.burst(26, 0, 1.4, -1.2, { speed: 1.8, up: 1.4, life: 2.2, size: 1.1, spread: 2.4 })
  }
  update(k: Tick) {
    this.st.crew.root.position.y = G; this.stalls(k)
    const dt = k.dt, wind = this.wind.step(dt), heavy = this.heavy.step(dt), rain = this.rain.step(dt), film = this.film.step(dt), gold = this.gold.step(dt)
    this.wave += dt; this.trip += dt
    const sp: Record<string, number> = { love: this.love_.step(dt), star: this.star.step(dt), ask: this.ask.step(dt) }
    this.level = damp(this.level, 5 + k.fever * 2.4 + k.energy * 1.5, 0.25, dt)
    let sum = [0, 0, 0], order = 0
    SIGNS.forEach((s, i) => {
      const q = this.state[i], want = s.tag ? sp[s.tag] > 0 || (k.fever > 3.4 && s.tag !== 'ask') : order++ < Math.round(this.level) && this.trip > 0.9
      if (want && !q.on) { q.on = true; q.t = 0 } else if (!want) q.on = false
      q.t += dt
      const start = q.t < 0.5 ? (Math.sin(q.t * 70 + i) > -0.2 ? 1 : 0.15) : 1, band = [k.low, k.mid, k.high, k.kick][i % 4], z = -s.at[2]
      const run = Math.max(0, 1 - Math.abs(this.wave * 22 - z) / 4), trip = this.trip < 0.35 ? (Math.random() < 0.5 ? 0.9 : 0) : 0
      // 全开时按拍子一亮一暗地轮
      const beat = k.fever > 2.5 && !s.tag ? 0.55 + 0.75 * Math.max(0, Math.cos((k.beat - (i % 2)) * Math.PI)) : 0.85
      const v = q.on ? start * (beat + 0.35 * band + run * 1.3 + (s.tag ? 0.5 : 0)) : trip
      q.v = damp(q.v, v, v > q.v ? 40 : 14, dt)
      this.lit.setXY(i, q.v, q.on ? clamp(q.t / 0.5) : trip ? 1 : clamp(q.v * 3)); sum[i % 3] += q.v
    })
    this.lit.needsUpdate = true
    this.glow.forEach((l, i) => { l.intensity = damp(l.intensity, Math.min(5, sum[i] * 0.9) * (0.85 + 0.3 * k.kick), 9, dt) })
    // 电车
    if (this.tramX < 20) { this.tramX += dt * 3.4 * (1 + 0.12 * k.kick); this.tram.visible = true; this.tram.position.x = this.tramX * this.tramDir; this.tram.position.y = G + 0.02 * Math.abs(Math.sin(k.beat * Math.PI)); this.tram.rotation.z = 0.008 * Math.sin(k.beat * Math.PI) } else this.tram.visible = false
    this.spin += dt * (k.time < 0 ? 0 : 0.7 + 1.1 * k.energy + gold * 5); this.disc.rotation.y = -this.spin
    // 雪、雨、风
    this.snow.forEach((d, i) => { d.vel.set(-(0.35 + 5 * wind), -(0.9 + 0.5 * k.energy + heavy * 1.2), 0); d.show = (0.55 + 0.45 * Math.max(heavy, clamp(k.fever / 3))) * (1 - 0.75 * rain) * (i ? 1 : 0.9) })
    this.rainy.show = rain
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, z = -1.2 - Math.floor(i / 2) * 0.5 - (i > 7 ? 8 : 0), f = Math.sin(k.now * 2.3 + i * 1.3) * (0.1 + 0.5 * wind) + 0.06 * k.kick; this.cloth.put(i, s * (4.1 - (i % 3) * 0.02), 3.35 + (i % 4) * 0.06, z, f, s * 0.5, -0.5 * wind + f * 0.3) }
    this.cloth.flush()
    beamOn(this.lamp, film * (0.75 + 0.35 * Math.sin(k.now * 60) * Math.sin(k.now * 23)))
    const g = this.st.grade; g.sat = this.sat0 * (1 - 0.62 * film); g.grain = 0.032 + 0.07 * film
  }
}
