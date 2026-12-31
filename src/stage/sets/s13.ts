import * as THREE from 'three'
import type { Judge } from '../../core/types'
import { BLACK_CLOTH, floral, peony, RED_CLOTH } from '../cloth'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, pile, steam, stickyBun, Toss, Wok } from '../food'
import { Drift, grain, halo, haloOn, Spray, SUN } from '../fx'
import { back, box, clamp, col, damp, flat, hitEnv, lerp, mat, mesh, paint, place, rng, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'

interface Flower { x: number; y: number; z: number; s: number; rx: number; ry: number; tone: number; open: number; seed: number }
const LAYERS = [{ n: 5, r: 0.02, len: 0.36, a: 1.32 }, { n: 6, r: 0.03, len: 0.52, a: 1.02 }, { n: 7, r: 0.04, len: 0.7, a: 0.72 }, { n: 8, r: 0.05, len: 0.88, a: 0.44 }, { n: 9, r: 0.06, len: 1.0, a: 0.2 }]
const PETALS = LAYERS.reduce((a, l) => a + l.n, 0)

/** 花瓣：根窄头宽，中间凹、边上翘 */
function petalGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 6, 7), p = g.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, t = p.getY(i) + 0.5, w = 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.86)), 0.62) * (0.55 + 0.55 * t), notch = 1 - 0.09 * Math.exp(-u * u * 14) * t
    p.setXYZ(i, u * w, t * notch, 0.16 * u * u * (0.4 + t) + 0.2 * t * t - 0.05 * Math.sin(u * 9) * t * t)
    const k = 0.5 + 0.5 * Math.pow(t, 0.9) + 0.1 * Math.abs(u) * t
    c.set([Math.min(1, k * 1.05), Math.min(1, k * k * 1.05), Math.min(1, k * k * 1.03)], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals()
  return g
}
function leafGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 4, 6), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = p.getY(i) + 0.5; p.setXYZ(i, u * 0.26 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), t, 0.1 * Math.abs(u) - 0.22 * t * t) }
  g.computeVertexNormals(); return g
}

/** 一呼嗨儿那呼嗨儿：东北大花布铺满地，跟着鼓点起浪；身后一面大铜锣，周围牡丹一层层开；
 *  唱到扯红布，两条红绸从地上卷起来绕着场子飞 */
export class S13 extends Set {
  look: Look = {
    sky: ['#12080b', '#2a0f17', '#4a1522'], skyMid: 0.1,
    fog: ['#2a0e16', 11, 30],
    key: ['#fff0dc', 2.7, [-0.28, 0.85, 1]],
    rim: ['#ffb27a', 2.6, [0.7, 0.55, -0.9]],
    fill: ['#ffc9cf', '#8a3a48', 1.45],
    env: 0.62,
    grade: { exposure: 1.02, contrast: 1.1, sat: 1.0, lo: '#fff2f0', bloom: 0.42, focus: 6.8, range: 3.6, blur: 0.6 },
    cam: { el: 0.12, dist: 7.3, y: 1.12, fov: 32 },
    crew: ['#1f6b4a', '#e9d8bf', '#b3182f', '#d9a441'], floor: -0.36,
    rig: { colors: ['#ffcf7a', '#ff6a7a', '#ffe9c0'], y: 6.8, z: -2.7, power: 0.36 },
    combo: { color: '#8f1026', hot: '#c20f2c', edge: '#fff0cc', at: [0, 1.62, -2.72], size: 0.15, shade: 0 },
    ring: '#ffcf7a',
    moves: { easy: ['yangko', 'step', 'wave', 'groove', 'twist', 'clap'], hot: ['yangko', 'flower', 'spin', 'guitar', 'pump', 'jack', 'copter', 'shake', 'slide', 'cossack'] },
  }
  private flowers: Flower[] = []
  private petal!: Many; private stamen!: Many; private leaf!: Many; private hank!: Many; private strip!: Many; private crate!: Many
  private gong = new THREE.Group()
  private brass!: THREE.MeshStandardMaterial
  private gongT = 9; private gongA = 0
  private cloth!: Record<string, THREE.IUniform>
  private silk: Record<string, THREE.IUniform>[] = []
  private silkWant = 0.3
  private glow!: THREE.Mesh
  private burst!: Spray; private coins!: Spray
  private pad!: THREE.Group
  private bloomUp = 0.35
  private stripT = 9; private crateT = 99
  private tips: THREE.Mesh[] = []; private tipT = 9
  private B = new THREE.Matrix4()
  private wok = new Wok(14); private buns = new THREE.Group(); private roast!: THREE.Mesh; private roastUp = 0; private buddies!: Buddies; private toss!: Toss; private amp = 0.4
  /** 花布上支起大铁锅，对面一盘粘豆包和鸡架，都坐在布上，跟着浪起伏 */
  private kitchen() {
    this.wok.position.set(-2.95, -0.42, 0.4); this.wok.scale.setScalar(0.8); this.add(this.wok); this.drift(steam(-2.95, 0.25, 0.35, 1.3, 1.8, 32))
    const red = new THREE.MeshPhysicalMaterial({ color: '#9c1624', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }); this.buns.add(mesh(new THREE.CylinderGeometry(0.98, 0.86, 0.16, 48), red, 0, 0.08, 0)); const t = mesh(new THREE.TorusGeometry(0.97, 0.03, 8, 60), mat('#d9a441', { rough: 0.3, metal: 0.85 }), 0, 0.16, 0); t.rotation.x = Math.PI / 2; this.buns.add(t)
    const p = pile(stickyBun(), 9, 0.46, 0.62, { y: 0.17 }); this.buns.add(p); this.roast = dish(chickenRack({ fine: true }), 0.92, { rough: 0.26 }); this.buns.add(this.roast); this.buns.position.set(3.0, -0.4, 0.7); this.add(this.buns)
    this.buddies = this.add(new Buddies([{ x: -1.95, z: 1.2, s: 0.44, yaw: 0.3 }, { x: 1.95, z: 1.25, s: 0.44, yaw: -0.3 }, { x: 4.4, z: 0, s: 0.46, yaw: -0.5 }, { x: -4.6, z: 0.1, s: 0.46, yaw: 0.5 }]))
    this.toss = this.add(new Toss([[dumpling(), 0.34, 0.6], [stickyBun(), 0.3, 0.18], [chickenRack(), 0.44, 0.22]], { floor: -0.36 }))
  }
  /** 这一处的花布现在鼓多高 */
  private swell(x: number, z: number, b: number) { const r = Math.hypot(x, z - 2.5 + 2.5), q = clamp((r - 1.55) / 0.95); return Math.sin(TAU * (r * 0.42 - b)) * Math.exp(-Math.max(r - 1.7, 0) * 0.26) * q * q * (3 - 2 * q) * this.amp * 0.17 }
  chorus() { this.wok.cheer(1.6, 5); this.silkWant = 1; this.gongT = 0; this.gongA = 1.5; this.buddies.cheer(1.7); this.toss.burst(30, 0, 0.6, -2.4, { speed: 4.2, up: 7, life: 2.3, spread: 3 }); this.bloomUp = 1 }
  fever(l: number) { this.wok.cheer(1.3, 3); if (l >= 3) this.toss.rain(26) }
  private cook(k: Tick) {
    this.amp = damp(this.amp, 0.35 + 0.65 * k.energy + 0.1 * k.fever, 3, k.dt); this.wok.step(k); this.buddies.step(k)
    this.wok.position.y = -0.42 + this.swell(-2.95, 0.4, k.beat) + 0.02; this.wok.rotation.z = 0.03 * Math.sin(k.beat * TAU) * this.amp; this.buns.position.y = -0.4 + this.swell(3.0, 0.7, k.beat); this.buns.rotation.z = -0.04 * Math.sin(k.beat * TAU) * this.amp; this.buddies.position.y = -0.38 + this.swell(2.6, 1, k.beat)
    this.roastUp = damp(this.roastUp, 0, 3.2, k.dt); this.roast.position.y = 0.42 + 0.05 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy + 0.8 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8; this.roast.rotation.set(0, -0.4 + this.roastUp * TAU, 0.1 * Math.sin(k.beat * Math.PI) * k.energy)
  }

  build() {
    this.kitchen()
    const gl = this.st.gl.renderer, noise = grain(gl)
    // 花布地面
    const fm = new THREE.MeshStandardMaterial({ map: floral(RED_CLOTH, 2048, [5, 3.7]), roughness: 0.82, color: '#e9d6d2' })
    fm.onBeforeCompile = s => {
      this.cloth = s.uniforms.uB = { value: 0 } as never
      s.uniforms.uA = { value: 0 }; this.cloth = { b: s.uniforms.uB, a: s.uniforms.uA }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uB,uA;float hill(vec2 p){float r=length(p);float w=sin(6.2832*(r*.42-uB))*exp(-max(r-1.7,0.)*.26)*smoothstep(1.55,2.5,r)*uA;float f=.05*sin(p.x*1.1+p.y*.7)+.04*sin(p.x*2.3-p.y*1.7+1.)+.03*sin(p.y*3.1+p.x*.6);return w*.17+f*smoothstep(1.5,3.,r);}`)
        .replace('#include <beginnormal_vertex>', 'vec2 q_=position.xy;float e_=.06;vec3 objectNormal=normalize(vec3(hill(q_-vec2(e_,0.))-hill(q_+vec2(e_,0.)),hill(q_-vec2(0.,e_))-hill(q_+vec2(0.,e_)),2.*e_));')
        .replace('#include <begin_vertex>', 'vec3 transformed=vec3(position.xy,position.z+hill(position.xy));')
    }
    const g = this.add(new THREE.Mesh(new THREE.PlaneGeometry(27, 20, 150, 110), fm), 0, -0.42, -2.5); g.rotation.x = -Math.PI / 2; g.receiveShadow = true
    // 花布坐垫当舞台
    this.pad = this.add(new THREE.Group())
    const prof: [number, number][] = [[0, 0], [1.42, 0], [1.56, -0.03], [1.64, -0.12], [1.66, -0.22], [1.62, -0.33], [1.5, -0.4], [0, -0.42]]
    const pm = mat('#ffffff', { rough: 0.7, map: floral(BLACK_CLOTH, 1024, [6, 1]) }), top = mat('#ffffff', { rough: 0.75, map: floral(BLACK_CLOTH, 1024) })
    this.pad.add(mesh(new THREE.LatheGeometry(prof.slice(1, -1).reverse().map(p => new THREE.Vector2(...p)), 72), pm), (() => { const c = mesh(new THREE.CircleGeometry(1.5, 72), top, 0, -0.004, 0); c.rotation.x = -Math.PI / 2; return c })())
    const gold = mat('#d9a441', { rough: 0.35, metal: 0.8 })
    for (const [r, y] of [[1.55, -0.025], [1.57, -0.38]]) { const t = mesh(new THREE.TorusGeometry(r, 0.035, 10, 90), gold, 0, y, 0); t.rotation.x = Math.PI / 2; this.pad.add(t) }
    // 漆屏风
    const lac = new THREE.MeshPhysicalMaterial({ map: floral(BLACK_CLOTH, 1024, [0.62, 1.25]), roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.22, color: '#a59a94' }), frame = mat('#120a0c', { rough: 0.3 })
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 2.36, p = this.add(new THREE.Group(), x, 1.9, -7.4 + (i % 2) * 0.5); p.rotation.y = i % 2 ? 0.38 : -0.38; p.add(mesh(new THREE.PlaneGeometry(2.36, 5.2), lac), mesh(box(2.5, 0.12, 0.1, 0.03), gold, 0, 2.62, 0), mesh(box(0.1, 5.3, 0.12, 0.03), frame, -1.2, 0, 0), mesh(box(0.1, 5.3, 0.12, 0.03), frame, 1.2, 0, 0)) }
    // 大铜锣
    this.brass = new THREE.MeshStandardMaterial({ color: '#d9a548', metalness: 0.94, roughness: 0.42, roughnessMap: noise, bumpMap: noise, bumpScale: 2.2, emissive: '#ff9a2e', emissiveIntensity: 0 })
    const gp: [number, number][] = [[0, 0.2], [0.34, 0.19], [0.5, 0.1], [0.62, 0.045], [1.35, 0.02], [1.78, 0.0], [1.9, -0.05], [1.93, -0.22]]
    const disc = mesh(new THREE.LatheGeometry(gp.map(p => new THREE.Vector2(...p)).reverse(), 96), this.brass); disc.rotation.x = Math.PI / 2; this.gong.add(disc)
    for (const r of [0.66, 1.2, 1.72]) this.gong.add(mesh(new THREE.TorusGeometry(r, 0.014, 8, 90), mat('#8a5f22', { rough: 0.4, metal: 0.9 }), 0, 0, 0.045))
    disc.position.y = 0; const hang = this.add(new THREE.Group(), 0, 3.95, -3.5); this.gong.position.y = -2.2; hang.add(this.gong)
    const red = mat('#9c1624', { rough: 0.35 })
    for (const s of [-1, 1]) { this.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.7, 20), red, s * 2.35, 1.95, -3.5)); this.add(mesh(box(0.5, 0.26, 0.9, 0.08, 3), red, s * 2.35, -0.3, -3.5)); this.gong.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), mat('#e9d8bf'), s * 0.8, 1.98, 0)); this.add(mesh(new THREE.SphereGeometry(0.17, 18, 14), gold, s * 2.35, 4.4, -3.5)) }
    this.add(mesh(box(5.6, 0.24, 0.26, 0.09, 4), red, 0, 4.18, -3.5))
    this.glow = this.add(halo('#ff9a4a', 8, 0.5), 0, 1.75, -4.2)
    // 牡丹
    const spot: [number, number, number, number, number][] = [[-3.55, 0.75, -2.7, 1.25, 0], [3.6, 0.8, -2.7, 1.3, 1], [-4.75, 2.55, -4.2, 1.45, 1], [4.8, 2.6, -4.3, 1.4, 0], [-2.75, 3.15, -4.7, 0.95, 2], [2.8, 3.2, -4.7, 0.95, 2], [-6.4, 0.9, -3.9, 1.35, 2], [6.4, 0.95, -3.9, 1.3, 0], [-6.6, 3.7, -5.6, 1.2, 0], [6.7, 3.6, -5.6, 1.2, 1]]
    const R = rng(6)
    for (const [x, y, z, s, tone] of spot) this.flowers.push({ x, y, z, s, rx: -0.12 - y * 0.03 + (R() - 0.5) * 0.2, ry: -x * 0.09, tone, open: 0.3, seed: R() * 9 })
    const N = this.flowers.length, tones = [['#e8416c', '#ffb3c4'], ['#ffe6df', '#ffffff'], ['#f08a9c', '#ffe0d8']].map(t => t.map(col))
    const pmat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, sheen: 0.6, sheenRoughness: 0.5, sheenColor: '#ffd9d9' })
    this.petal = this.many(petalGeo(), pmat, N * PETALS); this.stamen = this.many(new THREE.SphereGeometry(0.5, 8, 6), mat('#f3c451', { rough: 0.5, glow: 0.35 }), N * 14, false)
    this.leaf = this.many(leafGeo(), mat('#17694a', { rough: 0.55, side: THREE.DoubleSide }), N * 7)
    this.flowers.forEach((f, i) => { let q = i * PETALS; LAYERS.forEach((l, j) => { for (let k = 0; k < l.n; k++) this.petal.tint(q++, tones[f.tone][0].clone().lerp(tones[f.tone][1], j / 4 * 0.75 + R() * 0.18)) }) })
    // 红绸：一整条在显卡里算
    for (const i of [0, 1]) {
      const u: Record<string, THREE.IUniform> = { ...SUN, t: { value: i * 40 }, grow: { value: 0.2 }, hi: { value: 0 }, id: { value: i }, a: { value: col(i ? '#c4152f' : '#d61f38') }, trim: { value: col('#f0bf55') } }
      const m = new THREE.ShaderMaterial({
        uniforms: u, side: THREE.DoubleSide,
        vertexShader: /* glsl */ `uniform float t,grow,hi,id;varying vec3 n_,w_;varying vec2 v_;varying float vz;
vec3 path(float s){float a=s*8.4*(id>.5?-1.:1.)+t*(id>.5?-1.:1.)*.9+id*3.1416;float r=2.55+.75*sin(s*5.+t*.7+id*2.)+.5*hi;float y=.12+(.35+1.75*s)*(.35+.65*grow)+.34*sin(s*9.-t*1.7+id)*(.4+grow);float fr=smoothstep(-.35,.75,cos(a));y=mix(y,-.12+.10*sin(s*11.-t*2.),fr);r+=fr*.5;return vec3(sin(a)*r,y,cos(a)*r*.82-.5);}
void main(){float s=uv.x*grow;vec3 p=path(s),q=path(s+.004),T=normalize(q-p),U=vec3(0,1,0);vec3 B=normalize(cross(T,U)),N=cross(B,T);float tw=.7*sin(s*13.-t*2.1+id)+.35;vec3 S=B*sin(tw)+N*cos(tw);float w=.27*smoothstep(0.,.05,uv.x)*(1.-.75*smoothstep(.9,1.,uv.x));vec3 P=p+S*(uv.y-.5)*2.*w+cross(T,S)*.05*sin(uv.y*9.+s*40.-t*4.);
n_=normalize(cross(T,S));w_=P;v_=uv;vec4 e=viewMatrix*vec4(P,1.);vz=-e.z;gl_Position=projectionMatrix*e;}`,
        fragmentShader: /* glsl */ `uniform vec3 uKey,uDir,uTop,uLow,uFog,a,trim;uniform vec2 uFogAt;varying vec3 n_,w_;varying vec2 v_;varying float vz;void main(){vec3 V=normalize(cameraPosition-w_),n=normalize(n_);if(dot(n,V)<0.)n=-n;float d=dot(n,uDir);vec3 H=normalize(uDir+V);float sp=pow(max(dot(n,H),0.),22.),f=pow(1.-max(dot(n,V),0.),3.);
vec3 c=mix(a,trim,smoothstep(.42,.45,abs(v_.y-.5)));vec3 r=c*(uKey*(max(d,0.)*.85+max(-d,0.)*.35+.08)+mix(uLow,uTop,n.y*.5+.5)*1.1)+uKey*vec3(1.,.72,.62)*sp*.85+c*f*.7;gl_FragColor=vec4(mix(r,uFog,smoothstep(uFogAt.x,uFogAt.y,vz)),1.);}`,
      })
      const o = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 220, 5), m)); o.frustumCulled = false; this.silk.push(u)
    }
    // 空中转的手绢
    const hk = paint(256, 256, (c, w) => { c.clearRect(0, 0, w, w); c.beginPath(); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; c.lineTo(w / 2 + Math.cos(a) * w * 0.5, w / 2 + Math.sin(a) * w * 0.5) } c.closePath(); c.fillStyle = '#c81e3a'; c.fill(); c.lineWidth = 16; c.strokeStyle = '#f2c14e'; c.stroke(); peony(c, w / 2, w / 2, w * 0.3, ['#e05a7c', '#f59db0', '#ffd6d6', '#fff0ea'], 2) })
    this.hank = this.many(new THREE.CircleGeometry(0.5, 8), new THREE.MeshStandardMaterial({ map: hk, side: THREE.DoubleSide, alphaTest: 0.4, roughness: 0.75 }), 14)
    // 五色飘带，跳大神时垂下来
    this.strip = this.many(new THREE.PlaneGeometry(0.2, 3.2, 1, 6).translate(0, -1.6, 0), mat('#ffffff', { rough: 0.7, side: THREE.DoubleSide }), 44)
    const five = ['#c81e3a', '#f0b93c', '#1f7a4d', '#f4ead8', '#2b5f8f'].map(col); for (let i = 0; i < 44; i++) this.strip.tint(i, five[i % 5])
    // 集装箱
    const rib = paint(512, 256, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const f = c.createLinearGradient(x, 0, x + 32, 0); f.addColorStop(0, 'rgba(0,0,0,.42)'); f.addColorStop(0.3, 'rgba(0,0,0,0)'); f.addColorStop(0.7, 'rgba(255,255,255,.2)'); f.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = f; c.fillRect(x, 0, 32, h) } })
    this.crate = this.many(box(2.3, 1.0, 1.0, 0.03, 1), mat('#ffffff', { rough: 0.6, map: rib }), 6); ['#b3182f', '#1f6b4a', '#d9a441', '#23506e', '#b3182f', '#1f6b4a'].forEach((c, i) => this.crate.tint(i, col(c)))
    // 三炷香
    for (const s of [-1, 1]) for (const d of [-1, 0, 1]) { this.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.3, 8), mat('#8a3b22', { rough: 0.9 }), s * 2.35 + d * 0.11, 0.42, -2.95)); const h = this.add(halo('#ff7a2e', 0.5, 2), s * 2.35 + d * 0.11, 1.09, -2.95); this.add(mesh(new THREE.SphereGeometry(0.026, 8, 6), flat('#ff8a3c', 4), s * 2.35 + d * 0.11, 1.08, -2.95, false)); this.tips.push(h) }
    this.burst = this.add(new Spray(petalGeo().scale(0.17, 0.17, 0.17), '#ffffff', { n: 420, gravity: 2.4, drag: 1.3, spin: 5, double: true, flutter: 0.5 }))
    this.coins = this.add(new Spray(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 18), '#f2b63c', { n: 260, gravity: 8, drag: 0.4, spin: 12, glow: 0.35, floor: -0.36 }))
    this.drift(new Drift({ n: 60, shape: 'petal', color: ['#e2486e', '#ffc6cf', '#fff0e6'], box: [15, 6, 9], at: [0, -0.4, -1.5], vel: [0.25, -0.5, 0.05], size: 0.06, sway: 0.5, tumble: true }))
  }
  private pinks = ['#e2486e', '#ff9db2', '#ffe3dc', '#f2b63c'].map(col)
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.bloomUp = -0.35; this.silkWant = 0.12; this.buddies.flop(); return }
    this.buddies.cheer(1.1); this.roastUp = 1; this.wok.cheer(j === 'perfect' ? 1 : 0.5, 0.9); if (j === 'perfect') { const n = 3 + Math.min(7, combo / 3); this.toss.burst(n, -3.0, 0.4, 0.4, { speed: 1.7, up: 6.4 }); this.toss.burst(n, 2.9, 0.2, 0.6, { speed: 1.7, up: 6 }) }
    this.gongT = 0; this.gongA = j === 'perfect' ? 1 : 0.35
    if (j === 'perfect') { this.bloomUp = Math.min(1, this.bloomUp + 0.25); this.burst.burst(26 + Math.min(70, combo * 4), 0, 0.5, -0.4, { speed: 3.4, up: 4.6, life: 2.6, size: 1.2, colors: this.pinks }); if (combo % 4 === 0) this.coins.burst(40, 0, 1.8, -3.1, { speed: 3, up: 3.4, life: 1.8, size: 1.1 }) }
  }
  cue(n: string) {
    if (n === 'wok') this.wok.cheer(1.8, 6)
    if (n === 'cloth') { this.silkWant = 1; this.silk.forEach(u => (u.grow.value = 0.08)) }
    if (n === 'shaman' || n === 'summon') this.stripT = 0
    if (n === 'boxes' || n === 'array') this.crateT = 0
    if (n === 'incense' || n === 'pray') this.tipT = 0
    if (n === 'money' || n === 'chant' || n === 'luck') this.coins.burst(70, 0, 2.2, -3.0, { speed: 3.4, up: 3.8, life: 2.2, size: 1.2 })
    if (n === 'sun' || n === 'lot') { this.gongT = 0; this.gongA = 1.3 }
    if (n === 'swing') this.silkWant = Math.max(this.silkWant, 0.75)
  }
  update(k: Tick) {
    const b = k.beat, B = this.B; this.cook(k)
    if (this.cloth) { this.cloth.b.value = b; this.cloth.a.value = damp(this.cloth.a.value as number, 0.35 + 0.65 * k.energy + 0.2 * k.fever * 0.5, 3, k.dt) }
    this.pad.scale.set(1 + 0.012 * k.kick, 1 - 0.09 * k.kick * (0.4 + k.energy), 1 + 0.012 * k.kick)
    // 锣
    this.gongT += k.dt; const g = this.gongA * Math.exp(-this.gongT * 1.7); this.gong.parent!.rotation.x = 0.13 * g * Math.cos(this.gongT * 9); this.gong.position.z = 0.02 * g * Math.sin(this.gongT * 70)
    this.brass.emissiveIntensity = 0.05 * k.fever + 0.55 * g; haloOn(this.glow, 0.22 + 0.13 * k.fever + 0.7 * g + 0.1 * k.kick)
    // 花：越热闹开得越大，每拍张一下
    this.bloomUp = damp(this.bloomUp, 0.28 + 0.12 * k.fever + 0.24 * k.energy, 0.7, k.dt)
    this.flowers.forEach((f, i) => {
      f.open = damp(f.open, clamp(this.bloomUp + 0.2 * k.kick * k.energy + 0.05 * Math.sin(k.now * 0.7 + f.seed), 0, 1.05), 8, k.dt)
      const o = f.open, sway = 0.05 * Math.sin(b * Math.PI * 0.5 + f.seed), s = f.s * (0.82 + 0.2 * o)
      place(B, f.x, f.y + 0.03 * Math.sin(b * Math.PI + f.seed), f.z, f.rx, f.ry + sway, sway * 1.4, s)
      let q = i * PETALS
      LAYERS.forEach((l, j) => { const a = lerp(1.42, l.a, o) - 0.0; for (let p = 0; p < l.n; p++) { const z = (p / l.n) * TAU + j * 0.55 + f.seed; rotateZ(this.petal, q++, B, z, l.r, (4 - j) * 0.03, a, l.len) } })
      for (let p = 0; p < 14; p++) { const a = p * 2.4, r = 0.035 * Math.sqrt(p); this.stamen.putIn(i * 14 + p, B, Math.cos(a) * r, Math.sin(a) * r, 0.2 + 0.06 * o, 0, 0, 0, 0.045) }
      for (let p = 0; p < 7; p++) { const a = (p / 7) * TAU + f.seed * 2; rotateZ(this.leaf, i * 7 + p, B, a, 0.42, -0.16, 0.06 + 0.05 * Math.sin(b * Math.PI + p), 1.02) }
    })
    this.petal.flush(); this.stamen.flush(); this.leaf.flush()
    // 绸子
    const want = k.part.kind === 'chorus' ? Math.max(this.silkWant, 0.62 + 0.09 * k.fever) : Math.min(this.silkWant, 0.42 + 0.1 * k.fever); this.silkWant = damp(this.silkWant, want, 0.8, k.dt)
    for (const u of this.silk) { (u.t.value as number) += k.dt * (0.8 + 1.1 * k.energy + 0.5 * k.fever * 0.5 + 1.6 * k.hit); u.grow.value = damp(u.grow.value as number, clamp(this.silkWant, 0.05, 1), 1.6, k.dt); u.hi.value = k.hit }
    // 手绢
    const nh = Math.round(3.4 * k.fever)
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, on = i < nh ? 1 : 0, a = b * 0.32 + i * 0.9; this.hank.put(i, s * (2.2 + 0.32 * i + 0.35 * Math.sin(a)), 1.9 + 1.3 * Math.sin(a * 1.3 + i) * 0.5 + (i % 5) * 0.3, -1.8 - (i % 4) * 0.5, -0.55, s * 0.35, s * b * TAU * 0.9, Math.max(0.0001, on * (0.72 + 0.1 * k.kick))) }
    this.hank.flush()
    // 飘带、箱子、香头
    this.stripT += k.dt; const sd = clamp(this.stripT * 2) * clamp((7 - this.stripT) * 1.5); this.strip.visible = sd > 0.001
    if (this.strip.visible) { for (let i = 0; i < 44; i++) { const x = (i - 21.5) * 0.29; this.strip.put(i, x, 5.6 - 1.4 * back(sd, 1.1), -2.35 - 0.1 * (i % 3), 0.08 * Math.sin(b * Math.PI + i), 0.25 * Math.sin(i * 3.1), 0.12 * Math.sin(b * Math.PI + i * 0.35) * (0.5 + k.energy), 1, 1, 1) } this.strip.flush() }
    this.crateT += k.dt; this.crate.visible = this.crateT < 9
    if (this.crate.visible) { for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, t = this.crateT - i * 0.16, d = clamp(t / 0.42), y = 6 * (1 - d * d) + 0.1 * Math.abs(Math.sin(Math.max(0, t - 0.42) * 14)) * Math.exp(-Math.max(0, t - 0.42) * 6), sink = Math.max(0, this.crateT - 7.6) * 1.6; this.crate.put(i, s * (5.0 + (i >> 1) * 0.12), 0.1 + (i >> 1) * 1.02 + y - sink, -1.9, 0, s * -0.22 + (i >> 1) * 0.08 * s, 0, t < 0 ? 0.0001 : 1) } this.crate.flush() }
    this.tipT += k.dt; for (const h of this.tips) haloOn(h, 0.6 + 0.35 * k.kick + 1.6 * hitEnv(this.tipT, 0.8))
  }
}
const QA = new THREE.Matrix4(), QB = new THREE.Matrix4()
/** 绕花心转 z 角，再往外挪、往里合 */
function rotateZ(m: Many, i: number, base: THREE.Matrix4, z: number, r: number, dz: number, a: number, s: number) {
  QA.makeRotationZ(z).premultiply(base); QB.makeRotationX(a).setPosition(0, r, dz); QB.scale(V.set(s, s, s)); m.setMatrixAt(i, QA.multiply(QB))
}
const V = new THREE.Vector3()
