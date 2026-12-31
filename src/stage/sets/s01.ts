import * as THREE from 'three'
import type { Judge } from '../../core/types'
import { floral, RED_CLOTH } from '../cloth'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, chili, corn, dip, dish, dumpling, frozenPear, garlic, pile, plateGeo, steam, Toss, trayGeo, trayRings } from '../food'
import { beam, beamOn, Drift, flame, flameOn, halo, haloOn, Spray, SUN } from '../fx'
import { back, box, clamp, col, damp, fontAt, hitEnv, ink, lerp, mat, mesh, NOISE, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Bits, Boombox } from './parts'

type G = CanvasRenderingContext2D
const GOOD = [ink('song', '蹦迪'), ink('song', '唠嗑'), ink('song', '搓澡'), ink('song', '烫头'), ink('song', '喝两口'), ink('song', '睡到自然醒')]
const BAD = [ink('song', '叹气'), ink('song', '上火'), ink('song', '装相'), ink('song', '较真'), ink('song', '借钱'), ink('song', '翻旧账')]
const DAY = [ink('song', '腊月初一'), ink('song', '腊月初八'), ink('song', '腊月十五'), ink('song', '腊月廿三'), ink('song', '腊月廿九'), ink('song', '正月初一')]

/** 半生愚昧半生醉：东北老屋的炕上，灯泡晃，影子跟着晃，人也跟着晃。
 *  墙上一本大黄历，按中一次撕一页，连击数就是黄历上的日子 */
export class S01 extends Set {
  look: Look = {
    sky: ['#0c0a10', '#17121a', '#1c1512'],
    fog: ['#1b1413', 12, 34],
    key: ['#ffcf94', 3.3, [0.1, 1, 0.75]],
    rim: ['#7fb0ff', 2.0, [-0.9, 0.45, -0.35]],
    fill: ['#a89aa6', '#5a3a28', 1.2],
    env: 0.4,
    grade: { exposure: 1.08, contrast: 1.08, sat: 1.0, lo: '#f3f2ff', hi: '#fff7ea', bloom: 0.5, focus: 6.6, range: 3.4, blur: 0.55, vignette: 0.58 },
    cam: { el: 0.1, dist: 7.3, y: 1.12, fov: 32 },
    crew: ['#2f4a66', '#5d6a45', '#8a2f2a', '#8c8577'], floor: -0.52, spread: 0.8,
    combo: { color: '#1b6a49', hot: '#c9271c', at: [0, 1.42, -3.1], size: 0.16, shade: 0 },
    ring: '#ffb469',
    moves: { easy: ['drunk', 'groove', 'wave', 'step', 'squat', 'twist'], hot: ['drunk', 'spin', 'yangko', 'guitar', 'head', 'mill', 'flower', 'jack', 'slide', 'cossack'] },
  }
  private pages: THREE.Texture[] = []
  private page!: THREE.MeshStandardMaterial; private at = 0
  private sheet!: Many; private fly: { t: number; s: number; r: number }[] = []; private next = 0
  private bulb = new THREE.Group(); private bulbGlow!: THREE.Mesh; private lamp = new THREE.PointLight('#ffc27a', 0, 11, 1.4)
  private bottle!: Many; private cup!: Many; private hop: number[] = []; private drinkT = 9
  private dream = 0; private dreamTo = 0
  private win!: THREE.ShaderMaterial
  private pend!: THREE.Group; private stove!: THREE.Mesh; private stoveUp = 0.3; private stoveLight = new THREE.PointLight('#ff7a2e', 0, 5, 1.6)
  private scraps!: Spray; private wine!: Spray; private storm!: Drift; private light!: THREE.Mesh; private glory = 9; private blow = 9
  private swing = 0
  private buddies!: Buddies; private tray = new THREE.Group(); private roast!: THREE.Mesh; private roastUp = 0
  private strands: THREE.Group[] = []; private pears!: Many; private box = new Boombox(); private toss!: Toss

  /** 吃的喝的、墙上挂的：炕上一帘饺子一盘鸡架，窗台上冻着梨 */
  private feast() {
    // 左前：盖帘上码着饺子，站起来的那几个跟着蹦
    this.tray.position.set(-2.75, -0.5, 0.95); this.tray.rotation.set(0.1, 0.3, 0.05); this.add(this.tray)
    this.tray.add(dish(trayGeo(0.86), 1, { rough: 0.8 }))
    const ring = trayRings(0.86, 0.3), up = [0, 3, 8, 12, 17], flatOnes = ring.filter((_, i) => !up.includes(i)), lie = pile(dumpling(), flatOnes.length, 0.29)
    flatOnes.forEach(([x, z, a], i) => lie.put(i, x, 0.07, z, 0, a, 0, 0.29)); lie.flush(); this.tray.add(lie)
    this.buddies = new Buddies(ring.filter((_, i) => up.includes(i)).map(([x, z]) => ({ x, y: 0.07, z, s: 0.38, yaw: 0.35 }))); this.tray.add(this.buddies)
    this.drift(steam(-2.75, -0.35, 0.8, 1.3, 1.2, 22))
    // 右前：一盘烤鸡架，蘸料、蒜
    const g = this.add(new THREE.Group(), 2.8, -0.52, 0.95); g.rotation.y = -0.35
    g.add(dish(plateGeo(), 1.5, { rough: 0.2 })); this.roast = dish(chickenRack({ fine: true }), 1.02, { rough: 0.28 }); this.roast.position.y = 0.06; this.roast.rotation.y = 0.5; g.add(this.roast)
    const d = dish(dip(), 0.5, { rough: 0.15 }); d.position.set(-0.86, 0, 0.3); const c = dish(garlic(), 0.34); c.position.set(0.82, 0, 0.42); const c2 = dish(garlic(), 0.3); c2.position.set(0.62, 0, 0.68); g.add(d, c, c2)
    this.drift(steam(2.8, -0.3, 0.8, 0.9, 1.1, 14))
    // 墙上：辣椒串、蒜辫子、苞米
    for (const [x, y, n, kind] of [[-2.62, 3.75, 9, 0], [-2.2, 3.85, 7, 1], [-1.86, 3.7, 6, 2], [1.98, 3.8, 9, 0]] as [number, number, number, number][]) {
      const s = new THREE.Group(), b = new Bits(); b.bar('#b58a4c', [0, 0.1, 0], [0, -n * 0.24, 0], 0.013, 5)
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
        const t = -0.1 - i * 0.235
        if (kind === 0) b.put(chili(), null, q * 0.05, t, 0.05, 0, q * 0.5, q > 0 ? -1.15 : -2.0, 0.36)
        if (kind === 1) b.put(garlic(), null, q * 0.085, t - 0.1, 0.05, 0.2, i, q * 0.3, 0.27)
        if (kind === 2) b.put(corn(), null, q * 0.07, t - 0.12, 0.06, 0, 0, q > 0 ? 1.4 : 1.75, 0.62)
      }
      s.add(b.mesh({ rough: 0.4 })); s.position.set(x, y, -3.34); this.strands.push(this.add(s))
    }
    this.pears = this.add(pile(frozenPear(), 6, 0.36)); (this.pears.material as THREE.MeshStandardMaterial).roughness = 0.22
    // 炕梢的录音机
    this.add(mesh(box(1.9, 0.34, 0.66, 0.05), mat('#6b3420', { rough: 0.45 }), -2.42, -0.36, -2.78))
    this.box.position.set(-2.42, -0.19, -2.75); this.box.rotation.y = 0.12; const hold = this.add(new THREE.Group()); hold.add(this.box)
    // 窗花
    const cutout = paint(256, 256, (g, w) => {
      g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#d5281e'
      for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * TAU); g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(34, -50, 30, -96, 0, -118); g.bezierCurveTo(-30, -96, -34, -50, 0, -18); g.fill(); g.beginPath(); g.arc(44, -78, 13, 0, TAU); g.fill(); g.restore() }
      g.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * TAU); g.beginPath(); g.ellipse(0, -74, 8, 24, 0, 0, TAU); g.fill(); for (const y of [-46, -100]) { g.beginPath(); g.moveTo(-12, y); g.lineTo(0, y - 9); g.lineTo(12, y); g.lineTo(0, y + 5); g.fill() } g.beginPath(); g.arc(44, -78, 6, 0, TAU); g.fill(); g.restore() }
      g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill()
    })
    for (const [x, y, s] of [[-4.8, 2.53, 0.66], [-3.9, 1.77, 0.6]]) this.add(new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: cutout, transparent: true, color: '#e8a08a', depthWrite: false })), x, y, -3.5)
    this.toss = this.add(new Toss([[dumpling(), 0.3, 0.74], [chickenRack(), 0.42, 0.26]], { floor: -0.5 }))
  }

  build() {
    this.feast()
    // 报纸糊的墙
    const news = paint(2048, 1024, (g, w, h) => {
      const R = rng(8); g.fillStyle = '#a58d68'; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 34; i++) { const x = R() * w, y = R() * h, a = 190 + R() * 220, b = 150 + R() * 200; g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 0.14); g.fillStyle = ['#c3ad86', '#b8a27b', '#cbb792', '#ad9670'][(R() * 4) | 0]; g.shadowColor = 'rgba(40,24,10,.35)'; g.shadowBlur = 12; g.fillRect(-a / 2, -b / 2, a, b); g.shadowBlur = 0; g.fillStyle = 'rgba(50,38,26,.42)'; const cols = 3; for (let c = 0; c < cols; c++) for (let r = 0; r < b / 9 - 4; r++) { if (r < 3 && c < 2) { if (r === 0) g.fillRect(-a / 2 + 10, -b / 2 + 10, a * 0.6, 14); continue } g.fillRect(-a / 2 + 10 + (c * (a - 20)) / cols, -b / 2 + 12 + r * 9, ((a - 20) / cols - 9) * (0.7 + R() * 0.3), 3.2) } g.restore() }
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,34,14,${R() * 0.1})`; g.beginPath(); g.ellipse(R() * w, R() * h, 40 + R() * 160, 30 + R() * 90, R() * 3, 0, TAU); g.fill() }
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(22,12,8,.62)'); f.addColorStop(0.4, 'rgba(22,12,8,0)'); f.addColorStop(1, 'rgba(30,16,8,.45)'); g.fillStyle = f; g.fillRect(0, 0, w, h)
    }, { repeat: [2.4, 1] })
    this.add(mesh(new THREE.PlaneGeometry(30, 8), mat('#ffffff', { rough: 0.95, map: news }), 0, 2.6, -3.6))
    const beamWood = mat('#4a2d1b', { rough: 0.8 }); this.add(mesh(box(30, 0.34, 0.4, 0.05), beamWood, 0, 5.0, -3.3)); this.add(mesh(box(30, 0.5, 0.3, 0.04), mat('#5b7f86', { rough: 0.85 }), 0, -0.28, -3.45))
    // 炕席、炕桌
    const straw = paint(512, 512, (g, w) => { g.fillStyle = '#c79d5c'; g.fillRect(0, 0, w, w); const n = 16, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = ((i + j) >> 1) % 2, c = ['#d3ab69', '#bb8f4f', '#caa160', '#b58846'][(i * 3 + j * 5) % 4]; g.fillStyle = c; if (v) g.fillRect(i * s + 1, j * s - s / 2 + 1, s - 2, s * 2 - 2); else g.fillRect(i * s - s / 2 + 1, j * s + 1, s * 2 - 2, s - 2) } g.strokeStyle = 'rgba(70,40,14,.28)'; g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke() } }, { repeat: [11, 4] })
    const fl = this.add(new THREE.Mesh(new THREE.PlaneGeometry(30, 10), mat('#d9c6a6', { rough: 0.85, map: straw })), 0, -0.52, 0.6); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true
    const lac = new THREE.MeshPhysicalMaterial({ color: '#7a2a1a', roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25 }), dk = mat('#4f1a11', { rough: 0.4 })
    this.add(mesh(box(3.7, 0.14, 2.5, 0.07, 4), lac, 0, -0.07, 0)); this.add(mesh(box(3.4, 0.16, 2.2, 0.03), dk, 0, -0.2, 0)); const inlay = this.add(mesh(new THREE.RingGeometry(0.92, 0.98, 64), mat('#d9a24a', { rough: 0.35, metal: 0.7 }), 0, 0.003, 0)); inlay.rotation.x = -Math.PI / 2
    for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) this.add(mesh(box(0.18, 0.42, 0.18, 0.05, 3), dk, x, -0.32, z))
    // 黄历
    for (let i = 0; i < 6; i++) this.pages.push(paint(768, 1024, (g, w, h) => {
      const red = i === 5 || i === 2, c = red ? '#c0281d' : '#1b6a49'
      g.fillStyle = '#efe5cd'; g.fillRect(0, 0, w, h); const R = rng(i + 2); for (let q = 0; q < 700; q++) { g.fillStyle = `rgba(120,90,50,${R() * 0.07})`; g.fillRect(R() * w, R() * h, 2 + R() * 14, 1.4) }
      g.strokeStyle = c; g.lineWidth = 6; g.strokeRect(26, 22, w - 52, h - 46); g.lineWidth = 2; g.strokeRect(38, 34, w - 76, h - 70)
      g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontAt('song', 66); g.fillText(DAY[i], w / 2, 92)
      g.fillRect(60, 742, w - 120, 4); g.fillRect(w / 2 - 2, 762, 4, 208)
      g.font = fontAt('song', 72); for (const [s, t, list] of [[0, ink('song', '宜'), GOOD], [1, ink('song', '忌'), BAD]] as [number, string, string[]][]) { const x = 98 + s * (w / 2 - 20); g.beginPath(); g.arc(x, 812, 50, 0, TAU); g.fillStyle = s ? '#26221f' : c; g.fill(); g.fillStyle = '#efe5cd'; g.font = fontAt('song', 62); g.fillText(t, x, 814); g.fillStyle = '#26221f'; g.font = fontAt('song', 50); g.textAlign = 'left'; g.fillText(list[i], x + 66, 812); g.font = fontAt('song', 40); g.fillText(list[(i + 2) % 6], x + 66, 896); g.textAlign = 'center' }
    }))
    const cal = this.add(new THREE.Group(), 0, 0, 0); this.page = mat('#ffffff', { rough: 0.9, map: this.pages[0] })
    cal.add(mesh(box(3.3, 4.75, 0.08, 0.03), mat('#8f1d17', { rough: 0.6 }), 0, 1.86, -3.44), mesh(box(3.0, 4.0, 0.14, 0.01), mat('#d9ccad', { rough: 0.95 }), 0, 1.6, -3.38), mesh(new THREE.PlaneGeometry(2.96, 3.95), this.page, 0, 1.6, -3.3))
    const head = paint(1024, 160, (g, w, h) => { g.fillStyle = '#b3241a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0c262'; g.font = fontAt('brush', 118); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('brush', '半生梦 半生醉'), w / 2, h / 2 + 6); g.strokeStyle = '#f0c262'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20) })
    cal.add(mesh(box(3.12, 0.46, 0.18, 0.03), mat('#ffffff', { rough: 0.5, map: head }), 0, 3.84, -3.36)); for (const x of [-1.0, 1.0]) cal.add(mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 24), mat('#c9ced2', { rough: 0.2, metal: 0.9 }), x, 4.1, -3.3))
    // 撕下来的页
    const sg = new THREE.PlaneGeometry(2.0, 2.68, 8, 10), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) / 1.34; sp.setZ(i, 0.42 * y * y - 0.3 * Math.sin(y * 2.2)) } sg.computeVertexNormals()
    this.sheet = this.many(sg, mat('#ffffff', { rough: 0.9, map: this.pages[1], side: THREE.DoubleSide }), 12); for (let i = 0; i < 12; i++) this.fly.push({ t: 9, s: 1, r: 0 })
    this.scraps = this.add(new Spray(new THREE.PlaneGeometry(0.2, 0.27), '#f3e9d2', { n: 260, gravity: 1.6, drag: 1.5, spin: 6, double: true, flutter: 0.5 }))
    this.storm = this.drift(new Drift({ n: 90, shape: 'paper', color: ['#f3e9d2', '#e9dcc0', '#d9c8a4'], box: [13, 6, 7], at: [0, -0.4, -0.8], vel: [0.6, 0.35, 0], size: 0.12, sway: 0.7, tumble: true, long: 1.35 }))
    // 窗户：外面下雪，玻璃上结冰花
    const ice = paint(512, 512, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const R = rng(3); const fern = (x: number, y: number, a: number, l: number, d: number) => { if (d < 0 || l < 3) return; const n = 9; for (let i = 0; i < n; i++) { const t = i / n, px = x + Math.cos(a) * l * t, py = y + Math.sin(a) * l * t; g.strokeStyle = `rgba(255,255,255,${0.16 + 0.1 * d})`; g.lineWidth = 0.8 + d * 0.8; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (Math.cos(a) * l) / n, py + (Math.sin(a) * l) / n); g.stroke(); if (i > 0) for (const s of [-1, 1]) fern(px, py, a + s * (0.8 + R() * 0.25), l * 0.42 * (1 - t * 0.7), d - 1) } }; for (let c = 0; c < 26; c++) { const e = c % 4, q = R() * w; fern(e === 0 ? 0 : e === 1 ? w : q, e < 2 ? q : e === 2 ? 0 : w, e === 0 ? R() - 0.5 : e === 1 ? Math.PI + R() - 0.5 : e === 2 ? 1.57 + R() - 0.5 : -1.57 + R() - 0.5, 90 + R() * 130, 3) } })
    this.win = new THREE.ShaderMaterial({ uniforms: { uTime: SUN.uTime, ice: { value: ice }, on: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + /* glsl */ `varying vec2 u;uniform sampler2D ice;uniform float uTime,on;void main(){vec3 c=mix(vec3(.05,.13,.27),vec3(.13,.27,.45),1.-u.y);float m=length((u-vec2(.68,.70))*vec2(1.18,1.));c=mix(c,vec3(1.,.95,.80)*1.25,smoothstep(.125,.115,m));c+=vec3(.42,.55,.72)*.5*exp(-m*5.);
for(int i=0;i<3;i++){float s=10.+float(i)*7.;vec2 p=u*s;p.y+=uTime*(1.3+.5*float(i));p.x+=sin(uTime*.7+floor(p.y)*2.)*.3;vec2 q=floor(p);vec2 o=h22(q+float(i)*17.);c+=vec3(.8,.9,1.)*smoothstep(.13,.03,length(fract(p)-o*.7-.15))*.75;}
float f=texture2D(ice,fract(u*vec2(3.,3.))).r;vec2 e=min(fract(u*3.),1.-fract(u*3.));float k=smoothstep(.36,.02,min(e.x,e.y));c=mix(c,vec3(.62,.80,1.)*.9,clamp(f*1.25*k+k*.16,0.,.92));gl_FragColor=vec4(c*on,1.);}` })
    const wood = mat('#3f6f73', { rough: 0.7 }), wx = -4.35, wy = 2.15
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.3), this.win), wx, wy, -3.52)
    for (let i = 0; i < 4; i++) { const e = i === 0 || i === 3 ? 0.17 : 0.07; this.add(mesh(box(e, 2.5, 0.14, 0.02), wood, wx - 1.35 + i * 0.9, wy, -3.45)); this.add(mesh(box(2.9, e, 0.14, 0.02), wood, wx, wy - 1.15 + i * 0.767, -3.45)) }
    this.add(mesh(box(3.2, 0.1, 0.42, 0.03), wood, wx, wy - 1.28, -3.32)); const wl = new THREE.PointLight('#6fa4ff', 7, 6, 1.5); this.add(wl, wx + 0.3, wy, -2.4)
    // 被垛、柜子、挂钟、福字
    const cl = [mat('#ffffff', { rough: 0.9, map: floral(RED_CLOTH, 512, [2, 0.5]) }), mat('#2f7a56', { rough: 0.9 }), mat('#d98a9a', { rough: 0.9 }), mat('#3f6a9a', { rough: 0.9 })]
    for (let i = 0; i < 5; i++) this.add(mesh(box(2.5 - (i % 2) * 0.12, 0.3, 1.0, 0.13, 5), cl[[0, 1, 0, 2, 3][i]], 5.1, 0.72 + i * 0.29, -2.85))
    this.add(mesh(box(3.1, 1.05, 1.05, 0.04), mat('#6b3420', { rough: 0.45 }), 5.1, 0.03, -2.9)); for (const x of [4.35, 5.85]) { this.add(mesh(box(1.3, 0.8, 0.05, 0.02), mat('#8a4a2c', { rough: 0.45 }), x, 0.05, -2.36)); this.add(mesh(new THREE.SphereGeometry(0.05, 12, 8), mat('#d9a441', { rough: 0.3, metal: 0.9 }), x + (x < 5 ? 0.5 : -0.5), 0.05, -2.31)) }
    const fu = paint(256, 256, (g, w) => { g.translate(w / 2, w / 2); g.rotate(Math.PI / 4); g.fillStyle = '#c4271d'; g.fillRect(-84, -84, 168, 168); g.strokeStyle = '#eab54a'; g.lineWidth = 5; g.strokeRect(-76, -76, 152, 152); g.rotate(-Math.PI / 4 + Math.PI); g.fillStyle = '#eab54a'; g.font = fontAt('brush', 130); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('brush', '福'), 0, 6) })
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ map: fu, transparent: true, roughness: 0.8 })), 2.75, 3.05, -3.55)
    const clock = this.add(new THREE.Group(), 2.72, 1.55, -3.42), cw = mat('#5a2d18', { rough: 0.4 }); clock.add(mesh(box(0.72, 1.5, 0.22, 0.06, 3), cw)); const dial = paint(256, 256, (g, w) => { g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, TAU); g.fill(); g.strokeStyle = '#26221f'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.lineWidth = i % 3 ? 4 : 10; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 98, w / 2 + Math.sin(a) * 98); g.lineTo(w / 2 + Math.cos(a) * 116, w / 2 + Math.sin(a) * 116); g.stroke() } g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 - 34, w / 2 - 54); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + 8, w / 2 - 88); g.stroke() }); clock.add(mesh(new THREE.CircleGeometry(0.28, 36), mat('#ffffff', { rough: 0.6, map: dial }), 0, 0.36, 0.115))
    this.pend = new THREE.Group(); this.pend.position.set(0, 0.02, 0.13); const br = mat('#d9a441', { rough: 0.25, metal: 0.95 }); this.pend.add(mesh(box(0.02, 0.46, 0.01, 0), br, 0, -0.23, 0), (() => { const d = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 26), br, 0, -0.48, 0); d.rotation.x = Math.PI / 2; return d })()); clock.add(this.pend)
    // 灶坑
    this.add(mesh(box(1.5, 0.72, 0.5, 0.05), mat('#6d3a2a', { rough: 0.95 }), -6.6, -0.1, -2.9)); this.stove = flame(0.7, 0.8); this.stove.position.set(-6.6, -0.42, -2.6); this.add(this.stove); this.add(this.stoveLight, -6.3, 0.2, -2.1)
    // 灯泡
    this.bulb.position.set(0, 5.6, 0.1); this.add(this.bulb); const wire = mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.1, 6), mat('#1a1614'), 0, -1.05, 0, false); this.bulb.add(wire, mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.13, 14), mat('#1a1614', { rough: 0.5 }), 0, -2.14, 0, false))
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), new THREE.MeshBasicMaterial({ color: col('#ffd9a0').multiplyScalar(5), toneMapped: false })); glass.position.y = -2.29; glass.scale.y = 1.15; this.bulbGlow = halo('#ffb765', 3.6, 0.55); this.bulbGlow.position.y = -2.29; this.lamp.position.y = -2.3; this.bulb.add(glass, this.bulbGlow, this.lamp)
    // 酒瓶子、酒盅，跟着拍子蹦
    const bg = new THREE.LatheGeometry([[0, 0], [0.085, 0], [0.09, 0.03], [0.09, 0.27], [0.036, 0.39], [0.031, 0.5], [0.038, 0.505], [0.038, 0.535], [0, 0.535]].map(p => new THREE.Vector2(...(p as [number, number]))), 20)
    this.bottle = this.many(bg, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, clearcoat: 1, emissive: '#0c2412', emissiveIntensity: 0.6 }), 16); const bc = ['#2c7a45', '#6b3a18', '#dfe9ea', '#2c7a45'].map(col); for (let i = 0; i < 16; i++) { this.bottle.tint(i, bc[i % 4]); this.hop.push(0) }
    this.cup = this.many(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.066, 0.1], [0.06, 0.1], [0.046, 0.015], [0, 0.015]].map(p => new THREE.Vector2(...(p as [number, number]))), 18), new THREE.MeshPhysicalMaterial({ color: '#f4f1e8', roughness: 0.12, clearcoat: 1 }), 8)
    this.wine = this.add(new Spray(new THREE.SphereGeometry(0.035, 8, 6), '#ffe9b8', { n: 160, gravity: 8, drag: 0.4, spin: 1, glow: 0.3, shine: 0.8, floor: -0.5 }))
    this.light = this.add(beam('#ffe3ae', 7, 0.2, 1.7, 0.8), 0, 6.4, 0)
    this.turn(0)
    void out; void back
  }
  /** 撕一页：换下一张，撕下来的那张飞走 */
  private turn(n: number) { this.at = n; this.page.map = this.pages[n % 6]; this.page.needsUpdate = true }
  private rip() { const f = this.fly[this.next]; this.next = (this.next + 1) % this.fly.length; f.t = 0; f.s = this.next % 2 ? 1 : -1; f.r = Math.random(); this.turn(this.at + 1) }
  bar(n: number, k: Tick) { if (k.part.kind === 'verse' || !this.st.play) this.rip(); void n }
  chorus() { for (let i = 0; i < 5; i++) this.rip(); this.blow = 0; this.hop.fill(1.6); this.toss.burst(26, 0, 0.4, -2.0, { speed: 4, up: 7, life: 2.2, spread: 3 }); this.buddies.cheer(1.6) }
  fever(l: number) { if (l >= 3) { this.toss.rain(22); this.dreamTo = 0 } }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.dreamTo = 0; this.buddies.flop(); return }
    if (j === 'perfect' || j === 'great') { this.rip(); this.roastUp = 1; this.buddies.cheer(j === 'perfect' ? 1.2 : 0.7) }
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.5, 0, 0.6, { speed: 1.4, up: 6 }); this.toss.burst(n, 2.5, 0, 0.6, { speed: 1.4, up: 6 }) }
    if (j === 'perfect') { this.scraps.burst(14 + Math.min(50, combo * 3), 0, 1.9, -2.9, { speed: 3, up: 3, life: 2.6, spread: 2.4 }); if (combo > 9) { this.rip(); this.rip() } for (let i = 0; i < 16; i++) if ((i + combo) % 3 === 0) this.hop[i] = 1 }
  }
  cue(n: string, k: Tick) {
    const b = Math.round(k.beat)
    if (n === 'pages') this.blow = 0
    if (n === 'squat') this.st.queue('squat', b)
    if (n === 'fans') this.st.queue('yangko', b)
    if (n === 'drink') { this.drinkT = 0; this.st.queue('drunk', b); this.hop.fill(1.5); this.wine.burst(46, 0, 0.5, -2.3, { speed: 2.4, up: 3.6, life: 1.2, spread: 5 }) }
    if (n === 'glory') this.glory = 0
    if (n === 'kang') this.stoveUp = 1.5
    if (n === 'dream') this.dreamTo = 1
    if (n === 'calm') this.dreamTo = 0
    if (n === 'gust') { this.blow = 0; this.scraps.burst(50, -3.4, 1.6, -1.8, { speed: 4, up: 2, life: 2.6, spread: 2 }) }
  }
  update(k: Tick) {
    const b = k.beat, w = 0.1 + 0.13 * k.energy + 0.05 * k.fever + 0.18 * this.dream
    this.buddies.step(k); this.box.step(k.low, k.mid, k.high, k.kick); this.tray.rotation.z = 0.05 + 0.02 * Math.sin(b * Math.PI) * k.energy
    this.roastUp = damp(this.roastUp, 0, 3.4, k.dt); this.roast.position.y = 0.06 + 0.05 * Math.abs(Math.sin(b * Math.PI)) * k.energy + 0.75 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8; this.roast.rotation.set(0, 0.5 + this.roastUp * TAU, 0.12 * Math.sin(b * Math.PI) * k.energy)
    this.strands.forEach((s, i) => { s.rotation.z = (0.05 + 0.09 * k.energy) * Math.sin(b * Math.PI * 0.5 + i * 0.7) + 0.05 * k.hit * Math.sin(k.now * 22 + i) })
    for (let i = 0; i < 6; i++) { const h = Math.abs(Math.sin(b * Math.PI + (i % 2) * 1.57)) * 0.16 * k.energy + 0.3 * k.hit * Math.abs(Math.sin(k.now * 8 + i)); this.pears.put(i, -5.45 + i * 0.44, 0.92 + h, -3.18, 0, i * 1.7, 0.18 * Math.sin(b * Math.PI + i) * k.energy, 0.36) } this.pears.flush()
    this.dream = damp(this.dream, this.dreamTo, 1.1, k.dt)
    // 灯泡两拍一个来回，影子跟着走
    this.swing = damp(this.swing, w, 2, k.dt); const a = this.swing * Math.sin(b * Math.PI * 0.5), a2 = this.swing * 0.5 * Math.cos(b * Math.PI * 0.5)
    this.bulb.rotation.set(a2 * 0.6, 0, a); this.st.key.position.set(Math.sin(a) * 15 + 0.6, 13, 7.5 - a2 * 9); const fl = 1 - 0.1 * Math.max(0, Math.sin(k.now * 31) - 0.96) * 25 * (k.fever < 1 ? 0.4 : 0)
    this.st.key.intensity = 3.3 * fl * (0.92 + 0.12 * k.kick * k.energy); this.lamp.intensity = 8 * fl + 7 * k.hit; haloOn(this.bulbGlow, (0.75 + 0.25 * k.kick + 0.8 * k.hit) * fl)
    this.st.tilt = (0.018 + 0.02 * k.energy + 0.085 * this.dream) * Math.sin(b * Math.PI * 0.25); this.st.grade.blur = 0.55 + 0.9 * this.dream; this.st.grade.range = 3.4 - 2.2 * this.dream
    // 飞走的页
    this.fly.forEach((f, i) => { f.t += k.dt; const t = f.t / 1.9; if (t >= 1) { this.sheet.put(i, 0, -20, 0, 0, 0, 0, 0.0001); return } const l = clamp(t * 4), g = clamp((t - 0.16) / 0.84), e = g * g * 0.4 + g * 0.6; this.sheet.put(i, f.s * (4.6 + f.r * 1.8) * e, 1.62 + 0.55 * l + (1.5 + f.r) * Math.sin(Math.PI * g * 0.85) - 0.6 * g, lerp(-3.2, 1.2 + f.r, e), -1.0 * l - g * 5 * (0.5 + f.r), f.s * g * 3.4, f.s * g * 1.6, (1.48 - 0.75 * e) * (1 - smooth(0.82, 1, t))) }); this.sheet.flush()
    this.blow += k.dt; const gale = hitEnv(this.blow, 0.35); this.storm.show = clamp(0.06 + 0.16 * k.fever + 0.9 * gale, 0, 1); this.storm.vel.set(0.6 + 5 * gale + k.fever * 0.5, 0.3 + 0.5 * Math.sin(k.now), -0.2)
    // 瓶子
    for (let i = 0; i < 16; i++) { this.hop[i] = damp(this.hop[i], 0, 4, k.dt); const s = i % 2 ? 1 : -1, n = i >> 1, x = s * (2.05 + n * 0.42), z = -2.35 + (n % 3) * 0.16, lift = Math.abs(Math.sin(b * Math.PI)) * 0.14 * (((i >> 1) + Math.floor(b)) % 2 ? k.low : k.mid) * (0.5 + k.energy) + this.hop[i] * 0.5 * Math.abs(Math.sin(k.now * 9 + i)), dr = this.dream; this.bottle.put(i, x + dr * 0.3 * Math.sin(k.now * 0.7 + i), -0.52 + lift + dr * (1.1 + 0.5 * Math.sin(k.now * 0.9 + i * 1.3)), z, dr * 0.7 * Math.sin(k.now + i), 0, 0.1 * s * Math.sin(b * Math.PI + i) * k.energy + dr * Math.sin(k.now * 0.8 + i * 2), 1.12) } this.bottle.flush()
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, n = i >> 1; this.cup.put(i, s * (1.28 + (n % 2) * 0.24), this.dream * (0.7 + 0.3 * Math.sin(k.now + i)) + 0.05 * Math.abs(Math.sin(b * Math.PI + n)) * k.energy, -0.75 + (n >> 1) * 0.3 + (n % 2) * 0.12, this.dream * Math.sin(k.now * 1.2 + i), 0, this.dream * 0.8 * Math.cos(k.now + i), 1.15) } this.cup.flush()
    this.pend.rotation.z = 0.32 * Math.sin(b * Math.PI * 0.5); this.win.uniforms.on.value = 1 + 0.12 * k.high
    this.stoveUp = damp(this.stoveUp, 0.55 + 0.12 * k.fever, 0.6, k.dt); flameOn(this.stove, this.stoveUp * (1 + 0.15 * k.kick)); this.stoveLight.intensity = 5 * this.stoveUp * (0.85 + 0.3 * k.kick)
    this.glory += k.dt; beamOn(this.light, hitEnv(this.glory, 0.45) + 0.3 * k.hit * (k.fever > 2 ? 1 : 0)); this.drinkT += k.dt
  }
}
