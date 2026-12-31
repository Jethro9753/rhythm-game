import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, pile, plateGeo, steam, Toss } from '../food'
import { beam, beamOn, Drift, Rings, Spray } from '../fx'
import { box, clamp, col, damp, flat, fontAt, ink, inOut, lerp, mat, mesh, NOISE, out, paint, rng, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Beat, Bits, lathe } from './parts'

const G = -0.3
/** 一张牌多大：宽、高、厚 */
const TW = 0.5, TH = 0.68, TD = 0.36
interface Tower { x: number; z: number; w: number; h: number; band: number; h0: number; first: number; ry: number; now: number; off: number }
interface Piece { x: number; z: number; fx: number; fz: number; tx: number; tz: number; t: number; red: boolean; word: number }

/** 半生尽在不言中：一张大牌桌，麻将牌摞成高楼，牌面就是一扇扇窗。
 *  桌面是棋盘，主角踩着一枚过了河的卒。按中了，一排牌像多米诺一样翻面 */
export class S12 extends Set {
  look: Look = {
    sky: ['#020706', '#06140f', '#0a1f17'], skyMid: 0.1,
    fog: ['#06150f', 11, 27],
    key: ['#ffe6bd', 2.7, [0.22, 0.85, 0.78]],
    rim: ['#a8dcd2', 2.4, [-0.5, 0.5, -1]],
    fill: ['#5b7f86', '#2b2016', 0.6],
    env: 0.42,
    grade: { exposure: 1.1, contrast: 1.14, sat: 0.94, lo: '#e6f4ff', hi: '#fff4e2', bloom: 0.5, focus: 6.9, range: 4.2, blur: 0.42, vignette: 0.78 },
    cam: { el: 0.095, dist: 7.5, y: 1.12, fov: 33 },
    crew: ['#efe4cc', '#2f7d5e', '#a9382e', '#6d6a5f'],
    combo: { color: '#e2402c', hot: '#ff2f14', at: [0, 1.72, -2.2], size: 0.148 },
    ring: '#ffdf9e',
    moves: { easy: ['march', 'groove', 'step', 'shake', 'twist'], hot: ['march', 'pump', 'run', 'lock', 'jack', 'kick', 'head', 'disco'] },
    rig: { colors: ['#ffdf9e', '#7fe0b0', '#ff7a5a'], y: 6.6, z: -3.2, power: 0.26 },
  }
  private towers: Tower[] = []
  private tiles!: Many; private aT!: THREE.InstancedBufferAttribute
  private at: { tower: number; c: number; r: number; f: number; face: number; flip: number; was: number; wait: number; lit: number }[] = []
  private pieces: Piece[] = []
  private disc!: Many; private word!: Many
  private lamp = new THREE.Group()
  private light!: THREE.Mesh
  private bulb!: THREE.MeshBasicMaterial
  private pool = new THREE.PointLight('#ffe2b4', 6, 11, 1.2)
  private dice: { o: THREE.Mesh; vx: number; r: THREE.Vector3; t: number }[] = []
  private chips!: Spray; private dust!: Spray; private grass!: Spray
  private ringUp = new Rings(5)
  private mist!: Drift
  private wind!: Drift
  private bridge!: THREE.Group; private field!: THREE.Group; private pits!: Many
  private down = 0
  private big: { m: THREE.Mesh; x: number; z: number; yaw: number; t: number; flip: number; f: number }[] = []; private buddies!: Buddies; private toss!: Toss; private roast!: THREE.Mesh; private roastUp = 0; private mug = new THREE.Group(); private bigAt = 0
  /** 桌角立着几张没见过的牌：饺子、鸡架；边上一盘鸡架、一盘煎饺、一缸热茶 */
  private makeSnacks() {
    const face = (k: 'dump' | 'rack' | 'word', t = '') => paint(256, 352, (g, w, h) => {
      g.fillStyle = '#f6efdc'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; const red = '#c22a22', green = '#1f7a4d', ink_ = '#1f2f5f'
      if (k === 'word') { g.fillStyle = t === '架' ? red : green; g.font = fontAt('song', 210); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 8); return }
      if (k === 'dump') for (const [x, y, c] of [[128, 88, green], [128, 178, red], [128, 268, ink_]] as [number, number, string][]) { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 82, y + 26); g.bezierCurveTo(x - 74, y - 34, x - 30, y - 42, x, y - 42); g.bezierCurveTo(x + 30, y - 42, x + 74, y - 34, x + 82, y + 26); g.bezierCurveTo(x + 40, y + 42, x - 40, y + 42, x - 82, y + 26); g.stroke(); g.lineWidth = 5; for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + i * 0.15), X = x - Math.cos(a) * 74, Y = y + 22 - Math.sin(a) * 62; g.beginPath(); g.moveTo(X, Y); g.lineTo(x + (X - x) * 0.72, Y + 22); g.stroke() } }
      else { g.translate(w / 2, h / 2); g.rotate(-0.5); g.strokeStyle = red; g.lineWidth = 15; g.beginPath(); g.moveTo(-118, -10); g.quadraticCurveTo(0, -74, 122, -34); g.stroke(); g.lineWidth = 10; g.strokeStyle = ink_; for (let i = 0; i < 5; i++) { const x = -76 + i * 38; g.beginPath(); g.moveTo(x, -40 - (i % 4 ? 8 : 0)); g.bezierCurveTo(x - 28, 8, x - 10, 62, x + 20, 80); g.stroke() } g.strokeStyle = green; g.beginPath(); g.moveTo(-58, 80); g.quadraticCurveTo(10, 108, 104, 64); g.stroke() }
    })
    const back_ = mat('#1c7a50', { rough: 0.3 }), side = mat('#f3ead2', { rough: 0.3 }), g = box(0.66, 0.9, 0.44, 0.07, 3), half = box(0.655, 0.895, 0.16, 0.06, 3), list = [face('dump'), face('word', ink('song', '饺')), face('rack'), face('word', ink('song', '架')), face('dump'), face('rack')]
    ;[[-3.75, 0.15, 0.55], [-3.05, 0.5, 0.42], [-2.35, 0.72, 0.28], [2.35, 0.72, -0.28], [3.05, 0.5, -0.42], [3.75, 0.15, -0.55]].forEach(([x, z, yaw], i) => { const m = mesh(g, side), b = mesh(half, back_, 0, 0, -0.15), f = mesh(new THREE.PlaneGeometry(0.56, 0.77), mat('#ffffff', { rough: 0.32, map: list[i] }), 0, 0, 0.2225, false); m.add(b, f); this.add(m, x, G + 0.45, z); this.big.push({ m, x, z, yaw, t: 9, flip: 0, f: 0 }) })
    const a = this.add(new THREE.Group(), -3.0, G, 1.35), p = this.add(new THREE.Group(), 3.05, G, 1.35); a.add(dish(plateGeo(), 1.05, { rough: 0.2 }), pile(dumpling({ skin: 'fried' }), 9, 0.32, 0.3)); p.add(dish(plateGeo(), 1.25, { rough: 0.2 })); this.roast = dish(chickenRack({ fine: true }), 0.86, { rough: 0.26 }); p.add(this.roast)
    // 大茶缸：白搪瓷，红五角星，蓝沿
    const c = new Bits(); c.put(lathe([[0, 0], [0.36, 0], [0.38, 0.04], [0.38, 0.74], [0.41, 0.78], [0.37, 0.78], [0.35, 0.6], [0, 0.6]], 40), '#f6f3ea').put(new THREE.TorusGeometry(0.395, 0.022, 8, 40), '#2f5fa0', 0, 0.78, 0, Math.PI / 2).put(new THREE.CircleGeometry(0.355, 32), '#9a5a1e', 0, 0.63, 0, -Math.PI / 2).put(new THREE.TorusGeometry(0.2, 0.04, 8, 24, Math.PI), '#f6f3ea', 0.37, 0.38, 0, 0, 0, -Math.PI / 2)
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.07 : 0.17; st[i ? 'lineTo' : 'moveTo'](Math.cos(q) * r, Math.sin(q) * r) } c.put(new THREE.ExtrudeGeometry(st, { depth: 0.012, bevelEnabled: false }), '#d3261c', -0.1, 0.4, 0.374); this.mug.add(c.mesh({ rough: 0.25 })); this.mug.position.set(-4.65, G, -0.2); this.mug.rotation.y = 0.35; this.add(this.mug); this.drift(steam(-4.65, 0.4, -0.2, 0.7, 1.5, 16))
    this.buddies = this.add(new Buddies([{ x: -1.95, y: G, z: 1.45, s: 0.4, yaw: 0.3 }, { x: 1.95, y: G, z: 1.45, s: 0.4, yaw: -0.3 }, { x: 4.6, y: G, z: -0.1, s: 0.46, yaw: -0.5 }], { skin: 'fried' })); this.toss = this.add(new Toss([[dumpling({ skin: 'fried' }), 0.34, 0.6], [chickenRack(), 0.44, 0.4]], { floor: G }))
  }
  /** 从左往右一张张翻过去 */
  private knock() { this.big.forEach((q, i) => { q.t = -i * 0.07; q.flip++ }) }
  chorus() { this.knock(); for (let i = 0; i < 6; i++) this.domino(this.rowAt++ % 8, 0.02); this.toss.burst(32, 0, 0.5, -2.2, { speed: 4.2, up: 6.8, life: 2.2, spread: 3 }); this.chips.burst(30, 0, 0.4, -2.4, { speed: 3.4, up: 5.4, life: 2.4, size: 1.2, spread: 3 }); this.buddies.cheer(1.6); this.swingV += 2 }
  fever(l: number) { this.knock(); if (l >= 3) this.toss.rain(24) }
  private snacks(k: Tick) {
    this.buddies.step(k); this.roastUp = damp(this.roastUp, 0, 3.2, k.dt); this.roast.position.y = 0.06 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy + 0.8 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8; this.roast.rotation.set(0, -0.4 + this.roastUp * TAU, 0.1 * Math.sin(k.beat * Math.PI) * k.energy); this.mug.position.y = G + 0.06 * Math.abs(Math.sin(k.beat * Math.PI + 1)) * k.energy; this.mug.rotation.z = 0.05 * Math.sin(k.beat * Math.PI) * k.energy
    this.big.forEach((q, i) => {
      q.t += k.dt; if (q.t >= 0) q.f = damp(q.f, q.flip, 7.5, k.dt); const go = q.t >= 0 && q.t < 0.55 ? Math.sin((q.t / 0.55) * Math.PI) : 0, s = Math.floor(k.beat) % 2 ? 1 : -1, hop = Math.sin(k.phase * Math.PI) * (i % 2 === (s > 0 ? 0 : 1) ? 1 : 0.25)
      q.m.position.set(q.x, G + 0.45 + 0.2 * hop * k.energy + 0.75 * go, q.z); q.m.rotation.set(0, q.yaw + q.f * TAU, 0.12 * s * (i % 2 ? 1 : -1) * Math.sin(k.phase * Math.PI) * k.energy); q.m.scale.set(1 + 0.05 * k.kick, 1 - 0.08 * k.kick * k.energy + 0.06 * hop, 1 + 0.05 * k.kick)
    })
  }
  private rowAt = 0
  private swing = 0; private swingV = 0
  private red = new THREE.PointLight('#ff4a30', 0, 9, 1.3)
  private b: Record<string, Beat> = {
    hum: new Beat(2.6, 0.3, 1), years: new Beat(3, 0.5, 1.5), chess: new Beat(1.6, 0.1, 0.8), bridge: new Beat(2.6, 0.7, 1.2), field: new Beat(2.8, 0.6, 1.2), envy: new Beat(2.4, 0.4, 1.4), leave: new Beat(2.4, 0.4, 1.2),
    wind: new Beat(3, 0.4, 1.6), lost: new Beat(2.6, 0.6, 1.4), forget: new Beat(2.6, 0.6, 1.6), pits: new Beat(2.6, 0.3, 0.9), pawn: new Beat(2, 0.15, 1), march: new Beat(3, 0.2, 1),
  }

  build() {
    this.makeTable(); this.makeTowers(); this.makePieces(); this.makeLamp(); this.makeVisions(); this.makeSnacks()
    this.chips = this.add(new Spray(box(0.13, 0.17, 0.08, 0.02), '#f3ead6', { n: 160, gravity: 6.5, drag: 0.4, spin: 6, floor: G + 0.05 }))
    this.dust = this.add(new Spray(new THREE.SphereGeometry(0.03, 6, 4), '#ffe6b0', { n: 260, gravity: 0.6, drag: 1.8, glow: 0.7, flutter: 0.2 }))
    this.grass = this.add(new Spray(new THREE.PlaneGeometry(0.03, 0.22), '#8fc46a', { n: 120, gravity: 1, drag: 1.4, spin: 3, flutter: 0.5, double: true, glow: 0.1 }))
    // 灯下的烟：打牌的屋里总有
    this.mist = this.drift(new Drift({ n: 40, shape: 'dot', color: '#d8cfae', box: [9, 3.4, 5], at: [0, 0.4, -2.5], vel: [0.12, 0.05, 0], size: 0.62, sway: 0.4, opacity: 0.045, glow: 0.2 }))
    this.wind = this.drift(new Drift({ n: 240, shape: 'streak', color: '#cfe6d8', box: [18, 5, 9], at: [0, G, -2.5], vel: [-9, 0, 0], size: 0.4, long: 0.02, sway: 0.05, opacity: 0.32, glow: 0.3 })); this.wind.show = 0
    this.drift(new Drift({ n: 120, shape: 'dot', color: '#ffe9b8', box: [8, 4.4, 6], at: [0, G, -0.6], vel: [0.04, -0.05, 0], size: 0.011, sway: 0.3, glow: 0.7, opacity: 0.35 }))
    this.add(this.ringUp); this.add(this.red, 0, 2.2, -5)
  }

  private makeTable() {
    // 毡面上刻着棋盘：格子一米一个，中间一条河
    const felt = paint(2048, 2048, (g, w) => {
      g.fillStyle = '#0c3529'; g.fillRect(0, 0, w, w); const r = rng(3), u = w / 16
      for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? `rgba(4,28,20,${r() * 0.3})` : `rgba(70,124,104,${r() * 0.14})`; g.fillRect(r() * w, r() * w, 1 + r() * 2.4, 1 + r() * 1.6) }
      const X = (a: number) => w / 2 + a * u, line = (a: number, b: number, c: number, d: number, l = 5) => { g.lineWidth = l; g.beginPath(); g.moveTo(X(a), X(b)); g.lineTo(X(c), X(d)); g.stroke() }
      const cut = (k: string, o: number) => {
        g.save(); g.translate(o, o); g.strokeStyle = g.fillStyle = k
        for (let i = 0; i < 5; i++) { line(-6, -7 + i * 1.5, 6, -7 + i * 1.5); line(-6, 1 + i * 1.5, 6, 1 + i * 1.5) }
        for (let i = 0; i <= 8; i++) { const x = -6 + i * 1.5; line(x, -7, x, -1); line(x, 1, x, 7) } line(-6, -1, -6, 1); line(6, -1, 6, 1); g.lineWidth = 11; g.strokeRect(X(-6.2), X(-7.2), 12.4 * u, 14.4 * u)
        line(-1.5, -7, 1.5, -4); line(1.5, -7, -1.5, -4)
        g.font = fontAt('brush', u * 1.45); g.textAlign = 'center'; g.textBaseline = 'middle'; const t = ink('brush', '楚河汉界'); [-4.4, -2.6, 2.6, 4.4].forEach((x, i) => g.fillText(t[i], X(x), X(0.06)))
        g.restore()
      }
      cut('rgba(2,20,14,.75)', -3); cut('rgba(196,178,126,.5)', 0)
    })
    const t = this.add(mesh(new THREE.PlaneGeometry(16, 16), mat('#ffffff', { rough: 0.95, map: felt }), 0, G, -2.6)); t.rotation.x = -Math.PI / 2; t.castShadow = false
    // 桌沿，再往外就是黑的
    const b = new Bits(), wood = '#5a2f1c'; for (const s of [-1, 1]) { b.put(box(0.7, 0.5, 17.4, 0.12, 3), wood, s * 8.35, G - 0.08, -2.6); b.put(box(17.4, 0.5, 0.7, 0.12, 3), wood, 0, G - 0.08, -2.6 + s * 8.35) }
    this.add(b.mesh({ rough: 0.35 }))
    // 脚下的大棋子：卒
    const top = paint(1024, 1024, (g, w) => {
      const c = w / 2, r = rng(6); g.fillStyle = '#d9b27a'; g.fillRect(0, 0, w, w)
      for (let i = 0; i < 120; i++) { g.strokeStyle = `rgba(${r() < 0.6 ? '140,92,48' : '246,220,170'},${0.1 + r() * 0.16})`; g.lineWidth = 1 + r() * 5; const y = r() * w; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 60, w * 0.7, y + (r() - 0.5) * 60, w, y + (r() - 0.5) * 30); g.stroke() }
      const put = (k: string, o: number) => { g.save(); g.translate(o, o); g.strokeStyle = g.fillStyle = k; g.lineWidth = 17; g.beginPath(); g.arc(c, c, c * 0.8, 0, TAU); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(c, c, c * 0.74, 0, TAU); g.stroke(); g.font = fontAt('brush', c * 1.18); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('brush', '卒'), c, c * 1.03); g.restore() }
      put('rgba(70,40,18,.7)', -4); put('#17382b', 0)
    })
    const s = this.add(mesh(new THREE.CircleGeometry(1.47, 80), mat('#ffffff', { rough: 0.5, map: top }), 0, 0, 0)); s.rotation.x = -Math.PI / 2
    this.add(mesh(lathe([[1.46, G], [1.58, G + 0.05], [1.6, G + 0.14], [1.56, -0.05], [1.47, 0]], 80), mat('#b98650', { rough: 0.45 })))
  }

  /** 麻将城：每栋楼跟一个音区长高、落下。牌面、牌背、翻面全在着色器里 */
  private makeTowers() {
    const C = 160, H = 218, tex = paint(C * 9, H * 4, (g, W, HH) => {
      const red = '#c0281f', green = '#1b7a4c', blue = '#20407e'
      g.fillStyle = '#f5ecd8'; g.fillRect(0, 0, W, HH); g.textAlign = 'center'; g.textBaseline = 'middle'
      const cell = (i: number, draw: () => void) => { g.save(); g.translate((i % 9) * C + C / 2, Math.floor(i / 9) * H + H / 2); draw(); g.restore() }
      // 34 种牌面，贴图上 9 列 4 行
      const n = ink('song', '一二三四五六七八九'), wan = ink('song', '萬')
      for (let i = 0; i < 9; i++) cell(i, () => { g.fillStyle = blue; g.font = fontAt('song', 84); g.fillText(n[i], 0, -46); g.fillStyle = red; g.font = fontAt('song', 96); g.fillText(wan, 0, 46) })
      // 筒：一圈套一圈
      const dot = (x: number, y: number, r: number, k: string) => { g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#f5ecd8'; g.beginPath(); g.arc(x, y, r * 0.72, 0, TAU); g.fill(); g.fillStyle = k; for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.47, y + Math.sin(a) * r * 0.47, r * 0.15, 0, TAU); g.fill() } g.beginPath(); g.arc(x, y, r * 0.2, 0, TAU); g.fill() }
      const D: [number, number, string][][] = [[[0, 0, red]], [[0, -48, green], [0, 48, blue]], [[-40, -60, blue], [0, 0, red], [40, 60, green]], [[-34, -48, blue], [34, -48, green], [-34, 48, green], [34, 48, blue]], [[-38, -58, blue], [38, -58, green], [0, 0, red], [-38, 58, green], [38, 58, blue]], [[-32, -62, green], [32, -62, green], [-32, 14, red], [32, 14, red], [-32, 68, red], [32, 68, red]], [[-44, -76, green], [0, -58, green], [44, -40, green], [-30, 18, red], [30, 18, red], [-30, 70, red], [30, 70, red]], [[-30, -78, blue], [30, -78, blue], [-30, -26, blue], [30, -26, blue], [-30, 26, blue], [30, 26, blue], [-30, 78, blue], [30, 78, blue]], [[-46, -64, green], [0, -64, green], [46, -64, green], [-46, 0, red], [0, 0, red], [46, 0, red], [-46, 64, blue], [0, 64, blue], [46, 64, blue]]]
      D.forEach((l, i) => cell(9 + i, () => l.forEach(([x, y, k]) => dot(x, y, [62, 40, 29, 30, 27, 26, 23, 25, 22][i], k))))
      // 条：一节一节的竹子；一条画一只鸟
      const bar = (x: number, y: number, h: number, k: string, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = k; for (const e of [-1, 1]) { g.beginPath(); g.roundRect(-7, e > 0 ? 2 : -h / 2, 14, h / 2 - 2, 6); g.fill() } g.beginPath(); g.roundRect(-11, -5, 22, 10, 5); g.roundRect(-10, -h / 2 - 3, 20, 9, 4); g.roundRect(-10, h / 2 - 6, 20, 9, 4); g.fill(); g.fillStyle = 'rgba(245,236,216,.75)'; g.fillRect(-1.5, -h / 2 + 8, 3, h / 2 - 16); g.fillRect(-1.5, 9, 3, h / 2 - 16); g.restore() }
      cell(18, () => { g.strokeStyle = green; g.lineWidth = 9; g.lineCap = 'round'; for (const a of [-0.55, -0.2, 0.15]) { g.beginPath(); g.moveTo(4, 24); g.quadraticCurveTo(-30 + a * 40, 56, -46 + a * 70, 86); g.stroke() } g.fillStyle = green; g.beginPath(); g.ellipse(6, 0, 29, 40, 0.5, 0, TAU); g.fill(); g.fillStyle = blue; g.beginPath(); g.ellipse(-4, 8, 15, 29, 0.6, 0, TAU); g.fill(); g.fillStyle = green; g.beginPath(); g.arc(28, -50, 20, 0, TAU); g.fill(); g.fillStyle = red; g.beginPath(); g.moveTo(44, -54); g.lineTo(68, -46); g.lineTo(44, -40); g.fill(); g.beginPath(); g.arc(24, -76, 8, 0, TAU); g.arc(36, -74, 7, 0, TAU); g.fill(); g.fillStyle = '#f5ecd8'; g.beginPath(); g.arc(32, -53, 5, 0, TAU); g.fill(); g.strokeStyle = red; g.lineWidth = 6; g.beginPath(); g.moveTo(10, 38); g.lineTo(10, 84); g.moveTo(24, 34); g.lineTo(30, 84); g.stroke() })
      const B: [number, number, string][][] = [[[0, -48, green], [0, 48, blue]], [[0, -48, green], [-28, 48, blue], [28, 48, blue]], [[-28, -48, green], [28, -48, blue], [-28, 48, blue], [28, 48, green]], [[-42, -48, green], [42, -48, blue], [0, 0, red], [-42, 48, blue], [42, 48, green]], [[-42, -48, green], [0, -48, green], [42, -48, green], [-42, 48, blue], [0, 48, blue], [42, 48, blue]], [[0, -72, red], [-42, 0, green], [0, 0, blue], [42, 0, green], [-42, 72, green], [0, 72, blue], [42, 72, green]], [], [[-42, -70, green], [0, -70, red], [42, -70, blue], [-42, 0, green], [0, 0, red], [42, 0, blue], [-42, 70, green], [0, 70, red], [42, 70, blue]]]
      B.forEach((l, i) => cell(19 + i, () => { if (i === 6) { for (const s of [-1, 1]) { bar(s * 50, -48, 78, green); bar(s * 50, 48, 78, blue); bar(s * 20, -48, 80, green, s * 0.6); bar(s * 20, 48, 80, blue, s * -0.6) } } else l.forEach(([x, y, k]) => bar(x, y, i > 4 ? 60 : 82, k)) }))
      const w = ink('song', '东南西北中發'); for (let i = 0; i < 6; i++) cell(27 + i, () => { g.fillStyle = i < 4 ? blue : i === 4 ? red : green; g.font = fontAt('song', 128); g.fillText(w[i], 0, 6) })
      cell(33, () => { g.strokeStyle = blue; g.lineWidth = 10; g.strokeRect(-50, -76, 100, 152); g.lineWidth = 4; g.strokeRect(-38, -64, 76, 128) })
    })
    // 楼：[x, z, 几张宽, 平时几层, 最多几层, 跟哪个音区]
    const plan: [number, number, number, number, number, number, number][] = [
      [-4.75, -3.6, 2, 3, 6, 0, 0.32], [-6.1, -2.1, 2, 2, 5, 3, 0.5], [4.8, -3.7, 2, 3, 6, 1, -0.32], [6.15, -2.2, 2, 2, 5, 2, -0.5],
      [-3.3, -5.4, 3, 4, 7, 1, 0.16], [3.35, -5.5, 3, 4, 7, 0, -0.16], [-1.25, -6.6, 2, 1, 3, 2, 0.05], [0.9, -6.7, 2, 1, 3, 3, -0.04],
      [-5.9, -6.4, 3, 5, 9, 2, 0.26], [5.9, -6.6, 3, 5, 9, 3, -0.26], [-2.7, -8.4, 3, 5, 9, 3, 0.1], [2.6, -8.5, 3, 5, 9, 2, -0.1], [0, -9.2, 3, 2, 5, 0, 0], [-7.3, -4.3, 2, 4, 7, 1, 0.5], [7.35, -4.4, 2, 4, 7, 0, -0.5],
    ]
    const R = rng(42)
    plan.forEach(([x, z, w, h0, h, band, ry], i) => { this.towers.push({ x, z, w, h, h0, band, ry, first: this.at.length, now: 0, off: R() }); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) this.at.push({ tower: i, c, r, f: 0, face: (R() * 34) | 0, flip: R() < 0.2 ? 1 : 0, was: 0, wait: -1, lit: R() }) })
    const g = box(TW - 0.012, TH - 0.012, TD, 0.045, 2).clone(); g.userData = {}
    this.aT = new THREE.InstancedBufferAttribute(new Float32Array(this.at.length * 2), 2); this.aT.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', this.aT)
    const m = Object.assign(mat('#ffffff', { rough: 0.24, env: 0.7 }), { faces: tex }) // 挂在材质上，换歌时才会一起释放
    m.onBeforeCompile = s => {
      s.uniforms.faces = { value: tex }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aT;varying vec2 vT;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=aT;vP=position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D faces;varying vec2 vT;varying vec3 vP;')
        .replace('#include <color_fragment>', `vec3 ivory=vec3(.80,.72,.57),jade=vec3(.022,.165,.10);float cut=smoothstep(-.035,-.03,vP.z);diffuseColor.rgb=mix(jade,ivory,cut);
          vec2 q=vP.xy/vec2(${TW.toFixed(3)},${TH.toFixed(3)})+.5;float front=step(${(TD / 2 - 0.02).toFixed(3)},vP.z);float id=floor(vT.x+.5);vec2 cell=vec2(mod(id,9.),3.-floor((id+.5)/9.));vec2 e=clamp((q-.5)*1.12+.5,0.,1.);
          vec3 t=texture2D(faces,(cell+e)/vec2(9.,4.)).rgb;float pic=front*smoothstep(.5,.4,max(abs(q.x-.5),abs(q.y-.5)));diffuseColor.rgb=mix(diffuseColor.rgb,t*vec3(.84,.78,.66),pic);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.36)*vT.y*(front>.5?1.:.25);')
    }
    this.tiles = this.many(g, m, this.at.length)
  }

  /** 走来走去的大棋子 */
  private makePieces() {
    const words = ink('brush', '车马炮象士将'), tex = paint(256 * 6, 256, (g, _, h) => {
      for (let i = 0; i < 6; i++) { const x = i * 256 + 128, k = i % 2 ? '#a3271f' : '#17382b'; g.fillStyle = '#d9b27a'; g.fillRect(i * 256, 0, 256, 256); g.strokeStyle = g.fillStyle = k; g.lineWidth = 9; g.beginPath(); g.arc(x, h / 2, 100, 0, TAU); g.stroke(); g.font = fontAt('brush', 158); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words[i], x, h / 2 + 5) }
    })
    const list: [number, number, number][] = [[-4.5, 1.4, 0], [4.5, 1.4, 1], [-6, -0.1, 2], [6, -0.1, 3], [-3, -3.1, 4], [3, -3.1, 5]]
    for (const [x, z, word] of list) this.pieces.push({ x, z, fx: x, fz: z, tx: x, tz: z, t: 1, red: word % 2 > 0, word })
    this.disc = this.many(lathe([[0, 0], [0.44, 0], [0.52, 0.05], [0.53, 0.12], [0.49, 0.22], [0.44, 0.25], [0, 0.25]], 40), mat('#c8955a', { rough: 0.45 }), list.length)
    const g = new THREE.CircleGeometry(0.43, 40); g.rotateX(-Math.PI / 2); const a = new Float32Array(list.length); list.forEach((l, i) => { a[i] = l[2] }); g.setAttribute('aW', new THREE.InstancedBufferAttribute(a, 1))
    const m = mat('#ffffff', { rough: 0.5, map: tex }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x+aW)/6.,uv.y);') }
    this.word = this.many(g, m, list.length, false)
    // 骰子
    const pip = paint(384, 64, (g, w) => { g.fillStyle = '#f7f0df'; g.fillRect(0, 0, w, 64); const P = [[[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, 1], [-1, 1], [1, -1]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]]; P.forEach((l, i) => l.forEach(([x, y]) => { g.fillStyle = i === 0 || i === 3 ? '#c8322b' : '#1b2a4a'; g.beginPath(); g.arc(i * 64 + 32 + x * 16, 32 + y * 16, i ? 7 : 12, 0, TAU); g.fill() })) })
    const dg = new THREE.BoxGeometry(0.5, 0.5, 0.5), uv = dg.attributes.uv, order = [0, 5, 1, 4, 2, 3]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setX(f * 4 + i, (order[f] + uv.getX(f * 4 + i)) / 6)
    const dm = mat('#ffffff', { rough: 0.3, map: pip }); for (let i = 0; i < 2; i++) { const o = this.add(mesh(dg, dm, 0, -9, 0)); this.dice.push({ o, vx: 0, r: new THREE.Vector3(), t: 9 }) }
  }

  private makeLamp() {
    const L = this.lamp; L.position.set(0, 6.42, -2.7); this.add(L)
    const gm = mat('#1f7a55', { rough: 0.22, side: THREE.FrontSide }), sh = lathe([[1.22, -0.02], [1.24, 0], [0.98, 0.22], [0.5, 0.4], [0.2, 0.5], [0.14, 0.62], [0, 0.64]], 56)
    const inn = new THREE.Mesh(lathe([[0, 0.6], [0.18, 0.48], [0.48, 0.38], [0.96, 0.2], [1.21, -0.01]], 56), new THREE.MeshBasicMaterial({ color: col('#fff0c4').multiplyScalar(1.5), side: THREE.DoubleSide, toneMapped: false }))
    const D = 3.35; for (const o of [mesh(sh, gm, 0, -D, 0, false), inn, mesh(new THREE.CylinderGeometry(0.016, 0.016, D, 6), mat('#14100c'), 0, -D / 2 + 0.3, 0, false), mesh(new THREE.TorusGeometry(1.23, 0.025, 8, 60), mat('#c9a04e', { rough: 0.3, metal: 0.8 }), 0, -D, 0, false).rotateX(Math.PI / 2)]) { if (o === inn) o.position.y = -D; L.add(o) }
    this.bulb = flat('#fff2cc', 3.4); L.add(mesh(new THREE.SphereGeometry(0.15, 20, 14), this.bulb, 0, -D + 0.12, 0, false))
    this.light = beam('#ffe2b0', 4.2, 1.15, 4.6, 0.2); this.light.position.y = -D; L.add(this.light)
    this.pool.position.set(0, -D - 0.1, 2.2); L.add(this.pool)
  }

  /** 想起来的东西：村口的小桥、一亩三分地，像从桌面上长出来；还有一个个坑 */
  private makeVisions() {
    const b = new Bits(), st = '#a9a48e'
    for (let i = 0; i < 13; i++) { const a = Math.PI * (i / 12), x = -Math.cos(a) * 1.3, y = Math.sin(a) * 0.55; b.put(box(0.36, 0.12, 0.7, 0.02), i % 2 ? st : '#98937e', x, y, 0, 0, 0, Math.PI / 2 - a - Math.PI / 2 + 0); for (const s of [-1, 1]) if (i % 2 === 0) b.put(box(0.07, 0.3, 0.07, 0.015), '#c2bca4', x, y + 0.2, s * 0.32) }
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = Math.PI * (i / 12), c = Math.PI * ((i + 1) / 12); b.bar('#c2bca4', [-Math.cos(a) * 1.3, Math.sin(a) * 0.55 + 0.33, s * 0.32], [-Math.cos(c) * 1.3, Math.sin(c) * 0.55 + 0.33, s * 0.32], 0.028, 5) }
    this.bridge = new THREE.Group(); this.bridge.add(b.mesh({ rough: 0.9 })); this.bridge.add(mesh(new THREE.PlaneGeometry(3.4, 0.62), mat('#5fa8c4', { rough: 0.12, glow: 0.18 }), 0, 0.012, 0).rotateX(-Math.PI / 2)); this.bridge.rotation.y = 0.35; this.add(this.bridge, -2.7, G, -3.6)
    const f = new Bits(), R = rng(4); f.put(box(2.1, 0.12, 1.2, 0.03), '#4a3424', 0, 0.05, 0); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) for (let q = 0; q < 3; q++) f.put(new THREE.ConeGeometry(0.022, 0.32 + R() * 0.14, 4), ['#6fae4a', '#8fc45a', '#5a9a42'][q], -0.9 + i * 0.225 + (R() - 0.5) * 0.06, 0.26, -0.45 + j * 0.225 + (R() - 0.5) * 0.06, (R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5)
    this.field = new THREE.Group(); this.field.add(f.mesh({ rough: 0.95 })); this.field.rotation.y = -0.35; this.add(this.field, 2.75, G, -3.6)
    const pg = new THREE.CircleGeometry(0.5, 32); pg.rotateX(-Math.PI / 2)
    this.pits = this.many(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=position.xz*2.;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying vec2 p;void main(){float r=length(p);float e=.9+.1*vn(p*4.);float a=smoothstep(e,e-.06,r);vec3 c=mix(vec3(.004,.01,.008),vec3(.03,.10,.075),smoothstep(.55,.95,r)*step(p.y,.2));c+=vec3(.35,.30,.17)*smoothstep(e-.09,e-.03,r)*smoothstep(-.2,.8,-p.y);gl_FragColor=vec4(c,a);}' }), 9, false); this.pits.renderOrder = 1
  }

  /** 翻一排：从左往右，一张带一张 */
  private domino(row: number, speed = 0.035) {
    const list = this.at.map((t, i) => ({ i, t, x: this.towers[t.tower].x + t.c * TW })).filter(o => o.t.r === row).sort((a, b) => a.x - b.x)
    list.forEach((o, n) => { if (o.t.wait < 0) o.t.wait = n * speed })
  }
  bar(n: number, k: Tick) {
    // 棋子一小节走一步，走的都是棋盘上的格子
    const p = this.pieces[n % this.pieces.length], go = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([x, z]) => [p.tx + x, p.tz + z]).filter(([x, z]) => Math.abs(x) <= 6.1 && z >= -3.2 && z <= 1.5 && Math.hypot(x, z) > 2.6 && !(Math.abs(x) < 4.2 && z > -1.9 && z < 0.4) && !this.pieces.some(q => q !== p && Math.hypot(q.tx - x, q.tz - z) < 1))
    if (go.length) { const [x, z] = go[(Math.random() * go.length) | 0]; p.fx = p.x; p.fz = p.z; p.tx = x; p.tz = z; p.t = 0 }
    if (k.fever > 2.2) this.domino((n * 3) % 7)
  }
  hit(j: Judge, combo: number) {
    if (j === 'miss') this.buddies.flop(); else if (j !== 'bad') { this.buddies.cheer(1.1); this.roastUp = 1; if (++this.bigAt % 2) this.knock() }
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.9, 0.1, 1.0, { speed: 1.7, up: 6.2 }); this.toss.burst(n, 2.9, 0.1, 1.0, { speed: 1.7, up: 6.2 }) }
    if (j === 'miss') { this.down = 1; this.swingV += 1.6; for (const t of this.at) if (Math.random() < 0.5 && t.flip < 0.5) t.wait = Math.random() * 0.3; return }
    if (j === 'bad') { this.down = Math.max(this.down, 0.4); return }
    this.down = 0
    if (j !== 'perfect') return
    for (let q = 0; q < 1 + Math.min(4, Math.floor(combo / 7)); q++) this.domino(this.rowAt++ % 8, 0.03)
    this.dust.burst(12 + Math.min(34, combo), 0, 0.1, -1.6, { speed: 3.4, up: 1.6, life: 1.6, size: 1, spread: 2 })
    if (combo % 4 === 0) this.chips.burst(10 + Math.min(16, combo), 0, 0.3, -2.4, { speed: 2.6, up: 4.6, life: 2.2, size: 1, spread: 1.4 })
    this.swingV += 0.35
  }
  cue(n: string) {
    this.b[n]?.go()
    if (n === 'tiles') { this.dice.forEach((d, i) => { d.t = -i * 0.12; d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6) }); this.chips.burst(22, 0, 0.4, -2.6, { speed: 3, up: 4.6, life: 2.4, size: 1.2, spread: 3 }) }
    if (n === 'chess') for (const p of this.pieces) { p.fx = p.tx; p.fz = p.tz; p.t = 0 }
    if (n === 'pawn' || n === 'march') for (let q = 0; q < 3; q++) this.ringUp.go('#ffcf7a', 2 + q * 1.1, 0.8 + q * 0.3, 1.1)
    if (n === 'field') this.grass.burst(40, 2.75, 0, -3.5, { speed: 1, up: 2.4, life: 2, size: 1, spread: 1.6 })
    if (n === 'wind') this.swingV += 2.4
  }
  update(k: Tick) {
    this.st.crew.root.position.y = G; this.snacks(k)
    const dt = k.dt, v: Record<string, number> = {}
    for (const q in this.b) v[q] = this.b[q].step(dt)
    this.down = damp(this.down, 0, 0.55, dt)
    const dim = Math.max(v.lost * 0.6, v.forget * 0.75, this.down * 0.55)
    // 吊灯：自己晃，风来了晃得厉害
    this.swingV += (-5.2 * this.swing - 0.55 * this.swingV + (k.phase < 0.1 ? 0.5 * k.kick * k.energy * (Math.floor(k.beat) % 4 < 2 ? 1 : -1) : 0)) * dt; this.swing = clamp(this.swing + this.swingV * dt, -0.24, 0.24)
    this.lamp.rotation.z = this.swing * 0.7; this.lamp.rotation.x = 0.03 * Math.sin(k.now * 0.7)
    const flick = this.down > 0.5 && Math.random() < 0.3 ? 0.4 : 1, li = (1 - 0.72 * dim) * flick * (0.94 + 0.1 * k.kick)
    this.pool.intensity = 6.5 * li; this.bulb.color.set('#fff2cc').multiplyScalar(3.4 * li); beamOn(this.light, li * (1 + v.hum * 0.4)); this.st.key.intensity = this.look.key[1] * lerp(1, li, 0.8)
    this.red.intensity = 9 * v.envy
    // 楼
    const spec = [k.low, k.mid, k.high, k.kick], a = this.at, amp = 0.35 + 0.35 * k.energy + 0.13 * k.fever
    this.towers.forEach((t, i) => {
      const lift = clamp(spec[t.band] * amp + (k.fever > 2.6 ? 0.18 : 0) + v.leave * 0.5) * (1 - this.down), want = lerp(t.h0 * (k.beat < 0 ? 0.4 : 1), t.h, lift)
      t.now = damp(t.now, want, want > t.now ? 11 : 3.2, dt)
      const c = Math.cos(t.ry), s = Math.sin(t.ry), sway = 0.018 * Math.sin(k.beat * Math.PI * 0.5 + i) * (1 + v.lost * 5) + 0.05 * v.wind * Math.sin(k.now * 2 + i)
      for (let r = 0, n = t.first; r < t.h; r++) for (let q = 0; q < t.w; q++, n++) {
        const o = a[n], up = clamp(t.now - r), y = G + (r + 0.5) * TH - (1 - up) * 0.4, dx = (q - (t.w - 1) / 2) * TW + (r + 0.5) * TH * sway
        if (o.wait >= 0) { o.wait -= dt; if (o.wait < 0) { o.was = o.flip; o.flip += 1; if (o.flip % 2 < 0.5) o.face = (o.face * 7 + 5) % 34 } }
        o.f = damp(o.f, o.flip, 9, dt)
        const turning = Math.abs(o.f - o.flip), jig = v.hum * 0.03 * Math.sin(k.now * 60 + n), e = up < 0.02 ? 0.0001 : Math.min(1, up * 1.6)
        // 翻面像多米诺：绕着底边往前磕一下再立起来
        this.tiles.put(n, t.x + dx * c + jig, y + 0.05 * Math.sin(Math.min(1, turning) * Math.PI), t.z - dx * s + 0.12 * Math.sin(Math.min(1, turning) * Math.PI), 0, t.ry + o.f * Math.PI, 0, e)
        const win = o.lit < 0.12 + 0.12 * k.fever + (r / t.h) * 0.1 ? 0.35 + 0.3 * k.fever * 0.25 : 0.05
        this.aT.setXY(n, o.face, (win + 1.3 * Math.min(1, turning) + v.envy * (o.lit > 0.6 ? 0.5 : 0) + 0.25 * k.kick * k.energy * (r === Math.floor(t.now) ? 1 : 0)) * (1 - 0.7 * dim) * (1 - 0.6 * v.years))
      }
    })
    this.tiles.flush(); this.aT.needsUpdate = true
    // 棋子：拿起来，放下，「啪」
    this.pieces.forEach((p, i) => {
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / 0.42); const e = inOut(p.t); p.x = lerp(p.fx, p.tx, e); p.z = lerp(p.fz, p.tz, e); if (p.t >= 1) { this.dust.burst(8, p.x, G + 0.05, p.z, { speed: 1.4, up: 0.4, life: 0.8, size: 0.9, spread: 0.8 }); this.ringUp.go('#ffdf9e', 1.0, 0.5, 0.6, G + 0.02, p.x, p.z) } }
      const y = G + 0.75 * Math.sin(p.t * Math.PI) * (p.t < 1 ? 1 : 0) + v.march * 0.14 * Math.abs(Math.sin(k.beat * Math.PI + i))
      this.disc.put(i, p.x, y, p.z); this.word.put(i, p.x, y + 0.253, p.z)
    })
    this.disc.flush(); this.word.flush()
    // 骰子滚过桌面
    this.dice.forEach((d, i) => { d.t += dt; const t = d.t; if (t < 0 || t > 3.6) { d.o.visible = false; return } d.o.visible = true; const s = i ? -1 : 1, e = 1 - Math.exp(-1.5 * t), x = s * (-6 + 8.2 * e), h = Math.abs(Math.sin(t * 6.2)) * 1.0 * Math.exp(-t * 1.9), r = (1 - e) * 13; d.o.position.set(x, G + 0.25 + h, -2.35 - i * 0.55 + 0.4 * e); const q = Math.max(0, 1 - t / 2.2); d.o.rotation.set(Math.round(d.r.x / 1.5708) * 1.5708 + r * q, d.r.y * q * 0.3, -s * r * q + 0); d.o.scale.setScalar(1 - clamp((t - 3.2) / 0.4)) })
    // 想起来的东西
    const rise = (o: THREE.Group, q: number) => { o.visible = q > 0.01; o.scale.set(1, Math.max(0.001, out(q)), 1); o.position.y = G - 0.3 * (1 - out(q)) }
    rise(this.bridge, v.bridge); rise(this.field, v.field)
    for (let i = 0; i < 9; i++) { const q = i * 0.7 + 0.35, x = (i % 2 ? 1 : -1) * (2.5 + (i % 4) * 0.95), z = [1.2, -2.5, 1.9, -3.0, -1.9][i % 5], s = clamp(v.pits * 1.6 - (i % 3) * 0.2); this.pits.put(i, x, G + 0.012 + i * 0.001, z, 0, q, 0, Math.max(0.0001, out(s)) * (1.5 + (i % 3) * 0.4)) } this.pits.flush()
    this.wind.show = v.wind; this.mist.vel.x = 0.12 + 3 * v.wind; this.st.grade.sat = 1 - 0.55 * Math.max(v.years, v.forget)
    if (v.pawn > 0 && this.b.pawn.t < dt * 1.5) this.st.jolt(0.3)
    this.ringUp.update(dt)
  }
}
