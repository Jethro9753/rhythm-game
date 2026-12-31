import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, dumplingBuddy, plateGeo, Toss } from '../food'
import { bake, Drift, grain, Spray, SUN } from '../fx'
import { box, clamp, col, damp, fontAt, hitEnv, ink, lerp, mat, mesh, NOISE, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Bits, lathe } from './parts'

type G = CanvasRenderingContext2D
const INK = '#17161a', PAPER = '#efe8da', SEAL = '#c8291f'

/** 画成剪影的家伙什：唱到哪样，哪样飞过去 */
const THINGS: Record<string, (g: G, w: number) => void> = {
  shovel(g, w) { g.lineWidth = w * 0.045; g.beginPath(); g.moveTo(w * 0.5, w * 0.06); g.lineTo(w * 0.5, w * 0.62); g.stroke(); g.beginPath(); g.moveTo(w * 0.4, w * 0.06); g.lineTo(w * 0.6, w * 0.06); g.stroke(); g.beginPath(); g.moveTo(w * 0.32, w * 0.56); g.lineTo(w * 0.68, w * 0.56); g.quadraticCurveTo(w * 0.7, w * 0.82, w * 0.5, w * 0.95); g.quadraticCurveTo(w * 0.3, w * 0.82, w * 0.32, w * 0.56); g.fill() },
  fist(g, w) { for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(w * (0.2 + i * 0.145), w * (0.24 + (i === 0 || i === 3 ? 0.03 : 0)), w * 0.135, w * 0.3, w * 0.06); g.fill() } g.beginPath(); g.roundRect(w * 0.2, w * 0.42, w * 0.57, w * 0.34, w * 0.09); g.fill(); g.beginPath(); g.roundRect(w * 0.14, w * 0.48, w * 0.36, w * 0.14, w * 0.07); g.fill(); g.fillRect(w * 0.3, w * 0.74, w * 0.38, w * 0.22) },
  ball(g, w) { g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, TAU); g.fill(); g.fillStyle = PAPER; const p = (x: number, y: number, r: number, a: number) => { g.beginPath(); for (let i = 0; i < 5; i++) { const t = a + (i * TAU) / 5; g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r) } g.closePath(); g.fill() }; for (let i = 0; i < 5; i++) { const t = -Math.PI / 2 + (i * TAU) / 5 + 0.63; p(w / 2 + Math.cos(t) * w * 0.25, w / 2 + Math.sin(t) * w * 0.25, w * 0.115, t) } },
  chicken(g, w) { g.beginPath(); g.ellipse(w * 0.46, w * 0.56, w * 0.32, w * 0.24, -0.25, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w * 0.24, w * 0.42, w * 0.15, w * 0.13, 0.4, 0, TAU); g.fill(); g.lineWidth = w * 0.07; g.beginPath(); g.moveTo(w * 0.66, w * 0.5); g.lineTo(w * 0.88, w * 0.3); g.stroke(); g.beginPath(); g.arc(w * 0.9, w * 0.26, w * 0.05, 0, TAU); g.arc(w * 0.94, w * 0.32, w * 0.05, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w * 0.66, w * 0.5, w * 0.16, w * 0.12, -0.7, 0, TAU); g.fill(); g.strokeStyle = PAPER; g.lineWidth = w * 0.014; g.beginPath(); g.arc(w * 0.44, w * 0.56, w * 0.16, 0.3, 2.2); g.stroke() },
  bottle(g, w) { g.beginPath(); g.roundRect(w * 0.36, w * 0.36, w * 0.28, w * 0.58, w * 0.05); g.fill(); g.beginPath(); g.moveTo(w * 0.36, w * 0.42); g.quadraticCurveTo(w * 0.38, w * 0.3, w * 0.45, w * 0.26); g.lineTo(w * 0.45, w * 0.08); g.lineTo(w * 0.55, w * 0.08); g.lineTo(w * 0.55, w * 0.26); g.quadraticCurveTo(w * 0.62, w * 0.3, w * 0.64, w * 0.42); g.fill(); g.fillStyle = PAPER; g.fillRect(w * 0.4, w * 0.52, w * 0.2, w * 0.24); g.fillStyle = SEAL; g.font = fontAt('brush', w * 0.17); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('brush', '酒'), w * 0.5, w * 0.645) },
}
const WORDS: Record<string, [string, keyof typeof THINGS | '']> = {
  shovel: [ink('wild', '铁岭'), 'shovel'], punch: [ink('wild', '佳木斯'), 'fist'], throw: [ink('wild', '哈尔滨'), ''], trip: [ink('wild', '长春'), ''], football: [ink('wild', '大连'), 'ball'],
  judo: [ink('wild', '锦州'), ''], chicken: [ink('wild', '沟帮子'), 'chicken'], wine: [ink('wild', '四平'), 'bottle'], pass: [ink('wild', '山海关'), ''], temples: [ink('wild', '少林武当'), ''], drunk: [ink('wild', '醉拳'), 'bottle'], jianghu: [ink('wild', '江湖'), ''], stance: [ink('wild', '马步'), ''], horse: [ink('wild', '抡'), ''],
}

/** 东北武术：一张大宣纸，远山是墨，太阳是朱砂。整场只有主角和太阳有颜色。
 *  唱到哪个地方，那地方的绝活就用毛笔写出来，家伙什飞过去 */
export class S10 extends Set {
  look: Look = {
    sky: ['#e9e1d0', '#f1ebde', '#f5f0e6'], skyMid: 0.1,
    skyExtra: /* glsl */ `c*=.975+.05*h21(floor(d.xy*vec2(420.,900.)));`,
    keys: { base: '#2a282e', ink: '#f6f0e4', dim: 0.12 },
    fog: ['#f3eee3', 11, 34],
    key: ['#fff7ea', 2.7, [-0.45, 0.9, 0.75]],
    rim: ['#ffffff', 1.3, [0.5, 0.6, -1]],
    fill: ['#f4eee2', '#b9b0a2', 1.75],
    env: 0.35,
    grade: { exposure: 0.98, contrast: 1.05, sat: 1.02, bloom: 0.12, vignette: 0.2, grain: 0.035, focus: 6.6, range: 5, blur: 0.35 },
    cam: { el: 0.085, dist: 7.3, y: 1.1, fov: 32 },
    crew: ['#25242a', '#3a383d', '#1c1b20', '#4b484b'], floor: -0.3,
    combo: { color: '#1d1b1f', hot: '#c8291f', at: [-0.55, 1.75, -2.2], size: 0.155, shade: 0 },
    ring: '#ff8f6a',
    moves: { easy: ['fist', 'kick', 'groove', 'step', 'twist'], hot: ['fist', 'spin', 'kick', 'copter', 'mill', 'head', 'drunk', 'jack'] },
  }
  private hills: THREE.Mesh[] = []
  private sun!: THREE.Mesh
  private floor!: THREE.ShaderMaterial
  private splats: { m: THREE.Mesh; t: number; life: number }[] = []
  private strokes: { m: THREE.Mesh; t: number; life: number }[] = []
  private sign!: { m: THREE.Mesh; g: G; tex: THREE.CanvasTexture; t: number; side: number }
  private things: Record<string, THREE.Mesh> = {}
  private fly: { m: THREE.Mesh; t: number; side: number } | null = null
  private drops!: Spray
  private petals!: Drift
  private ringT = 0
  private pines: THREE.Mesh[] = []
  private side = 1
  private r = rng(17)
  private shouts: THREE.Texture[] = []; private roar!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private roarT = 9; private roarAt = 0
  private monks!: Buddies; private jars!: Many; private jarUp = [0, 0, 0, 0, 0]; private smoked!: THREE.Mesh; private smokedUp = 0; private toss!: Toss; private birds!: Many; private flock = 99; private bam: THREE.Group[] = []
  /** 练武场：左边酒坛子，右边一盘熏鸡架，两溜扎红头巾的饺子武僧；按中一下，身后甩一个大字 */
  private dojo() {
    for (const c of [ink('wild', '嘿'), ink('wild', '哈'), ink('wild', '打'), ink('wild', '中'), ink('wild', '好'), ink('wild', '服')]) this.shouts.push(paint(512, 512, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#fff'; g.font = fontAt('wild', 470); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c, w / 2, w * 0.53) }, { srgb: false }))
    this.roar = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { map: { value: this.shouts[0] }, t: { value: 9 }, c: { value: col(INK) } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + /* glsl */ `varying vec2 u;uniform sampler2D map;uniform float t;uniform vec3 c;void main(){float q=0.;vec2 j=vec2(fbm(u*9.)-.5,fbm(u*9.+7.)-.5);q=max(texture2D(map,u).a,.55*texture2D(map,u+j*.05*min(t*3.,1.)).a);float dry=smoothstep(.25,.6,fbm(vec2(u.x*5.,u.y*31.))+.35);float show=smoothstep(0.,.12,min(t*7.,1.4)-u.x-(1.-u.y)*.3);gl_FragColor=vec4(c,q*dry*show*smoothstep(1.5,.7,t));}` })))
    this.roar.visible = false; this.roar.renderOrder = -1
    // 饺子武僧：扎红头巾
    const b = new Bits().put(dumplingBuddy(), null).put(new THREE.TorusGeometry(0.205, 0.02, 6, 26, Math.PI), '#c8291f', 0, 0.272, 0.02, -Math.PI / 2 + 0.25, 0, 0, 1.55, 1.0, 1).put(box(0.09, 0.022, 0.03, 0.008), '#c8291f', 0.34, 0.26, -0.02, 0, 0.5, -0.5).put(box(0.08, 0.022, 0.03, 0.008), '#a81f18', 0.35, 0.235, -0.03, 0, 0.7, -0.9)
    this.monks = this.add(new Buddies([[-2.15, 1.15], [-3.0, 0.75], [-3.85, 0.3], [2.1, 1.2], [3.85, 0.45], [4.5, -0.15]].map(([x, z], i) => ({ x, y: -0.3, z, s: 0.5, yaw: -Math.sign(x) * 0.35, late: (i % 3) * 0.25 })), { geo: b.geo() }))
    // 酒坛子
    const j = new Bits().put(lathe([[0, 0], [0.2, 0], [0.33, 0.14], [0.37, 0.3], [0.33, 0.46], [0.2, 0.56], [0.17, 0.6], [0.21, 0.64], [0.2, 0.67], [0, 0.67]], 32), '#2b2a2f').put(new THREE.SphereGeometry(0.2, 18, 10, 0, TAU, 0, Math.PI / 2), '#b3241b', 0, 0.655, 0, 0, 0, 0, 1.05, 0.45, 1.05).put(new THREE.TorusGeometry(0.195, 0.018, 6, 26), '#e8dfcb', 0, 0.63, 0, Math.PI / 2)
    const jm = mat('#ffffff', { rough: 0.28 }); jm.vertexColors = true; this.jars = this.many(j.geo(), jm, 5)
    const lab = paint(128, 128, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#c8291f'; g.save(); g.translate(w / 2, w / 2); g.rotate(Math.PI / 4); g.fillRect(-42, -42, 84, 84); g.restore(); g.fillStyle = '#f3ead8'; g.font = fontAt('wild', 62); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('wild', '酒'), w / 2, w * 0.53) })
    this.tags = this.many(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshStandardMaterial({ map: lab, transparent: true, roughness: 0.8, depthWrite: false }), 5, false)
    const g = this.add(new THREE.Group(), 2.95, -0.3, 0.9), p = dish(plateGeo(), 1.45, { rough: 0.2 }); this.smoked = dish(chickenRack({ fine: true }), 1.0, { rough: 0.24 }); g.add(p, this.smoked)
    // 墨竹：一节一节的竿，叶子成把往下垂，画在纸片上
    const bam = (seed: number) => paint(768, 1024, (g, w, h) => {
      const r = rng(seed); g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.fillStyle = g.strokeStyle = INK
      for (const [x0, lean, wide, tone] of [[0.3, 0.16, 26, 0.9], [0.44, 0.05, 17, 0.55], [0.18, 0.2, 13, 0.35]]) for (let i = 0; i < 8; i++) {
        const y = h - i * h * 0.125, y2 = y - h * 0.118, x = (t: number) => w * (x0 + lean * (1 - t / h) ** 1.5); g.globalAlpha = tone; g.beginPath(); g.moveTo(x(y) - wide / 2, y); g.quadraticCurveTo(x(y) - wide * 0.38, (y + y2) / 2, x(y2) - wide / 2, y2); g.lineTo(x(y2) + wide / 2, y2); g.quadraticCurveTo(x(y) + wide * 0.38, (y + y2) / 2, x(y) + wide / 2, y); g.fill()
        g.globalAlpha = tone * 0.9; g.lineWidth = 5; g.beginPath(); g.moveTo(x(y2) - wide * 0.7, y2 - 4); g.quadraticCurveTo(x(y2), y2 - 11, x(y2) + wide * 0.7, y2 - 3); g.stroke()
        if (i < 2) continue
        const s = i % 2 ? 1 : -1, tx = x(y2) + s * (70 + r() * 90), ty = y2 - 40 + r() * 40; g.lineWidth = 4; g.beginPath(); g.moveTo(x(y2), y2); g.lineTo(tx, ty); g.stroke()
        for (let q = 0; q < 9; q++) { const a = Math.PI / 2 + (q - 4) * 0.27 + (r() - 0.5) * 0.3 - s * 0.25, l = 95 + r() * 75, ox = tx + (r() - 0.5) * 60, oy = ty + (r() - 0.5) * 34; g.save(); g.translate(ox, oy); g.rotate(a); g.globalAlpha = tone * (0.45 + r() * 0.55); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.34, -13 - r() * 7, l, 0); g.quadraticCurveTo(l * 0.34, 11 + r() * 6, 0, 0); g.fill(); g.restore() }
      }
    })
    for (const s of [-1, 1]) { const q = this.add(new THREE.Group(), s * 5.7, -0.5, -1.7), m = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 5.5).translate(0, 2.75, 0), new THREE.MeshBasicMaterial({ map: bam(s + 6), transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.scale.x = -s; m.renderOrder = -1; q.add(m); this.bam.push(q) }
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.1, 0.5, 0.12, -0.12, 0, 0, 0.12, -0.5, 0.12, -0.12, 0, 0, -0.1], 3)); wing.computeVertexNormals(); this.birds = this.many(wing, new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide, fog: false }), 18, false)
    this.toss = this.add(new Toss([[dumpling(), 0.36, 0.72], [chickenRack(), 0.44, 0.28]], { floor: -0.28 }))
  }
  private tags!: Many
  private yell(red: boolean) { this.roarAt++; this.roarT = 0; const u = this.roar.material.uniforms, s = this.roarAt % 2 ? 1 : -1; u.map.value = this.shouts[this.roarAt % this.shouts.length]; u.c.value.set(red ? SEAL : INK); this.roar.visible = true; this.roar.position.set(s * 2.15, 2.15, -3.5); this.roar.rotation.z = -s * 0.12 }
  chorus() { this.yell(true); this.flock = 0; this.monks.cheer(1.7); this.jarUp.fill(1); this.toss.burst(30, 0, 0.6, -2.4, { speed: 4.4, up: 6.6, life: 2.2, spread: 3 }); for (let i = 0; i < 3; i++) this.stroke(i === 1) }
  fever(l: number) { this.flock = 0; if (l >= 3) { this.toss.rain(24); this.yell(true) } }
  private spar(k: Tick) {
    this.monks.step(k); this.roarT += k.dt; const q = this.roarT; this.roar.visible = q < 1.5; this.roar.material.uniforms.t.value = q; this.roar.scale.setScalar(3.3 * (1 + 0.9 * hitEnv(q, 13)) * (1 + 0.04 * k.kick) + 0.25 * q)
    const spot = [[-2.75, 0, 0.0], [-3.5, 0, -0.25], [-3.1, 0, 0.55], [-3.12, 0.6, -0.08], [-4.3, 0, -0.1]]
    spot.forEach(([x, y, z], i) => { this.jarUp[i] = damp(this.jarUp[i], 0, 3.4, k.dt); const up = Math.sin(Math.PI * Math.min(1, this.jarUp[i])) * 0.75 + 0.07 * Math.abs(Math.sin(k.beat * Math.PI + i * 1.57)) * k.energy, r = 0.12 * Math.sin(k.beat * Math.PI + i) * k.energy; this.jars.put(i, x, -0.3 + y + up, z, 0, 0, r, 0.95); this.tags.put(i, x - 0.32 * Math.sin(r), -0.3 + y + up + 0.3, z + 0.345, -0.05, 0, r, 0.95) }); this.jars.flush(); this.tags.flush()
    this.smokedUp = damp(this.smokedUp, 0, 3.2, k.dt); this.smoked.position.y = 0.06 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy + 0.8 * Math.sin(Math.PI * Math.min(1, this.smokedUp)) ** 0.8; this.smoked.rotation.set(0, -0.4 + this.smokedUp * TAU, 0.1 * Math.sin(k.beat * Math.PI) * k.energy)
    this.bam.forEach((b, i) => { b.rotation.z = 0.02 * (i ? 1 : -1) + 0.022 * Math.sin(k.beat * Math.PI * 0.5 + i) + 0.05 * k.hit * Math.sin(k.now * 16) })
    this.flock += k.dt; const f = this.flock / 5; this.birds.visible = f < 1; if (f < 1) { for (let i = 0; i < 18; i++) { const u = f * 1.3 - i * 0.017; this.birds.put(i, lerp(-13, 13, u) + (i % 5) * 0.5, 4.0 + 0.8 * Math.sin(u * 5 + i * 0.4) + (i % 4) * 0.32, -8 - (i % 3), 0, 1.57, 0.5 * Math.sin(k.now * 11 + i), 0.72, 0.72 * (1 + 1.6 * Math.sin(k.now * 11 + i)), 0.72) } this.birds.flush() }
  }

  build() {
    this.dojo()
    const gl = this.st.gl.renderer
    // 太阳：一笔朱砂
    const sun = bake(gl, 512, 512, /* glsl */ `void main(){vec2 s=u*2.-1.;float r=length(s)/.86;float e=fbm(s*5.)*.17+fbm(s*1.2)*.1;float k=smoothstep(1.,.93,r+e-.1);float dry=smoothstep(.3,.62,fbm(vec2(s.x*3.,s.y*17.))+.3*k);gl_FragColor=vec4(vec3(.80,.13,.075),k*(.78+.22*dry));}`)
    this.sun = this.add(new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), new THREE.MeshBasicMaterial({ map: sun, transparent: true, depthWrite: false, fog: false })), 9.6, 9.4, -34); this.sun.renderOrder = -8
    // 远山，一层比一层淡
    const hill = (z: number, w: number, h: number, y: number, seed: number, dark: number, amp: number) => {
      const map = bake(gl, 2048, 512, /* glsl */ `
float ridge(float x){float s=0.,a=.55,f=1.;for(int i=0;i<5;i++){float n=vn(vec2(x*f+${seed.toFixed(1)}*7.,${seed.toFixed(1)}+float(i)*3.));s+=a*(1.-abs(n*2.-1.));a*=.48;f*=2.05;}return s;}
void main(){float x=u.x*${(w * 0.16).toFixed(2)};float h=.16+${amp.toFixed(2)}*ridge(x);float e=fbm(vec2(x*30.,u.y*40.))*.012;float d=h-u.y;float in_=smoothstep(-.004,.006,d+e);
float depth=exp(-max(d,0.)*${(7.5 - 3 * dark).toFixed(2)});float cun=smoothstep(.42,.68,fbm(vec2(x*13.+u.y*9.,u.y*26.-x*5.)));
float a=in_*(depth*(.50+.50*cun)+.10*exp(-max(d,0.)*2.));a*=smoothstep(.0,.16,u.y)*${dark.toFixed(2)};gl_FragColor=vec4(.075,.073,.085,clamp(a,0.,1.));}`)
      const p = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })), 0, y, z); p.renderOrder = -7 - z * -0.05
      this.hills.push(p)
    }
    hill(-30, 74, 19, -2.6, 1.7, 0.34, 0.52); hill(-22, 58, 13, -2.4, 4.1, 0.52, 0.5); hill(-15, 46, 8, -1.9, 7.7, 0.8, 0.42)
    // 纸地面，中间一个毛笔圈，跟着小节一圈圈写
    const noise = grain(gl)
    const ground = new THREE.ShaderMaterial({
      uniforms: { ...SUN, map: { value: noise } },
      vertexShader: 'varying vec3 w;varying float vz;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 q=viewMatrix*vec4(w,1.);vz=-q.z;gl_Position=projectionMatrix*q;}',
      fragmentShader: /* glsl */ `varying vec3 w;varying float vz;uniform sampler2D map;uniform vec3 uFog;uniform vec2 uFogAt;void main(){vec2 p=w.xz;float n=texture2D(map,p*.42).g*.6+texture2D(map,p*vec2(.05,1.1)).g*.4;vec3 c=vec3(.93,.90,.835)*(.95+.09*n);float r=length(p);c=mix(c,vec3(.45,.44,.46),smoothstep(.60,.44,texture2D(map,p*.045+.3).b+.012*r)*smoothstep(2.4,6.,r)*.22);c*=1.-smoothstep(2.35,1.5,r)*.32;gl_FragColor=vec4(mix(c,uFog,smoothstep(uFogAt.x*.75,uFogAt.y*.8,vz)),1.);}`,
    })
    const f = this.add(new THREE.Mesh(new THREE.PlaneGeometry(80, 60), ground), 0, -0.3, -12); f.rotation.x = -Math.PI / 2
    this.floor = new THREE.ShaderMaterial({
      uniforms: { map: { value: noise }, prog: { value: 0 }, fade: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: /* glsl */ `varying vec2 p;uniform sampler2D map;uniform float prog,fade;void main(){float r=length(p),a=atan(p.x,p.y)/6.2832+.5;float th=.33+.10*sin(a*6.28+1.)+.05*texture2D(map,vec2(a*.8,.3)).b;float R=2.95+.10*sin(a*12.56+.6);float k=(r-R)/th;
float body=smoothstep(1.,.86,abs(k)+(texture2D(map,vec2(a*2.1,k*.13)).r-.5)*.7);float dry=smoothstep(.30,.62,texture2D(map,vec2(k*.42,a*.16)).g+.62-a*.95);float show=smoothstep(prog+.004,prog-.012,a);gl_FragColor=vec4(.082,.078,.09,body*mix(1.,dry,smoothstep(.2,.95,a))*show*fade*.94);}`,
    })
    const enso = this.add(new THREE.Mesh(new THREE.RingGeometry(2.35, 3.6, 96, 1), this.floor), 0, -0.296, 0); enso.rotation.x = -Math.PI / 2; enso.renderOrder = -3
    const sh = this.add(new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.ShadowMaterial({ opacity: 0.26, color: '#2b2530' })), 0, -0.292, 0); sh.rotation.x = -Math.PI / 2; sh.receiveShadow = true
    // 砚台当舞台
    const stone = mat('#232127', { rough: 0.42 })
    this.add(mesh(new THREE.CylinderGeometry(1.56, 1.66, 0.3, 80), stone, 0, -0.15, 0))
    const rim = this.add(mesh(new THREE.TorusGeometry(1.5, 0.05, 12, 80), mat('#2e2b32', { rough: 0.35 }), 0, 0.0, 0)); rim.rotation.x = Math.PI / 2
    this.add(mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.02, 80), mat('#1a191d', { rough: 0.16 }), 0, -0.005, 0))
    // 两边的松树，画在纸片上
    const pine = (seed: number) => paint(1024, 1024, (g, w) => {
      const r = rng(seed); g.clearRect(0, 0, w, w); g.strokeStyle = INK; g.lineCap = 'round'
      const limb = (x: number, y: number, a: number, l: number, t: number, d: number) => {
        const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l
        for (let i = 0; i < 5; i++) { g.globalAlpha = 0.35 + r() * 0.5; g.lineWidth = t * (0.35 + r() * 0.5); g.beginPath(); g.moveTo(x + (r() - 0.5) * t, y + (r() - 0.5) * t); g.quadraticCurveTo((x + nx) / 2 + (r() - 0.5) * l * 0.25, (y + ny) / 2 + (r() - 0.5) * l * 0.25, nx, ny); g.stroke() }
        if (d > 0) for (let i = 0; i < 2; i++) limb(nx, ny, a + (r() - 0.5) * 1.5, l * (0.6 + r() * 0.2), t * 0.62, d - 1)
        if (d < 3) for (let c = 0; c < 4 - d; c++) { const cx = nx + (r() - 0.5) * 80, cy = ny + (r() - 0.5) * 34; for (let i = 0; i < 60; i++) { const b = Math.PI + r() * Math.PI, q = 34 + r() * 34; g.globalAlpha = 0.25 + r() * 0.5; g.lineWidth = 1.4 + r() * 1.6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(b) * q, cy + Math.sin(b) * q * 0.62); g.stroke() } }
      }
      limb(w * 0.18, w * 1.0, -1.35, 210, 58, 4); limb(w * 0.24, w * 0.62, -0.5, 170, 30, 3)
    })
    for (const [x, z, s, flip, seed] of [[-6.6, -4.2, 6.6, 1, 5], [7.2, -5.6, 6.2, -1, 23]]) { const m = new THREE.MeshBasicMaterial({ map: pine(seed), transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide }); const p = this.add(new THREE.Mesh(new THREE.PlaneGeometry(s, s), m), x, -0.4 + s / 2, z); p.scale.x = flip; p.renderOrder = -1; this.pines.push(p) }
    // 墨点、笔触
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { t: { value: 1 }, s: { value: i * 3.7 }, c: { value: col(INK) } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + /* glsl */ `varying vec2 p;uniform float t,s;uniform vec3 c;void main(){float g=1.-pow(1.-min(t*5.,1.),3.);float r=length(p),a=atan(p.y,p.x);float n=fbm(vec2(cos(a),sin(a))*2.3+s)*.75+fbm(vec2(cos(a),sin(a))*7.+s)*.25;float e=g*(.16+.62*n*n*1.5);float k=smoothstep(e,e-.03,r);
for(int i=0;i<9;i++){vec2 q=h22(vec2(float(i)*1.7+s,s*2.3))*2.-1.;q*=.92*g;float z=.012+.05*h11(float(i)+s)*(1.-length(q));k=max(k,smoothstep(z,z-.012,length(p-q)));}
float in_=.80+.20*fbm(p*5.+s);gl_FragColor=vec4(c,k*in_*smoothstep(1.,.55,t));}` }))
      m.visible = false; m.renderOrder = -2; this.root.add(m); this.splats.push({ m, t: 9, life: 1 })
    }
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { t: { value: 1 }, s: { value: i * 5.3 }, c: { value: col(INK) } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + /* glsl */ `varying vec2 u;uniform float t,s;uniform vec3 c;void main(){float x=u.x,y=(u.y-.5)*2.;float g=1.-pow(1.-min(t*3.6,1.),3.);y+=.22*sin(x*3.+s);float w=.62*smoothstep(0.,.08,x)*(1.-.45*x);float b=smoothstep(w,w-.12,abs(y)+(vn(vec2(x*26.,y*3.+s))-.5)*.16);float dry=smoothstep(.30,.62,vn(vec2(y*22.+s,x*2.2))+.95-x*1.05);float k=b*dry*smoothstep(g,g-.05,x);gl_FragColor=vec4(c,k*.9*smoothstep(1.,.6,t));}` }))
      m.visible = false; m.renderOrder = -2; this.root.add(m); this.strokes.push({ m, t: 9, life: 1 })
    }
    // 写字的那张
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8
    const sm = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, t: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + /* glsl */ `varying vec2 u;uniform sampler2D map;uniform float t;void main(){vec4 q=texture2D(map,u);float g=min(t*1.5,1.)*1.2;float w=smoothstep(g,g-.10,(1.-u.y)+(fbm(u*7.)-.5)*.14);float dry=.72+.28*smoothstep(.34,.6,fbm(vec2(u.x*10.,u.y*48.)));gl_FragColor=vec4(q.rgb/max(q.a,.01),q.a*w*dry*smoothstep(1.,.86,t/4.2));}` })
    const s = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.0), sm)); s.visible = false; s.renderOrder = -1
    this.sign = { m: s, g: c.getContext('2d')!, tex, t: 9, side: 1 }
    for (const [k, draw] of Object.entries(THINGS)) { const t = paint(512, 512, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round'; draw(g, w) }); const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3, fog: false }))); m.visible = false; this.things[k] = m }
    this.drops = this.add(new Spray(new THREE.SphereGeometry(0.05, 10, 8), INK, { n: 260, gravity: 9, drag: 0.5, spin: 1, floor: -0.28 }))
    this.petals = this.drift(new Drift({ n: 42, shape: 'petal', color: ['#c8291f', '#a81f18', '#d94a34'], box: [13, 6, 8], at: [0, -0.3, -1], vel: [-0.55, -0.42, 0.1], size: 0.055, sway: 0.4, tumble: true, seed: 9 }))
  }
  private splat(x: number, y: number, z: number, s: number, life = 2.2, red = false) {
    const q = this.splats.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a)); q.t = 0; q.life = life; q.m.visible = true; q.m.position.set(x, y, z); q.m.scale.setScalar(s)
    const u = (q.m.material as THREE.ShaderMaterial).uniforms; u.s.value = this.r() * 90; u.c.value.set(red ? SEAL : INK)
  }
  private stroke(red = false) {
    const q = this.strokes.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a)); q.t = 0; q.life = 1.5; q.m.visible = true
    this.side *= -1; q.m.position.set(this.side * 1.0, 1.5 + this.r() * 1.1, -4.6); q.m.rotation.z = this.side > 0 ? Math.PI + (this.r() - 0.5) * 0.7 : (this.r() - 0.5) * 0.7; q.m.scale.set(8.5, 1.5 + this.r() * 0.8, 1)
    const u = (q.m.material as THREE.ShaderMaterial).uniforms; u.s.value = this.r() * 50; u.c.value.set(red ? SEAL : INK)
  }
  private write(t: string) {
    const { g, tex } = this.sign, n = t.length, z = Math.min(400, 960 / n)
    g.clearRect(0, 0, 512, 1024); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = fontAt('wild', z * 1.04)
    ;[...t].forEach((c, i) => g.fillText(c, 230, z * (i + 0.52)))
    g.fillStyle = SEAL; g.beginPath(); g.roundRect(400, Math.min(900, z * n - 86), 84, 84, 10); g.fill(); g.fillStyle = PAPER; g.font = fontAt('brush', 62); g.fillText(ink('brush', '蹦'), 442, Math.min(900, z * n - 86) + 44)
    tex.needsUpdate = true
    this.sign.side *= -1; this.sign.t = 0; this.sign.m.visible = true; this.sign.m.position.set(this.sign.side * 2.75, 1.86, -2.9)
  }
  cue(n: string, k: Tick) {
    const w = WORDS[n]
    if (w) { this.write(w[0]); if (w[1]) { if (this.fly) this.fly.m.visible = false; const m = this.things[w[1]]; m.visible = true; this.fly = { m, t: 0, side: this.sign.side } } this.splat(this.sign.side * 3.1, 2.2, -3.4, 3.2, 1.8) }
    if (n === 'eye' || n === 'bow' || n === 'bully' || n === 'road') this.stroke(n === 'eye')
    if (n === 'throw' || n === 'trip' || n === 'judo') this.st.shot({ az: this.side * 0.5, el: -0.02, zoom: 0.9, y: 0.05, roll: this.side * 0.09, fov: 0 }, 3)
    void k
  }
  hit(j: Judge, combo: number) {
    if (j === 'miss') this.monks.flop(); else if (j !== 'bad') { this.monks.cheer(1.1); this.jarUp[combo % 5] = 1; this.jarUp[(combo * 3 + 1) % 5] = 1; this.smokedUp = 1 }
    if (j === 'perfect') { this.yell(combo % 5 === 0); const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -2.8, 0, 0.6, { speed: 1.8, up: 6 }); this.toss.burst(n, 2.8, 0, 0.7, { speed: 1.8, up: 6 }) }
    if (j === 'miss') { this.floor.uniforms.fade.value = 0.12; for (let i = 0; i < 3; i++) this.splat((this.r() - 0.5) * 6, 0.4 + this.r(), -3.6, 1.2, 1.2); return }
    const p = j === 'perfect'
    this.splat((this.r() < 0.5 ? -1 : 1) * (1.6 + this.r() * 2.8), 1.1 + this.r() * 2, -3.8, (p ? 2.4 : 1.3) + Math.min(3, combo * 0.1), 2.4, p && combo % 5 === 0)
    if (p) { this.stroke(combo % 8 === 0); this.drops.burst(10 + Math.min(34, combo * 2), 0, 0.12, 0.2, { speed: 2.6, up: 4.2, life: 1.3, size: 1.1 }); if (combo > 9) this.splat((this.r() - 0.5) * 7, 2 + this.r(), -5, 4 + this.r() * 2, 2.6) }
  }
  update(k: Tick) {
    this.spar(k)
    this.ringT = (k.beat / 4) % 1
    const u = this.floor.uniforms
    u.prog.value = k.beat < 0 ? 0 : clamp(out(this.ringT * 1.15) * 1.02); u.fade.value = damp(u.fade.value as number, 1, 0.8, k.dt)
    this.hills.forEach((m, i) => { m.scale.y = 1 + k.low * (0.5 + 0.5 * k.energy) * (i + 1) * (0.6 + k.fever * 0.4) * 0.016 })
    this.sun.scale.setScalar(1 + 0.02 * k.kick * k.energy + 0.05 * k.hit)
    for (const l of [this.splats, this.strokes]) for (const q of l) if (q.m.visible) { q.t += k.dt; const v = q.t / q.life; if (v >= 1) q.m.visible = false; (q.m.material as THREE.ShaderMaterial).uniforms.t.value = v }
    const s = this.sign
    if (s.m.visible) { s.t += k.dt; (s.m.material as THREE.ShaderMaterial).uniforms.t.value = s.t; s.m.scale.setScalar(1 + 0.03 * k.kick); if (s.t > 4.2) s.m.visible = false }
    if (this.fly) {
      const f = this.fly; f.t += k.dt
      const v = f.t / 1.25
      f.m.position.set(lerp(f.side * 3.4, -f.side * 3.8, smooth(0, 1, v)), 1.5 + 1.5 * Math.sin(Math.PI * v), lerp(-2.6, 0.6, v)); f.m.rotation.z = -f.side * v * 7.5; f.m.scale.setScalar(0.9 + 0.7 * Math.sin(Math.PI * v))
      if (v >= 1) { this.splat(f.m.position.x, 1.4, -1.2, 1.6, 1.1); f.m.visible = false; this.fly = null }
    }
    this.pines.forEach((p, i) => { p.rotation.z = 0.012 * Math.sin(k.beat * Math.PI * 0.5 + i) + 0.01 * k.kick * (i ? -1 : 1) })
    this.petals.vel.set(-0.55 - k.fever * 0.35 - k.hit * 1.2, -0.42, 0.1); this.petals.show = 0.35 + 0.16 * k.fever
    void box; void hitEnv
  }
}
