import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, plateGeo, steam, tasty, Toss } from '../food'
import { Drift, halo, haloOn, Spray, SUN } from '../fx'
import { box, clamp, col, damp, flat, fontAt, hitEnv, ink, lerp, mat, mesh, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'
import { Beat, Bits, dial, lathe, Smoke } from './parts'

const G = -0.16
const T = 0.78
/** 同时最多开这么多坑 */
const HOLES = 44
interface Tile { x: number; z: number; safe: boolean; t: number; wait: number; hat: number; spin: number; tone: number }

/** 爱情嘛咪哄：前屯大师的算卦小庙。地砖一块块往下掉，坑里往外弹绿帽子；
 *  三炷香的烟，连着按中就拧成一颗心 */
export class S05 extends Set {
  look: Look = {
    sky: ['#04201d', '#0a332d', '#0d3a33'], skyMid: 0.1,
    fog: ['#0b352f', 10, 30],
    key: ['#ffe3bd', 2.7, [-0.45, 0.85, 0.75]],
    rim: ['#8ff0cd', 2.6, [0.5, 0.6, -1]],
    fill: ['#4f9a83', '#4a1f30', 1.05],
    env: 0.55,
    grade: { exposure: 1.1, contrast: 1.1, sat: 1.04, lo: '#e8fff4', hi: '#fff3e2', bloom: 0.5, focus: 6.8, range: 4, blur: 0.4 },
    cam: { el: 0.1, dist: 7.4, y: 1.14, fov: 32 },
    crew: ['#e9dfcb', '#2fa37c', '#e8879b', '#6d918a'],
    combo: { color: '#fff1d2', hot: '#ffe0ea', edge: '#96103f', at: [0, 1.68, -2.0], size: 0.145 },
    ring: '#ff8aa4',
    moves: { easy: ['step', 'groove', 'shake', 'twist', 'wave', 'kick'], hot: ['jack', 'flower', 'spin', 'run', 'copter', 'pump', 'mill', 'bounce'] },
    rig: { colors: ['#ff8aa4', '#5fe0b4', '#ffd9a0'], y: 6.4, z: -3.0, power: 0.32 },
  }
  private rings: { o: THREE.Group; m: THREE.MeshStandardMaterial; sp: number; a: number; to: number }[] = []
  private needle!: THREE.Group
  private needleV = 0
  private sticks: { o: THREE.Group; tip: THREE.Mesh; ember: THREE.MeshBasicMaterial; x: number; z: number; top: number }[] = []
  private smoke: Smoke[] = []
  private heart = 0
  private heat = 0.6
  private tiles: Tile[] = []
  private slab!: Many; private pit!: Many; private shaft!: Many; private hats!: Many; private band!: Many
  private rain!: Spray; private loves!: Spray; private ash!: Spray
  private fish!: THREE.Group; private mallet!: THREE.Group; private lots!: Many
  private lanterns: THREE.Group[] = []
  private charms: THREE.Mesh[] = []
  private pink = new THREE.PointLight('#ff5f86', 0, 7, 1.3)
  private wave = 9
  private hop = new Beat(1.6, 0.05, 0.4)
  private master = new Beat(2, 0.2, 1.4)
  private censer = new Beat(1.6, 0.1, 1.6)
  private spell = new Beat(3.2, 0.4, 0.9)
  private ask = new Beat(1.8, 0.1, 0.8)
  private hush = new Beat(2, 0.4, 0.8)
  private bow = new Beat(0.7, 0.3, 0.8)
  private key0 = 0
  private dish_ = new THREE.Group(); private ring!: Many; private buddies!: Buddies; private toss!: Toss; private roast!: THREE.Mesh; private roastUp = 0; private beatUp = 0; private wish!: Many; private knot!: Many; private wishAt: [number, number, number][] = []
  /** 两张供桌：左边粉饺子摆成一颗心，右边一只鸡架；柱子两边拉绳，挂满许愿牌 */
  private makeOffer() {
    const red = new THREE.MeshPhysicalMaterial({ color: '#8c1d2c', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }), gold = mat('#c9a04e', { rough: 0.32, metal: 0.8 })
    for (const s of [-1, 1]) {
      const g = this.add(new THREE.Group(), s * 2.95, G, 0.85); g.rotation.y = -s * 0.32
      g.add(mesh(box(1.9, 0.07, 0.86, 0.03, 2), red, 0, 0.3, 0), mesh(box(1.94, 0.025, 0.9, 0.01), gold, 0, 0.262, 0), mesh(box(1.7, 0.14, 0.03, 0.01), red, 0, 0.2, 0.36)); for (const x of [-0.82, 0.82]) for (const z of [-0.33, 0.33]) g.add(mesh(box(0.09, 0.3, 0.09, 0.03, 2), red, x, 0.14, z))
      if (s < 0) {
        const tray = mesh(new THREE.CylinderGeometry(0.86, 0.8, 0.05, 56), mat('#f3e6d2', { rough: 0.3 })); const lip = mesh(new THREE.TorusGeometry(0.86, 0.026, 8, 60), gold, 0, 0.025, 0); lip.rotation.x = Math.PI / 2; this.dish_.add(tray, lip); this.dish_.position.set(0, 0.62, -0.08); this.dish_.rotation.x = 0.72; g.add(this.dish_, mesh(box(0.5, 0.5, 0.05, 0.02), red, 0, 0.5, -0.36))
        this.ring = this.many(dumpling({ skin: 'pink' }), tasty(), 17); this.dish_.add(this.ring); this.drift(steam(-2.95, 0.55, 0.7, 1.2, 1.4, 20, '#ffe3e6'))
      } else { const p = dish(plateGeo(), 1.3, { rough: 0.2 }); p.position.y = 0.335; this.roast = dish(chickenRack({ fine: true }), 0.95, { rough: 0.26 }); g.add(p, this.roast); for (const x of [-0.78, 0.78]) { g.add(mesh(lathe([[0, 0], [0.1, 0], [0.12, 0.03], [0.05, 0.07], [0.04, 0.2], [0.09, 0.24], [0, 0.25]], 20), gold, x, 0.335, -0.2), mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 14), mat('#d9647c', { rough: 0.5, glow: 0.2 }), x, 0.71, -0.2)); const h = halo('#ffb060', 0.7, 1.6); h.position.set(x, 0.92, -0.2); g.add(h) } }
    }
    this.buddies = this.add(new Buddies([{ x: -1.95, y: G, z: 1.3, s: 0.44, yaw: 0.3 }, { x: 1.95, y: G, z: 1.3, s: 0.44, yaw: -0.3 }, { x: -4.2, y: G, z: 0.3, s: 0.46, yaw: 0.5 }, { x: 4.2, y: G, z: 0.3, s: 0.46, yaw: -0.5 }], { skin: 'pink' }))
    const plank = paint(256, 160, (g, w, h) => { g.fillStyle = '#d9b27a'; g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,76,34,${r() * 0.16})`; g.fillRect(0, r() * h, w, 1 + r() * 3) } g.fillStyle = '#c8283f'; g.beginPath(); g.moveTo(128, 128); g.bezierCurveTo(30, 66, 74, 16, 128, 54); g.bezierCurveTo(182, 16, 226, 66, 128, 128); g.fill(); g.strokeStyle = '#8c5a2a'; g.lineWidth = 7; g.strokeRect(4, 4, w - 8, h - 8) })
    for (const s of [-1, 1]) for (const [y0, y1, z0, z1] of [[3.35, 2.55, -2.3, -0.4], [2.75, 1.95, -2.9, -1.2]]) { const n = 8; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.wishAt.push([s * lerp(2.9, 6.6, t), lerp(y0, y1, t) - 0.32 * 4 * t * (1 - t), lerp(z0, z1, t)]) } this.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector3(s * lerp(2.9, 6.6, t), lerp(y0, y1, t) - 0.32 * 4 * t * (1 - t), lerp(z0, z1, t)) })), 24, 0.013, 5), mat('#b3263a'))) }
    this.wish = this.many(box(0.36, 0.225, 0.025, 0.008), mat('#ffffff', { rough: 0.8, map: plank }), this.wishAt.length); this.knot = this.many(new THREE.CylinderGeometry(0.012, 0.035, 0.26, 6), mat('#d62a44', { rough: 0.8 }), this.wishAt.length, false)
    this.toss = this.add(new Toss([[dumpling({ skin: 'pink' }), 0.34, 0.66], [chickenRack(), 0.44, 0.34]], { floor: G }))
  }
  chorus() { this.heart = 1; this.heat = 1.6; this.hatRain(16); this.drop(8); this.loves.burst(40, 0, 1.2, -1.4, { speed: 3, up: 3, life: 2.4, size: 1.3, spread: 2.4 }); this.toss.burst(30, 0, 0.6, -2.4, { speed: 4.2, up: 6.8, life: 2.2, spread: 3 }); this.buddies.cheer(1.6); this.beatUp = 1 }
  fever(l: number) { if (l >= 3) this.toss.rain(24); this.beatUp = 1 }
  private offer(k: Tick) {
    this.buddies.step(k); this.roastUp = damp(this.roastUp, 0, 3.2, k.dt); this.beatUp = damp(this.beatUp, 0, 2.6, k.dt)
    this.roast.position.y = 0.4 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy + 0.8 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8; this.roast.rotation.set(0, -0.4 + this.roastUp * TAU, 0.1 * Math.sin(k.beat * Math.PI) * k.energy)
    // 心跳着拍子：咚的一下撑开，按中了整圈弹起来
    const th = 1 + 0.12 * k.kick * (0.4 + k.energy) + 0.22 * this.beatUp
    for (let i = 0; i < 17; i++) { const q = (i / 17) * TAU, x = 16 * Math.sin(q) ** 3 * 0.037 * th, z = -(13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * 0.037 * th - 0.03, w = Math.max(0, Math.sin(k.beat * Math.PI - i * 0.37)), up = 0.05 * w * k.energy + 0.34 * Math.sin(Math.PI * Math.min(1, this.beatUp)); this.ring.put(i, x, 0.03 + up, z, 0, -Math.atan2(z, x) - Math.PI / 2 + this.beatUp * TAU, 0, 0.28) } this.ring.flush()
    this.wishAt.forEach(([x, y, z], i) => { const w = (0.12 + 0.2 * k.energy) * Math.sin(k.beat * Math.PI * 0.5 + i * 0.8) + 0.35 * k.hit * Math.sin(k.now * 15 + i), f = 0.35 * Math.sin(k.now * 1.7 + i * 1.3); this.wish.put(i, x + 0.12 * Math.sin(w), y - 0.18, z, 0.1 * w, f - Math.sign(x) * 0.35, w); this.knot.put(i, x + 0.3 * Math.sin(w), y - 0.42, z, 0, 0, w * 1.4) }); this.wish.flush(); this.knot.flush()
  }

  build() {
    this.makeOffer()
    this.key0 = this.look.key[1]
    this.makeRoom(); this.makeCompass(); this.makeFloor(); this.makeAltar()
    this.rain = this.add(new Spray(hatGeo(), '#23a35c', { n: 60, gravity: 2.6, drag: 0.7, spin: 3.4, glow: 0.12, double: true }))
    this.loves = this.add(new Spray(heartGeo(0.1, 0.035), '#ff5f80', { n: 220, gravity: -0.8, drag: 1.2, spin: 2.4, glow: 0.7, flutter: 0.3 }))
    this.ash = this.add(new Spray(box(0.035, 0.035, 0.035, 0), '#ff9a4a', { n: 240, gravity: -0.5, drag: 1.4, spin: 6, glow: 5, flutter: 0.5 }))
    this.drift(new Drift({ n: 90, shape: 'dot', color: ['#ffd9a0', '#bff0d8'], box: [11, 5, 7], at: [0, -0.1, -1], vel: [0.05, 0.1, 0], size: 0.014, sway: 0.3, glow: 1.1, opacity: 0.6 }))
    this.add(this.pink, 0, -0.5, 1.4)
  }

  private makeRoom() {
    // 三面墙：深绿的木格扇
    const lat = paint(1024, 1024, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#0a2925'); f.addColorStop(0.75, '#134a40'); f.addColorStop(1, '#0c302a'); g.fillStyle = f; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 2; i++) {
        const x = i * 512 + 26, W = 460
        g.fillStyle = '#0b2622'; g.fillRect(x, 40, W, 620)
        const l = g.createRadialGradient(x + W / 2, 480, 20, x + W / 2, 400, 420); l.addColorStop(0, 'rgba(255,176,84,.95)'); l.addColorStop(1, 'rgba(150,92,40,.25)'); g.fillStyle = l; g.fillRect(x, 40, W, 620)
        g.strokeStyle = '#1c5c4e'; g.lineWidth = 11
        for (let q = 0; q <= 6; q++) { const a = x + (q * W) / 6; g.beginPath(); g.moveTo(a, 40); g.lineTo(a, 660); g.stroke() }
        for (let q = 0; q <= 8; q++) { const a = 40 + (q * 620) / 8; g.beginPath(); g.moveTo(x, a); g.lineTo(x + W, a); g.stroke() }
        for (let q = 0; q < 6; q++) for (let p = q % 2; p < 8; p += 2) { const a = x + (q * W) / 6, b = 40 + (p * 620) / 8, c = W / 6, d = 620 / 8; g.lineWidth = 6; g.beginPath(); g.moveTo(a + c / 2, b); g.lineTo(a + c, b + d / 2); g.lineTo(a + c / 2, b + d); g.lineTo(a, b + d / 2); g.closePath(); g.stroke() }
        g.lineWidth = 16; g.strokeStyle = '#237062'; g.strokeRect(x, 40, W, 620); g.strokeRect(x, 720, W, 250); g.lineWidth = 5; g.strokeStyle = '#b08a44'; g.strokeRect(x + 34, 754, W - 68, 182)
        g.beginPath(); for (let a = 0; a < 5; a++) { const y = 845 + Math.sin(a * 2.2) * 18; g.moveTo(x + 90 + a * 62, y); g.arc(x + 82 + a * 62, y, 18, 0, TAU) } g.stroke()
      }
    }, { repeat: [4, 1] })
    const wm = mat('#ffffff', { rough: 0.8, map: lat })
    this.add(mesh(new THREE.PlaneGeometry(26, 6.6), wm, 0, 3.0, -8.4))
    for (const s of [-1, 1]) { const m = this.add(mesh(new THREE.PlaneGeometry(26, 6.6), wm, s * 9.6, 3.0, 0)); m.rotation.y = -s * Math.PI / 2 }
    // 柱子、横梁、斗拱
    const b = new Bits(), lac = '#12594c', brass = '#b98e42', rose = '#b8435c'
    const cols: [number, number][] = [[-4.9, -4.3], [4.9, -4.3], [-8.2, -3.4], [8.2, -3.4], [-8.4, 1.4], [8.4, 1.4]]
    for (const [x, z] of cols) {
      b.put(new THREE.CylinderGeometry(0.27, 0.27, 6, 24), lac, x, 2.6, z); b.put(lathe([[0, 0], [0.44, 0], [0.46, 0.08], [0.4, 0.16], [0.34, 0.2], [0.33, 0.28], [0.28, 0.32], [0, 0.32]], 28), '#5f8a7c', x, G, z)
      for (const y of [0.42, 2.72]) b.put(new THREE.CylinderGeometry(0.285, 0.285, 0.09, 24), brass, x, y, z)
    }
    // 梁从柱子往两边走，中间空出来给罗盘
    for (const s of [-1, 1]) {
      b.put(box(6.4, 0.42, 0.3, 0.03), lac, s * 6.9, 3.42, -4.3); b.put(box(6.4, 0.07, 0.34, 0.01), brass, s * 6.9, 3.2, -4.3); b.put(box(6.4, 0.16, 0.24, 0.02), rose, s * 6.9, 3.08, -4.3)
      for (let i = 0; i < 6; i++) b.put(box(0.3, 0.13, 0.1, 0.03), i % 2 ? '#2a8a72' : brass, s * (4.3 + i * 1.02), 3.42, -4.13)
    }
    b.put(box(22, 0.5, 0.3, 0.02), lac, 0, 4.9, -8.1)
    this.add(b.mesh({ rough: 0.42 }))
    // 挂着的玫红小灯笼
    const lan = lathe([[0.05, 0.2], [0.11, 0.19], [0.21, 0.1], [0.235, 0], [0.21, -0.1], [0.11, -0.19], [0.05, -0.2]], 20), lm = mat('#e85a7a', { rough: 0.6, glow: 0.85, glowColor: '#ff4468' }), gm = mat('#c9a04e', { rough: 0.3, metal: 0.8 })
    for (const [x, z, l] of [[-3.95, -4.1, 0.5], [3.95, -4.1, 0.5], [-6.4, -3.7, 0.75], [6.4, -3.7, 0.75], [-7.4, -0.5, 0.6], [7.4, -0.5, 0.6]]) {
      const o = new THREE.Group(), red = new Bits(), gold = new Bits(), cap = new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14)
      red.put(lan, '#fff', 0, -l - 0.2, 0).put(new THREE.CylinderGeometry(0.02, 0.045, 0.3, 8), '#fff', 0, -l - 0.58, 0)
      gold.put(cap, '#fff', 0, -l + 0.01, 0).put(cap, '#fff', 0, -l - 0.41, 0).put(new THREE.CylinderGeometry(0.006, 0.006, l, 4), '#fff', 0, -l / 2, 0)
      o.add(mesh(red.geo(), lm, 0, 0, 0, false), mesh(gold.geo(), gm, 0, 0, 0, false))
      this.add(o, x, 3.05, z); this.lanterns.push(o)
    }
  }

  /** 立在身后的大罗盘，一圈一圈各转各的 */
  private makeCompass() {
    const all = new THREE.Group(); this.add(all, 0, 1.42, -5.6)
    const brass = mat('#b98e42', { rough: 0.28, metal: 0.85 }), B = new Bits()
    B.put(new THREE.CylinderGeometry(2.86, 2.86, 0.22, 96), '#8d6a30', 0, 0, -0.14, Math.PI / 2)
    B.put(box(1.2, 1.6, 0.4, 0.05), '#0f4a40', -2.1, -2.2, -0.2); B.put(box(1.2, 1.6, 0.4, 0.05), '#0f4a40', 2.1, -2.2, -0.2)
    all.add(B.mesh({ rough: 0.4, metal: 0.5 }))
    const write = (list: string[], bg: string, fg: string, h: number, size: number, tick = 0) => {
      const draw = (glow: boolean) => (g: CanvasRenderingContext2D, w: number, H: number) => {
        g.fillStyle = glow ? '#000' : bg; g.fillRect(0, 0, w, H)
        if (!glow) { for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.035)`; g.fillRect(Math.random() * w, 0, 1 + Math.random() * 7, H) } }
        g.strokeStyle = g.fillStyle = fg; g.lineWidth = 3; const c = w / list.length
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontAt('song', size)
        list.forEach((t, i) => { const x = (i + 0.5) * c; if (t.startsWith('#')) { [...t.slice(1)].forEach((q, j) => { const y = H * (0.76 - j * 0.26), a = 62; if (q === '1') g.fillRect(x - a, y - 8, a * 2, 16); else { g.fillRect(x - a, y - 8, a * 0.82, 16); g.fillRect(x + a * 0.18, y - 8, a * 0.82, 16) } }) } else g.fillText(t, x, H * 0.53); if (!tick) g.fillRect(i * c - 1.5, 0, 3, H) })
        for (let i = 0; i < tick; i++) g.fillRect((i * w) / tick, 0, i % 5 ? 2 : 4, H * (i % 5 ? 0.42 : 0.8))
      }
      return [paint(2048, h, draw(false)), paint(2048, h, draw(true))]
    }
    const s = ink('song', '壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥'), z = ink('song', '子丑寅卯辰巳午未申酉戌亥')
    const rows: [number, number, string[], string, string, number, number, number, number][] = [
      [2.36, 2.8, [...s], '#0c3b34', '#f0c878', 80, 70, 0, 0.06], [2.06, 2.34, ['', ''], '#a67d38', '#1d1408', 48, 10, 120, -0.11],
      [1.6, 2.04, [...z], '#124f45', '#ffe0a0', 100, 92, 0, 0.09], [1.02, 1.58, ['#111', '#110', '#101', '#100', '#011', '#010', '#001', '#000'], '#9c3048', '#ffdcae', 150, 10, 0, -0.16],
    ]
    rows.forEach(([a, b, list, bg, fg, h, size, tick, sp], i) => {
      const [map, em] = write(list, bg, fg, h, size, tick), m = mat('#ffffff', { rough: 0.42, metal: 0.35, map }); m.emissiveMap = em; m.emissive = col('#ffb45a'); m.emissiveIntensity = 0.3
      const o = new THREE.Group(); o.add(mesh(dial(a, b), m, 0, 0, 0)); for (const r of [a, b]) o.add(mesh(new THREE.TorusGeometry(r, 0.022, 8, 96), brass, 0, 0, 0.005, false))
      o.position.z = 0.02 + i * 0.05; all.add(o); this.rings.push({ o, m, sp, a: i, to: i })
    })
    // 天池和指针
    all.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 64), mat('#0f3f37', { rough: 0.35 }), 0, 0, 0.2).rotateX(Math.PI / 2))
    const n = new THREE.Group(), tri = (c: string, s: number) => { const q = new THREE.Shape(); q.moveTo(-0.09, 0); q.lineTo(0, s * 0.86); q.lineTo(0.09, 0); q.closePath(); return mesh(new THREE.ExtrudeGeometry(q, { depth: 0.03, bevelEnabled: false }), mat(c, { rough: 0.35, side: THREE.DoubleSide }), 0, 0, 0) }
    n.add(tri('#d8344f', 1), tri('#f0e6cd', -1), mesh(new THREE.SphereGeometry(0.09, 16, 12), brass, 0, 0, 0.03)); n.position.z = 0.27; all.add(n); this.needle = n
    all.traverse(o => { o.castShadow = false })
  }

  private makeFloor() {
    const R = rng(14)
    // 坑底往下一层是黑的
    this.add(mesh(new THREE.PlaneGeometry(40, 30), flat('#071a17'), 0, -2.4, 0, false)).rotation.x = -Math.PI / 2
    for (let j = 0; j < 14; j++) for (let i = 0; i < 27; i++) {
      const x = (i - 13) * T, z = 3.9 - j * T, r = Math.hypot(x, z)
      const crew = Math.abs(x) > 1.3 && Math.abs(x) < 3.9 && z > -1.9 && z < 0.2, prop = (Math.abs(Math.abs(x) - 2.35) < 0.5 && Math.abs(z + 2.6) < 0.5) || (Math.abs(Math.abs(x) - 4.6) < 0.8 && Math.abs(z + 1.4) < 0.9) || z < -3.4
      if (r < 1.0) continue
      this.tiles.push({ x, z, safe: crew || prop || (Math.abs(Math.abs(x) - 3) < 1.7 && z > -0.2 && z < 1.9) || r < 1.9 || Math.abs(x) > 6.4, t: -1, wait: 0, hat: 0, spin: 0, tone: R() })
    }
    const n = this.tiles.length, tex = paint(256, 256, (g, w) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w); const r = rng(3)
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,30,24' : '255,255,255'},${r() * 0.09})`; g.beginPath(); g.ellipse(r() * w, r() * w, r() * 22, r() * 9, r() * 3, 0, TAU); g.fill() }
      g.strokeStyle = 'rgba(10,60,50,.5)'; g.lineWidth = 5; g.strokeRect(24, 24, w - 48, w - 48); g.lineWidth = 4; g.beginPath(); g.arc(w / 2, w / 2, 46, 0, TAU); g.moveTo(w / 2 - 24, w / 2); g.lineTo(w / 2, w / 2 - 24); g.lineTo(w / 2 + 24, w / 2); g.lineTo(w / 2, w / 2 + 24); g.closePath(); g.stroke()
    })
    this.slab = this.many(box(T - 0.025, 0.16, T - 0.025, 0.025, 1), mat('#ffffff', { rough: 0.6, map: tex, env: 0.3 }), n)
    this.tiles.forEach((t, i) => this.slab.tint(i, col((Math.round(t.x / T) + Math.round(t.z / T)) % 2 ? '#24705c' : '#164c40').lerp(col('#0f3f37'), t.tone * 0.45)))
    // 坑：四壁从玫红过渡到黑
    const g = new THREE.BoxGeometry(T - 0.03, 1.5, T - 0.03); g.translate(0, -0.75, 0)
    this.pit = this.many(g, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { k: { value: 1 } }, vertexShader: 'varying float y;varying vec3 n;void main(){y=-position.y/1.5;n=normal;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;varying vec3 n;void main(){if(n.y>.5)discard;vec3 c=mix(vec3(.42,.06,.17),vec3(2.4,.42,.78),smoothstep(.0,.8,y));if(n.y<-.5)c=vec3(2.3,.62,.9);gl_FragColor=vec4(c*(.8+.2*abs(n.x)),1.);}' }), HOLES, false)
    const sg = new THREE.CylinderGeometry(T * 0.66, T * 0.52, 1.5, 4, 1, true); sg.rotateY(Math.PI / 4); sg.translate(0, 0.75, 0)
    this.shaft = this.many(sg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: SUN.uTime }, vertexShader: 'varying float y;void main(){y=position.y/1.5;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){float a=(1.-y);gl_FragColor=vec4(vec3(1.,.22,.40)*a*a*a*.2,1.);}' }), HOLES, false)
    this.shaft.renderOrder = 2
    this.hats = this.many(hatGeo(), mat('#23a35c', { rough: 0.8, side: THREE.DoubleSide }), HOLES)
    this.band = this.many(new THREE.CylinderGeometry(0.17, 0.174, 0.045, 18, 1, true), mat('#0c4a2b', { rough: 0.6 }), HOLES, false)
    // 八角台：玉石，面上嵌一个太极
    const stone = mat('#4f927d', { rough: 0.45, env: 0.3 }), oct = (r: number, h: number, y: number, m: THREE.Material | THREE.Material[]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 8), m); o.rotation.y = Math.PI / 8; o.position.y = y; o.castShadow = o.receiveShadow = true; this.add(o) }
    const face = paint(1024, 1024, (g, w) => {
      g.fillStyle = '#7fbfa8'; g.fillRect(0, 0, w, w); const r = rng(8)
      for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,90,74' : '214,240,226'},${r() * 0.09})`; g.beginPath(); g.ellipse(r() * w, r() * w, 20 + r() * 110, 6 + r() * 24, r() * 3, 0, TAU); g.fill() }
      g.translate(w / 2, w / 2); const q = w * 0.27
      g.fillStyle = '#f0e6cd'; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill()
      g.fillStyle = '#123f37'; g.beginPath(); g.arc(0, 0, q, Math.PI / 2, -Math.PI / 2); g.arc(0, -q / 2, q / 2, -Math.PI / 2, Math.PI / 2); g.arc(0, q / 2, q / 2, -Math.PI / 2, Math.PI / 2, true); g.fill()
      g.beginPath(); g.arc(0, q / 2, q * 0.14, 0, TAU); g.fill(); g.fillStyle = '#f0e6cd'; g.beginPath(); g.arc(0, -q / 2, q * 0.14, 0, TAU); g.fill()
      g.strokeStyle = g.fillStyle = '#b98e42'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, q + 14, 0, TAU); g.stroke()
      ;['111', '110', '101', '100', '000', '001', '010', '011'].forEach((t, i) => { g.save(); g.rotate((i / 8) * TAU); [...t].forEach((c, j) => { const y = -w * (0.325 + j * 0.034), a = 62; if (c === '1') g.fillRect(-a, y - 9, a * 2, 18); else { g.fillRect(-a, y - 9, a * 0.84, 18); g.fillRect(a * 0.16, y - 9, a * 0.84, 18) } }); g.restore() })
    })
    oct(1.6, 0.14, -0.07, [stone, mat('#c4d2cb', { rough: 0.5, map: face, env: 0.3 }), stone]); oct(1.74, 0.1, G + 0.03, stone)
  }

  private makeAltar() {
    // 三炷巨香，各插在一只铜香炉里
    const pot = lathe([[0, 0], [0.2, 0], [0.24, 0.05], [0.36, 0.16], [0.4, 0.34], [0.34, 0.46], [0.42, 0.52], [0.42, 0.56], [0.3, 0.55], [0, 0.5]], 36), pm = mat('#b98e42', { rough: 0.32, metal: 0.8 })
    for (const [x, z, top] of [[-2.35, -2.65, 1.62], [0, -3.5, 1.5], [2.35, -2.65, 1.62]]) {
      this.add(mesh(pot, pm, x, G, z)); const o = new THREE.Group(), h = top - G - 0.4
      o.add(new Bits().put(new THREE.CylinderGeometry(0.062, 0.062, h, 16), '#d9647c', 0, h / 2, 0).put(new THREE.CylinderGeometry(0.064, 0.066, 0.1, 16), '#7a7f78', 0, h + 0.05, 0).mesh({ rough: 0.9 }))
      const ember = flat('#ff8a3c', 3), tip = halo('#ff7a30', 0.75, 1.4); o.add(mesh(new THREE.SphereGeometry(0.06, 16, 10), ember, 0, h + 0.1, 0, false), tip); tip.position.y = h + 0.12
      this.add(o, x, G + 0.4, z); this.sticks.push({ o, tip, ember, x, z, top: top + 0.12 })
      const s = new Smoke(x ? '#f4efe6' : '#cfe9dc', 84, 0.06, x ? 0.52 : 0.4, x ? 1.05 : 0.8); this.add(s); this.smoke.push(s)
    }
    // 木鱼，一拍敲一下
    const f = new THREE.Group(), red = mat('#a8324a', { rough: 0.28 }), body = new THREE.SphereGeometry(0.5, 32, 22); body.scale(1.05, 0.86, 0.9)
    f.add(mesh(body, red, 0, 0.44, 0), mesh(new THREE.TorusGeometry(0.46, 0.035, 10, 40, Math.PI * 0.9), mat('#2b0d14', { rough: 0.6 }), 0, 0.36, 0.05).rotateX(-0.5).rotateZ(Math.PI + 0.16), mesh(lathe([[0, 0], [0.5, 0], [0.56, 0.08], [0.46, 0.17], [0, 0.17]], 30), mat('#c9a04e', { rough: 0.4, metal: 0.6 }), 0, -0.02, 0))
    for (const s of [-1, 1]) f.add(mesh(new THREE.SphereGeometry(0.075, 14, 10), mat('#c9a04e', { rough: 0.3, metal: 0.8 }), s * 0.3, 0.62, 0.3))
    this.add(f, 4.65, G, -1.5); f.rotation.y = -0.5; this.fish = f
    const m = new THREE.Group(); m.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.9, 10), mat('#8a5a34', { rough: 0.6 }), 0, 0.45, 0), mesh(new THREE.SphereGeometry(0.1, 16, 12), mat('#e9dfc6', { rough: 0.6 }), 0, 0.92, 0)); this.add(m, 5.55, 0.35, -1.0); this.mallet = m
    // 签筒
    this.add(mesh(lathe([[0, 0], [0.34, 0], [0.36, 0.04], [0.33, 0.1], [0.33, 0.78], [0.36, 0.84], [0.33, 0.88], [0.28, 0.86], [0.28, 0.3], [0, 0.3]], 30), mat('#2f7d63', { rough: 0.5 }), -4.65, G, -1.5))
    for (const y of [0.2, 0.68]) this.add(mesh(new THREE.TorusGeometry(0.335, 0.018, 8, 36), pm, -4.65, G + y, -1.5)).rotation.x = Math.PI / 2
    const stick = box(0.055, 0.9, 0.02, 0.008).clone(); stick.userData = {}; stick.translate(0, 0.45, 0)
    this.lots = this.many(stick, mat('#ffffff', { rough: 0.7 }), 22)
    for (let i = 0; i < 22; i++) this.lots.tint(i, col(i % 5 ? '#e3cc98' : '#e85a7a'))
    // 念咒时在主角两边飘起来的四道黄符
    const paper = paint(128, 320, (g, w, h) => {
      g.fillStyle = '#f0c552'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c22f3a'; g.lineCap = 'round'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18)
      g.lineWidth = 8; g.beginPath(); g.moveTo(34, 40); g.lineTo(94, 40); g.moveTo(64, 26); g.lineTo(64, 90); g.moveTo(34, 66); g.quadraticCurveTo(64, 100, 94, 66); g.stroke()
      g.lineWidth = 7; g.beginPath(); g.moveTo(40, 112); for (let i = 0; i < 7; i++) g.quadraticCurveTo(i % 2 ? 14 : 114, 124 + i * 20, 64, 132 + i * 20); g.stroke(); g.beginPath(); g.arc(64, 290, 9, 0, TAU); g.stroke()
    })
    for (let i = 0; i < 4; i++) { const q = this.add(mesh(new THREE.PlaneGeometry(0.42, 1.0, 1, 6), mat('#ffffff', { rough: 0.8, map: paper, side: THREE.DoubleSide, glow: 0.12, glowColor: '#f0a040' }), 0, 0, 0)); q.visible = false; this.charms.push(q) }
  }

  /** 掉 n 块砖。near 越大离台子越近 */
  private drop(n: number, hat = true) {
    const ok = this.tiles.filter(t => !t.safe && t.t < 0 && t.z < 2.2 && Math.abs(t.x) < 5.6), room = HOLES - this.tiles.filter(t => t.t >= 0).length
    for (let i = 0; i < Math.min(n, room) && ok.length; i++) { const t = ok.splice((Math.random() * ok.length) | 0, 1)[0]; t.t = 0; t.wait = i * 0.07; t.hat = hat ? 1 : 0; t.spin = (Math.random() - 0.5) * 2 }
  }
  beat(n: number, k: Tick) { if (k.fever > 0.6 && n % 2 === 0) this.drop(Math.round(k.fever * 0.9)) }

  hit(j: Judge, combo: number) {
    if (j === 'miss') this.buddies.flop(); else if (j !== 'bad') { this.buddies.cheer(1.1); this.roastUp = 1; this.beatUp = 1 }
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.9, 0.5, 0.6, { speed: 1.7, up: 5.8 }); this.toss.burst(n, 2.9, 0.4, 0.6, { speed: 1.7, up: 6 }) }
    if (j === 'miss') { this.heart = 0; this.heat = 0.08; this.drop(12, false); for (const r of this.rings) r.to -= r.sp * 6; return }
    if (j === 'bad') { this.heat *= 0.6; return }
    this.wave = 0
    this.drop(j === 'perfect' ? 3 + Math.min(7, Math.floor(combo / 3)) : 1)
    this.heat = Math.min(1.6, this.heat + 0.2)
    if (j !== 'perfect') return
    // 罗盘咔哒转一格，香头爆火星，心越来越满
    this.rings.forEach((r, i) => { r.to += (i % 2 ? -1 : 1) * TAU / 24 * (1 + (i % 3)) })
    for (const s of this.sticks) this.ash.burst(5 + Math.min(14, combo), s.x, s.top, s.z, { speed: 0.8, up: 1.2, life: 1.3, size: 1, spread: 0.1 })
    this.heart = Math.min(1, this.heart + 0.12)
    // 小心心从烟拧成的那颗大心边上冒出来
    if (combo > 5) this.loves.emit(4 + Math.min(18, combo), () => { const q = Math.random() * TAU, x = 1.44 * Math.sin(q) ** 3, y = (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * 0.08; return { x, y: 2.14 + y, z: -2.5, vx: x * 0.9, vy: y * 0.7 + 0.2, vz: 0.3, life: 1.1 + Math.random(), size: 0.5 + Math.random() * 0.6 } })
  }
  cue(n: string) {
    const m: Record<string, Beat> = { hop: this.hop, master: this.master, incense: this.censer, mantra: this.spell, ask: this.ask, secret: this.hush, pray: this.bow }
    m[n]?.go()
    if (n === 'pit') this.drop(9)
    if (n === 'fall') { this.drop(16); this.hatRain(14) }
    if (n === 'hat') { this.drop(10); this.hatRain(24) }
    if (n === 'vow') this.loves.burst(34, 0, 1.1, -0.8, { speed: 2.4, up: 1.8, life: 2.1, size: 1.2, spread: 1.6 })
    if (n === 'incense') { this.heat = 1.6; for (const s of this.sticks) this.ash.burst(26, s.x, s.top, s.z, { speed: 1, up: 1.7, life: 1.7, size: 1.2, spread: 0.1 }) }
    if (n === 'ask') this.needleV += 22
    if (n === 'master') this.rings.forEach((r, i) => { r.to += (i % 2 ? -1 : 1) * TAU / 4 })
  }
  private hatRain(n: number) { this.rain.emit(n, () => ({ x: (Math.random() - 0.5) * 9, y: 3.6 + Math.random() * 2.4, z: -2.6 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.7, vy: -0.3, vz: 0.2, life: 3 + Math.random(), size: 0.9 + Math.random() * 0.5 })) }

  update(k: Tick) {
    this.st.crew.root.position.y = G; this.offer(k)
    const dt = k.dt, hush = this.hush.step(dt), mas = this.master.step(dt), cen = this.censer.step(dt), ask = this.ask.step(dt)
    this.wave += dt; this.hop.step(dt); this.spell.step(dt); this.bow.step(dt)
    this.st.key.intensity = this.key0 * (1 - 0.62 * hush)
    // 罗盘
    this.rings.forEach((r, i) => {
      r.to += r.sp * dt * (0.7 + k.fever * 0.7 + mas * 2); r.a = damp(r.a, r.to, 9, dt); r.o.rotation.z = r.a
      const v = [k.low, k.kick, k.mid, k.high][i]; r.m.emissiveIntensity = 0.14 + v * (0.16 + 0.2 * k.fever) + k.hit * 0.7 + mas * 1.1
    })
    this.needleV += (-46 * Math.sin(this.needle.rotation.z - 0.35) - 1.5 * this.needleV) * dt + (k.phase < 0.12 ? k.kick * 9 * dt * (1 + ask * 4) : 0); this.needle.rotation.z += this.needleV * dt
    // 香和烟
    this.heat = damp(this.heat, 0.55 + k.fever * 0.18, 0.6, dt)
    const lit = this.heat * (0.55 + 0.75 * k.kick) + cen, bow = Math.sin(clamp(this.bow.t / 1.4) * Math.PI) * (this.bow.t < 1.4 ? 1 : 0)
    for (const s of this.sticks) { s.ember.color.set('#ff7a2c').multiplyScalar(0.5 + 3.4 * lit); haloOn(s.tip, lit); s.o.rotation.x = 0.42 * bow; s.o.rotation.z = -Math.sign(s.x) * 0.02 * Math.sin(k.beat * Math.PI) }
    this.heart = damp(this.heart, k.fever > 1.6 ? 1 : k.fever > 0.8 ? 0.5 : 0, k.fever > 0.8 ? 0.6 : 1.4, dt)
    const H = smooth(0.62, 0.95, this.heart), now = k.now, thick = 0.5 + 0.35 * k.fever / 4 + 0.3 * cen
    this.smoke.forEach((sm, i) => {
      const s = this.sticks[i], side = Math.sign(s.x), tz = Math.sin(0.42 * bow) * 1.4
      sm.u.on.value = damp(sm.u.on.value, this.heat < 0.25 ? 0.12 : thick * (side ? 1 + 0.5 * H : 1 - 0.75 * H), 2.5, dt)
      sm.shape((t, o) => {
        const h = t * 2.5, cx = s.x + side * -0.1 * h + 0.24 * t * Math.sin(h * 2.1 - now * 1.5 + i * 2) + 0.12 * t * Math.sin(h * 4.3 - now * 2.6 + i)
        o.set(cx, s.top - 0.5 * (1 - Math.cos(0.42 * bow)) + h * (this.heat < 0.25 ? 0.5 : 1), s.z + tz * (1 - t))
        if (side && H > 0) {
          // 先从香头绕到心尖，再沿着半颗心往上卷
          const a = clamp(t / 0.24), b = clamp((t - 0.24) / 0.76), q = Math.PI + side * -b * Math.PI * 1.0, beat = 1 + 0.045 * k.kick * k.energy
          let x = 16 * Math.sin(q) ** 3 * 0.09 * beat, y = 2.14 + (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * 0.08 * beat
          if (t < 0.24) { const e = a * a * (3 - 2 * a); x = lerp(s.x, 0, e); y = lerp(s.top, 0.78, e) + Math.sin(a * Math.PI) * 0.35 }
          x += 0.03 * Math.sin(t * 22 - now * 3); y += 0.03 * Math.cos(t * 19 - now * 2.6)
          o.x = lerp(o.x, x, H); o.y = lerp(o.y, y, H); o.z = lerp(o.z, -2.55, H)
        }
      })
    })
    // 地砖
    const hop = this.hop.v
    let q0 = 0
    this.tiles.forEach((t, i) => {
      const r = Math.hypot(t.x, t.z), w = this.wave * 7 - r, rip = w > 0 && w < 1.6 ? Math.sin((w / 1.6) * Math.PI) * 0.09 : 0
      let y = G - 0.08 + (t.safe ? 0 : rip + hop * 0.12 * Math.max(0, Math.sin((k.beat - r * 0.18) * Math.PI)) ** 2 + 0.02 * k.kick * k.energy * (i % 2)), rx = 0, rz = 0, open = 0, hy = -9
      if (t.t >= 0) {
        t.t += dt; const q = t.t - t.wait
        if (q > 0) {
          if (q < 0.7) { y -= 6 * q * q; rx = t.spin * q * 1.6; rz = -t.spin * q; open = clamp(q / 0.16) }
          else if (q < 3.1) { y = -6; open = 1 }
          else { const e = out((q - 3.1) / 0.45); y = lerp(-1.5, y, e); open = 1 - e; if (q > 3.6) t.t = -1 }
          // 帽子：弹出来，在坑口上晃两下，再掉回去
          if (t.hat && q > 0.25 && q < 3.1) { const p = q - 0.25; hy = p < 0.9 ? 3.5 * p - 3.6 * p * p * 1.08 : 0.02 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)); if (p >= 0.9) hy = lerp(0.24, hy, clamp((p - 0.9) * 5)); if (p > 2.5) hy -= (p - 2.5) ** 2 * 16 }
        }
      }
      this.slab.put(i, t.x, y, t.z, rx, 0, rz)
      if (t.t < 0) return
      const o = open > 0.02 ? open : 0.0001, j = q0++
      this.pit.put(j, t.x, open > 0.02 ? G - 0.02 : -9, t.z, 0, 0, 0, open > 0.02 ? 1 : 0.0001, 1, open > 0.02 ? 1 : 0.0001)
      this.shaft.put(j, t.x, G, t.z, 0, 0, 0, o, o * (0.55 + 0.35 * k.kick + 0.18 * k.fever), o)
      const f = hy > -5 ? 1 : 0.0001, tilt = 0.25 * Math.sin(k.beat * Math.PI + i)
      this.hats.put(j, t.x, G + hy, t.z, 0, i + (hy > 0.3 ? k.now * 7 : 0), tilt, f); this.band.put(j, t.x, G + hy + 0.04 * f, t.z, 0, 0, tilt, f)
    })
    for (let j = q0; j < HOLES; j++) for (const m of [this.pit, this.shaft, this.hats, this.band]) m.put(j, 0, -9, 0, 0, 0, 0, 0.0001)
    for (const m of [this.slab, this.pit, this.shaft, this.hats, this.band]) m.flush()
    this.pink.intensity = damp(this.pink.intensity, Math.min(5, this.tiles.filter(t => t.t > 0.2 && t.t < 3).length * 0.4), 6, dt)
    // 木鱼、签筒、灯笼、黄符
    const kn = hitEnv(k.phase * 0.48, 11); this.fish.scale.set(1 + 0.05 * kn, 1 - 0.09 * kn, 1 + 0.05 * kn); this.mallet.rotation.z = 0.42 + 0.75 * (1 - Math.abs(k.phase * 2 - 1)) ** 0.7
    for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.2 * Math.sqrt((i + 0.5) / 22), up = 0.04 * k.kick * (i % 3) + ask * 0.42 * Math.max(0, Math.sin(k.beat * Math.PI * 2 + i * 1.9)); this.lots.put(i, -4.65 + Math.cos(a) * r, G + 0.32 + up + (i % 4) * 0.03, -1.5 + Math.sin(a) * r, Math.sin(a) * 0.17, a, -Math.cos(a) * 0.17) }
    this.lots.flush()
    this.lanterns.forEach((l, i) => { l.rotation.z = 0.1 * Math.sin(k.beat * Math.PI * 0.5 + i * 0.7) * (0.5 + k.energy); l.rotation.x = 0.06 * Math.sin(k.now * 1.7 + i) })
    const sp = this.spell.v
    this.charms.forEach((c, i) => { c.visible = sp > 0.01; if (!c.visible) return; const s = i < 2 ? -1 : 1, far = i % 2, e = out(sp); c.position.set(s * (1.35 + far * 0.62) * e, lerp(0.4, 1.75 - far * 0.32, e) + 0.12 * Math.sin(k.beat * Math.PI + i * 1.6), -0.9 + far * 0.3); c.rotation.set(0.12 * Math.sin(k.now * 3 + i), s * -0.3 + (1 - e) * 9, s * -(0.1 + far * 0.14) + 0.06 * Math.sin(k.now * 4 + i)); c.scale.setScalar(e * 0.85) })
  }
}
const hatGeo = () => lathe([[0.27, 0], [0.275, 0.012], [0.172, 0.024], [0.162, 0.13], [0.12, 0.156], [0, 0.148]], 18)
