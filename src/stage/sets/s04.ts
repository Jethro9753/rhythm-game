import * as THREE from 'three'
import type { Judge } from '../../core/types'
import { floral, peony, RED_CLOTH } from '../cloth'
import type { Tick } from '../conductor'
import { Drift, halo, haloOn, LIT_HEAD, Spray, SUN } from '../fx'
import { box, clamp, col, damp, fontAt, hitEnv, ink, lerp, mat, mesh, paint, rng, smooth, TAU } from '../kit'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'

type G = CanvasRenderingContext2D
/** 布料上的褶子和明暗 */
function crease(g: G, w: number, h: number, seed: number) {
  const R = rng(seed); g.save(); g.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 16; i++) { const x = R() * w, f = g.createLinearGradient(x - 26, 0, x + 26, 0), a = 0.05 + R() * 0.12; f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.45, `rgba(20,8,10,${a})`); f.addColorStop(0.6, `rgba(255,240,220,${a * 0.9})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(x - 26, 0, 52, h) }
  g.restore()
}
const cut = (w: number, h: number, draw: (g: G, w: number, h: number) => void, seed: number) => paint(w, h, (g) => { g.clearRect(0, 0, w, h); g.lineJoin = 'round'; draw(g, w, h); crease(g, w, h, seed) })
const poly = (g: G, w: number, h: number, p: [number, number][]) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * w, y * h)); g.closePath() }

/** 晾着的东西：贴图、宽、高（米） */
const WASH: Record<string, () => { t: THREE.Texture; w: number; h: number }> = {
  johns: () => ({ w: 1.0, h: 1.55, t: cut(512, 794, (g, w, h) => { g.fillStyle = '#cf2a2c'; poly(g, w, h, [[0.12, 0], [0.88, 0], [0.97, 0.98], [0.62, 0.99], [0.5, 0.36], [0.38, 0.99], [0.03, 0.98]]); g.fill(); g.fillStyle = '#f0dcb8'; g.fillRect(w * 0.12, 0, w * 0.76, h * 0.045); g.fillStyle = 'rgba(80,0,8,.35)'; g.fillRect(w * 0.49, h * 0.05, w * 0.02, h * 0.3); g.fillStyle = '#9c1c20'; g.fillRect(w * 0.03, h * 0.935, w * 0.35, h * 0.05); g.fillRect(w * 0.62, h * 0.935, w * 0.35, h * 0.05) }, 2) }),
  patch: () => ({ w: 1.05, h: 1.5, t: cut(512, 732, (g, w, h) => { g.fillStyle = '#4a5a52'; poly(g, w, h, [[0.1, 0], [0.9, 0], [0.98, 0.98], [0.6, 0.99], [0.5, 0.38], [0.4, 0.99], [0.02, 0.98]]); g.fill(); for (const [x, y, s, c, r] of [[0.24, 0.55, 0.2, '#c98a3a', 0.1], [0.74, 0.7, 0.22, '#b3302a', -0.12], [0.7, 0.2, 0.15, '#7a8f9a', 0.05]] as [number, number, number, string, number][]) { g.save(); g.translate(x * w, y * h); g.rotate(r); g.fillStyle = c; g.fillRect((-s * w) / 2, (-s * w) / 2, s * w, s * w); g.setLineDash([10, 7]); g.strokeStyle = '#f0e6d0'; g.lineWidth = 4; g.strokeRect((-s * w) / 2 + 7, (-s * w) / 2 + 7, s * w - 14, s * w - 14); g.restore() } }, 3) }),
  vest: () => ({ w: 0.95, h: 1.15, t: cut(512, 620, (g, w, h) => { g.fillStyle = '#f6f1e6'; g.beginPath(); g.moveTo(w * 0.2, 0); g.lineTo(w * 0.33, 0); g.bezierCurveTo(w * 0.34, h * 0.24, w * 0.66, h * 0.24, w * 0.67, 0); g.lineTo(w * 0.8, 0); g.bezierCurveTo(w * 0.79, h * 0.26, w * 0.86, h * 0.33, w * 0.97, h * 0.37); g.lineTo(w * 0.94, h); g.lineTo(w * 0.06, h); g.lineTo(w * 0.03, h * 0.37); g.bezierCurveTo(w * 0.14, h * 0.33, w * 0.21, h * 0.26, w * 0.2, 0); g.fill(); g.fillStyle = '#c8322b'; g.font = fontAt('num', 210); g.textAlign = 'center'; g.fillText('8', w / 2, h * 0.76); g.fillRect(w * 0.06, h * 0.955, w * 0.88, h * 0.02) }, 4) }),
  school: () => ({ w: 1.5, h: 1.2, t: cut(768, 614, (g, w, h) => { poly(g, w, h, [[0.36, 0], [0.64, 0], [0.75, 0.05], [1, 0.62], [0.88, 0.7], [0.76, 0.42], [0.76, 1], [0.24, 1], [0.24, 0.42], [0.12, 0.7], [0, 0.62], [0.25, 0.05]]); g.fillStyle = '#f3f3ee'; g.fill(); g.save(); g.clip(); g.fillStyle = '#2c62a8'; g.fillRect(0, h * 0.3, w, h * 0.2); poly(g, w, h, [[0.36, 0], [0.64, 0], [0.58, 0.12], [0.42, 0.12]]); g.fill(); g.fillStyle = '#e8e6dd'; g.fillRect(0, h * 0.34, w, h * 0.03); g.fillStyle = '#23508c'; g.fillRect(w * 0.24, h * 0.94, w * 0.52, h * 0.06); g.restore(); g.fillStyle = '#b9bdc4'; g.fillRect(w * 0.494, h * 0.1, w * 0.012, h * 0.84) }, 5) }),
  coat: () => ({ w: 1.55, h: 1.3, t: cut(768, 644, (g, w, h) => { poly(g, w, h, [[0.36, 0], [0.64, 0], [0.76, 0.05], [1, 0.66], [0.88, 0.73], [0.76, 0.42], [0.77, 1], [0.23, 1], [0.24, 0.42], [0.12, 0.73], [0, 0.66], [0.24, 0.05]]); g.fillStyle = '#35506e'; g.fill(); g.fillStyle = '#28405a'; for (const x of [0.3, 0.57]) { g.fillRect(w * x, h * 0.36, w * 0.13, h * 0.17); g.fillRect(w * x, h * 0.68, w * 0.14, h * 0.2) } g.fillStyle = '#d9d2bd'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w * 0.5, h * (0.18 + i * 0.17), 9, 0, TAU); g.fill() } }, 6) }),
  towel: () => ({ w: 0.62, h: 1.25, t: cut(320, 645, (g, w, h) => { g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8322b'; for (const y of [0.05, 0.075, 0.9, 0.925]) g.fillRect(0, y * h, w, h * 0.012); g.font = fontAt('song', 96); g.textAlign = 'center'; g.textBaseline = 'middle'; [...ink('song', '祝君早安')].forEach((c, i) => g.fillText(c, w / 2, h * (0.22 + i * 0.17))) }, 7) }),
  socks: () => ({ w: 0.7, h: 0.75, t: cut(384, 411, (g, w, h) => { for (const x of [0.02, 0.54]) { g.save(); g.translate(x * w, 0); g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.24, 0); g.lineTo(w * 0.24, h * 0.62); g.bezierCurveTo(w * 0.3, h * 0.72, w * 0.44, h * 0.8, w * 0.42, h * 0.94); g.bezierCurveTo(w * 0.36, h * 1.02, w * 0.1, h, w * 0.02, h * 0.82); g.closePath(); g.fillStyle = '#e8b23c'; g.fill(); g.clip(); g.fillStyle = '#c8322b'; for (let i = 0; i < 6; i++) g.fillRect(0, h * i * 0.1, w * 0.5, h * 0.035); g.restore() } }, 8) }),
  sheet: () => ({ w: 2.5, h: 2.0, t: floral(RED_CLOTH, 1024) }),
}

/** 青春一阵风：傍晚的山坡上拉着晾衣绳，红秋裤、校服、花床单让风吹得呼呼响，
 *  风越大它们飞得越高，最后全从绳上挣下来绕着主角转 */
export class S04 extends Set {
  look: Look = {
    sky: ['#2f6f86', '#f4a860', '#ffd79a'], skyMid: 0.17,
    skyExtra: /* glsl */ `if(d.z<0.){vec2 p=d.xy/-d.z;float n=fbm(vec2(p.x*1.8-uTime*.05,p.y*8.5));float m=fbm(vec2(p.x*4.-uTime*.09,p.y*20.+3.));float k=smoothstep(.46,.74,n*.72+m*.34)*smoothstep(.06,.22,p.y)*smoothstep(1.1,.3,p.y);vec3 cl=mix(vec3(1.,.55,.36),vec3(1.,.86,.62),smoothstep(.5,.85,n));cl=mix(cl,vec3(.52,.42,.46),smoothstep(.25,.7,p.y)*.65);c=mix(c,cl,k*.85);c+=vec3(1.,.55,.22)*.42*exp(-length((p-vec2(-.15,.12))*vec2(.8,1.5))*3.6);}`,
    fog: ['#f0b070', 13, 58],
    key: ['#ffd2a0', 3.1, [-0.55, 0.62, 0.72]],
    rim: ['#ffb45e', 3.6, [-0.5, 0.35, -1]],
    fill: ['#8fc0cc', '#8a6a3a', 1.25],
    env: 0.45,
    grade: { exposure: 1.0, contrast: 1.06, sat: 1.0, bloom: 0.42, vignette: 0.32, focus: 6.8, range: 4.2, blur: 0.5 },
    cam: { el: 0.075, dist: 7.4, y: 1.14, fov: 32 },
    crew: ['#2c62a8', '#f3eee2', '#e8b23c', '#4a7a5a'],
    combo: { color: '#fff6e2', hot: '#ffd52e', edge: '#6b0f16', at: [0, 1.78, -2.5], size: 0.155, shade: 0 },
    ring: '#ffd08a',
    keys: { dim: 0.75 },
    moves: { easy: ['wave', 'step', 'groove', 'twist', 'march', 'kick'], hot: ['run', 'spin', 'copter', 'jack', 'slide', 'flower', 'pump', 'mill'] },
  }
  private wind = { t: { value: 0 }, w: { value: 0.6 } }
  private items: { m: THREE.Mesh; x: number; y: number; z: number; loose: boolean; i: number; o: number }[] = []
  private grass!: THREE.ShaderMaterial
  private gust = 0
  private free = 0
  private sun = new THREE.Group(); private sunY = 0; private sunTo = 0; private glow!: THREE.Mesh
  private leaves!: Drift; private streak!: Drift
  private papers!: Spray; private hearts!: Spray; private goji!: Spray; private notes!: Spray
  private giant!: THREE.Mesh; private giantT = 9
  private cup = new THREE.Group(); private cupT = 9; private steam!: Drift
  private blink = 9
  private kite = new THREE.Group(); private kiteUp = 1

  private cloth(map: THREE.Texture) {
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.92 })
    m.onBeforeCompile = s => {
      s.uniforms.uWT = this.wind.t; s.uniforms.uWW = this.wind.w
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uWT,uWW;
vec3 blow(vec3 p,vec2 id){float d=-p.y;float ph=uWT*3.3+id.x*1.7+id.y*2.3;float w=sin(ph-d*2.5+p.x*1.3)+.45*sin(ph*1.8-d*4.4+p.x*2.9);float a=(uWW*.52+w*.10*(.4+uWW))*min(d*1.1,1.);float b=w*.13*(.35+uWW*.75)*min(d,1.4);return vec3(p.x+sin(a)*d,-cos(a)*d,b*(1.+.5*sin(p.x*3.+ph)));}`)
        .replace('#include <beginnormal_vertex>', 'vec2 id_=modelMatrix[3].xz;vec3 P0=blow(position,id_),P1=blow(position+vec3(.04,0.,0.),id_),P2=blow(position-vec3(0.,.04,0.),id_);vec3 objectNormal=normalize(cross(P1-P0,P0-P2));')
        .replace('#include <begin_vertex>', 'vec3 transformed=P0;')
    }
    return m
  }
  build() {
    // 坡
    const hill = this.add(new THREE.Mesh(new THREE.SphereGeometry(70, 60, 30, 0, TAU, 0, 0.42), mat('#8a7330', { rough: 1 })), 0, -70.5, -4); hill.receiveShadow = true
    const N = 9500, R = rng(12), g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1, 1, 3); g.index = b.index; g.setAttribute('position', b.attributes.position); g.instanceCount = N
    const a = new Float32Array(N * 4), c = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) { const q = R(), r = 1.95 + 13 * Math.pow(q, 1.25), t = R() * TAU, x = Math.sin(t) * r, z = Math.cos(t) * r * 0.9 - 2.2; a.set([x, z, 0.32 + R() * 0.42 + (r > 5 ? 0.12 : 0), R()], i * 4); c.set([R(), R()], i * 2) }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 2))
    this.grass = new THREE.ShaderMaterial({ uniforms: { ...SUN, wt: this.wind.t, ww: this.wind.w, push: { value: 0 }, kick: { value: 0 } }, side: THREE.DoubleSide, vertexShader: LIT_HEAD + /* glsl */ `attribute vec4 a;attribute vec2 c;uniform float wt,ww,push,kick;varying float t_,vz,k_;varying vec2 c_;void main(){float t=position.y+.5;t_=t;c_=c;vec2 p=a.xy;float w=sin(p.x*.55-wt*2.6+p.y*.35)*.5+.5;w=w*w*.8+.25*sin(p.x*1.9-wt*4.6+p.y*1.3+c.x*2.);k_=w;float bend=(.14+.5*ww*(.35+w))*t*t*a.z*1.35;vec2 o=normalize(p+vec2(0.,.4));float r=length(p);float wave=exp(-abs(r-push*9.)*1.1)*(1.-push)*step(.001,push);float an=c.y*6.28;vec3 q=vec3(p.x,-.50-(p.x*p.x+(p.y+4.)*(p.y+4.))/140.,p.y);float wd=.028*(1.-t*.82)*(1.+.02*r);q+=vec3(cos(an)*position.x*wd*2.,t*a.z*(1.-.22*bend)+kick*.03*t,sin(an)*position.x*wd*2.);q.x+=bend+o.x*wave*.5*t*t;q.z+=o.y*wave*.5*t*t+.08*bend;vec4 e=viewMatrix*vec4(q,1.);vz=-e.z;gl_Position=projectionMatrix*e;}`, fragmentShader: LIT_HEAD + /* glsl */ `varying float t_,vz,k_;varying vec2 c_;void main(){vec3 lo=vec3(.16,.15,.04),mi=vec3(.55,.40,.10),hi=mix(vec3(.98,.70,.24),vec3(.90,.50,.17),c_.x);vec3 c=mix(lo,mi,smoothstep(0.,.45,t_));c=mix(c,hi,smoothstep(.35,1.,t_));c*=.82+.42*k_;vec3 r=c*(uKey*.62+uTop*.45)+hi*pow(t_,3.)*.32*uKey;gl_FragColor=vec4(foggy(r,vz),1.);}` })
    const gr = this.add(new THREE.Mesh(g, this.grass)); gr.frustumCulled = false
    // 远山
    const far = (z: number, y: number, h: number, c: string, seed: number) => { const s = new THREE.Shape(), r = rng(seed); s.moveTo(-60, -8); let x = -60; s.lineTo(x, y); while (x < 60) { const w = 5 + r() * 9, p = y + r() * h; s.quadraticCurveTo(x + w * 0.5, p + h * 0.5, x + w, y + r() * h * 0.4); x += w } s.lineTo(60, -8); this.add(new THREE.Mesh(new THREE.ShapeGeometry(s, 8), new THREE.MeshBasicMaterial({ color: c, fog: false })), 0, 0, z) }
    far(-46, 0.6, 4.6, '#b98a7a', 3); far(-34, -0.3, 3.0, '#8f7358', 8); far(-24, -1.0, 1.8, '#7d6a36', 14)
    // 太阳
    const disc = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64), new THREE.MeshBasicMaterial({ color: col('#ffdf9e').multiplyScalar(1.7), fog: false, toneMapped: false })); this.glow = halo('#ff9a4a', 34, 0.55); this.glow.position.z = 0.5; this.sun.add(disc, this.glow); this.add(this.sun, -7.5, 8, -52)
    // 搪瓷盆倒扣着当舞台
    const face = paint(1024, 1024, (g, w) => { g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, w, w); g.strokeStyle = '#c8322b'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2, w * 0.455, 0, TAU); g.stroke(); peony(g, w * 0.3, w * 0.56, w * 0.17, ['#c22a4e', '#e8607e', '#f8a6b4', '#ffe0dc'], 3); peony(g, w * 0.7, w * 0.56, w * 0.17, ['#c22a4e', '#e8607e', '#f8a6b4', '#ffe0dc'], 9); g.fillStyle = '#c8322b'; g.font = fontAt('song', 190); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('song', '囍'), w / 2, w * 0.27); g.fillStyle = '#2f6f86'; for (const [x, y] of [[0.44, 0.86], [0.36, 0.83], [0.55, 0.86], [0.64, 0.83]]) { g.beginPath(); g.arc(x * w, y * w, 9, 0, TAU); g.fill() } })
    const en = new THREE.MeshPhysicalMaterial({ color: '#f6f3ea', roughness: 0.16, clearcoat: 0.9, clearcoatRoughness: 0.12 }), top = this.add(mesh(new THREE.CircleGeometry(1.36, 72), new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.12 }), 0, 0, 0)); top.rotation.x = -Math.PI / 2
    this.add(mesh(new THREE.LatheGeometry([[1.72, -0.5], [1.7, -0.46], [1.58, -0.42], [1.46, -0.1], [1.41, -0.03], [1.34, 0]].map(p => new THREE.Vector2(...(p as [number, number]))), 80), en)); const lip = this.add(mesh(new THREE.TorusGeometry(1.71, 0.045, 12, 90), mat('#2c5fa0', { rough: 0.2 }), 0, -0.47, 0)); lip.rotation.x = Math.PI / 2
    // 绳子、杆子、衣服
    const pole = mat('#6a4a2c', { rough: 0.9 }), rope = mat('#d9cba6', { rough: 0.9 }), pin = mat('#e2b04a', { rough: 0.6 })
    const line = (z: number, y: number, half: number, list: [string, number, boolean?][]) => {
      const sag = (x: number) => y - 0.34 * (1 - (x / half) ** 2)
      this.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const x = lerp(-half, half, i / 20); return new THREE.Vector3(x, sag(x), z) })), 60, 0.018, 6), rope))
      for (const s of [-1, 1]) { this.add(mesh(new THREE.CylinderGeometry(0.075, 0.095, y + 1.3, 12), pole, s * half, (y - 1.0) / 2, z)); this.add(mesh(box(0.7, 0.09, 0.1, 0.03), pole, s * half, y + 0.02, z)) }
      for (const [k, x, loose] of list) { const q = WASH[k](), geo = new THREE.PlaneGeometry(q.w, q.h, 10, 14); geo.translate(0, -q.h / 2, 0); const m = this.add(mesh(geo, this.cloth(q.t), x, sag(x), z)); this.items.push({ m, x, y: sag(x), z, loose: !!loose, i: this.items.length, o: 0 }); for (const s of [-0.36, 0.36]) this.add(mesh(box(0.035, 0.12, 0.05, 0.01), pin, x + s * q.w, sag(x + s * q.w), z + 0.02, false)) }
    }
    line(-2.35, 2.75, 6.2, [['johns', -4.9, true], ['vest', -3.65, true], ['school', -2.2, true], ['patch', 2.05, true], ['coat', 3.55, true], ['johns', 5.0, true]])
    line(-4.2, 3.35, 7.4, [['towel', -6.1], ['sheet', -4.1], ['socks', -2.3], ['socks', 1.9], ['sheet', 3.9], ['vest', 6.1]])
    line(-6.8, 3.9, 9, [['coat', -7.4], ['johns', -5.7], ['towel', -4.5], ['school', -2.9], ['johns', 2.7], ['vest', 4.0], ['sheet', 6.0], ['towel', 8.0]])
    // 大保温杯，泡着枸杞
    const steel = mat('#cfd4d6', { rough: 0.18, metal: 0.92 }); this.cup.add(mesh(new THREE.CylinderGeometry(0.5, 0.46, 1.35, 40), mat('#1f5a66', { rough: 0.3, metal: 0.35 }), 0, 0.68, 0), mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.1, 40), steel, 0, 1.36, 0), mesh(new THREE.CylinderGeometry(0.465, 0.465, 0.1, 40), steel, 0, 0.03, 0)); const tea = mesh(new THREE.CircleGeometry(0.44, 36), mat('#b5561f', { rough: 0.08 }), 0, 1.4, 0); tea.rotation.x = -Math.PI / 2; this.cup.add(tea)
    for (let i = 0; i < 9; i++) { const q = i * 2.4, d = 0.1 * Math.sqrt(i) + 0.06, e = mesh(new THREE.SphereGeometry(0.06, 10, 8), mat('#d8321f', { rough: 0.4 }), Math.cos(q) * d, 1.42, Math.sin(q) * d); e.scale.set(1.5, 0.8, 0.9); e.rotation.y = q; this.cup.add(e) } this.add(this.cup, -4.7, -0.5, -1.05)
    this.steam = this.drift(new Drift({ n: 26, shape: 'dot', color: '#fff6e6', box: [0.8, 1.9, 0.7], at: [-4.6, 0.95, -1.05], vel: [0.12, 0.5, 0], size: 0.2, sway: 0.18, opacity: 0.16 }))
    // 风里的东西
    this.leaves = this.drift(new Drift({ n: 80, shape: 'leaf', color: ['#e8a83c', '#c9742a', '#f2cf7a'], box: [17, 6, 9], at: [0, -0.4, -1.5], vel: [2, -0.1, 0.1], size: 0.06, sway: 0.5, tumble: true, long: 1.6 }))
    this.streak = this.drift(new Drift({ n: 26, shape: 'streak', color: '#fff2d8', box: [20, 4.6, 8], at: [0, 0.1, -2], vel: [13, 0, 0], size: 1.1, long: 0.013, opacity: 0.5, add: true, glow: 0.2 }))
    this.papers = this.add(new Spray(new THREE.PlaneGeometry(0.3, 0.22), '#fff8ea', { n: 180, gravity: 0.5, drag: 0.5, spin: 6, double: true, flutter: 0.6 })); this.hearts = this.add(new Spray(heartGeo(0.12, 0.04), '#e83a44', { n: 120, gravity: 0.1, drag: 0.4, spin: 3, glow: 0.35, flutter: 0.5 })); this.goji = this.add(new Spray(new THREE.SphereGeometry(0.075, 10, 8).scale(1.5, 0.8, 0.9), '#dc3322', { n: 140, gravity: 7, drag: 0.4, spin: 7, shine: 0.4, floor: -0.42 }))
    const note = paint(256, 128, (g, w, h) => { g.fillStyle = '#d9576a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3b7b4'; g.fillRect(9, 9, w - 18, h - 18); g.fillStyle = '#c93f55'; g.font = fontAt('num', 60); g.fillText('100', 20, 84) }); this.notes = this.add(new Spray(new THREE.PlaneGeometry(0.42, 0.21), '#ffffff', { n: 140, gravity: 0.4, drag: 0.5, spin: 6, double: true, map: note, flutter: 0.6 }))
    const j = WASH.johns(), gg = new THREE.PlaneGeometry(j.w, j.h, 12, 16); gg.translate(0, -j.h / 2, 0); this.giant = this.add(mesh(gg, this.cloth(j.t))); this.giant.visible = false
    // 风筝
    const kt = paint(512, 512, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#d8342c'; g.beginPath(); g.moveTo(w * 0.5, w * 0.12); g.bezierCurveTo(w * 0.64, w * 0.2, w * 0.98, w * 0.14, w * 0.99, w * 0.3); g.bezierCurveTo(w * 0.82, w * 0.36, w * 0.62, w * 0.42, w * 0.6, w * 0.56); g.lineTo(w * 0.78, w * 0.97); g.lineTo(w * 0.5, w * 0.7); g.lineTo(w * 0.22, w * 0.97); g.lineTo(w * 0.4, w * 0.56); g.bezierCurveTo(w * 0.38, w * 0.42, w * 0.18, w * 0.36, w * 0.01, w * 0.3); g.bezierCurveTo(w * 0.02, w * 0.14, w * 0.36, w * 0.2, w * 0.5, w * 0.12); g.fill(); g.fillStyle = '#f6d58a'; for (const x of [0.4, 0.6]) { g.beginPath(); g.arc(w * x, w * 0.24, 17, 0, TAU); g.fill() } g.fillRect(w * 0.44, w * 0.42, w * 0.12, w * 0.035); g.fillRect(w * 0.45, w * 0.49, w * 0.1, w * 0.03) })
    this.kite.add(new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshStandardMaterial({ map: kt, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }))); this.add(this.kite, 3.2, 5.2, -9)
    void smooth
  }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.kiteUp = 0; this.gust = 0; return }
    if (j === 'perfect') { this.gust = Math.min(2.4, this.gust + 0.7 + combo * 0.03); (this.grass.uniforms.push.value as number) = 0.02; const n = 10 + Math.min(36, combo * 2); this.papers.emit(n, () => ({ x: -1.5 + Math.random() * 3, y: 0.2 + Math.random() * 1.2, z: -0.9 + Math.random(), vx: 2.4 + Math.random() * 3.4, vy: 1.4 + Math.random() * 2.2, vz: (Math.random() - 0.5) * 2, life: 2 + Math.random(), size: 0.7 + Math.random() * 0.6 })) }
  }
  private stream(s: Spray, n: number, size = 1) { s.emit(n, () => ({ x: -7 - Math.random() * 3, y: 0.3 + Math.random() * 3, z: -2.4 + Math.random() * 3, vx: 5 + Math.random() * 4, vy: (Math.random() - 0.3) * 1.2, vz: (Math.random() - 0.5), life: 2.6 + Math.random(), size: size * (0.7 + Math.random() * 0.7) })) }
  cue(n: string, k: Tick) {
    if (n === 'gust') this.gust = 2.3
    if (n === 'love') { this.gust = 1.6; this.stream(this.hearts, 46, 1.2); this.stream(this.papers, 26) }
    if (n === 'scatter') { this.gust = 1.8; this.stream(this.notes, 60, 1.1); this.stream(this.papers, 20) }
    if (n === 'topple') { this.cupT = 0; this.gust = 1.5 }
    if (n === 'cup') { this.goji.burst(60, -4.6, 1.1, -1.05, { speed: 1.8, up: 6, life: 2, size: 1.1 }); this.steam.show = 1 }
    if (n === 'pants') { this.giantT = 0; this.gust = 1.4 }
    if (n === 'blink') this.blink = 0
    if (n === 'sunset') this.sunTo = 1
    if (n === 'bend') this.st.queue('drunk', Math.round(k.beat))
  }
  fever(l: number) { this.free = l >= 4 ? 1 : l >= 3 ? 0.6 : 0 }
  update(k: Tick) {
    this.gust = damp(this.gust, 0, 1.3, k.dt)
    const w = 0.32 + 0.4 * k.energy + 0.16 * k.fever + this.gust * 0.62 + 0.1 * Math.sin(k.beat * Math.PI)
    this.wind.w.value = damp(this.wind.w.value, w, 5, k.dt); this.wind.t.value += k.dt * (0.75 + 1.1 * this.wind.w.value)
    const u = this.grass.uniforms, p = u.push.value as number; u.push.value = p > 0 ? (p + k.dt * 1.1 > 1 ? 0 : p + k.dt * 1.1) : 0; u.kick.value = k.kick * k.energy
    this.leaves.vel.set(1 + 3.4 * this.wind.w.value, -0.08, 0.1); this.leaves.show = clamp(0.35 + 0.16 * k.fever + 0.3 * this.gust); this.streak.show = clamp(0.12 * k.fever + 0.55 * this.gust); this.streak.vel.set(9 + 8 * this.wind.w.value, 0, 0)
    // 挣脱绳子的衣服，在主角身后转圈
    for (const q of this.items) if (q.loose) { q.o = damp(q.o, this.free, 1.1, k.dt); const a = k.now * 1.15 + q.i * (TAU / 6), o = smooth(0, 1, q.o); q.m.position.set(lerp(q.x, Math.sin(a) * 4.3, o), lerp(q.y, 3.0 + 0.7 * Math.sin(a * 1.7 + q.i) + 0.5 * o, o), lerp(q.z, -2.5 + Math.cos(a) * 1.2, o)); q.m.rotation.y = o * Math.sin(a) * 0.9; q.m.rotation.z = o * 0.5 * Math.sin(a * 1.3) }
    this.giantT += k.dt; const g = this.giantT / 2.1; this.giant.visible = g < 1; if (g < 1) { this.giant.position.set(lerp(-7.5, 8.5, g), 3.6 + 0.7 * Math.sin(g * 9), lerp(-2.6, 0.4, g)); this.giant.rotation.z = 0.5 + 0.35 * Math.sin(g * 11); this.giant.scale.setScalar(1.5) }
    this.cupT += k.dt; this.cup.rotation.z = -0.9 * Math.sin(clamp(this.cupT / 1.5) * Math.PI) * (this.cupT < 1.5 ? 1 : 0) + 0.03 * Math.sin(k.beat * Math.PI) * k.energy; this.steam.show = damp(this.steam.u.show.value as number, 0.6, 1, k.dt)
    if (k.part.kind !== 'verse') this.sunTo = 0
    this.sunY = damp(this.sunY, this.sunTo, 0.5, k.dt); this.sun.position.y = 7.4 - 4.6 * this.sunY; this.sun.scale.setScalar(1 + 0.22 * this.sunY + 0.02 * k.kick * k.energy); haloOn(this.glow, 0.85 + 0.3 * this.sunY + 0.35 * k.hit)
    this.blink += k.dt; const e = this.blink < 0.62 ? 1 - Math.sin((this.blink / 0.62) * Math.PI) ** 0.6 : 1; this.st.grade.exposure = Math.max(0.03, e) * (1 - 0.1 * this.sunY)
    this.kiteUp = damp(this.kiteUp, 1, 0.4, k.dt); this.kite.position.set(3.4 + 1.5 * Math.sin(k.now * 0.7) - 1.2 * (1 - this.kiteUp), 2.2 + 3.1 * this.kiteUp + 0.5 * Math.sin(k.now * 1.3), -9); this.kite.rotation.set(-0.3, 0.2 * Math.sin(k.now), 0.35 * Math.sin(k.now * 0.7 + 1) + (1 - this.kiteUp) * 2.4)
    void hitEnv
  }
}
