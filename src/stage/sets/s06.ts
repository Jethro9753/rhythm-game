import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, pile, plateGeo, steam, Steamer, Toss } from '../food'
import { beam, beamOn, Drift, halo, haloOn, Spray } from '../fx'
import { back, box, clamp, col, damp, flat, fontAt, hitEnv, ink, lerp, mat, mesh, paint, rng, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Bits } from './parts'
import { coinGeo } from './s02'

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), S = new THREE.Vector3()
/** 绢糊的灯：自己发光，亮度随时能调 */
const silk = (map: THREE.Texture, rough = 0.6) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: rough, color: '#8a8a8a' })

/** 来财咒：元宵灯会。朱漆大门关着，青龙、朱雀、白虎、玄武是四盏大花灯，唱到谁谁点亮；
 *  副歌大门一开，金光涌出来 */
export class S06 extends Set {
  look: Look = {
    sky: ['#060d1c', '#0f2436', '#27424a'], skyMid: 0.14,
    skyExtra: /* glsl */ `float s=step(.9978,h21(floor(d.xy*230.)))*smoothstep(.08,.5,d.y);c+=s*vec3(.9,.92,1.)*(.35+.5*sin(uTime*2.+h21(floor(d.xy*230.))*40.));`,
    fog: ['#13293a', 11, 40],
    key: ['#ffe0b4', 2.5, [-0.4, 0.9, 0.85]],
    rim: ['#ff8a4a', 2.6, [0.55, 0.5, -1]],
    fill: ['#6f8fae', '#5a2a1e', 1.1],
    env: 0.5,
    grade: { exposure: 1.02, contrast: 1.1, sat: 1.0, bloom: 0.55, focus: 6.8, range: 3.8, blur: 0.5 },
    cam: { el: 0.085, dist: 8.1, y: 1.36, fov: 34 },
    crew: ['#e9d9c0', '#8a4b2a', '#2d2622', '#c9803a'], floor: -0.32,
    rig: { colors: ['#ffb84a', '#ff5a34', '#ffe0a0'], y: 6.6, z: -2.9, power: 0.4 },
    combo: { color: '#b0170e', hot: '#dc2114', edge: '#ffeab4', at: [0, 1.5, -2.3], size: 0.15 },
    ring: '#ffc766',
    moves: { easy: ['squat', 'groove', 'step', 'clap', 'bow', 'twist'], hot: ['pump', 'spin', 'jack', 'yangko', 'run', 'flower', 'copter', 'shake'] },
  }
  /** 四盏灯各亮几成：龙、雀、虎、龟 */
  private lit = [0.12, 0.12, 0.12, 0.12]; private want = [0.12, 0.12, 0.12, 0.12]
  private skins: THREE.MeshStandardMaterial[][] = [[], [], [], []]
  private drag!: { body: Many; ring: Many; fin: Many }; private dHead = new THREE.Group(); private jaw!: THREE.Mesh; private dT = 0
  private bird = new THREE.Group(); private wing: THREE.Group[] = []; private wing2: THREE.Group[] = []; private tails: THREE.Group[] = []
  private tiger = new THREE.Group(); private tHead = new THREE.Group(); private tTail = new THREE.Group()
  private turtle = new THREE.Group(); private uHead = new THREE.Group(); private snake = new THREE.Group()
  private lamp!: Many; private cap!: Many; private tassel!: Many; private lampSpot: [number, number, number][] = []; private lampMat!: THREE.MeshStandardMaterial
  private doors: THREE.Group[] = []; private open = 0; private openTo = 0; private inside!: THREE.Mesh; private shine!: THREE.Mesh; private gold = new THREE.PointLight('#ffc05a', 0, 12, 1.3)
  private plaque = new THREE.Group(); private plaqueTo = 0
  private coins!: Spray; private red!: Spray; private spark!: Spray
  private light!: THREE.Mesh; private lightT = 9; private fireT = 9
  private glowers: { g: THREE.Group; m: THREE.MeshStandardMaterial; h: THREE.Mesh; x: number; y: number }[] = []; private stack = new Steamer(4, 1.15); private stack2 = new Steamer(2, 0.95); private buddies!: Buddies; private toss!: Toss; private roast!: THREE.Mesh; private roastUp = 0
  private bang!: Many; private bangAt: { x: number; n: number }[] = [{ x: -1.86, n: 34 }, { x: 1.86, n: 34 }]; private burn = [0, 0]; private pop!: Spray; private paper!: Spray
  /** 灯会上的吃食：左边两摞蒸笼，右边一盘鸡架；头顶饺子灯、鸡架灯；门两边挂着鞭炮 */
  private fair() {
    this.stack.position.set(-3.05, -0.32, 0.72); this.add(this.stack); this.stack2.position.set(-2.05, -0.32, 1.12); this.stack2.rotation.y = 0.4; this.add(this.stack2)
    this.drift(steam(-3.05, 0.75, 0.6, 1.1, 1.6, 26)); this.drift(steam(-2.05, 0.3, 1.0, 0.8, 1.2, 14))
    const g = this.add(new THREE.Group(), 2.9, -0.32, 0.85); g.rotation.y = -0.4; this.roast = dish(chickenRack({ fine: true }), 1.02, { rough: 0.27 }); g.add(mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.3, 40), new THREE.MeshPhysicalMaterial({ color: '#8f1a14', roughness: 0.32, clearcoat: 0.7 }), 0, 0.15, 0)); const p = dish(plateGeo(), 1.42, { rough: 0.2 }); p.position.y = 0.3; g.add(p, this.roast)
    this.buddies = this.add(new Buddies([{ x: 2.0, y: -0.32, z: 1.15, s: 0.42, yaw: -0.3 }, { x: 3.95, y: -0.32, z: 0.35, s: 0.46, yaw: -0.5 }, { x: -4.1, y: -0.32, z: 0.3, s: 0.46, yaw: 0.5 }], { skin: 'gold' }))
    const cord = mat('#2a1a14'), tuft = mat('#e2a83c', { rough: 0.8 })
    ;([[dumpling({ fine: true }), 1.15, -3.5, 2.7, -0.9], [chickenRack({ fine: true }), 1.12, 3.55, 2.75, -0.9], [dumpling({ fine: true, skin: 'gold' }), 0.95, -5.0, 2.35, 0.2], [dumpling({ fine: true, skin: 'gold' }), 0.95, 5.05, 2.35, 0.2]] as [THREE.BufferGeometry, number, number, number, number][]).forEach(([geo, s, x, y, z]) => {
      const q = this.add(new THREE.Group(), x, y + 1.9, z), b = dish(geo, s, { rough: 0.5 }), m = b.material as THREE.MeshStandardMaterial; m.emissive = col('#ff9a4a'); m.emissiveIntensity = 0.5; b.position.y = -2.05
      const h = halo('#ff9a3a', 2.6, 0.5); h.position.y = -1.85; q.add(b, h, mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.75, 5), cord, 0, -0.85, 0, false)); for (let i = 0; i < 5; i++) q.add(mesh(new THREE.CylinderGeometry(0.012, 0.028, 0.36, 6), tuft, (i - 2) * 0.05, -2.32, 0, false)); this.glowers.push({ g: q, m, h, x, y: y + 1.9 })
    })
    const cr = new Bits().put(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 8), '#d2261c').put(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 8), '#f0c04a', 0, 0.072, 0).put(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 8), '#f0c04a', 0, -0.072, 0)
    const cm = mat('#ffffff', { rough: 0.55 }); cm.vertexColors = true; this.bang = this.many(cr.geo(), cm, 68)
    for (const q of this.bangAt) this.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 2.9, 5), cord, q.x, 2.5, -2.95, false))
    this.pop = this.add(new Spray(box(0.05, 0.05, 0.05, 0), '#ffd98a', { n: 300, gravity: 5, drag: 1.6, spin: 9, glow: 5, add: true })); this.paper = this.add(new Spray(new THREE.PlaneGeometry(0.09, 0.07), '#e0342a', { n: 320, gravity: 2.6, drag: 1.7, spin: 9, double: true, flutter: 0.4, glow: 0.3, floor: -0.31 }))
    this.toss = this.add(new Toss([[dumpling(), 0.34, 0.5], [dumpling({ skin: 'gold' }), 0.34, 0.25], [chickenRack(), 0.44, 0.25]], { floor: -0.3 }))
  }
  chorus() { this.want = [1.7, 1.7, 1.7, 1.7]; this.firework(4); this.burn = [1, 1]; this.toss.burst(34, 0, 0.8, -3.2, { speed: 3.6, up: 7.5, life: 2.3, spread: 2.4 }); this.stack.cheer(); this.stack2.cheer(); this.buddies.cheer(1.6) }
  fever(l: number) { this.burn = [1, 1]; if (l >= 3) { this.toss.rain(26); this.firework(3) } }
  private eats(k: Tick) {
    this.stack.step(k); this.stack2.step(k); this.buddies.step(k); this.roastUp = damp(this.roastUp, 0, 3.2, k.dt)
    this.roast.position.y = 0.36 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy + 0.85 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8; this.roast.rotation.set(0, 0.4 + this.roastUp * TAU, 0.1 * Math.sin(k.beat * Math.PI) * k.energy)
    this.glowers.forEach((q, i) => { q.g.rotation.z = (0.07 + 0.1 * k.energy) * Math.sin(k.beat * Math.PI * 0.5 + i * 1.3); q.g.rotation.y = 0.4 * Math.sin(k.beat * Math.PI * 0.25 + i); q.m.emissiveIntensity = 0.34 + 0.1 * k.fever + 0.4 * k.kick * k.energy + 0.6 * k.hit; haloOn(q.h, 0.45 + 0.12 * k.fever + 0.4 * k.kick * k.energy + 0.5 * k.hit) })
    // 鞭炮从底下往上炸，炸完了慢慢再挂满
    this.bangAt.forEach((q, s) => {
      const was = q.n; if (this.burn[s] > 0) { this.burn[s] = Math.max(0, this.burn[s] - k.dt * 0.8); q.n = Math.max(0, q.n - k.dt * 24) } else q.n = Math.min(34, q.n + k.dt * 5)
      const y = 3.9 - q.n * 0.078
      if (this.burn[s] > 0 && Math.floor(was) !== Math.floor(q.n)) { this.pop.burst(7, q.x, y, -2.85, { speed: 3.4, up: 2.2, life: 0.35, spread: 0.1 }); this.paper.burst(7, q.x, y, -2.85, { speed: 2.4, up: 2, life: 1.7, spread: 0.2 }) }
      for (let i = 0; i < 34; i++) { const side = i % 2 ? 1 : -1, on = i < q.n; this.bang.put(s * 34 + i, q.x + side * 0.06, 3.9 - i * 0.078, -2.93 + 0.02 * (i % 3), 0, 0, side * 0.75 + 0.1 * Math.sin(k.beat * Math.PI + i * 0.3) * k.energy, on ? 1 : 0.0001) }
    }); this.bang.flush()
  }

  build() {
    this.fair()
    const gold = mat('#e8b04a', { rough: 0.28, metal: 0.92 }), lacq = new THREE.MeshPhysicalMaterial({ color: '#a51d18', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.3 })
    // 地：青砖加红毯
    const R = rng(4), n = 24 * 15, tile = this.many(box(0.99, 0.16, 0.99, 0.02, 1), mat('#ffffff', { rough: 0.7 }), n); tile.castShadow = false
    for (let i = 0; i < n; i++) { const x = (i % 24) - 11.5, z = 5 - Math.floor(i / 24); tile.put(i, x, -0.4 + R() * 0.02, z); tile.tint(i, col('#3a4852').lerp(col('#52606a'), R())) } tile.flush()
    this.add(mesh(box(3.0, 0.03, 9, 0.01, 1), mat('#9c1f1c', { rough: 0.95 }), 0, -0.3, 0.6)); for (const s of [-1.42, 1.42]) this.add(mesh(box(0.07, 0.035, 9, 0.01, 1), gold, s, -0.297, 0.6))
    // 大铜钱当舞台
    const face = paint(1024, 1024, (g, w) => { g.fillStyle = '#c98f35'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#8f5f1c'; g.beginPath(); g.arc(0, 0, w * 0.43, 0, TAU); g.fill(); g.fillStyle = '#ecb551'; g.font = fontAt('song', 215); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [c, x, y] of [[ink('song', '招'), 0, -0.275], [ink('song', '财'), 0, 0.285], [ink('song', '进'), 0.275, 0.005], [ink('song', '宝'), -0.275, 0.005]] as [string, number, number][]) g.fillText(c, x * w, y * w); g.fillRect(-w * 0.125, -w * 0.125, w * 0.25, w * 0.25); g.fillStyle = '#3a2410'; g.fillRect(-w * 0.1, -w * 0.1, w * 0.2, w * 0.2) })
    const tm = new THREE.MeshPhysicalMaterial({ map: face, metalness: 0.72, roughness: 0.32, clearcoat: 0.3 }), top = this.add(mesh(new THREE.CircleGeometry(1.52, 80), tm)); top.rotation.x = -Math.PI / 2
    this.add(mesh(new THREE.CylinderGeometry(1.64, 1.68, 0.3, 80), gold, 0, -0.156, 0)); const lip = this.add(mesh(new THREE.TorusGeometry(1.58, 0.065, 12, 90), gold, 0, 0.0, 0)); lip.rotation.x = Math.PI / 2
    // 宫墙、柱子、门
    const wall = mat('#8f2a22', { rough: 0.9 }), stone = mat('#a7a59c', { rough: 0.85 }), jade = mat('#1f6b55', { rough: 0.32 })
    for (const s of [-1, 1]) {
      this.add(mesh(box(9, 3.0, 0.5, 0.02), wall, s * 7.0, 1.4, -3.9)); this.add(mesh(box(9, 0.5, 0.62, 0.03), stone, s * 7.0, -0.1, -3.9)); this.add(mesh(box(9.1, 0.16, 0.9, 0.05), jade, s * 7.0, 2.96, -3.9))
      for (const x of [2.32, 11.6]) { this.add(mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.9, 28), lacq, s * x, 2.1, -3.45)); this.add(mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.3, 28), stone, s * x, -0.2, -3.45)) }
      const text = s > 0 ? ink('brush', '进门先蹦三圈') : ink('brush', '出门净捡金砖'), cp = paint(160, 960, (g, w, h) => { g.fillStyle = '#c3231c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0c262'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#f7cf74'; g.font = fontAt('brush', 124); g.textAlign = 'center'; g.textBaseline = 'middle'; [...text].forEach((c, i) => g.fillText(c, w / 2, 96 + i * 154)) })
      this.add(mesh(box(0.46, 2.7, 0.04, 0.01), mat('#ffffff', { rough: 0.7, map: cp }), s * 2.32, 2.0, -3.17))
      // 门扇
      const d = this.add(new THREE.Group(), s * 2.05, 0, -3.62); d.add(mesh(box(2.0, 4.0, 0.16, 0.03), lacq, -s * 1.02, 1.7, 0)); const st = 35, nail = this.many(new THREE.SphereGeometry(0.085, 14, 10), gold, st); d.add(nail); for (let i = 0; i < st; i++) nail.put(i, -s * (0.32 + (i % 5) * 0.35), 0.15 + Math.floor(i / 5) * 0.52, 0.09, 0, 0, 0, 1, 1, 0.8); nail.flush()
      const kn = new THREE.Group(); kn.add(mesh(new THREE.SphereGeometry(0.15, 18, 14), gold), mesh(new THREE.TorusGeometry(0.17, 0.026, 10, 30), gold, 0, -0.16, 0.12)); kn.position.set(-s * 1.76, 1.62, 0.14); d.add(kn); this.doors.push(d)
    }
    const glowTex = paint(512, 1024, (g, w, h) => { const f = g.createRadialGradient(w / 2, h * 0.62, 10, w / 2, h * 0.6, h * 0.62); f.addColorStop(0, '#fff6d8'); f.addColorStop(0.35, '#ffcf6a'); f.addColorStop(0.75, '#e0762a'); f.addColorStop(1, '#7a2412'); g.fillStyle = f; g.fillRect(0, 0, w, h) })
    this.inside = this.add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: glowTex, fog: false, toneMapped: false })), 0, 1.75, -4.4); this.shine = this.add(halo('#ffb84a', 9, 0.9), 0, 1.7, -3.2); this.add(this.gold, 0, 1.6, -2.7)
    // 门头：彩绘额枋、琉璃瓦、匾
    const art = paint(1024, 160, (g, w, h) => { g.fillStyle = '#174a55'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = i * 128 + 64; g.fillStyle = i % 2 ? '#1f7a5c' : '#22589a'; g.beginPath(); g.moveTo(x - 58, h / 2); g.quadraticCurveTo(x, -20, x + 58, h / 2); g.quadraticCurveTo(x, h + 20, x - 58, h / 2); g.fill(); g.strokeStyle = '#f0c262'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#c8322b'; g.beginPath(); g.arc(x, h / 2, 21, 0, TAU); g.fill(); g.stroke() } g.fillStyle = '#f0c262'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9) })
    this.add(mesh(box(5.6, 0.62, 0.5, 0.03), mat('#ffffff', { rough: 0.5, map: art }), 0, 4.08, -3.5)); this.add(mesh(box(6.6, 0.16, 1.7, 0.05), jade, 0, 4.62, -3.5))
    const tr = this.many(new THREE.CylinderGeometry(0.095, 0.095, 1.7, 10), jade, 34), te = this.many(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), gold, 34); for (let i = 0; i < 34; i++) { const x = (i - 16.5) * 0.2; tr.put(i, x, 5.06, -3.3, Math.PI / 2 - 0.5, 0, 0); te.put(i, x, 4.66, -2.55, Math.PI / 2 - 0.5, 0, 0) } tr.flush(); te.flush()
    const pl = (t: string) => paint(512, 208, (g, w, h) => { g.fillStyle = '#152a44'; g.fillRect(0, 0, w, h); g.strokeStyle = '#eab54a'; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#f3c864'; g.font = fontAt('brush', 150); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 6) })
    this.plaque.add(mesh(box(1.7, 0.7, 0.09, 0.03), gold), mesh(new THREE.PlaneGeometry(1.62, 0.63), mat('#ffffff', { rough: 0.45, map: pl(ink('brush', '来财')) }), 0, 0, 0.05), (() => { const b = mesh(new THREE.PlaneGeometry(1.62, 0.63), mat('#ffffff', { rough: 0.45, map: pl(ink('brush', '旺财')) }), 0, 0, -0.05); b.rotation.y = Math.PI; return b })()); this.add(this.plaque, 0, 4.12, -3.12)
    this.dragon(); this.phoenix(); this.cat(); this.shell()
    // 灯笼串
    const rib = paint(256, 256, (g, w) => { const f = g.createLinearGradient(0, 0, 0, w); f.addColorStop(0, '#8f1612'); f.addColorStop(0.5, '#ff5a34'); f.addColorStop(1, '#9c1a14'); g.fillStyle = f; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(70,6,4,.55)'; for (let i = 0; i < 16; i++) g.fillRect(i * 16, 0, 2.5, w) }); this.lampMat = silk(rib)
    for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; this.lampSpot.push([s * lerp(2.5, 8.0, t), 3.95 - 0.75 * Math.sin(Math.PI * t) - 0.2 * t, lerp(-3.0, 0.6, t)]) } for (let i = 0; i < 4; i++) this.lampSpot.push([s * (3.6 + i * 1.75), 2.35, -3.5]) }
    const N = this.lampSpot.length; const lg = new THREE.SphereGeometry(0.27, 26, 16); lg.scale(1.1, 0.88, 1.1); this.lamp = this.many(lg, this.lampMat, N, false); this.cap = this.many(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16), gold, N * 2, false); this.tassel = this.many(new THREE.CylinderGeometry(0.018, 0.045, 0.34, 8), mat('#e2a83c', { rough: 0.8 }), N, false)
    for (const s of [-1, 1]) this.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector3(s * lerp(2.2, 8.4, t), 4.0 - 0.75 * Math.sin(Math.PI * t) - 0.2 * t, lerp(-3.05, 0.65, t)) })), 30, 0.012, 5), mat('#2a1a14')))
    const env = paint(128, 192, (g, w, h) => { g.fillStyle = '#cf231c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8b04a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w / 2, 58); g.fill(); g.beginPath(); g.arc(w / 2, 100, 30, 0, TAU); g.fill() })
    this.coins = this.add(new Spray(coinGeo(0.11, 0.018), '#ffc65a', { n: 420, gravity: 8.5, drag: 0.35, spin: 13, glow: 0.05, shine: 1, floor: -0.3 })); this.red = this.add(new Spray(new THREE.PlaneGeometry(0.26, 0.39), '#ffffff', { n: 160, gravity: 3.4, drag: 1.1, spin: 6, double: true, map: env, flutter: 0.3, glow: 0.3 }))
    this.spark = this.add(new Spray(new THREE.OctahedronGeometry(0.09), '#ffffff', { n: 900, gravity: 1.5, drag: 1.5, spin: 3, glow: 3.4, add: true }))
    this.light = this.add(beam('#fff0c8', 8, 0.2, 1.8, 0.8), 0, 7, 0)
    this.drift(new Drift({ n: 70, shape: 'ember', color: ['#ffb84a', '#ff7a3a'], box: [14, 6, 9], at: [0, -0.2, -1.5], vel: [0.1, 0.4, 0], size: 0.03, sway: 0.3, glow: 2.2, add: true }))
  }
  private dragon() {
    const sc = paint(256, 256, (g, w) => { const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, '#0f8a78'); f.addColorStop(0.5, '#3fd6b0'); f.addColorStop(1, '#0f8a78'); g.fillStyle = f; g.fillRect(0, 0, w, w); g.lineWidth = 5; g.strokeStyle = 'rgba(8,60,56,.6)'; for (let j = 0; j < 5; j++) for (let i = -1; i < 9; i++) { g.beginPath(); g.arc(i * 32 + (j % 2) * 16 + 16, j * 52, 27, 0.1, Math.PI - 0.1); g.stroke() } }), sm = silk(sc), fin = new THREE.MeshStandardMaterial({ color: '#d8552a', emissive: '#ff6a2a', emissiveIntensity: 0.4, roughness: 0.6 }), gd = new THREE.MeshStandardMaterial({ color: '#f0b94a', emissive: '#ffb03a', emissiveIntensity: 0.3, roughness: 0.4, metalness: 0.5 })
    this.skins[0].push(sm, fin, gd)
    const cy = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true); cy.rotateX(Math.PI / 2); const fg = new THREE.ConeGeometry(0.5, 1, 4); this.drag = { body: this.many(cy, sm, 34), ring: this.many(new THREE.TorusGeometry(0.5, 0.07, 8, 24), gd, 34), fin: this.many(fg, fin, 34) }
    const h = this.dHead, b = (w: number, hh: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.08) => { const q = mesh(box(w, hh, d, r, 4), m, x, y, z); h.add(q); return q }
    b(0.72, 0.56, 0.62, sm, 0, 0.05, 0.1, 0.16); b(0.56, 0.3, 0.56, sm, 0, 0.02, 0.56, 0.12); this.jaw = b(0.5, 0.13, 0.62, gd, 0, -0.24, 0.46, 0.05); b(0.62, 0.12, 0.2, gd, 0, 0.32, 0.36, 0.05); for (const s of [-1, 1]) { b(0.17, 0.17, 0.08, flat('#fff3c0', 2.4), s * 0.23, 0.2, 0.43, 0.05); b(0.08, 0.1, 0.05, mat('#140c08'), s * 0.23, 0.19, 0.485, 0.02); b(0.14, 0.12, 0.12, sm, s * 0.15, 0.14, 0.84, 0.05); const horn = mesh(new THREE.ConeGeometry(0.075, 0.62, 8), gd, s * 0.24, 0.52, -0.1); horn.rotation.set(-0.75, 0, s * -0.35); h.add(horn); const ear = mesh(new THREE.ConeGeometry(0.12, 0.42, 4), fin, s * 0.44, 0.18, -0.12); ear.rotation.set(-0.9, 0, s * -1.0); h.add(ear); const wh = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.2, 0.05, 0.84), new THREE.Vector3(s * 0.55, 0.16, 0.96), new THREE.Vector3(s * 0.85, -0.1, 0.8), new THREE.Vector3(s * 1.0, -0.3, 0.55)]), 20, 0.018, 6), gd); h.add(wh) }
    for (let i = 0; i < 5; i++) { const m = mesh(new THREE.ConeGeometry(0.1, 0.5, 4), fin, (i - 2) * 0.16, 0.22 - Math.abs(i - 2) * 0.05, -0.28); m.rotation.x = -1.5; h.add(m) } h.scale.setScalar(1.0); this.add(h)
  }
  /** 青龙身子走的路线 */
  private path(s: number, v: THREE.Vector3) { const a = this.dT - s; return v.set(4.3 * Math.sin(a), 3.22 + 0.42 * Math.sin(a * 2.3 + 1) + 0.12 * Math.sin(a * 5), -2.55 + 0.7 * Math.cos(a * 1.4)) }
  private phoenix() {
    const f = paint(256, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffcf5a'); q.addColorStop(0.4, '#ff6a34'); q.addColorStop(1, '#c81e2c'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,14,16,.55)'; g.lineWidth = 5; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w / 2, i * 80); g.lineTo(0, i * 80 + 70); g.moveTo(w / 2, i * 80); g.lineTo(w, i * 80 + 70); g.stroke() } g.fillStyle = '#ffe9a0'; g.beginPath(); g.ellipse(w / 2, h * 0.84, 44, 60, 0, 0, TAU); g.fill(); g.fillStyle = '#1f8a7a'; g.beginPath(); g.ellipse(w / 2, h * 0.84, 24, 36, 0, 0, TAU); g.fill() }), m = silk(f); m.side = THREE.DoubleSide; const gd = new THREE.MeshStandardMaterial({ color: '#f0b94a', emissive: '#ffb03a', emissiveIntensity: 0.3, roughness: 0.4 }); this.skins[1].push(m, gd)
    const B = this.bird, bod = mesh(new THREE.SphereGeometry(0.3, 22, 16), m); bod.scale.set(0.82, 0.9, 1.35); B.add(bod, mesh(box(0.3, 0.32, 0.32, 0.1, 4), m, 0, 0.32, 0.36), mesh(new THREE.ConeGeometry(0.07, 0.24, 8).rotateX(Math.PI / 2), gd, 0, 0.3, 0.62)); for (const s of [-1, 1]) B.add(mesh(box(0.03, 0.08, 0.07, 0.01), flat('#fff6d0', 2), s * 0.155, 0.36, 0.42)); for (let i = 0; i < 3; i++) { const c = mesh(new THREE.ConeGeometry(0.035, 0.34, 6), gd, (i - 1) * 0.08, 0.58, 0.3); c.rotation.set(-0.5, 0, (i - 1) * -0.3); B.add(c) }
    const fe = (w: number, l: number) => { const g = new THREE.PlaneGeometry(w, l, 2, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / l; p.setX(i, p.getX(i) * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.05)))) } g.translate(0, -l / 2, 0); g.computeVertexNormals(); return g }
    for (const s of [-1, 1]) { const w = new THREE.Group(), w2 = new THREE.Group(); w.position.set(s * 0.2, 0.12, 0.05); for (let i = 0; i < 4; i++) { const q = mesh(fe(0.3, 0.62 + i * 0.06), m); q.position.set(s * (0.12 + i * 0.17), 0, -0.05 * i); q.rotation.set(-1.25, 0, s * 0.12 * i); w.add(q) } w2.position.x = s * 0.72; for (let i = 0; i < 5; i++) { const q = mesh(fe(0.26, 0.95 - i * 0.03), m); q.position.set(s * i * 0.13, 0, -0.04 * i); q.rotation.set(-1.25, 0, s * (0.35 + 0.22 * i)); w2.add(q) } w.add(w2); this.wing.push(w); this.wing2.push(w2); B.add(w) }
    for (let i = 0; i < 5; i++) { const t = new THREE.Group(); t.position.set((i - 2) * 0.07, 0, -0.34); t.add(mesh(fe(0.34, 1.9 - Math.abs(i - 2) * 0.24), m)); t.rotation.set(-1.0, 0, (i - 2) * 0.17); this.tails.push(t); B.add(t) } this.add(B)
  }
  private cat() {
    const st = paint(512, 512, (g, w) => { g.fillStyle = '#f8ecd2'; g.fillRect(0, 0, w, w); g.fillStyle = '#231a18'; const R = rng(5); for (let i = 0; i < 9; i++) { const y = 26 + i * 56, d = i % 2 ? -1 : 1; g.beginPath(); g.moveTo(d > 0 ? 0 : w, y); g.quadraticCurveTo(w * (0.5 - d * 0.12), y + 6 + R() * 20, w * (0.5 + d * 0.06), y + 16); g.quadraticCurveTo(w * (0.5 - d * 0.12), y + 32, d > 0 ? 0 : w, y + 26); g.fill() } }), m = silk(st), T = this.tiger, pl = silk(paint(64, 64, (g) => { g.fillStyle = '#f8ecd2'; g.fillRect(0, 0, 64, 64) })); this.skins[2].push(m, pl)
    T.add(mesh(box(1.0, 0.82, 1.35, 0.2, 5), m, 0, 0.92, -0.1)); for (const x of [-0.32, 0.32]) for (const z of [-0.5, 0.34]) T.add(mesh(box(0.3, 0.62, 0.32, 0.09, 4), m, x, 0.3, z))
    const fm = silk(paint(512, 448, (g, w, h) => { g.clearRect(0, 0, w, h); g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 96); g.clip(); g.fillStyle = '#f8ecd2'; g.fillRect(0, 0, w, h); g.fillStyle = '#231a18'; for (const [y, l] of [[40, 130], [92, 96], [142, 130]]) g.fillRect(w / 2 - l / 2, y, l, 22); g.fillRect(w / 2 - 11, 40, 22, 118); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { g.save(); g.translate(w / 2 + s * 226, 130 + i * 62); g.rotate(s * (0.25 - i * 0.22)); g.fillRect(-44, -10, 88, 20); g.restore() } g.fillStyle = '#ffc93c'; g.beginPath(); g.ellipse(w / 2 + s * 104, 216, 44, 40, 0, 0, TAU); g.fill(); g.fillStyle = '#231a18'; g.beginPath(); g.ellipse(w / 2 + s * 100, 218, 17, 30, 0, 0, TAU); g.fill() } g.fillStyle = '#e07a6a'; g.beginPath(); g.moveTo(w / 2 - 36, 280); g.lineTo(w / 2 + 36, 280); g.lineTo(w / 2, 316); g.fill(); g.strokeStyle = '#231a18'; g.lineWidth = 11; g.beginPath(); g.moveTo(w / 2, 316); g.lineTo(w / 2, 344); g.moveTo(w / 2 - 66, 340); g.quadraticCurveTo(w / 2 - 30, 384, w / 2, 344); g.quadraticCurveTo(w / 2 + 30, 384, w / 2 + 66, 340); g.stroke() })); fm.alphaTest = 0.5; this.skins[2].push(fm)
    const H = this.tHead; H.position.set(0, 1.42, 0.62); H.add(mesh(box(1.06, 0.92, 0.72, 0.2, 5), pl, 0, 0, 0), mesh(new THREE.PlaneGeometry(0.96, 0.84), fm, 0, 0, 0.366)); for (const s of [-1, 1]) H.add(mesh(box(0.3, 0.3, 0.2, 0.1, 4), m, s * 0.4, 0.5, -0.05)); T.add(H)
    this.tTail.position.set(0, 1.15, -0.78); let p: THREE.Object3D = this.tTail; for (let i = 0; i < 6; i++) { const q = new THREE.Group(); q.position.y = i ? 0.17 : 0; q.add(mesh(box(0.15, 0.2, 0.15, 0.06, 3), i % 2 ? mat('#231a18') : pl, 0, 0.09, 0)); p.add(q); p = q } T.add(this.tTail)
    T.add(mesh(new THREE.CylinderGeometry(0.98, 1.06, 0.24, 40), mat('#7a2018', { rough: 0.5 }), 0, -0.1, 0)); this.add(T, -4.35, -0.2, -1.95); T.rotation.y = 0.42
  }
  private shell() {
    const hx = paint(512, 512, (g, w) => { g.fillStyle = '#0f4a4a'; g.fillRect(0, 0, w, w); for (let j = -1; j < 7; j++) for (let i = -1; i < 7; i++) { const x = i * 84 + (j % 2) * 42 + 20, y = j * 74 + 20; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6 + Math.PI / 6; g.lineTo(x + Math.cos(a) * 41, y + Math.sin(a) * 41) } g.closePath(); const f = g.createRadialGradient(x, y, 2, x, y, 42); f.addColorStop(0, '#7af0c8'); f.addColorStop(0.6, '#1f8a7c'); f.addColorStop(1, '#0c4a4c'); g.fillStyle = f; g.fill(); g.strokeStyle = '#f0c262'; g.lineWidth = 5; g.stroke() } }, { repeat: [2, 1] }), m = silk(hx), pl = silk(paint(64, 64, g => { g.fillStyle = '#3f9a86'; g.fillRect(0, 0, 64, 64) })), sn = silk(paint(128, 128, g => { g.fillStyle = '#e8b04a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#a8501e'; for (let i = 0; i < 4; i++) g.fillRect(i * 32, 0, 14, 128) }, { repeat: [14, 1] })); this.skins[3].push(m, pl, sn)
    const T = this.turtle; const sh = mesh(new THREE.SphereGeometry(0.95, 36, 18, 0, TAU, 0, Math.PI / 2), m, 0, 0.42, 0); sh.scale.set(1, 0.86, 1.1); T.add(sh, mesh(new THREE.CylinderGeometry(0.98, 0.9, 0.2, 36), pl, 0, 0.36, 0)); for (const [x, z] of [[-0.66, 0.62], [0.66, 0.62], [-0.66, -0.6], [0.66, -0.6]]) T.add(mesh(box(0.36, 0.42, 0.4, 0.12, 4), pl, x, 0.2, z))
    const H = this.uHead; H.position.set(0, 0.52, 0.95); H.add(mesh(box(0.34, 0.3, 0.5, 0.12, 4), pl, 0, 0, 0.1), mesh(box(0.46, 0.42, 0.44, 0.15, 5), pl, 0, 0.1, 0.42)); for (const s of [-1, 1]) H.add(mesh(box(0.1, 0.12, 0.05, 0.02), flat('#fff3c0', 2.2), s * 0.12, 0.17, 0.64), mesh(box(0.045, 0.07, 0.03, 0.01), mat('#140c08'), s * 0.12, 0.16, 0.67)); T.add(H)
    const c = Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = t * TAU * 1.75, r = 1.02 - 0.62 * t; return new THREE.Vector3(Math.sin(a) * r, 0.62 + 0.86 * t, Math.cos(a) * r * 1.08) }); this.snake.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 120, 0.1, 10), sn)); const e = c[39], sh2 = new THREE.Group(); sh2.position.set(e.x, e.y + 0.16, e.z + 0.1); sh2.add(mesh(box(0.24, 0.17, 0.36, 0.07, 4), sn, 0, 0, 0.08)); for (const s of [-1, 1]) sh2.add(mesh(box(0.05, 0.05, 0.03, 0.01), flat('#ff4a2c', 2.4), s * 0.08, 0.05, 0.26)); this.snake.add(sh2); T.add(this.snake)
    T.add(mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.24, 40), mat('#7a2018', { rough: 0.5 }), 0, -0.1, 0)); this.add(T, 4.35, -0.2, -1.95); T.rotation.y = -0.42
  }
  private firework(n: number) { const c = ['#ff5a3a', '#ffc94a', '#4af0c0', '#ffe9c0', '#ff8ab0'].map(col); for (let q = 0; q < n; q++) { const x = (Math.random() - 0.5) * 18, y = 6.2 + Math.random() * 3.4, z = -13 - Math.random() * 6, k = c[(Math.random() * 5) | 0], v = 3.6 + Math.random() * 1.8; this.spark.emit(90, i => { const a = i * 2.399, h = 1 - (2 * (i + 0.5)) / 90, r = Math.sqrt(1 - h * h); return { x, y, z, vx: Math.cos(a) * r * v, vy: h * v + 0.6, vz: Math.sin(a) * r * v, life: 1.5 + Math.random() * 0.5, size: 1.1, color: i % 4 ? k : c[3] } }) } }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.want = this.want.map(v => v * 0.35); this.openTo = 0; this.buddies.flop(); return }
    this.buddies.cheer(1); this.stack.cheer(); this.roastUp = 1; if (combo % 2) this.stack2.cheer()
    if (j !== 'perfect') return
    this.burn[combo % 2] = 0.35; const f = 3 + Math.min(8, combo / 3); this.toss.burst(f, -2.9, 0.8, 0.5, { speed: 1.6, up: 5.6 }); this.toss.burst(f, 2.8, 0.4, 0.6, { speed: 1.6, up: 6 })
    const n = 10 + Math.min(50, combo * 3)
    this.coins.emit(n, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: s * (1.7 + Math.random() * 0.8), y: -0.2, z: -0.8 - Math.random(), vx: s * Math.random() * 1.4, vy: 5 + Math.random() * 3, vz: -0.4 + Math.random() * 0.8, life: 1.7 + Math.random() * 0.6, size: 0.8 + Math.random() * 0.6 } })
    this.red.burst(6 + Math.min(22, combo), 0, 0.6, -1.2, { speed: 3.2, up: 5.6, life: 2.2, size: 1.1, spread: 2 }); if (combo > 4) this.firework(combo > 15 ? 3 : combo > 9 ? 2 : 1)
    for (let i = 0; i < 4; i++) this.want[i] = Math.min(1.5, this.want[i] + 0.1)
  }
  cue(n: string, k: Tick) {
    const w = ['dragon', 'bird', 'tiger', 'turtle'].indexOf(n), b = Math.round(k.beat)
    if (w >= 0) { this.want[w] = 1.7; this.st.jolt(0.12) }
    if (n === 'align') { this.want = [1.7, 1.7, 1.7, 1.7]; this.firework(3) }
    if (n === 'name') this.plaqueTo += Math.PI
    if (n === 'squat') this.st.queue('squat', b)
    if (n === 'luck' || n === 'seek') this.openTo = 0.35
    if (n === 'mantra') { this.openTo = 1; this.st.queue('bow', b) }
    if (n === 'point' || n === 'fate') this.lightT = 0
    if (n === 'eight') this.coins.emit(170, i => { const a = Math.floor(i % 8) * (TAU / 8) + (Math.random() - 0.5) * 0.2, r = 7.5 + Math.random() * 2; return { x: Math.sin(a) * r, y: 0.8 + Math.random() * 2, z: Math.cos(a) * r * 0.8 - 1, vx: -Math.sin(a) * 6.5, vy: 3 + Math.random() * 1.4, vz: -Math.cos(a) * 5.2, life: 1.5 + Math.random() * 0.4, size: 0.9 + Math.random() * 0.5 } })
    if (n === 'repel') { this.st.rings.go('#ffd98a', 9, 1.3, 1.4); this.st.jolt(0.35) }
    if (n === 'toil') this.fireT = 0
  }
  update(k: Tick) {
    this.eats(k)
    const b = k.beat, ch = k.part.kind === 'chorus' || k.part.kind === 'break'
    this.openTo = damp(this.openTo, ch ? 0.72 + 0.07 * k.fever : 0.06 + 0.03 * k.fever, 0.5, k.dt); this.open = damp(this.open, this.openTo + 0.05 * k.kick * k.energy, 3.5, k.dt)
    this.doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * -1.75 * clamp(this.open) }); this.gold.intensity = 16 * this.open * (0.8 + 0.3 * k.kick) + 10 * k.hit * this.open; haloOn(this.shine, this.open * (0.2 + 0.12 * k.kick + 0.3 * k.hit)); (this.inside.material as THREE.MeshBasicMaterial).color.setScalar(0.24 + 0.3 * this.open + 0.2 * k.hit)
    this.plaque.rotation.y = damp(this.plaque.rotation.y, this.plaqueTo, 5, k.dt)
    const calm = 0.16 + 0.17 * k.fever + (ch ? 0.12 : 0); for (let i = 0; i < 4; i++) { this.want[i] = damp(this.want[i], calm, 0.32, k.dt); this.lit[i] = damp(this.lit[i], this.want[i], 5, k.dt); for (const m of this.skins[i]) m.emissiveIntensity = this.lit[i] * (0.9 + 0.22 * k.kick) * (m.map ? 1 : 0.8) }
    // 龙
    this.dT += k.dt * (0.34 + 0.34 * k.energy + 0.12 * k.fever + 0.5 * k.hit); const D = this.drag
    for (let i = 0; i < 34; i++) { const s = 0.17 + i * 0.066, r = (i < 3 ? 0.44 + i * 0.03 : 0.52 * (1 - ((i - 3) / 31) ** 1.6 * 0.8)) * (1 + 0.06 * Math.sin(b * Math.PI * 2 - i * 0.7) * k.energy); this.path(s, V); this.path(s - 0.02, V2).sub(V).normalize(); Q.setFromUnitVectors(Z, V2); const len = 0.31; D.body.setMatrixAt(i, M.compose(V, Q, S.set(r, r, len))); D.ring.setMatrixAt(i, M.compose(V, Q, S.set(r * 1.06, r * 1.06, 0.8))); V.y += r * 0.62; Q.setFromUnitVectors(Z, V2); D.fin.setMatrixAt(i, M.compose(V, Q, S.set(0.06, 0.34 * (0.6 + r), 0.22))) } D.body.flush(); D.ring.flush(); D.fin.flush()
    this.path(0.05, V); this.dHead.position.copy(V); this.path(-0.09, V2); this.dHead.lookAt(V2); this.dHead.rotateZ(0.12 * Math.sin(b * Math.PI)); this.jaw.rotation.x = 0.16 + 0.38 * k.kick * (0.3 + k.energy); this.jaw.position.y = -0.24 - 0.05 * k.kick
    // 雀
    const f = Math.sin(b * Math.PI), a = k.now * 0.45; this.bird.position.set(2.95 + 0.45 * Math.sin(a), 2.35 + 0.22 * Math.sin(a * 1.7) + 0.1 * f, -2.0); this.bird.rotation.set(-0.12, -0.55 + 0.2 * Math.sin(a), 0.1 * Math.sin(a)); this.bird.scale.setScalar(0.78); this.wing.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.25 + 0.5 * f) }); this.wing2.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.1 + 0.6 * Math.sin(b * Math.PI - 0.7)) }); this.tails.forEach((t, i) => { t.rotation.x = -0.95 + 0.14 * Math.sin(b * Math.PI - i * 0.5); t.rotation.z = (i - 2) * (0.17 + 0.05 * f) })
    // 虎、龟
    const h = back(clamp((b % 1) * 2.4), 2) - 1, s2 = Math.floor(b) % 2 ? 1 : -1; this.tHead.rotation.set(0.12 * k.kick, 0.12 * s2 * (1 + h * 0.4), 0.1 * s2); this.tiger.position.y = -0.2 + 0.05 * Math.abs(Math.sin(b * Math.PI)) * k.energy; this.tTail.children[0].rotation.z = 0.3 * f; let p: THREE.Object3D | undefined = this.tTail.children[0]; while (p) { p.rotation.z = 0.24 * Math.sin(b * Math.PI - 0.5) + 0.08; p.rotation.x = -0.1; p = p.children.find(c => c instanceof THREE.Group) }
    this.uHead.position.z = 0.78 + 0.26 * (0.5 + 0.5 * Math.sin(b * Math.PI)); this.uHead.rotation.x = -0.2 * f; this.snake.rotation.y = 0.14 * f
    // 灯笼
    this.lampSpot.forEach(([x, y, z], i) => { const w = 0.13 * Math.sin(b * Math.PI * 0.5 + i * 0.6) * (0.5 + k.energy), q = 1 + 0.07 * k.kick * ((i + Math.floor(b)) % 2); this.lamp.put(i, x + w * 0.4, y - 0.26, z, 0, i, w, q); this.cap.put(i * 2, x + w * 0.2, y - 0.02, z, 0, 0, w); this.cap.put(i * 2 + 1, x + w * 0.6, y - 0.5, z, 0, 0, w); this.tassel.put(i, x + w * 0.85, y - 0.7, z, 0, 0, w * 1.6) }); this.lamp.flush(); this.cap.flush(); this.tassel.flush()
    this.fireT += k.dt; this.lampMat.emissiveIntensity = (0.62 + 0.14 * k.fever + 0.3 * k.kick * k.energy + 0.5 * k.hit) * (1 - 0.85 * hitEnv(this.fireT, 0.6))
    this.lightT += k.dt; beamOn(this.light, 0.9 * hitEnv(this.lightT, 0.7) + 0.25 * k.hit)

  }
}
