import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dip, dish, dumpling, leek, pile, plateGeo, porkSlice, sausage, steam, tanghulu, Toss, Wok } from '../food'
import { Drift, halo, haloOn, LIT_HEAD, Rings, Spray, SUN } from '../fx'
import { back, box, clamp, col, damp, fontAt, hitEnv, ink, inOut, lerp, mat, mesh, NOISE, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'
import { Beat, Bits, lathe, Smoke, wire } from './parts'

const G = -0.2
/** 第几拍开始入冬、入冬完；天黑、黑透 */
const WIN = [244, 280], NIGHT = [378, 410]
/** 白天、下雪、雪夜三套光 */
const DAY = 0, SNOW = 1, DARK = 2
const LIGHT = {
  key: [['#fff0cf', 3.1], ['#ffe6cc', 1.95], ['#93c4f2', 0.95]], rim: [['#ffe2a0', 2.4], ['#cfe4ff', 2.6], ['#7fb0ff', 3.2]],
  sky: ['#a9d6ef', '#c3d4e8', '#2b62a0'], low: ['#8a6a35', '#9fa8b8', '#2a2a34'], fill: [1.25, 0.85, 0.62], env: [0.4, 0.26, 0.1],
  fog: ['#b4dcec', '#aebfd2', '#182a50'], far: [30, 22, 24], hill: [['#5f9a5b', '#86b8a4'], ['#c9d7e6', '#a9bcd2'], ['#2c4674', '#1c3058']], cloud: ['#ffffff', '#d9e1ea', '#33496f'],
} as const

/** 大东北我的家乡：一块圆田像转盘，一首歌走完四季。
 *  青苗长成金稻浪；转半圈，雪地里的村子立起来；最后是灯笼全亮的雪夜 */
export class S08 extends Set {
  look: Look = {
    sky: ['#2f86c8', '#7cc0e6', '#d9eef2'], skyMid: 0.24,
    skyExtra: /* glsl */ `float a=smoothstep(${WIN[0]}.,${WIN[1]}.,uBeat),b=smoothstep(${NIGHT[0]}.,${NIGHT[1]}.,uBeat),y=max(d.y,0.);
      float wisp=fbm(vec2(d.x*2./(y+.35)+uTime*.012,d.y*6.+2.));c=mix(c,vec3(1.),smoothstep(.52,.86,wisp)*.5*smoothstep(.02,.2,y));
      c=mix(c,mix(vec3(.72,.74,.80),vec3(.30,.41,.58),smoothstep(0.,.42,y)),a);
      c=mix(c,mix(vec3(.13,.24,.47),vec3(.012,.03,.10),pow(smoothstep(0.,.6,y),.7)),b);
      c+=vec3(1.,.42,.22)*exp(-y*5.)*3.4*b*(1.-b);
      vec2 g=floor(d.xy*230.);c+=b*step(.9972,h21(g))*smoothstep(.03,.3,y)*(.5+.5*sin(uTime*2.+h21(g)*50.))*vec3(.9,.95,1.)*1.3;`,
    fog: ['#bfe0ea', 14, 60],
    key: ['#fff0cf', 3.1, [-0.5, 0.8, 0.75]],
    rim: ['#ffe2a0', 2.4, [0.5, 0.55, -1]],
    fill: ['#a9d6ef', '#8a6a35', 1.35],
    env: 0.45,
    grade: { exposure: 0.98, contrast: 1.1, sat: 1.08, lo: '#f0f6ff', hi: '#fff6e6', bloom: 0.42, focus: 7, range: 5, blur: 0.4, vignette: 0.34 },
    cam: { el: 0.075, dist: 7.5, y: 1.14, fov: 33 },
    crew: ['#c8342c', '#f0e6d2', '#3f8f6a', '#e8a9a0'],
    combo: { color: '#fffaf0', hot: '#ee2a18', at: [0, 1.75, -2.2], size: 0.15, shade: 0 },
    ring: '#ffd877',
    moves: { easy: ['groove', 'step', 'wave', 'clap', 'twist', 'march'], hot: ['flower', 'guitar', 'jack', 'spin', 'cossack', 'pump', 'run', 'copter', 'yangko'] },
  }
  private wheel = new THREE.Group()
  private rice!: THREE.ShaderMaterial
  private soil = { uSnow: { value: 0 }, uShine: { value: 0 } }
  private hills: THREE.ShaderMaterial[] = []
  private cloudM!: THREE.MeshStandardMaterial
  private clouds: { o: THREE.Mesh; x: number; y: number; s: number; sp: number }[] = []
  private autumn: { o: THREE.Object3D; d: number }[] = []
  private winter: { o: THREE.Object3D; d: number }[] = []
  private leaves: THREE.MeshStandardMaterial[] = []
  private front!: THREE.MeshStandardMaterial
  private lamps!: Many
  private lampM!: THREE.MeshStandardMaterial
  private lampAt: [number, number, number][] = []
  private smoke: { s: Smoke; at: THREE.Vector3 }[] = []
  private warm: THREE.PointLight[] = []
  private moon!: THREE.Mesh; private moonGlow!: THREE.Mesh
  private snow: Drift[] = []
  private chaff!: Drift
  private grain!: Spray; private dirt!: Spray; private fire!: Spray; private love!: Spray; private silk!: Spray; private puff!: Spray
  private horns: THREE.Group[] = []
  private hornRing = new Rings(6)
  private steam!: Smoke
  private stove = new THREE.PointLight('#ff8a3c', 0, 5, 1.5)
  private cups: THREE.Group[] = []
  private birds: { x: number; y: number; z: number; vx: number; vy: number; t: number }[] = []
  private wing!: Many
  private hush = 0
  private wok = new Wok(14, { brick: ['#a5503f', '#94442f', '#b8604c', '#8a3f2e'] }); private plates: THREE.Group[] = []; private plateUp = [0, 0, 0, 0, 0]; private buddies!: Buddies; private toss!: Toss; private hulu = new THREE.Group()
  /** 左前一口大铁锅煮饺子；右前炕桌上一桌菜：鸡架、锅包肉、红肠、大葱蘸酱；后头一根糖葫芦靶子 */
  private makeFeast() {
    this.wok.position.set(-2.95, G, 0.45); this.wok.scale.setScalar(0.82); this.add(this.wok); this.drift(steam(-2.95, 0.45, 0.4, 1.3, 2.0, 30))
    const t = this.add(new THREE.Group(), 2.8, G, 0.72), b = new Bits(); t.rotation.y = -0.24; t.scale.setScalar(0.88); b.put(box(2.3, 0.09, 1.25, 0.04, 2), '#8a3a22', 0, 0.3, 0).put(box(2.1, 0.1, 1.05, 0.02), '#5e2414', 0, 0.22, 0); for (const x of [-0.95, 0.95]) for (const z of [-0.45, 0.45]) b.put(box(0.12, 0.26, 0.12, 0.03), '#5e2414', x, 0.12, z); t.add(b.mesh({ rough: 0.35 }))
    const put = (x: number, z: number, s: number, ...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(dish(plateGeo(), s, { rough: 0.2 }), ...o); g.position.set(x, 0.345, z); t.add(g); this.plates.push(g) }
    const r = dish(chickenRack({ fine: true }), 0.82, { rough: 0.26 }); r.position.y = 0.05; r.rotation.y = 0.5; put(-0.52, -0.12, 1.15, r)
    const p = pile(porkSlice(), 8, 0.36, 0.2); (p.material as THREE.MeshStandardMaterial).roughness = 0.2; put(0.55, -0.2, 0.95, p)
    const s = new THREE.Group(); for (let i = 0; i < 3; i++) { const q = dish(sausage(), 0.62, { rough: 0.3 }); q.position.set(0, 0.05 + (i === 2 ? 0.1 : 0), (i - 0.5) * 0.14 * (i === 2 ? 0 : 1)); q.rotation.y = 0.2; s.add(q) } put(0.02, 0.36, 0.72, s)
    const l = new THREE.Group(); for (let i = 0; i < 4; i++) { const q = dish(leek(), 0.74); q.position.set(0, 0.05 + (i > 2 ? 0.06 : 0), (i % 3 - 1) * 0.09); q.rotation.y = 0.5 + i * 0.08; l.add(q) } const d = dish(dip(), 0.42, { rough: 0.15 }); d.position.set(0.12, 0.03, 0.3); l.add(d); put(0.82, 0.32, 0.72, l)
    this.drift(steam(2.8, 0.35, 0.6, 1.5, 1.4, 18))
    // 糖葫芦靶子：一根杆，草把上插满
    const h = new Bits(); h.bar('#8a6238', [0, 0, 0], [0, 1.7, 0], 0.04, 8).put(new THREE.CylinderGeometry(0.17, 0.2, 0.86, 18), '#d8b25e', 0, 1.55, 0); for (let i = 0; i < 5; i++) h.put(new THREE.TorusGeometry(0.19, 0.014, 6, 22), '#a87c34', 0, 1.2 + i * 0.17, 0, Math.PI / 2)
    for (let i = 0; i < 22; i++) { const a = i * 2.4, y = 1.18 + (i / 22) * 0.78, e = 0.75; h.put(tanghulu(), null, Math.sin(a) * 0.36, y + 0.2, Math.cos(a) * 0.36, 0, a - Math.PI / 2, e, 0.56) } this.hulu.add(h.mesh({ rough: 0.22 })); this.hulu.position.set(4.75, G, -0.2); this.add(this.hulu)
    this.buddies = this.add(new Buddies([{ x: -1.9, y: G, z: 1.3, s: 0.44, yaw: 0.3 }, { x: 1.85, y: G, z: 1.35, s: 0.42, yaw: -0.3 }, { x: -4.5, y: G, z: 0.1, s: 0.48, yaw: 0.5 }])); this.toss = this.add(new Toss([[dumpling(), 0.34, 0.5], [chickenRack(), 0.44, 0.26], [porkSlice(), 0.3, 0.14], [tanghulu(), 0.6, 0.1]], { floor: G }))
  }
  chorus() { this.wok.cheer(1.7, 6); this.plateUp.fill(1); this.buddies.cheer(1.7); this.toss.burst(34, 0, 0.5, -2.2, { speed: 4.4, up: 7, life: 2.3, spread: 3 }); this.ribbon(40); this.wave = 0 }
  fever(l: number) { this.wok.cheer(1.3, 3); if (l >= 3) this.toss.rain(26) }
  private feast(k: Tick, food: number) {
    if (food > 0.3) this.wok.cheer(0, 0.4)
    this.wok.step(k); this.buddies.step(k); this.hulu.rotation.z = (0.05 + 0.07 * k.energy) * Math.sin(k.beat * Math.PI * 0.5); this.hulu.rotation.y = 0.5 * k.beat * 0.4
    this.plates.forEach((p, i) => { this.plateUp[i] = damp(this.plateUp[i], 0, 3.2, k.dt); const f = Math.max(0, Math.sin(k.beat * Math.PI - i * 0.8)); p.position.y = 0.345 + 0.09 * f * k.energy + 0.55 * Math.sin(Math.PI * Math.min(1, this.plateUp[i])) ** 0.8 + 0.3 * food * Math.abs(Math.sin(k.beat * Math.PI + i)); p.rotation.y = this.plateUp[i] * TAU; p.rotation.z = 0.06 * Math.sin(k.beat * Math.PI + i) * k.energy })
  }
  private ripe = 0
  private wave = 9
  private c = [new THREE.Color(), new THREE.Color(), new THREE.Color()]
  private b: Record<string, Beat> = {
    wheat: new Beat(2.4, 0.2, 1.4), snowfall: new Beat(2.6, 0.5, 1.6), kang: new Beat(2.4, 0.4, 1.4), clouds: new Beat(1.6, 0.3, 1.6), river: new Beat(2.4, 0.3, 1.4), food: new Beat(2.4, 0.3, 1.6),
    yangko: new Beat(5, 0.1, 0.5), home: new Beat(2, 0.3, 1.6), suona: new Beat(2, 0.05, 0.6), toast: new Beat(1.3, 0.35, 0.5), moon: new Beat(2.8, 0.7, 1.6), roots: new Beat(1.8, 0.25, 1.4),
  }

  build() {
    this.makeFeast()
    this.add(this.wheel)
    this.makeLand(); this.makeSky(); this.makeAutumn(); this.makeVillage(); this.makeProps()
    this.grain = this.add(new Spray(new THREE.SphereGeometry(0.03, 6, 5), '#ffd257', { n: 420, gravity: 5.5, drag: 0.7, glow: 0.5, floor: G + 0.02 }))
    this.dirt = this.add(new Spray(new THREE.DodecahedronGeometry(0.06), '#4a3222', { n: 90, gravity: 9, drag: 0.4, spin: 6, floor: G + 0.03 }))
    this.fire = this.add(new Spray(new THREE.SphereGeometry(0.05, 5, 4), '#ffffff', { n: 1100, gravity: 1.3, drag: 1.5, glow: 3.2 }))
    this.love = this.add(new Spray(heartGeo(0.09, 0.02), '#e0342c', { n: 120, gravity: -0.5, drag: 1.2, spin: 2.4, glow: 0.3, flutter: 0.35 }))
    this.silk = this.add(new Spray(new THREE.PlaneGeometry(0.09, 0.42, 1, 1), '#ffffff', { n: 160, gravity: 1.5, drag: 1.2, spin: 4, flutter: 0.6, double: true, glow: 0.12 }))
    this.puff = this.add(new Spray(new THREE.SphereGeometry(0.026, 5, 4), '#f4f9ff', { n: 520, gravity: 3.4, drag: 1.5, glow: 0.2, floor: G }))
    for (const [n, size, b, at, s] of [[620, 0.03, [14, 6, 10], [0, G, 0], 2], [1000, 0.075, [26, 11, 20], [0, G, -13], 6]] as const) { const d = this.drift(new Drift({ n, shape: 'dot', color: ['#ffffff', '#eaf3ff'], box: [...b], at: [...at], vel: [-0.4, -1, 0], size, sway: 0.35, glow: 0.3, opacity: 0.95, seed: s })); d.show = 0; this.snow.push(d) }
    this.chaff = this.drift(new Drift({ n: 110, shape: 'dot', color: ['#ffe08a', '#fff2c8'], box: [15, 4, 10], at: [0, G, -3], vel: [0.7, 0.12, 0], size: 0.018, sway: 0.4, glow: 0.8, opacity: 0.8 }))
  }

  /** 大转盘：黑土、垄沟、小河。下雪时雪一片片盖上去 */
  private makeLand() {
    const tex = paint(2048, 2048, (g, w) => {
      g.fillStyle = '#5a4128'; g.fillRect(0, 0, w, w); const r = rng(3), c = w / 2, m = w / 32
      for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.55 ? `rgba(32,20,12,${r() * 0.4})` : `rgba(168,128,78,${r() * 0.3})`; g.fillRect(r() * w, r() * w, 1 + r() * 5, 1 + r() * 4) }
      // 垄沟一圈一圈
      for (let q = 4.4; q < 16; q += 0.42) { g.strokeStyle = 'rgba(30,18,11,.55)'; g.lineWidth = 9; g.beginPath(); g.arc(c, c, q * m, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(176,136,84,.25)'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, q * m + 7, 0, TAU); g.stroke() }
      // 场院：踩实了的一圈
      const f = g.createRadialGradient(c, c, 2 * m, c, c, 4.3 * m); f.addColorStop(0, '#b08a56'); f.addColorStop(0.75, '#a17c4c'); f.addColorStop(1, 'rgba(120,88,52,0)'); g.fillStyle = f; g.beginPath(); g.arc(c, c, 4.3 * m, 0, TAU); g.fill()
      for (let i = 0; i < 900; i++) { const a = r() * TAU, q = (1.4 + r() * 2.6) * m; g.strokeStyle = `rgba(232,200,120,${0.2 + r() * 0.5})`; g.lineWidth = 1.6; const x = c + Math.cos(a) * q, y = c + Math.sin(a) * q, e = r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(e) * 12, y + Math.sin(e) * 12); g.stroke() }
      // 小河从左后绕到右后
      const river = (k: string, l: number) => { g.strokeStyle = k; g.lineWidth = l; g.lineCap = 'round'; g.beginPath(); g.moveTo(c - 16 * m, c - 5.4 * m); g.bezierCurveTo(c - 9 * m, c - 4.2 * m, c - 6 * m, c - 9.5 * m, c - 1 * m, c - 8.2 * m); g.bezierCurveTo(c + 4 * m, c - 7 * m, c + 7 * m, c - 10.5 * m, c + 16 * m, c - 8.4 * m); g.stroke() }
      river('#8a9a55', 1.9 * m); river('#6aa35c', 1.65 * m); river('#4f9fc4', 1.2 * m); river('#7cc3de', 0.8 * m); river('rgba(220,245,250,.7)', 0.1 * m)
    })
    const m = mat('#ffffff', { rough: 0.92, map: tex })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.soil, { uTime: SUN.uTime })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xy;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec2 vG;uniform float uSnow,uShine,uTime;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float wet_=smoothstep(.10,.2,diffuseColor.b-diffuseColor.r);float spk=smoothstep(.72,.8,vn(vG*vec2(9.,22.)+vec2(uTime*1.6,-uTime*.6)));
          float n=fbm(vG*.55+3.)*.7+fbm(vG*2.3)*.3;float sn=smoothstep(n-.12,n+.06,uSnow*1.25-.12);
          vec3 white=mix(vec3(.60,.71,.86),vec3(.86,.91,.98),fbm(vG*1.4+9.));diffuseColor.rgb=mix(diffuseColor.rgb,white,sn);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.75,.95,1.)*wet_*spk*uShine*(1.-sn);')
    }
    const o = mesh(new THREE.CircleGeometry(16, 96), m, 0, G, 0); o.rotation.x = -Math.PI / 2; o.castShadow = false; this.wheel.add(o)
    // 转盘外面还有地，一直连到山脚
    const o2 = this.add(mesh(new THREE.RingGeometry(15.9, 70, 64), m, 0, G - 0.05, 0)); o2.rotation.x = -Math.PI / 2; o2.castShadow = false
    // 脚下：大笸箩
    const weave = paint(1024, 1024, (g, w) => {
      const c = w / 2; g.fillStyle = '#a57b40'; g.fillRect(0, 0, w, w)
      for (let q = 0, r = 20; r < c; r += 15, q++) { const n = Math.max(8, Math.round((TAU * r) / 34)); for (let i = 0; i < n; i++) { const a = ((i + (q % 2) * 0.5) / n) * TAU, k = 190 + ((i * 7 + q * 13) % 40); g.strokeStyle = `rgb(${k + 26},${k - 18},${k - 92})`; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.arc(c, c, r, a, a + (TAU / n) * 0.66); g.stroke(); g.strokeStyle = 'rgba(255,240,190,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, r + 3, a, a + (TAU / n) * 0.6); g.stroke() } }
      g.strokeStyle = 'rgba(190,46,36,.8)'; g.lineWidth = 15; for (const r of [c * 0.62, c * 0.9]) { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke() }
    })
    const top = this.add(mesh(new THREE.CircleGeometry(1.52, 80), mat('#ffffff', { rough: 0.8, map: weave }), 0, 0, 0)); top.rotation.x = -Math.PI / 2
    this.add(mesh(lathe([[1.36, G], [1.5, G + 0.02], [1.6, -0.02], [1.6, 0.05], [1.555, 0.075], [1.5, 0.05], [1.49, -0.01]], 80), mat('#b98a48', { rough: 0.75 })))
  }

  private makeSky() {
    // 山
    for (const [z, y, sc, s] of [[-58, 7.4, 0.13, 3], [-44, 3.7, 0.2, 8]] as const) {
      const sh = new THREE.Shape(), r = rng(s); sh.moveTo(-130, -12)
      for (let i = 0; i <= 104; i++) { const x = -130 + i * 2.5; sh.lineTo(x, y + 2.6 * Math.sin(i * sc * 1.7 + s) + 1.5 * Math.sin(i * sc * 3.9 + s * 2) + r() * 0.35) }
      sh.lineTo(130, -12)
      const m = new THREE.ShaderMaterial({ uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying vec2 p;uniform vec3 a,b;void main(){float h=smoothstep(-2.,9.,p.y);float n=fbm(p*vec2(.35,.9));gl_FragColor=vec4(mix(b,a,h*.8+.35*(n-.5))*(.9+.22*n),1.);}' })
      this.hills.push(m); this.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), m), 0, 0, z)
    }
    // 云：一团团棉花
    this.cloudM = mat('#ffffff', { rough: 1, glow: 0.22 })
    const R = rng(17)
    for (let i = 0; i < 9; i++) {
      const b = new Bits(), n = 5 + (i % 3)
      for (let q = 0; q < n; q++) { const t = q / (n - 1) - 0.5; b.put(new THREE.SphereGeometry(1, 12, 8), '#fff', t * 3.6, 0.35 * (1 - 4 * t * t) + R() * 0.2, (R() - 0.5) * 0.7, 0, 0, 0, 0.75 + 0.5 * (1 - 4 * t * t) + R() * 0.2, 0.5 + 0.5 * (1 - 4 * t * t), 0.7) }
      const o = mesh(b.geo(), this.cloudM, 0, 0, 0, false); this.add(o)
      this.clouds.push({ o, x: (i - 4) * 6.4 + (R() - 0.5) * 3, y: 4.6 + (i % 3) * 1.25 + R() * 0.5, s: 0.85 + R() * 0.7, sp: 0.1 + R() * 0.12 }); o.position.z = -27 - (i % 3) * 4
    }
    this.moonGlow = this.add(halo('#ffe9b8', 15, 0.7), -7.6, 5, -40)
    this.moon = this.add(new THREE.Mesh(new THREE.CircleGeometry(2.7, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { on: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy/2.7;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying vec2 p;uniform float on;void main(){float r=length(p);float n=fbm(p*2.6+4.)*.65+fbm(p*7.)*.35;vec3 c=vec3(1.35,1.2,.88)*(1.08-.34*smoothstep(.42,.64,n)-.15*r*r);gl_FragColor=vec4(c,on*smoothstep(1.,.97,r));}' })), -7.6, 5, -39.5)
    // 麻雀
    this.wing = this.many(new THREE.ConeGeometry(0.06, 0.3, 4), mat('#5a4330', { rough: 0.9 }), 36, false)
    for (let i = 0; i < 12; i++) this.birds.push({ x: 0, y: -9, z: 0, vx: 0, vy: 0, t: 9 })
  }

  private makeAutumn() {
    // 稻子：一丛七片叶、三个穗，成千丛一次画完，弯腰全在着色器里
    const b = new Bits(), R = rng(9), blade = (a: number, lean: number, h: number, w: number, ear: boolean) => {
      const g = new THREE.BufferGeometry(), p: number[] = [], u: number[] = [], q: number[] = [], n = 3, c = Math.cos(a), s = Math.sin(a)
      for (let i = 0; i <= n; i++) { const t = i / n, x = lean * t * t, y = h * (t - (ear ? 0.42 : 0.2) * lean * t * t * t), e = w * (ear ? (t > 0.62 ? 2.6 * Math.sin(Math.min(1, (t - 0.55) / 0.45) * 2.9) + 0.35 : 0.3) : 1 - t * 0.92); for (const k of [-1, 1]) { p.push(x * c - k * e * s, y, x * s + k * e * c); u.push(ear ? 1 : 0, t) } if (i < n) q.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(q); g.computeVertexNormals(); b.put(g, '#fff')
    }
    for (let i = 0; i < 6; i++) blade((i / 6) * TAU + R(), 0.2 + R() * 0.2, 0.6 + R() * 0.2, 0.02, false)
    for (let i = 0; i < 4; i++) blade((i / 4) * TAU + R(), 0.26 + R() * 0.14, 0.82 + R() * 0.12, 0.026, true)
    const g = b.geo(), at: [number, number, number, number][] = []
    for (let k = 0; at.length < 1750 && k < 40000; k++) {
      const a = Math.PI + R() * Math.PI, r = 4.3 + 10.5 * R() ** 1.25, x = Math.cos(a) * r, z = Math.sin(a) * r
      // 给小河、场院让地方
      const rz = x < 0 ? -8.2 + 1.3 * Math.sin((x + 1) * 0.42) * (x < -5 ? -1.6 : 1) : -8.2 + 0.7 * Math.sin(x * 0.6)
      if (z > -2.5 || Math.abs(z - rz) < 0.95) continue
      at.push([x, z, R() * TAU, 1.0 + R() * 0.4])
    }
    this.rice = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...SUN, uUp: { value: 0 }, uGold: { value: 0 }, uBeat: { value: 0 }, uAmp: { value: 0.2 }, uWave: { value: 9 } },
      vertexShader: LIT_HEAD + /* glsl */ `uniform float uUp,uGold,uBeat,uAmp,uWave;varying vec3 vc;varying float vz,vt,vd,ve;
void main(){vec4 o=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float h=fract(sin(dot(o.xz,vec2(12.98,78.2)))*43758.5);
 float up=uUp*smoothstep(-1.6,-2.8,o.z);vec3 p=(instanceMatrix*vec4(position*up,0.)).xyz;p.y*=.55+.45*uGold;
 // 风从左往右，一拍推一道浪；按中时从中间再荡开一圈
 float w=sin(o.x*.85+o.z*.35-uBeat*3.14159)*.5+.5;float k=w*w*w;float d=length(o.xz)-uWave*11.;float r=exp(-d*d*.35)*max(0.,1.-uWave*.7);
 float b=(uAmp*(k*1.2+.12*sin(uTime*2.6+h*20.))+.55*r)*uv.y*uv.y;vec2 dir=normalize(vec2(1.,.12)+normalize(o.xz)*r*2.);
 p.xz+=dir*b*.85*up;p.y-=b*b*.55*up+.0*h;
 vec4 q=viewMatrix*vec4(o.xyz+p,1.);vz=-q.z;vt=uv.y;ve=uv.x;vd=k*uAmp*1.6+r*.8;
 vec3 green=mix(vec3(.10,.26,.06),vec3(.42,.66,.16),uv.y),gold=mix(vec3(.34,.18,.03),mix(vec3(.86,.48,.07),vec3(1.,.60,.12),uv.x),uv.y);
 vc=mix(green,gold,clamp(uGold*1.35-.35*h,0.,1.))*(.84+.3*h);gl_Position=projectionMatrix*q;}`,
      fragmentShader: LIT_HEAD + /* glsl */ `varying vec3 vc;varying float vz,vt,vd,ve;void main(){vec3 n=normalize(vec3(.1,.85,.4));vec3 r=lit(vc,n)*(.36+.74*vt);r+=vc*uKey*(.12*vt*vt+.8*vd*vt);gl_FragColor=vec4(foggy(r,vz),1.);}`,
    })
    const f = this.many(g, this.rice, at.length, false); this.wheel.add(f)
    at.forEach(([x, z, a, s], i) => f.put(i, x, G, z, 0, a, 0, s)); f.flush()
    // 金黄的白杨、草垛、稻草人
    const put = (o: THREE.Object3D, x: number, z: number, d: number) => { o.position.set(x, G, z); this.wheel.add(o); this.autumn.push({ o, d }) }
    const tree = (s: number, tone: string[]) => { const t = new Bits(); t.bar('#d9d2c2', [0, 0, 0], [0.05, 1.6 * s, 0], 0.07 * s, 8); for (let i = 0; i < 46; i++) { const q = (i + 0.5) / 46, y = 0.85 + q * 2.6, w = 0.5 * Math.sin(0.35 + q * 2.65), a = i * 2.4, e = 0.24 + R() * 0.12; t.put(new THREE.SphereGeometry(1, 7, 5), tone[(R() * tone.length) | 0], Math.cos(a) * w * s, y * s, Math.sin(a) * w * s, 0, R() * 3, 0, e * s, e * 1.15 * s, e * s) } const m = t.mesh({ rough: 0.95 }); this.leaves.push(m.material); return m }
    const gold = ['#e8b23c', '#d99a2e', '#f0c65a'], lime = ['#9fb84a', '#c7bc4c', '#e0b844']
    put(tree(1.35, gold), -6.7, -9.4, 0); put(tree(1.05, lime), -8.2, -8.2, 0.1); put(tree(1.5, gold), 7.6, -10.6, 0.15); put(tree(1.1, lime), 9.1, -8.8, 0.05); put(tree(1.2, gold), 6.2, -12.2, 0.2); put(tree(1.2, lime), -10.5, -5, 0.1); put(tree(1.3, gold), 11.3, -4.4, 0.12)
    const hay = () => { const h = new Bits(); h.put(lathe([[0, 1.12], [0.12, 1.08], [0.34, 0.8], [0.52, 0.4], [0.56, 0.12], [0.5, 0], [0, 0]], 22), '#e3b553'); for (let i = 0; i < 60; i++) { const a = R() * TAU, y = 0.05 + R() * 0.85, r = 0.56 * (1 - y * 0.72); h.put(box(0.012, 0.22, 0.012, 0), R() < 0.5 ? '#f6d686' : '#b98a35', Math.cos(a) * r, y, Math.sin(a) * r, (R() - 0.5) * 0.7, 0, (R() - 0.5) * 0.7) } return h.mesh({ rough: 1 }) }
    put(hay(), -4.7, -4.1, 0.1); put(hay(), 5.15, -4.5, 0.15); put(hay(), 6.1, -3.7, 0.2)
    const s = new Bits(); s.bar('#8a6238', [0, 0, 0], [0, 1.45, 0], 0.035, 7); s.bar('#8a6238', [-0.6, 1.0, 0], [0.6, 1.06, 0], 0.028, 7); s.put(box(0.72, 0.55, 0.22, 0.08), '#3f6f9a', 0, 0.86, 0); s.put(box(0.3, 0.18, 0.18, 0.06), '#3f6f9a', -0.48, 1.02, 0); s.put(box(0.3, 0.18, 0.18, 0.06), '#3f6f9a', 0.48, 1.04, 0); s.put(new THREE.SphereGeometry(0.2, 16, 12), '#efd9a0', 0, 1.36, 0); s.put(lathe([[0.42, 0], [0.12, 0.2], [0, 0.24]], 20), '#d9a94a', 0, 1.46, 0); s.put(box(0.44, 0.09, 0.26, 0.04), '#c8342c', 0, 1.17, 0.02); s.put(box(0.1, 0.34, 0.04, 0.015), '#c8342c', 0.13, 1.0, 0.14); for (const e of [-0.07, 0.07]) s.put(box(0.03, 0.06, 0.02, 0.008), '#2a1c14', e, 1.38, 0.19)
    put(s.mesh({ rough: 0.9 }), -2.9, -5.9, 0.05)
  }

  /** 雪地里的村子。先搭在转盘朝着我们的这半边，转过去就立起来 */
  private makeVillage() {
    const facade = (glow: boolean) => (g: CanvasRenderingContext2D, w: number, h: number) => {
      const r = rng(5)
      if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h) } else {
        g.fillStyle = '#8e3d30'; g.fillRect(0, 0, w, h)
        for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -18 : 0; x < w; x += 36) { const k = r() * 34; g.fillStyle = `rgb(${158 + k},${70 + k * 0.6},${54 + k * 0.5})`; g.fillRect(x + 1.5, y + 1.5, 33, 13) }
        const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(40,18,20,.45)'); f.addColorStop(0.2, 'rgba(40,18,20,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h)
      }
      const win = (x: number) => {
        if (!glow) { g.fillStyle = '#e9e2d0'; g.fillRect(x - 12, 118, 254, 214); g.fillStyle = '#f4efe4'; g.fillRect(x - 22, 326, 274, 16) }
        const l = g.createRadialGradient(x + 115, 240, 20, x + 115, 230, 190); l.addColorStop(0, '#ffe2a0'); l.addColorStop(1, '#f08a34'); g.fillStyle = l; g.fillRect(x, 130, 230, 190)
        // 窗花
        g.fillStyle = glow ? '#4a0c08' : '#c8281f'; for (const [a, b] of [[57, 78], [172, 78]]) { g.save(); g.translate(x + a, 130 + b); g.beginPath(); for (let i = 0; i <= 48; i++) { const t = (i / 48) * TAU, q = 30 * (0.72 + 0.28 * Math.cos(t * 6)); g.lineTo(Math.cos(t) * q, Math.sin(t) * q) } g.fill(); g.fillStyle = glow ? '#ffd890' : '#ffd890'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(Math.cos((i / 6) * TAU) * 15, Math.sin((i / 6) * TAU) * 15, 5, 0, TAU); g.fill() } g.fillStyle = glow ? '#4a0c08' : '#c8281f'; g.restore() }
        g.fillStyle = glow ? '#000' : '#3f7a5c'; g.fillRect(x + 110, 130, 11, 190); g.fillRect(x, 246, 230, 9); g.fillRect(x, 130, 230, 7); g.fillRect(x, 313, 230, 7); g.fillRect(x, 130, 7, 190); g.fillRect(x + 223, 130, 7, 190)
      }
      win(70); win(724)
      if (!glow) {
        g.fillStyle = '#e9e2d0'; g.fillRect(428, 104, 168, 408); g.fillStyle = '#2f6b50'; g.fillRect(440, 116, 144, 396); g.fillStyle = '#3f8665'; g.fillRect(454, 132, 52, 360); g.fillRect(518, 132, 52, 360)
        g.fillStyle = '#c8281f'; g.fillRect(398, 128, 24, 330); g.fillRect(602, 128, 24, 330); g.fillRect(430, 72, 164, 26)
        g.save(); g.translate(512, 250); g.rotate(Math.PI / 4); g.fillRect(-45, -45, 90, 90); g.restore(); g.fillStyle = '#f6cf62'; g.font = fontAt('song', 62); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('song', '福'), 512, 252)
      }
    }
    this.front = mat('#ffffff', { rough: 0.9, map: paint(1024, 512, facade(false)) }); this.front.emissiveMap = paint(1024, 512, facade(true)); this.front.emissive = col('#ffffff'); this.front.emissiveIntensity = 0.3
    const put = (o: THREE.Object3D, x: number, z: number, d: number, ry = 0) => { o.position.set(-x, G, -z); o.rotation.y = Math.PI + ry; this.wheel.add(o); this.winter.push({ o, d }) }
    const house = () => {
      const b = new Bits(), o = new THREE.Group(), W = 3.3, H = 1.5, D = 1.7
      b.put(box(W, H, D, 0), '#96463a', 0, H / 2, -D / 2 - 0.01); b.put(box(W + 0.1, 0.2, D + 0.1, 0), '#8a8d8f', 0, 0.1, -D / 2)
      const tri = new THREE.Shape(); tri.moveTo(-D / 2 - 0.02, 0); tri.lineTo(0, 0.72); tri.lineTo(D / 2 + 0.02, 0); b.put(new THREE.ExtrudeGeometry(tri, { depth: W - 0.06, bevelEnabled: false }), '#96463a', -W / 2 + 0.03, H, -D / 2, 0, Math.PI / 2, 0)
      for (const s of [-1, 1]) { b.put(box(W + 0.4, 0.07, 1.26, 0), '#5d6470', 0, H + 0.33, -D / 2 + s * 0.5, s * 0.7); b.put(box(W + 0.46, 0.2, 1.22, 0.09, 2), '#f3f8ff', 0, H + 0.45, -D / 2 + s * 0.48, s * 0.7) }
      for (let i = 0; i < 15; i++) b.put(new THREE.ConeGeometry(0.022, 0.16 + (i * 7 % 5) * 0.05, 5), '#e3f1ff', -W / 2 + 0.1 + i * 0.222, H - 0.13 - (i * 7 % 5) * 0.02, 0.2, Math.PI)
      b.put(box(0.32, 0.75, 0.32, 0), '#8c4034', 1.0, H + 0.82, -D / 2 - 0.2); b.put(box(0.4, 0.1, 0.4, 0.04, 1), '#f3f8ff', 1.0, H + 1.22, -D / 2 - 0.2)
      // 房檐下挂的苞米和辣椒
      for (const x of [-1.52, -0.42, 0.42, 1.52]) for (let i = 0; i < 9; i++) b.put(new THREE.CylinderGeometry(0.022, 0.034, 0.15, 5), Math.abs(x) > 1 ? '#f2b52e' : '#d0281e', x + (i % 3 - 1) * 0.055, H - 0.2 - Math.floor(i / 3) * 0.13, 0.08 + (i % 2) * 0.03, 0, 0, (i % 3 - 1) * 0.5)
      o.add(b.mesh({ rough: 0.9 }), mesh(new THREE.PlaneGeometry(W, H), this.front, 0, H / 2, 0.005))
      return o
    }
    put(house(), -3.95, -5.4, 0, 0.4); put(house(), 4.3, -5.9, 0.12, -0.42); put(house(), -0.3, -9.6, 0.24, 0.05); put(house(), 9.2, -7.8, 0.3, -0.7); put(house(), -9.4, -6.6, 0.3, 0.75)
    // 白桦
    const R = rng(23), birch = () => {
      const b = new Bits(), grow = (x: number, y: number, z: number, a: number, e: number, l: number, w: number, d: number) => { const q: [number, number, number] = [x + Math.sin(a) * l, y + Math.cos(a) * l, z + e * l]; b.bar(d > 1 ? '#efeae0' : '#8d8580', [x, y, z], q, w, 6); if (d > 1) for (let i = 0; i < 4; i++) { const t = 0.12 + i * 0.22; b.put(box(w * 1.7, 0.03, w * 1.2, 0), '#3a3432', lerp(x, q[0], t), lerp(y, q[1], t), lerp(z, q[2], t) + w * 0.5) } if (d) for (let i = 0; i < 3; i++) grow(...q, a + (R() - 0.5) * 1.1, (R() - 0.5) * 0.6, l * 0.62, w * 0.55, d - 1) }
      grow(0, 0, 0, 0.05, 0, 1.5, 0.075, 3); return b.mesh({ rough: 0.85 })
    }
    for (const [x, z, d] of [[-6.6, -4.4, 0.1], [2.0, -8.2, 0.2], [6.7, -4.3, 0.15], [-2.4, -8.0, 0.3], [-7.6, -8.8, 0.3], [7.6, -9.6, 0.25]]) put(birch(), x, z, d, R() * 3)
    // 雪人、木栅栏
    const s = new Bits(); s.put(new THREE.SphereGeometry(0.42, 22, 16), '#f6faff', 0, 0.36, 0); s.put(new THREE.SphereGeometry(0.28, 22, 16), '#f6faff', 0, 0.92, 0); s.put(new THREE.ConeGeometry(0.045, 0.26, 10), '#e8792c', 0, 0.92, 0.36, Math.PI / 2); for (const e of [-0.1, 0.1]) s.put(new THREE.SphereGeometry(0.032, 8, 6), '#1c1a1c', e, 1.0, 0.25); s.put(new THREE.TorusGeometry(0.25, 0.06, 8, 24), '#c8342c', 0, 0.72, 0, Math.PI / 2); s.put(box(0.1, 0.32, 0.05, 0.02), '#c8342c', 0.12, 0.56, 0.32); s.put(lathe([[0.26, 0], [0.24, 0.26], [0, 0.26]], 18), '#c98a3c', 0, 1.12, 0); s.bar('#6b4a34', [0.3, 0.6, 0], [0.75, 0.9, 0.05], 0.02, 5); s.bar('#6b4a34', [-0.3, 0.6, 0], [-0.72, 0.8, 0.05], 0.02, 5)
    put(s.mesh({ rough: 0.9 }), 1.95, -4.5, 0.2, -0.2)
    const f = new Bits(); for (let i = 0; i < 40; i++) { const a = Math.PI * (0.04 + (i / 39) * 0.92), x = Math.cos(a) * 4.15, z = -Math.sin(a) * 4.15; if (Math.abs(x) < 1.4) continue; f.put(box(0.09, 0.52, 0.05, 0), '#8a6a4c', x, 0.24, z, 0, a - Math.PI / 2); f.put(box(0.11, 0.07, 0.09, 0.03, 1), '#f6faff', x, 0.52, z, 0, a - Math.PI / 2) }
    put(f.mesh({ rough: 1 }), 0, 0, 0.1)
    // 灯笼：杆子之间拉三道，房檐下也挂
    const w = new Bits(), pole = (x: number, z: number, h: number) => { w.bar('#6b4a34', [x, 0, z], [x, h, z], 0.04, 7); w.put(box(0.14, 0.09, 0.14, 0.04, 1), '#f6faff', x, h + 0.03, z) }
    const P: [number, number, number][] = [[-5.6, 2.75, -3.6], [-2.2, 3.15, -5.2], [2.4, 3.15, -5.3], [5.9, 2.75, -3.6]]
    for (const [x, h, z] of P) pole(x, z, h)
    for (let i = 0; i < 3; i++) { const a = P[i], b = P[i + 1]; w.put(wire(a, b, 0.34, 0.012), '#3a2a24'); for (let q = 0; q < 5; q++) { const t = (q + 0.5) / 5; this.lampAt.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.34 * 4 * t * (1 - t) - 0.2, lerp(a[2], b[2], t)]) } }
    const lanternRoot = new THREE.Group(); lanternRoot.add(w.mesh({ rough: 0.9 }))
    this.lampM = mat('#c8241a', { rough: 0.6, glow: 0.25, glowColor: '#ff2408' })
    this.lamps = this.many(lathe([[0.05, 0.16], [0.1, 0.15], [0.17, 0.08], [0.19, 0], [0.17, -0.08], [0.1, -0.15], [0.05, -0.16], [0.03, -0.17], [0.014, -0.34]], 16), this.lampM, this.lampAt.length, false); lanternRoot.add(this.lamps)
    put(lanternRoot, 0, 0, 0.35)
    for (const [x, y, z] of [[-2.9, 2.75, -6.4], [5.35, 2.75, -6.9], [0.7, 2.75, -10.6]]) { const q = new Smoke('#f1f3f8', 48, 0.12, 0.8, 0.95); this.add(q); this.smoke.push({ s: q, at: new THREE.Vector3(x, y, z) }) }
    for (const [x, y, z] of [[-3.4, 1.7, -3.4], [3.6, 1.7, -3.6]]) { const l = new THREE.PointLight('#ff8a40', 0, 8, 1.3); this.add(l, x, y, z); this.warm.push(l) }
  }

  /** 一年到头都在的：灶台大铁锅、一对大唢呐、碰杯的两只搪瓷缸 */
  private makeProps() {
    const b = new Bits(), X = -4.35, Z = -2.1
    b.put(box(1.36, 0.62, 1.0, 0.05), '#a5503f', X, G + 0.31, Z); b.put(box(1.46, 0.08, 1.1, 0.03), '#c9c2b2', X, G + 0.65, Z); for (let i = 0; i < 3; i++) for (let q = 0; q < 5; q++) b.put(box(0.24, 0.1, 0.02, 0), (i + q) % 2 ? '#b8604c' : '#94442f', X - 0.52 + q * 0.26, G + 0.14 + i * 0.16, Z + 0.505)
    b.put(box(0.36, 0.28, 0.02, 0), '#1a0d08', X, G + 0.2, Z + 0.515); b.put(lathe([[0, -0.1], [0.4, -0.02], [0.5, 0.14], [0.54, 0.15], [0.54, 0.18], [0.47, 0.17], [0.4, 0.06], [0, 0.0]], 32), '#2d2f33', X, G + 0.68, Z)
    b.put(new THREE.CircleGeometry(0.45, 28), '#cdb667', X, G + 0.81, Z, -Math.PI / 2); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.4 * Math.sqrt((i + 0.5) / 16); b.put(i % 3 ? new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12) : box(0.2, 0.03, 0.05, 0.01), i % 3 ? '#8c2f28' : '#e8dc9a', X + Math.cos(a) * r, G + 0.83, Z + Math.sin(a) * r, 0.2, a, 0.1) }
    for (const s of [-1, 1]) b.put(new THREE.TorusGeometry(0.09, 0.02, 6, 14), '#2d2f33', X + s * 0.6, G + 0.86, Z, Math.PI / 2)
    this.add(b.mesh({ rough: 0.8 })); this.add(this.stove, X, G + 0.3, Z + 0.9)
    this.steam = this.add(new Smoke('#ffffff', 40, 0.3, 0.8, 0.95))
    for (const s of [-1, 1]) {
      const o = new THREE.Group(), q = new Bits(); q.put(lathe([[0.02, 1.0], [0.035, 0.98], [0.04, 0.9], [0.055, 0.5], [0.07, 0.3], [0.08, 0.0], [0, 0]], 20), '#7a3620', 0, 0, 0); for (let i = 0; i < 7; i++) q.put(new THREE.TorusGeometry(0.052 + i * 0.003, 0.012, 6, 18), '#d9a640', 0, 0.86 - i * 0.12, 0, Math.PI / 2)
      const bell = new Bits(); bell.put(lathe([[0.075, 0], [0.085, -0.1], [0.12, -0.26], [0.2, -0.42], [0.36, -0.54], [0.38, -0.545], [0.36, -0.52], [0.19, -0.39], [0.1, -0.22], [0.06, 0]], 32), '#e8b545', 0, 0, 0)
      const bm = bell.mesh({ rough: 0.22, metal: 0.85, side: THREE.DoubleSide }); o.add(q.mesh({ rough: 0.4 }), bm, mesh(box(0.2, 0.34, 0.02, 0.006), mat('#d42a22', { rough: 0.8 }), 0.1, 0.22, 0.06)); o.userData.bell = bm
      this.add(o, 3.95 + (s > 0 ? 0.95 : 0), 0.95, -2.35 + (s > 0 ? 0.25 : 0)); o.rotation.set(-0.55, s * 0.25, 2.55 - s * 0.35); o.userData.r = o.rotation.z; this.horns.push(o)
    }
    const st = new Bits(); for (const x of [3.95, 4.9]) { st.bar('#6b4a34', [x - 0.3, G, -2.6], [x, 0.95, -2.35], 0.025, 6); st.bar('#6b4a34', [x + 0.3, G, -2.6], [x, 0.95, -2.35], 0.025, 6); st.bar('#6b4a34', [x, G, -2.0], [x, 0.95, -2.35], 0.025, 6) } this.add(st.mesh({ rough: 0.9 }))
    this.hornRing.position.set(4.4, 1.6, -1.9); this.hornRing.rotation.set(Math.PI / 2 - 0.4, 0, -0.5); this.add(this.hornRing)
    for (const s of [-1, 1]) {
      const o = new THREE.Group(), q = new Bits(); q.put(lathe([[0, 0], [0.26, 0], [0.28, 0.03], [0.28, 0.52], [0.3, 0.55], [0.27, 0.55], [0.26, 0.42], [0, 0.42]], 32), '#f6f3ea'); q.put(new THREE.TorusGeometry(0.29, 0.018, 8, 32), '#2f5fa0', 0, 0.55, 0, Math.PI / 2); q.put(new THREE.TorusGeometry(0.15, 0.03, 8, 22, Math.PI), '#f6f3ea', s * 0.27, 0.28, 0, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); q.put(new THREE.CylinderGeometry(0.265, 0.265, 0.02, 28), '#f0c56a', 0, 0.45, 0); q.put(heartGeo(0.11, 0.02), '#d42a22', 0, 0.27, 0.285)
      o.add(q.mesh({ rough: 0.35 })); o.visible = false; this.add(o); this.cups.push(o)
    }
  }

  private night(k: Tick) { return smooth(NIGHT[0], NIGHT[1], k.beat) }
  hit(j: Judge, combo: number, k: Tick) {
    if (j === 'miss') { this.hush = 1; this.buddies.flop(); return }
    if (j !== 'bad') { this.buddies.cheer(1.1); this.wok.cheer(j === 'perfect' ? 1 : 0.5, 0.9); this.plateUp[combo % 4] = 1; this.plateUp[(combo + 2) % 4] = 1 }
    if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.8, 0.5, 0.5, { speed: 1.7, up: 6.2 }); this.toss.burst(n, 2.9, 0.4, 0.6, { speed: 1.7, up: 5.8 }) }
    if (j !== 'perfect') return
    this.wave = 0
    const n = this.night(k), w = smooth(WIN[0], WIN[1], k.beat), big = Math.min(1, combo / 24)
    if (n > 0.6) {
      // 雪夜：放花
      const tone = [['#ff5a3c', '#ffd27a'], ['#ffd27a', '#fff3d0'], ['#7fe0b0', '#fff0c0'], ['#ff8aa0', '#ffe0c8']]
      for (let q = 0; q < 1 + Math.round(big * 2); q++) { const x = (Math.random() - 0.5) * 15, y = 3.4 + Math.random() * 1.5, c = tone[(Math.random() * 4) | 0].map(col); this.fire.emit(70 + big * 60, i => { const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - u * u), s = 4.6 * (i % 3 ? 1 : 0.6) * (0.92 + Math.random() * 0.16); return { x, y, z: -15, vx: Math.cos(a) * r * s, vy: u * s, vz: Math.sin(a) * r * s, life: 1.1 + Math.random() * 0.8, size: 1, color: c[i % 2] } }) }
    } else if (w > 0.5) for (const s of [-1, 1]) this.puff.burst(60 + big * 110, s * 2.6, G + 0.1, -2.4, { speed: 2.2, up: 3.4 + big * 2, life: 1.5, size: 1.4, spread: 1.4 })
    else { for (const s of [-1, 1]) this.grain.burst(26 + big * 60, s * 3, 0.2, -3, { speed: 1.6, up: 4.4 + big * 2, life: 1.7, size: 1.2, spread: 2.4 }); if (combo % 3 === 0) this.flock() }
    if (combo > 7) this.ribbon(6 + big * 12)
  }
  private flock() { this.birds.forEach((b, i) => { b.t = -i * 0.05; b.x = (i / 11 - 0.5) * 9; b.y = 0.5; b.z = -5.5 - (i % 3); b.vx = 1.2 + Math.random() * 1.4; b.vy = 1.5 + Math.random() }) }
  private ribbon(n: number) { const c = ['#e0342c', '#2f9a62', '#f2b52e', '#e8708a'].map(col); for (const s of [-1, 1]) this.silk.emit(n / 2, i => ({ x: s * (1.6 + Math.random() * 2.4), y: 0.6, z: -1.4, vx: s * (Math.random() - 0.3), vy: 3 + Math.random() * 1.6, vz: 0.2, life: 1.8 + Math.random(), size: 1, color: c[i % 4] })) }

  cue(n: string, k: Tick) {
    this.b[n]?.go()
    if (n === 'wheat') { this.wave = 0; if (k.beat < WIN[0]) this.flock() }
    if (n === 'soil') this.dirt.burst(44, 0, G, -1.9, { speed: 3, up: 4, life: 1.4, size: 1.3, spread: 5 })
    if (n === 'yangko') this.ribbon(60)
    if (n === 'suona') for (let i = 0; i < 3; i++) this.hornRing.go('#ffd877', 1.0 + i * 0.6, 0.8 + i * 0.25, 1.2, 0.02 + i * 0.01)
    if (n === 'love' || n === 'home') this.love.burst(n === 'love' ? 26 : 14, 0, 1.3, -1.3, { speed: 2, up: 1.6, life: 2.2, size: 1.1, spread: 2.6 })
  }
  update(k: Tick) {
    const st = this.st, dt = k.dt, v: Record<string, number> = {}
    st.crew.root.position.y = G
    for (const q in this.b) v[q] = this.b[q].step(dt)
    this.feast(k, Math.max(v.food, v.kang))
    this.wave += dt; this.hush = damp(this.hush, 0, 0.7, dt)
    const w = smooth(WIN[0], WIN[1], k.beat), n = smooth(NIGHT[0], NIGHT[1], k.beat), hush = this.hush
    if (v.yangko > 0 || n > 0.5) this.root.userData.crew = 8; else delete this.root.userData.crew
    // 光
    const [, d, e] = this.c, mix = (o: THREE.Color, a: readonly string[]) => o.set(a[DAY]).lerp(d.set(a[SNOW]), w).lerp(d.set(a[DARK]), n), num = (a: readonly number[]) => lerp(lerp(a[0], a[1], w), a[2], n)
    mix(st.key.color, LIGHT.key.map(q => q[0])); st.key.intensity = num(LIGHT.key.map(q => q[1])) * (1 - 0.35 * hush)
    mix(st.rim.color, LIGHT.rim.map(q => q[0])); st.rim.intensity = num(LIGHT.rim.map(q => q[1]))
    mix(st.fill.color, LIGHT.sky); mix(st.fill.groundColor, LIGHT.low); st.fill.intensity = num(LIGHT.fill); st.scene.environmentIntensity = num(LIGHT.env)
    const fog = st.scene.fog as THREE.Fog; mix(fog.color, LIGHT.fog); fog.near = lerp(14, 11, w); fog.far = lerp(64, 46, w)
    SUN.uKey.value.copy(st.key.color).multiplyScalar(st.key.intensity / Math.PI); SUN.uTop.value.copy(st.fill.color).multiplyScalar(st.fill.intensity / Math.PI); SUN.uLow.value.copy(st.fill.groundColor).multiplyScalar(st.fill.intensity / Math.PI); SUN.uFog.value.copy(fog.color); SUN.uFogAt.value.set(fog.near, fog.far)
    st.grade.bloom = lerp(0.42, 0.62, n); st.grade.exposure = lerp(0.98, 1.12, n)
    this.hills.forEach((m, i) => { mix(m.uniforms.a.value, LIGHT.hill.map(q => q[1 - i])); m.uniforms.b.value.copy(fog.color) })
    mix(this.cloudM.color, LIGHT.cloud); mix(this.cloudM.emissive, LIGHT.cloud)
    // 转盘
    this.wheel.rotation.y = Math.PI * inOut((k.beat - WIN[0] - 4) / (WIN[1] - WIN[0] - 6)) + 0.03 * Math.sin(k.beat * Math.PI * 0.125) * (1 - w)
    this.soil.uSnow.value = w; this.soil.uShine.value = 0.35 + 0.9 * k.high + 2.4 * v.river
    this.ripe = smooth(4, 66, k.beat)
    // 春天叶子是绿的，跟着稻子一起黄
    for (const m of this.leaves) m.color.setRGB(lerp(0.36, 1, this.ripe), lerp(0.86, 1, this.ripe), lerp(0.5, 1, this.ripe))
    const u = this.rice.uniforms
    u.uUp.value = out(clamp((k.beat + 6) / 10)) * (1 - smooth(WIN[0], WIN[0] + 12, k.beat)) * (1 + 0.28 * v.roots); u.uGold.value = this.ripe; u.uBeat.value = k.beat; u.uWave.value = this.wave
    u.uAmp.value = damp(u.uAmp.value, (0.16 + 0.24 * k.energy + 0.05 * k.fever + 0.35 * v.wheat) * (1 - 0.7 * hush), 3, dt)
    for (const { o, d } of this.autumn) { const q = out(clamp((k.beat + 8) / 10 - d)) * (1 - smooth(WIN[0] + d * 20, WIN[0] + 10 + d * 20, k.beat)); o.visible = q > 0.01; o.scale.set(1, q * (1 + 0.03 * k.kick + 0.12 * v.roots), 1); o.rotation.z = 0.025 * Math.sin(k.beat * Math.PI + d * 30) }
    for (const { o, d } of this.winter) { const q = back(clamp((k.beat - WIN[1] + 20) / 12 - d)); o.visible = q > 0.01 && k.beat > WIN[0] + 14; o.scale.set(1, Math.max(0.001, q * (1 + 0.012 * k.kick)), 1) }
    // 村子的灯
    const on = w * (0.35 + 0.65 * n), glow = Math.max(on, v.home * w, v.kang * w)
    this.front.emissiveIntensity = lerp(0.3, 1.5, on) + 0.9 * v.kang + 0.7 * v.home + 0.25 * k.kick * n
    this.lampM.emissiveIntensity = 0.2 + (n * (0.95 + 0.6 * k.kick * (0.5 + k.fever * 0.2)) + 0.4 * w) * (1 - 0.7 * hush) + v.home
    this.lampAt.forEach(([x, y, z], i) => this.lamps.put(i, x, y + 0.02 * Math.sin(k.beat * Math.PI + i), z, 0, 0, 0.16 * Math.sin(k.beat * Math.PI * 0.5 + i * 0.8), 1 + 0.06 * n * k.kick)); this.lamps.flush()
    for (const l of this.warm) l.intensity = (glow * 5 + n * 5 + 3 * v.home * w) * (0.9 + 0.2 * k.kick) * (1 - 0.6 * hush)
    for (const { s, at } of this.smoke) { s.visible = w > 0.95; s.u.on.value = 0.75; s.shape((t, o) => o.set(at.x + t * 1.1 * (1 + t) + 0.16 * t * Math.sin(t * 7 - k.now * 1.4 + at.x), at.y + t * 2.3, at.z)); (s.u.c.value as THREE.Color).set('#eef1f7').lerp(e.set('#7488b4'), n * 0.8) }
    // 雪
    const snow = Math.max(w * (0.55 + 0.2 * k.energy), v.snowfall); this.snow.forEach(q => { q.show = snow; q.vel.set(-0.35 - 0.5 * k.energy, -0.95 - 0.5 * v.snowfall, 0) }); this.chaff.show = (1 - w) * this.ripe * (1 - v.snowfall)
    // 云和月亮
    this.clouds.forEach((q, i) => { q.x += q.sp * dt * (1 + 3 * v.clouds); if (q.x > 32) q.x = -32; const s = q.s * (1 - 0.62 * n) * (1 + 0.035 * k.kick * k.energy + 0.35 * v.clouds); q.o.position.x = q.x; q.o.position.y = q.y + 0.12 * Math.sin(k.beat * Math.PI * 0.5 + i) - 0.5 * v.clouds; q.o.scale.set(s, s, s) })
    const mo = Math.max(n, v.moon * 0.6); (this.moon.material as THREE.ShaderMaterial).uniforms.on.value = mo; haloOn(this.moonGlow, mo * (0.8 + 0.2 * k.kick) * (n > 0.3 ? 1 : 0.5)); this.moon.position.y = this.moonGlow.position.y = lerp(2.6, 6.0, out(mo)); this.moon.visible = this.moonGlow.visible = mo > 0.01
    // 灶、唢呐、碰杯
    this.steam.u.on.value = 0.5 + 0.5 * v.food + 0.3 * w; this.steam.shape((t, o) => o.set(-4.35 + 0.22 * t * Math.sin(t * 6 - k.now * 1.6) + 0.3 * t * t, G + 0.86 + t * (1.3 + 0.9 * v.food), -2.1))
    this.stove.intensity = 1.6 + 1.4 * k.kick + 5 * Math.max(v.food, v.kang) + 2 * n
    this.horns.forEach((o, i) => { const q = v.suona, p = 1 + (0.05 + 0.2 * q) * k.kick + 0.12 * q; (o.userData.bell as THREE.Mesh).scale.set(p, 1, p); o.rotation.z = o.userData.r + 0.07 * Math.sin(k.beat * Math.PI + i * Math.PI) * (0.3 + k.energy) - 0.35 * q * (i ? 1 : -1) * 0.4 })
    this.hornRing.update(dt)
    const t = v.toast, hitT = this.b.toast.t - 0.35
    this.cups.forEach((o, i) => { o.visible = t > 0.01; const s = i ? 1 : -1, near = out(clamp(this.b.toast.t / 0.35)), bump = hitT > 0 ? 0.07 * Math.sin(hitT * 26) * hitEnv(hitT, 6) : 0; o.position.set(s * (lerp(2.6, 0.42, near) + Math.abs(bump) + (1 - t) * 1.6), 2.05 - (1 - near) * 0.8 + 0.25 * t, -1.1); o.rotation.z = s * lerp(-0.1, 0.3, near); o.scale.setScalar(1.15 * out(t)) })
    if (hitT > 0 && hitT - dt <= 0) this.grain.burst(40, 0, 2.6, -1.0, { speed: 1.8, up: 2.6, life: 1.1, size: 1.1, spread: 0.3 })
    // 麻雀
    this.birds.forEach((b, i) => { b.t += dt; if (b.t > 0 && b.t < 4) { b.x += b.vx * dt; b.y += b.vy * dt * (1.2 - b.t * 0.2); b.z -= 0.6 * dt } const on = b.t > 0 && b.t < 4 ? 1 : 0.0001, f = Math.sin(b.t * 26 + i); this.wing.put(i * 3, b.x, b.y, b.z, 0, 0, -Math.PI / 2, on); for (const s of [0, 1]) this.wing.put(i * 3 + 1 + s, b.x - 0.02, b.y + 0.06 * f, b.z + (s ? 0.13 : -0.13), (s ? 1 : -1) * (Math.PI / 2 + 0.7 * f), 0, 0, on, on, on * 0.35) }); this.wing.flush()
  }
}
