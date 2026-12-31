import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Drift, flame, flameOn, Spray } from '../fx'
import { box, clamp, col, damp, flat, hitEnv, lerp, mat, mesh, NOISE, paint, place, rng, smooth, TAU, type Many } from '../kit'
import { Buddies, chickenRack, dish, dumpling, pile, plateGeo, Toss } from '../food'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'
import { Bits } from './parts'

/** 爱情呦呦呦：半夜墙头上一排猫，大月亮，一堆等着点着的干柴火。
 *  每按中一次，墙上多画一道，五道凑一个「正」字 */
export class S09 extends Set {
  look: Look = {
    sky: ['#0a1626', '#17405a', '#3f7f86'], skyMid: 0.16,
    skyExtra: /* glsl */ `vec2 m=vec2(d.x/max(-d.z,.01),d.y/max(-d.z,.01))-vec2(.0,.235);float r=length(m)/.215;
      float s=step(.9975,h21(floor(d.xy*260.)))*smoothstep(.05,.4,d.y);c+=s*vec3(.9,.95,1.)*(.4+.6*sin(uTime*2.+h21(floor(d.xy*260.))*40.));
      if(d.z<0.){vec3 mc=vec3(1.,.90,.66);float k=smoothstep(1.,.985,r);float cr=fbm(m*9.+3.)*.6+fbm(m*22.)*.4;vec3 disc=mc*(1.18-.42*smoothstep(.42,.66,cr)-.18*r*r)*(1.+.10*uHit);c=mix(c,disc,k);
      c+=mc*(.34+.1*uFever*.25)*exp(-max(r-1.,0.)*2.6)*(1.-k);}`,
    fog: ['#1d4a5c', 9, 46],
    key: ['#ffdcc0', 2.6, [-0.5, 0.75, 0.9]],
    rim: ['#a8dcff', 3.2, [0.35, 0.55, -1]],
    fill: ['#5f9fb4', '#2a1f22', 1.15],
    env: 0.4,
    grade: { exposure: 1.08, contrast: 1.08, sat: 1.0, lo: '#eef6ff', hi: '#fff6ea', bloom: 0.5, focus: 6.3, range: 3.2, blur: 0.7 },
    cam: { el: 0.07, dist: 7.4, y: 1.12, fov: 32 },
    crew: ['#2b2630', '#e8dccb', '#b7673a', '#5b6670'], floor: -0.27,
    rig: { colors: ['#ffb469', '#8fd0ff', '#ff8a5a'], y: 6.4, z: -3.6, power: 0.3 },
    combo: { color: '#f6ead0', hot: '#ffb52e', at: [0, 1.75, -2.1], size: 0.15 },
    ring: '#ffb469',
    moves: { easy: ['paw', 'groove', 'step', 'twist', 'clap', 'shake'], hot: ['paw', 'spin', 'flower', 'jack', 'head', 'slide', 'pump'] },
  }
  private cats: { x: number; s: number; face: number; tone: number; up: number; hop: number }[] = []
  private body!: Many; private head!: Many; private ear!: Many; private eye!: Many; private tail!: Many; private paw!: Many; private mouth!: Many
  private fire: THREE.Mesh[] = []
  private heat = 0.35
  private want = 0.35
  private glow = new THREE.PointLight('#ff8a3a', 0, 8, 1.5)
  private marks!: { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; n: number }
  private hearts!: Spray
  private meow = 9
  private B = new THREE.Matrix4()
  private spits: THREE.Group[] = []; private lures: { g: THREE.Group; r: THREE.Mesh; x: number; up: number }[] = []; private kits: { g: THREE.Group; paw: THREE.Mesh; x: number; z: number; hop: number }[] = []; private ball!: THREE.Mesh; private buddies!: Buddies; private toss!: Toss; private sparks!: Spray; private meat!: THREE.Mesh; private turn = 0

  /** 小猫：圆身子圆脑袋，坐着，右爪单独能抬 */
  private kitty(fur: string, belly: string, s: number, x: number, z: number, yaw: number) {
    const b = new Bits(), g = new THREE.Group(), S = new THREE.SphereGeometry(0.5, 20, 16)
    b.put(S, fur, 0, 0.26, -0.03, -0.18, 0, 0, 0.42, 0.54, 0.42).put(S, belly, 0, 0.25, 0.06, -0.18, 0, 0, 0.3, 0.42, 0.34).put(S, fur, 0, 0.64, 0.05, 0, 0, 0, 0.46, 0.4, 0.4).put(S, belly, 0, 0.575, 0.19, 0, 0, 0, 0.2, 0.14, 0.14).put(new THREE.SphereGeometry(0.022, 8, 6), '#d8675a', 0, 0.615, 0.262)
    for (const d of [-1, 1]) { b.put(new THREE.ConeGeometry(0.095, 0.19, 4), fur, d * 0.14, 0.84, 0.02, 0, Math.PI / 4, d * -0.24).put(new THREE.ConeGeometry(0.055, 0.12, 4), '#e79a8c', d * 0.138, 0.83, 0.05, 0.05, Math.PI / 4, d * -0.24).put(S, fur, d * 0.12, 0.06, 0.16, 0, 0, 0, 0.14, 0.11, 0.2).put(new THREE.SphereGeometry(0.052, 14, 10), '#dcff62', d * 0.09, 0.665, 0.215).put(new THREE.SphereGeometry(0.03, 10, 8), '#14110f', d * 0.09, 0.665, 0.25, 0, 0, 0, 0.6, 1.25, 0.6) }
    const t = new THREE.CatmullRomCurve3([[0, 0.1, -0.2], [0.2, 0.08, -0.32], [0.36, 0.24, -0.3], [0.4, 0.46, -0.26]].map(p => new THREE.Vector3(...(p as [number, number, number])))); b.put(new THREE.TubeGeometry(t, 14, 0.045, 8), fur).put(new THREE.SphereGeometry(0.052, 10, 8), belly, 0.4, 0.48, -0.26)
    const m = b.mesh({ rough: 0.9 }), paw = mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 10).translate(0, 0.1, 0), mat(belly, { rough: 0.9 }), 0.13, 0.32, 0.12); g.add(m, paw); g.position.set(x, -0.27, z); g.rotation.y = yaw; g.scale.setScalar(s); this.add(g); this.kits.push({ g, paw, x, z, hop: 9 }); return g
  }
  private yard() {
    const wood = mat('#6d4427', { rough: 0.95 })
    for (const s of [-1, 1]) {
      const g = this.add(new THREE.Group(), s * 3.95, 1.0, -1.15); for (const q of [-1, 1]) { const p = mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8), wood, q * 0.95, -0.6, 0); p.rotation.z = q * 0.1; g.add(p) }
      const spit = new THREE.Group(), bar = mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 8), mat('#8d969c', { rough: 0.3, metal: 0.8 })); bar.rotation.z = Math.PI / 2; const r = dish(chickenRack({ fine: true }), 1.05, { rough: 0.24 }); r.position.set(0, -0.32, 0); spit.add(bar, r); g.add(spit); this.spits.push(spit)
    }
    // 两根钓竿从画外伸进来，吊着鸡架逗猫
    for (const [x, s] of [[-2.55, -1], [2.75, 1]]) { const rod = new Bits().bar('#c79a55', [s * 7.8, 4.7, -1.6], [x, 3.75, -2.35], 0.032, 7).mesh({ rough: 0.7 }); this.add(rod); const g = this.add(new THREE.Group(), x, 3.75, -2.35), r = dish(chickenRack({ fine: true }), 0.66, { rough: 0.26 }); r.position.y = -1.35; r.rotation.set(0.2, 0, 0.25); g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.1, 4), mat('#e9e2cf'), 0, -0.55, 0, false), r); this.lures.push({ g, r, x, up: 0 }) }
    this.kitty('#e0843a', '#fff0d8', 0.86, -3.45, 0.75, 0.75); this.kitty('#4c5560', '#e8e4da', 0.82, -2.1, 1.1, -0.45); this.kitty('#231f26', '#f1e7d6', 0.88, 3.65, 0.7, -0.55)
    this.ball = this.add(dish(dumpling({ fine: true }), 0.4)); const g = this.add(new THREE.Group(), 2.65, -0.27, 1.0); g.add(dish(plateGeo(), 1.15, { rough: 0.2 }), pile(dumpling(), 8, 0.3, 0.3)); this.meat = dish(chickenRack({ fine: true }), 0.7, { rough: 0.26 }); this.meat.position.set(0.1, 0.12, -0.05); this.meat.rotation.y = 0.4; g.add(this.meat)
    this.buddies = this.add(new Buddies([{ x: 1.95, y: -0.27, z: 1.2, s: 0.38, yaw: -0.3 }, { x: 4.45, y: -0.27, z: 0.2, s: 0.42, yaw: -0.5 }]))
    this.toss = this.add(new Toss([[dumpling(), 0.32, 0.6], [chickenRack(), 0.42, 0.4]], { floor: -0.25 })); this.sparks = this.add(new Spray(box(0.035, 0.035, 0.09, 0), '#ffa648', { n: 260, gravity: 1.5, drag: 0.8, spin: 8, glow: 5 }))
  }
  chorus() { this.want = 1.4; for (const c of this.cats) c.hop = -Math.abs(c.x) * 0.05; this.toss.burst(30, 0, 1.6, -2.6, { speed: 4, up: 6, life: 2.2, spread: 5 }); this.turn = 14; for (const q of this.kits) q.hop = 0; this.meow = 0 }
  fever(l: number) { if (l >= 3) this.toss.rain(24); this.turn = 12; this.want = 1.3 }
  private play(k: Tick) {
    const b = k.beat; this.buddies.step(k); this.turn = damp(this.turn, 1.6 + 1.2 * k.energy, 1.6, k.dt)
    this.spits.forEach((s, i) => { s.rotation.x += k.dt * this.turn * (i ? -1 : 1); s.position.y = 0.05 * k.kick * k.energy })
    if (k.fever > 0.8 && Math.random() < k.dt * 14 * this.heat) this.sparks.burst(2, (Math.random() < 0.5 ? -1 : 1) * 3.95, 0.7, -1.1, { speed: 0.8, up: 2.6, life: 1.1, spread: 0.6 })
    for (const q of this.lures) { q.up = damp(q.up, 0, 3, k.dt); q.g.rotation.z = (0.2 + 0.16 * k.energy) * Math.sin(b * Math.PI * 0.5 + q.x) + 0.3 * q.up * Math.sin(k.now * 9); q.g.rotation.x = 0.12 * Math.cos(b * Math.PI * 0.5 + q.x); q.r.rotation.y = 1.4 * Math.sin(b * Math.PI * 0.25 + q.x); q.r.position.y = -1.35 + 0.5 * q.up }
    // 一拍一个来回，饺子在两只猫中间飞
    const f = b - Math.floor(b), odd = Math.floor(b) % 2 !== 0, [A, B] = [this.kits[0], this.kits[1]], u = odd ? 1 - f : f
    this.ball.position.set(lerp(A.x + 0.28, B.x - 0.24, u), 0.32 + (0.5 + 0.45 * k.energy) * 4 * f * (1 - f), lerp(A.z + 0.2, B.z + 0.15, u)); this.ball.rotation.set(f * TAU, b * 1.3, f * 3)
    this.kits.forEach((q, i) => {
      q.hop += k.dt; const mine = i < 2 ? (odd ? i === 1 : i === 0) : odd, h = mine ? hitEnv(f, 5) : 0, j = q.hop < 0.5 ? Math.sin((q.hop / 0.5) * Math.PI) : 0
      q.g.position.y = -0.27 + 0.16 * h * (0.4 + k.energy) + 0.7 * j; q.g.rotation.z = 0.09 * Math.sin(b * Math.PI + i * 2) * k.energy; q.paw.rotation.set(-0.6 - 1.5 * h, 0, -0.35 - 0.6 * h); q.g.scale.y = q.g.scale.x * (1 + 0.1 * h - 0.07 * k.kick * (mine ? 0 : 1) + 0.12 * j)
    })
    this.meat.position.y = 0.12 + 0.06 * Math.abs(Math.sin(b * Math.PI)) * k.energy; this.meat.rotation.z = 0.1 * Math.sin(b * Math.PI)
  }

  build() {
    this.yard()
    const slate = mat('#3a4a58', { rough: 0.8 }), stone = mat('#8f9490', { rough: 0.9 })
    // 磨盘当舞台
    this.add(mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.26, 72), stone, 0, -0.13, 0))
    const groove = this.many(box(0.62, 0.02, 0.045, 0), mat('#5d6462', { rough: 1 }), 72, false)
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, r = i % 2 ? 1.12 : 0.78; groove.put(i, Math.cos(a) * r, 0.002, Math.sin(a) * r, 0, -a + 0.35, 0) }
    // 青石板院子
    const R = rng(21), slab = this.many(box(0.98, 0.2, 0.68, 0.025, 1), mat('#ffffff', { rough: 0.72 }), 22 * 16)
    slab.castShadow = false
    let q = 0
    for (let j = 0; j < 16; j++) for (let i = 0; i < 22; i++) { const x = (i - 10.5) * 1.02 + (j % 2) * 0.5, z = 4.6 - j * 0.71; slab.put(q, x, -0.37 + R() * 0.035, z, 0, 0, 0); slab.tint(q++, col('#55656b').lerp(col('#3c4a55'), R())) }
    // 墙：抹灰的院墙，上面压瓦
    const wall = paint(2048, 384, (g, w, h) => {
      g.fillStyle = '#b9ab95'; g.fillRect(0, 0, w, h)
      const r = rng(3)
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,60,55' : '225,212,190'},${r() * 0.05})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 120, 8 + r() * 40, r() * 3, 0, TAU); g.fill() }
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(35,38,48,.5)'); f.addColorStop(0.25, 'rgba(35,38,48,0)'); f.addColorStop(0.7, 'rgba(50,42,40,0)'); f.addColorStop(1, 'rgba(40,34,36,.55)'); g.fillStyle = f; g.fillRect(0, 0, w, h)
      // 掉了皮露出来的砖
      for (const [x, y, n] of [[210, 300, 3], [1820, 90, 3], [1500, 320, 2]]) for (let j = 0; j < n; j++) for (let i = 0; i < 4 - (j % 2); i++) { g.fillStyle = ['#8c4a3a', '#7b4033', '#97543f'][(i + j) % 3]; g.fillRect(x + i * 46 + (j % 2) * 23, y + j * 20, 42, 17) }
    })
    this.add(mesh(box(26, 1.5, 0.42, 0.02), mat('#ffffff', { rough: 0.95, map: wall }), 0, 0.48, -3.0))
    const tile = this.many(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10, 1, false, 0, Math.PI), slate, 268)
    for (let i = 0; i < 134; i++) for (const s of [0, 1]) tile.put(i * 2 + s, (i - 66.5) * 0.195, 1.32, -3.0 + (s ? 0.17 : -0.17), (s ? 1 : -1) * (Math.PI / 2 - 0.42), 0, s ? Math.PI / 2 : Math.PI / 2, 1, 1, 1)
    this.add(mesh(box(26.2, 0.1, 0.16, 0.05, 3), slate, 0, 1.43, -3.0))
    // 正字
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
    this.marks = { tex, g: c.getContext('2d')!, n: 0 }
    const mk = this.add(new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.75), flat('#fff3da', 0.95, { map: tex, opacity: 1 })), 0, 0.36, -2.775); mk.renderOrder = 1
    // 远处的屋顶和光秃秃的树
    const far = (z: number, y: number, c1: string, seed: number, n: number) => {
      // 一户挨一户的瓦房：屋脊平，檐口翘，烟囱从坡上冒出来
      const s = new THREE.Shape(), r = rng(seed); s.moveTo(-30, -6); s.lineTo(-30, y - 0.9)
      for (let i = 0, x = -30; i < n; i++) {
        const w = 3.6 + r() * 2.6, h = r() * 0.7, e = y + h - 0.62, t = y + h + 0.3
        s.lineTo(x, e - 0.3); s.lineTo(x, e + 0.08); s.quadraticCurveTo(x + w * 0.13, e + 0.12, x + w * 0.24, t); s.lineTo(x + w * 0.22, t + 0.1); s.lineTo(x + w * 0.3, t + 0.05)
        if (r() < 0.5) { const q = x + w * (0.55 + r() * 0.12); s.lineTo(q, t + 0.05); s.lineTo(q, t + 0.5); s.lineTo(q + 0.26, t + 0.5); s.lineTo(q + 0.26, t + 0.05) }
        s.lineTo(x + w * 0.7, t + 0.05); s.lineTo(x + w * 0.78, t + 0.1); s.lineTo(x + w * 0.76, t); s.quadraticCurveTo(x + w * 0.87, e + 0.12, x + w, e + 0.08); s.lineTo(x + w, e - 0.3); x += w + 0.1
      }
      s.lineTo(40, -6); this.add(new THREE.Mesh(new THREE.ShapeGeometry(s, 6), flat(c1, 1, { fog: false })), 0, 0, z)
    }
    far(-15, 1.7, '#16384a', 5, 14); far(-10, 0.75, '#0e2532', 9, 16)
    const twig: [number, number, number, number, number][] = []
    const grow = (x: number, y: number, a: number, l: number, w: number, d: number, r: () => number) => { twig.push([x, y, a, l, w]); if (d <= 0) return; const nx = x + Math.sin(a) * l, ny = y + Math.cos(a) * l; for (let i = 0; i < (d > 3 ? 2 : 3); i++) grow(nx, ny, a + (r() - 0.5) * 1.25, l * (0.6 + r() * 0.22), w * 0.62, d - 1, r) }
    grow(0, 0, 0.12, 1.5, 0.15, 5, rng(12)); const n1 = twig.length; grow(0, 0, -0.1, 1.2, 0.12, 5, rng(31))
    const tr = this.many(box(1, 1, 1, 0), flat('#0a1a25', 1, { fog: false }), twig.length, false)
    twig.forEach(([x, y, a, l, w], i) => { const o = i < n1 ? [-5.6, 0.2, -5.6, 1] : [6.3, 0.2, -6.4, 0.95]; tr.put(i, o[0] + (x + (Math.sin(a) * l) / 2) * o[3], o[1] + (y + (Math.cos(a) * l) / 2) * o[3], o[2], 0, 0, -a, w * o[3], l * 1.04 * o[3], w * o[3]) })
    // 猫
    const fur = ['#17141a', '#e9dcc8', '#b0602f', '#4a5560', '#1b181d', '#d9c3a2'].map(col), r = rng(8)
    for (const x of [-5.6, -4.55, -3.5, -2.5, -1.62, 1.55, 2.45, 3.4, 4.4, 5.5]) this.cats.push({ x: x + (r() - 0.5) * 0.2, s: 0.86 + r() * 0.34, face: -x * 0.09 + (r() - 0.5) * 0.3, tone: this.cats.length % fur.length, up: 0, hop: 9 })
    const N = this.cats.length, fm = mat('#ffffff', { rough: 0.9 })
    this.body = this.many(new THREE.SphereGeometry(0.5, 20, 16), fm, N * 2); this.head = this.many(new THREE.SphereGeometry(0.5, 20, 16), fm, N)
    this.ear = this.many(new THREE.ConeGeometry(0.5, 1, 4), fm, N * 2); this.paw = this.many(new THREE.CapsuleGeometry(0.5, 1, 4, 10), fm, N * 2)
    this.tail = this.many(new THREE.SphereGeometry(0.5, 8, 6), fm, N * 15)
    this.eye = this.many(new THREE.SphereGeometry(0.5, 12, 10), flat('#e6ff5c', 2.1), N * 2, false); this.mouth = this.many(new THREE.SphereGeometry(0.5, 10, 8), flat('#c9333a', 0.8), N, false)
    this.cats.forEach((c, i) => { const k = fur[c.tone]; for (const j of [0, 1]) { this.body.tint(i * 2 + j, k); this.ear.tint(i * 2 + j, k); this.paw.tint(i * 2 + j, k) } this.head.tint(i, k); for (let j = 0; j < 15; j++) this.tail.tint(i * 15 + j, k) })
    // 一堆干柴火
    for (const s of [-1, 1]) {
      const x = s * 3.95, z = -1.15, log = this.many(new THREE.CylinderGeometry(0.075, 0.085, 1, 9), mat('#6d4427', { rough: 0.95 }), 9), rr = rng(4 + s)
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; log.put(i, x + Math.cos(a) * 0.2, -0.02, z + Math.sin(a) * 0.2, Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62, 1, 0.78 + rr() * 0.3, 1) }
      for (const [w, h, dz] of [[1.7, 2.3, -0.08], [1.15, 1.6, 0.1]]) { const f = flame(w, h); f.position.set(x, -0.18, z + dz); this.add(f); this.fire.push(f) }
    }
    this.add(this.glow, 0, 0.9, -0.4)
    this.hearts = this.add(new Spray(heartGeo(0.09, 0.03), '#ff5a45', { n: 260, gravity: -0.9, drag: 1.1, spin: 2.5, glow: 0.9, flutter: 0.35 }))
    this.drift(new Drift({ n: 130, shape: 'ember', color: ['#ff9a3c', '#ffcf6a', '#ff6a2a'], box: [9, 4.2, 5], at: [0, -0.2, -1], vel: [0.12, 0.75, 0], size: 0.035, sway: 0.25, glow: 2.6, add: true }))
    this.draw(0)
  }

  /** 墙上画到第 n 道 */
  private draw(n: number) {
    const { g, tex } = this.marks, S = 96
    if (n === 0 || n < this.marks.n) g.clearRect(0, 0, 1024, 256)
    const from = n === 0 ? 0 : this.marks.n
    this.marks.n = n
    g.lineCap = 'round'; g.lineJoin = 'round'
    const st = [[[0.12, 0.12], [0.88, 0.1]], [[0.5, 0.12], [0.5, 0.88]], [[0.5, 0.5], [0.84, 0.48]], [[0.2, 0.45], [0.2, 0.88]], [[0.04, 0.9], [0.96, 0.88]]]
    for (let i = from; i < n; i++) {
      const z = Math.floor(i / 5) % 20, x = 12 + (z % 10) * 101, y = 14 + Math.floor(z / 10) * 118, [a, b] = st[i % 5]
      for (let q = 0; q < 3; q++) { g.strokeStyle = `rgba(255,255,255,${[0.9, 0.55, 0.4][q]})`; g.lineWidth = [7, 3, 2][q]; const o = q * 4.5; g.beginPath(); g.moveTo(x + a[0] * S + o, y + a[1] * S - o * 0.6); g.lineTo(x + b[0] * S + o, y + b[1] * S - o * 0.4); g.stroke() }
    }
    tex.needsUpdate = true
  }

  hit(j: Judge, combo: number, k: Tick) {
    if (j === 'miss') { this.want = Math.max(0.12, this.want - 0.3); this.buddies.flop(); if (this.marks.n) this.draw(0); return }
    this.buddies.cheer(1); this.turn = 9; for (const q of this.kits) if (Math.random() < 0.7) q.hop = 0
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -3.0, 0.2, 0.6, { speed: 1.7, up: 5.8 }); this.toss.burst(n, 2.8, 0.2, 0.7, { speed: 1.7, up: 5.8 }); for (const s of [-1, 1]) this.sparks.burst(16, s * 3.95, 0.8, -1.1, { speed: 1.8, up: 4, life: 1.1, spread: 0.6 }); const q = this.lures[combo % 2]; q.up = 1; for (const c of this.cats) if (Math.abs(c.x - q.x) < 1.6) c.hop = 0 }
    if (j === 'perfect' || j === 'great') {
      this.draw(this.marks.n + 1)
      this.want = Math.min(1.5, this.want + 0.12)
      if (j === 'perfect') { for (const s of [-1, 1]) this.hearts.burst(4 + Math.min(16, combo), s * 3.95, 0.7, -1.15, { speed: 0.8, up: 1.6, life: 2.2, size: 1.1 }); this.cats[(combo * 3) % this.cats.length].hop = 0; if (combo % 5 === 0) for (const c of this.cats) c.hop = -Math.abs(c.x) * 0.05 }
    }
    void k
  }
  cue(n: string) {
    if (n === 'meow' || n === 'cat') this.meow = 0
    if (n === 'fire' || n === 'ember' || n === 'yo') this.want = Math.max(this.want, 0.95)
    if (n === 'cold') this.want = 0.35
    if (n === 'douse') this.want = 0.06
    if (n === 'pair') for (const c of this.cats) c.hop = 0
    if (n === 'hug' || n === 'heartbeat') this.hearts.burst(18, 0, 1.2, -0.6, { speed: 1.4, up: 1.5, life: 2, size: 1 })
  }
  update(k: Tick) {
    this.play(k)
    this.want = damp(this.want, 0.42 + k.fever * 0.17 + k.energy * 0.12, 0.35, k.dt)
    this.heat = damp(this.heat, this.want, 3, k.dt)
    this.fire.forEach((f, i) => flameOn(f, this.heat * (1 + 0.16 * k.kick) * (i % 2 ? 0.95 : 1)))
    this.glow.intensity = this.heat * (7 + 2 * Math.sin(k.now * 13) * 0.4 + 3 * k.kick)
    this.meow += k.dt
    const B = this.B, mw = this.meow < 1.5 ? Math.sin(clamp(this.meow / 0.5) * Math.PI) + (this.meow > 0.7 ? Math.sin(clamp((this.meow - 0.7) / 0.6) * Math.PI) : 0) : 0
    this.cats.forEach((c, i) => {
      c.hop += k.dt
      const s = c.s, sw = Math.sin((k.beat + (i % 2)) * Math.PI), jump = c.hop > 0 && c.hop < 0.45 ? Math.sin((c.hop / 0.45) * Math.PI) * 0.5 : 0, dip = 1 - 0.07 * k.kick * (0.4 + k.energy)
      place(B, c.x, 1.46 + jump, -3.0, 0, c.face + 0.05 * sw, 0, s, s * dip, s)
      this.body.putIn(i * 2, B, 0, 0.2, -0.05, 0, 0, 0, 0.4, 0.44, 0.44); this.body.putIn(i * 2 + 1, B, 0, 0.36, 0.03, -0.15, 0, 0, 0.3, 0.36, 0.3)
      const tilt = 0.16 * sw * (0.4 + k.energy), hy = 0.62 + 0.02 * k.kick, look = -0.32 * mw
      this.head.putIn(i, B, tilt * -0.1, hy, 0.08, look, 0, tilt, 0.35, 0.3, 0.31)
      const H = place(new THREE.Matrix4(), tilt * -0.1, hy, 0.08, look, 0, tilt).premultiply(B)
      for (const e of [0, 1]) {
        const d = e ? 1 : -1
        this.ear.putIn(i * 2 + e, H, d * 0.105, 0.165, 0, 0, Math.PI / 4, d * -0.22, 0.12, 0.16, 0.12)
        const bl = Math.sin(k.now * 0.9 + i * 2.7) > 0.985 ? 0.15 : 1
        this.eye.putIn(i * 2 + e, H, d * 0.075, 0.02, 0.143, 0, 0, 0, 0.055, 0.062 * bl * (1 - 0.6 * mw), 0.03)
        this.paw.putIn(i * 2 + e, B, d * 0.09, 0.12, 0.17, 0, 0, 0, 0.09, 0.12, 0.09)
      }
      this.mouth.putIn(i, H, 0, -0.065, 0.14, 0, 0, 0, 0.07 * smooth(0, 0.3, mw), 0.085 * mw, 0.04)
      // 尾巴：从墙头垂下来，跟着拍子左右甩
      let x = 0.14, y = 0.08, z = 0.12, a = 0.35
      for (let t = 0; t < 15; t++) { const w = lerp(0.115, 0.08, t / 14); this.tail.putIn(i * 15 + t, B, x, y, z, 0, 0, 0, w); a += 0.27 * Math.sin((k.beat + (i % 2)) * Math.PI - t * 0.27) * (0.3 + t * 0.06); x += Math.sin(a * 0.9) * 0.045; y -= Math.cos(a * 0.55) * 0.045; z += t < 3 ? 0.035 : 0 }
    })
    for (const m of [this.body, this.head, this.ear, this.eye, this.paw, this.tail, this.mouth]) m.flush()
    void hitEnv; void NOISE
  }
}
