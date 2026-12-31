import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, pile, Toss } from '../food'
import { beam, beamOn, Drift, flame, flameOn, grain, halo, haloOn, Spray, SUN } from '../fx'
import { back, clamp, col, damp, fontAt, hitEnv, ink, lerp, mat, mesh, NOISE, paint, rng, smooth, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Bits, lathe } from './parts'

type G = CanvasRenderingContext2D
const GOLD = '#f0b441'

/** 元宝：两头翘的船，中间鼓一个包 */
export function ingotGeo() {
  const a = new THREE.SphereGeometry(0.5, 28, 18), p = a.attributes.position
  for (let i = 0; i < p.count; i++) { let x = p.getX(i) * 1.25, y = p.getY(i), z = p.getZ(i) * 0.72; y = y > 0 ? y * 0.16 : y * 0.62; y += x * x * 0.62 - 0.02; z *= 1 - 0.35 * x * x; p.setXYZ(i, x, y, z) }
  const b = new THREE.SphereGeometry(0.27, 22, 14); b.scale(1.05, 0.8, 0.86); b.translate(0, 0.1, 0)
  a.computeVertexNormals()
  return mergeGeometries([a, b])
}
/** 铜钱，中间方孔 */
export function coinGeo(r = 0.5, d = 0.07) {
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU, false)
  const h = new THREE.Path(), q = r * 0.24; h.moveTo(-q, -q); h.lineTo(-q, q); h.lineTo(q, q); h.lineTo(q, -q); h.closePath(); s.holes.push(h)
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: d * 0.35, bevelThickness: d * 0.35, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, -d / 2)
  return g
}
/** 一张符：红色通道记着这一笔是第几下写的，着色器按进度显出来 */
function charm(seed: number, big: string) {
  return paint(512, 1408, (g, w, h) => {
    const R = rng(seed); g.clearRect(0, 0, w, h); g.lineCap = 'round'
    const pen = (pts: [number, number][], width: number, a: number, b: number) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x * w, y * h, 0)), false, 'catmullrom', 0.6), n = Math.max(20, Math.floor(c.getLength() / 3))
      for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), z = width * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + (R() - 0.5) * 0.14); g.fillStyle = `rgb(${Math.round(255 * lerp(a, b, t))},0,0)`; g.beginPath(); g.arc(p.x, p.y, z, 0, TAU); g.fill() }
    }
    const text = (t: string, x: number, y: number, px: number, a: number, b: number) => { const f = g.createLinearGradient(0, y - px / 2, 0, y + px / 2); f.addColorStop(0, `rgb(${Math.round(255 * a)},0,0)`); f.addColorStop(1, `rgb(${Math.round(255 * b)},0,0)`); g.fillStyle = f; g.font = fontAt('brush', px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y) }
    for (const [i, x] of [0.3, 0.5, 0.7].entries()) pen([[x - 0.055, 0.055], [x, 0.082], [x + 0.075, 0.03]], 8, i * 0.03, i * 0.03 + 0.03)
    text(ink('brush', '敕'), w / 2, h * 0.165, 210, 0.1, 0.17); text(ink('brush', '令'), w / 2, h * 0.3, 200, 0.18, 0.25)
    const s = seed % 2 ? 1 : -1, m = (x: number) => 0.5 + s * (x - 0.5)
    pen([[m(0.5), 0.375], [m(0.2), 0.4], [m(0.16), 0.47], [m(0.34), 0.5], [m(0.7), 0.47], [m(0.86), 0.42], [m(0.78), 0.385], [m(0.64), 0.41], [m(0.72), 0.5], [m(0.84), 0.56]], 9, 0.26, 0.44)
    pen([[m(0.14), 0.54], [m(0.1), 0.66], [m(0.16), 0.75]], 10, 0.44, 0.5); pen([[m(0.86), 0.6], [m(0.9), 0.68], [m(0.84), 0.755]], 10, 0.5, 0.56)
    text(big, w / 2, h * 0.625, 270, 0.56, 0.7)
    const coil: [number, number][] = []; for (let i = 0; i < 26; i++) { const a = i * 0.62, r = 0.16 * (1 - i / 34); coil.push([m(0.5 + Math.cos(a) * r), 0.8 + Math.sin(a) * r * 0.36]) } pen(coil, 7, 0.7, 0.84)
    pen([[m(0.5), 0.84], [m(0.26), 0.868], [m(0.74), 0.89], [m(0.3), 0.915], [m(0.68), 0.94], [m(0.5), 0.985]], 9, 0.84, 1)
  }, { srgb: false })
}
/** 地上一圈一圈的字和卦 */
function ringTex(n: number, draw: (g: G, i: number, r: number) => void, inner: number, outer: number, lines = true) {
  return paint(2048, 2048, (g, w) => {
    g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = '#fff'
    if (lines) for (const r of [inner, outer]) { g.lineWidth = 5; g.beginPath(); g.arc(0, 0, (r * w) / 2, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, (r * w) / 2 + (r === inner ? 12 : -12), 0, TAU); g.stroke() }
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * TAU); g.translate(0, (-(inner + outer) / 4) * w); draw(g, i, ((outer - inner) * w) / 2); g.restore(); if (lines) { g.save(); g.rotate(((i + 0.5) / n) * TAU); g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, (-inner * w) / 2); g.lineTo(0, (-outer * w) / 2); g.stroke(); g.restore() } }
  })
}

/** 聚财咒：黑堂子里一圈黄符，朱砂字自己往上写；脚下八卦盘一格一格转；
 *  唱到东西南北，四路元宝冲进来，连击高了铜钱绕着主角卷成旋风 */
export class S02 extends Set {
  look: Look = {
    sky: ['#070403', '#160b06', '#2a1408'], skyMid: 0.05,
    fog: ['#140a05', 9, 26],
    key: ['#ffdca8', 2.9, [-0.35, 1.0, 0.8]],
    rim: ['#ff7a3a', 2.6, [0.75, 0.4, -0.9]],
    fill: ['#b98a66', '#2c150c', 0.85],
    env: 0.7,
    grade: { exposure: 1.04, contrast: 1.12, sat: 1.0, hi: '#fff8ea', bloom: 0.5, focus: 6.8, range: 3.4, blur: 0.6, vignette: 0.5 },
    cam: { el: 0.17, dist: 7.4, y: 1.08, fov: 32 },
    crew: ['#c8371f', '#2a211c', '#e3b04a', '#7a4a2a'], floor: -0.24,
    rig: { colors: ['#ffb441', '#ff6a2a', '#ffd98a'], y: 6.6, z: -3.4, power: 0.42 },
    combo: { color: '#f2b64a', hot: '#fff0c0', edge: '#7d160a', at: [0, 1.72, -3.2], size: 0.165 },
    ring: '#ffb03a',
    moves: { easy: ['bow', 'wave', 'groove', 'step', 'fist', 'clap'], hot: ['spin', 'flower', 'copter', 'pump', 'fist', 'jack', 'lock', 'head'] },
  }
  private charms: { m: THREE.Mesh; u: Record<string, THREE.IUniform>; a: number; at: number; heat: number }[] = []
  private rings: THREE.Mesh[] = []; private ringA = [0, 0, 0]; private ringTo = [0, 0, 0]
  private taiji!: THREE.Object3D; private spin = 0.2
  private halo!: THREE.ShaderMaterial
  private ingots!: Many; private rush!: Many; private vortex!: Many
  private rushT = 9; private storm = 0; private stormTo = 0
  private coins!: Spray; private bars!: Spray; private notes!: Spray
  private fires: THREE.Mesh[] = []; private lamps: THREE.Mesh[] = []
  private nine: THREE.Mesh[] = []; private nineT = 99
  private slash!: THREE.Mesh; private slashT = 9
  private light!: THREE.Mesh; private lightT = 9
  private next = 0
  private lift = 0
  private gold!: Buddies; private hoard!: THREE.Mesh; private pot = new THREE.Group(); private potGlow!: THREE.Mesh; private toss!: Toss; private roast!: THREE.Mesh; private pour = 0; private roastUp = 0

  /** 后头一口聚宝盆，堆尖了的金饺子；前头两座供盘 */
  private treasure() {
    const gold = new THREE.MeshStandardMaterial({ color: '#d99a35', metalness: 0.92, roughness: 0.34 }), red = new THREE.MeshPhysicalMaterial({ color: '#8f1a10', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 })
    this.pot.position.set(0, -0.24, -3.1); this.add(this.pot)
    this.pot.add(mesh(lathe([[0, 0.16], [0.9, 0.16], [1.35, 0.32], [1.72, 0.72], [1.78, 1.02], [1.66, 1.2], [1.78, 1.26], [1.86, 1.34], [1.78, 1.4], [1.6, 1.36], [1.5, 1.2]], 60), gold))
    const deco = new Bits()
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.52; deco.bar('#c98a2c', [Math.sin(a) * 1.0, 0.3, Math.cos(a) * 1.0], [Math.sin(a) * 1.22, -0.02, Math.cos(a) * 1.22], 0.13, 10) }
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; deco.put(new THREE.SphereGeometry(0.055, 8, 6), '#f2c25e', Math.sin(a) * 1.8, 1.0, Math.cos(a) * 1.8) }
    for (const s of [-1, 1]) deco.put(new THREE.TorusGeometry(0.3, 0.075, 10, 26, Math.PI), '#e0a744', s * 1.8, 1.32, 0, 0, Math.PI / 2, 0)
    const dm = deco.mesh({ rough: 0.35, metal: 0.85 }); this.pot.add(dm)
    this.hoard = this.pot.add(pile(dumpling({ skin: 'gold' }), 34, 0.62, 1.16, { y: 1.18 })).children.at(-1) as THREE.Mesh
    const hm = this.hoard.material as THREE.MeshStandardMaterial; hm.roughness = 0.24; hm.metalness = 0.55
    this.potGlow = this.add(halo('#ffb03a', 6.4, 0.5), 0, 1.35, -3.0)
    // 供盘：左边金饺子，右边一只鸡架
    const stand = lathe([[0, 0], [0.34, 0], [0.36, 0.05], [0.12, 0.12], [0.09, 0.3], [0.2, 0.38], [0.56, 0.43], [0.62, 0.5], [0.55, 0.48], [0, 0.45]], 40)
    for (const s of [-1, 1]) {
      const g = this.add(new THREE.Group(), s * 2.85, -0.24, 0.9); g.add(mesh(stand, red)); const r = mesh(new THREE.TorusGeometry(0.6, 0.022, 8, 48), gold, 0, 0.49, 0); r.rotation.x = Math.PI / 2; g.add(r)
      if (s < 0) { const p = pile(dumpling({ skin: 'gold' }), 13, 0.42, 0.34, { y: 0.48 }); (p.material as THREE.MeshStandardMaterial).metalness = 0.4; g.add(p) } else { this.roast = dish(chickenRack({ fine: true }), 1.0, { rough: 0.26 }); this.roast.position.y = 0.48; this.roast.rotation.y = -0.5; g.add(this.roast) }
    }
    this.gold = this.add(new Buddies([-1, 1].flatMap(s => [{ x: s * 2.0, z: 1.05, y: -0.24, s: 0.46, yaw: -s * 0.3 }, { x: s * 3.55, z: 0.35, y: -0.24, s: 0.5, yaw: -s * 0.5 }, { x: s * 3.75, z: -0.75, y: -0.24, s: 0.46, yaw: -s * 0.5 }]), { skin: 'gold' }))
    ;(this.gold.material as THREE.MeshStandardMaterial).metalness = 0.35
    this.toss = this.add(new Toss([[dumpling({ skin: 'gold' }), 0.36, 0.8], [chickenRack(), 0.42, 0.2]], { floor: -0.12, shine: 0.7 }))
  }
  chorus() { this.rushT = 0; this.spin = 9; this.lightT = 0; this.toss.burst(38, 0, 1.4, -3, { speed: 3.4, up: 9, life: 2.3, spread: 2 }); this.gold.cheer(1.6); this.pour = 1.6 }

  build() {
    this.treasure()
    const gl = this.st.gl.renderer, noise = grain(gl), gold = new THREE.MeshStandardMaterial({ color: '#f2b84a', metalness: 0.95, roughness: 0.27 })
    // 黑漆地，照得见人
    const fl = this.add(new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.MeshPhysicalMaterial({ color: '#1a0e09', roughness: 0.42, roughnessMap: noise, clearcoat: 0.6, clearcoatRoughness: 0.3 })), 0, -0.24, -1); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true
    const STEM = ink('song', '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥乾坤'), tri = [7, 3, 5, 1, 6, 2, 4, 0]
    const lay = (t: THREE.Texture, size: number, y: number) => { const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, color: col(GOLD), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), 0, y, 0); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; this.rings.push(m) }
    lay(ringTex(8, (g, i, r) => { for (let k = 0; k < 3; k++) { const y = (k - 1) * r * 0.24, w = r * 0.95, h = r * 0.13; if ((tri[i] >> k) & 1) g.fillRect(-w / 2, y - h / 2, w, h); else { g.fillRect(-w / 2, y - h / 2, w * 0.42, h); g.fillRect(w * 0.08, y - h / 2, w * 0.42, h) } } }, 0.68, 0.97), 5.6, -0.232)
    lay(ringTex(24, (g, i, r) => { g.font = fontAt('song', r * 0.62); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(STEM[i], 0, 0) }, 0.8, 0.97), 7.9, -0.231)
    lay(ringTex(36, (g, i, r) => { g.lineWidth = 5; g.beginPath(); g.arc(0, 0, r * 0.26, 0, TAU); g.stroke(); if (i % 3 === 0) g.strokeRect(-r * 0.1, -r * 0.1, r * 0.2, r * 0.2); else { g.beginPath(); g.arc(0, 0, r * 0.08, 0, TAU); g.fill() } }, 0.87, 0.98), 10.4, -0.23)
    // 太极台
    const tj = paint(1024, 1024, (g, w) => {
      const r = w / 2; g.translate(r, r); g.fillStyle = '#150c09'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill()
      const R = r * 0.86; g.fillStyle = '#e2a73c'; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); g.arc(0, R / 2, R / 2, Math.PI / 2, -Math.PI / 2, false); g.arc(0, -R / 2, R / 2, Math.PI / 2, -Math.PI / 2, true); g.fill()
      g.fillStyle = '#150c09'; g.beginPath(); g.arc(0, R / 2, R * 0.13, 0, TAU); g.fill(); g.fillStyle = '#e2a73c'; g.beginPath(); g.arc(0, -R / 2, R * 0.13, 0, TAU); g.fill(); g.strokeStyle = '#e2a73c'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, R + 14, 0, TAU); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r * 0.95, 0, TAU); g.stroke()
    })
    this.add(mesh(new THREE.CylinderGeometry(1.56, 1.66, 0.24, 80), mat('#1c100b', { rough: 0.35 }), 0, -0.125, 0))
    const rim = this.add(mesh(new THREE.TorusGeometry(1.57, 0.035, 10, 90), gold, 0, -0.01, 0)); rim.rotation.x = Math.PI / 2
    const top = mesh(new THREE.CircleGeometry(1.55, 72), new THREE.MeshPhysicalMaterial({ map: tj, roughness: 0.4, metalness: 0.35, clearcoat: 0.5 }), 0, 0, 0); top.rotation.x = -Math.PI / 2; this.taiji = this.add(new THREE.Group()); this.taiji.add(top)
    // 背光
    this.halo = new THREE.ShaderMaterial({ uniforms: { uTime: SUN.uTime, turn: { value: 0 }, on: { value: 0.5 }, c: { value: col('#ffb441') }, d: { value: col('#e2451c') } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: /* glsl */ `varying vec2 p;uniform float turn,on;uniform vec3 c,d;void main(){float r=length(p),a=atan(p.y,p.x);float px=fwidth(r)*1.2;
float s=0.;for(int i=0;i<3;i++){float R=.40+float(i)*.045;s+=smoothstep(.006+px,.006,abs(r-R))*(1.-.25*float(i));}
float k=cos(a*32.+turn*2.);float ray=smoothstep(.0,.35,k)*smoothstep(.52,.56,r)*smoothstep(.98,.60+.16*step(0.,cos(a*16.+turn)),r);
float scal=smoothstep(.02+px,.02,abs(r-(.735+.035*abs(sin(a*12.-turn*1.5)))));
gl_FragColor=vec4((c*s*1.1+mix(d,c,smoothstep(.95,.55,r))*ray*.42+c*scal*.8)*on,1.);}` })
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(8.2, 8.2), this.halo), 0, 2.05, -5.6)
    // 黄符
    const big = [ink('brush', '财'), ink('brush', '聚'), ink('brush', '来'), ink('brush', '发')], tex = big.map((b, i) => charm(i + 3, b))
    const cg = new THREE.PlaneGeometry(1.3, 3.55, 8, 24)
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1, n = i >> 1, a = s * (0.52 + n * 0.29), R = 5.7 + (n % 2) * 0.75
      const u: Record<string, THREE.IUniform> = { ...SUN, map: { value: tex[(i * 3 + (i >> 2)) % 4] }, noise: { value: noise }, show: { value: 1 }, heat: { value: 0 }, sway: { value: 1 }, id: { value: i * 1.7 } }
      const m = this.add(new THREE.Mesh(cg, new THREE.ShaderMaterial({
        uniforms: u, side: THREE.DoubleSide,
        vertexShader: 'uniform float uTime,sway,id;varying vec2 v;varying vec3 n_;varying float vz;void main(){v=uv;float d=1.-uv.y;float q=uTime*1.7+id;float w=(sin(q+d*3.4)*.16+sin(q*1.7+d*6.+uv.x*2.)*.05)*d*sway;float s=(cos(q+d*3.4)*.54+cos(q*1.7+d*6.+uv.x*2.)*.3)*d*sway;vec3 p=position+vec3(0.,0.,w);n_=normalize((modelMatrix*vec4(0.,s*.28,1.,0.)).xyz);vec4 e=modelViewMatrix*vec4(p,1.);vz=-e.z;gl_Position=projectionMatrix*e;}',
        fragmentShader: /* glsl */ `varying vec2 v;varying vec3 n_;varying float vz;uniform sampler2D map,noise;uniform vec3 uKey,uDir,uTop,uLow,uFog;uniform vec2 uFogAt;uniform float show,heat;void main(){vec3 n=n_;if(!gl_FrontFacing)n=-n;vec4 q=texture2D(map,gl_FrontFacing?v:vec2(1.-v.x,v.y));float g=texture2D(noise,v*vec2(1.,2.7)).g,g2=texture2D(noise,v*vec2(.4,1.)).b;
vec2 e=min(v,1.-v)*vec2(1.3,3.55);float edge=smoothstep(.0,.22,min(e.x,e.y));vec3 paper=vec3(.93,.66,.16)*(.80+.36*g)*(.74+.26*edge)*(.86+.28*g2);
float o=q.a>.02?q.r/1.:0.;float on=q.a*smoothstep(show+.004,show-.004,o);float front=q.a*smoothstep(.10,.0,abs(o-show))*step(.001,show)*step(show,.999);
float line=smoothstep(.012,.0,abs(min(e.x,e.y)-.07));vec3 c=mix(paper,vec3(.70,.10,.045),max(on*(.86+.14*g),line*.75));
float d=dot(n,uDir);vec3 r=c*(uKey*(max(d,0.)*.8+.22)+mix(uLow,uTop,n.y*.5+.5));r*=.86;r+=vec3(1.,.26,.05)*(front*4.+on*heat*1.7);gl_FragColor=vec4(mix(r,uFog,smoothstep(uFogAt.x,uFogAt.y,vz)),1.);}`,
      })), Math.sin(a) * R, 1.98 + (n % 2) * 0.42, -Math.cos(a) * R - 0.2)
      m.rotation.y = -a * 0.92; this.charms.push({ m, u, a, at: 9, heat: 0 })
    }
    // 元宝、铜钱
    const ig = ingotGeo(), cq = coinGeo()
    this.ingots = this.many(ig, gold, 26); this.rush = this.many(ig, gold, 28)
    this.vortex = this.many(cq, new THREE.MeshStandardMaterial({ color: '#f4bd52', metalness: 0.92, roughness: 0.3, emissive: '#ff8a1e', emissiveIntensity: 0.14 }), 150, false)
    this.coins = this.add(new Spray(coinGeo(0.11, 0.018), '#ffc65a', { n: 420, gravity: 9, drag: 0.35, spin: 13, glow: 0.06, shine: 1, floor: -0.2 }))
    this.bars = this.add(new Spray(ingotGeo().scale(0.3, 0.3, 0.3), '#ffbf4d', { n: 130, gravity: 9, drag: 0.2, spin: 6, glow: 0.05, shine: 1, floor: -0.12 }))
    const note = paint(256, 128, (g, w, h) => { g.fillStyle = '#d9576a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3b7b4'; g.fillRect(9, 9, w - 18, h - 18); g.fillStyle = '#c93f55'; g.font = fontAt('num', 60); g.fillText('100', 20, 60); g.fillStyle = '#d97757'; g.fillRect(150, 34, 78, 52); g.fillRect(142, 52, 94, 16); for (const x of [160, 176, 196, 212]) g.fillRect(x, 86, 9, 14); g.fillStyle = '#1c1714'; g.fillRect(168, 46, 8, 16); g.fillRect(202, 46, 8, 16) })
    this.notes = this.add(new Spray(new THREE.PlaneGeometry(0.44, 0.22), '#ffffff', { n: 160, gravity: 1.7, drag: 1.4, spin: 5, double: true, map: note, flutter: 0.6 }))
    // 蜡烛
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, a = s * (0.62 + (i >> 1) * 0.24), r = 4.35, x = Math.sin(a) * r, z = -Math.cos(a) * r * 0.92, h = 0.42 + ((i * 7) % 5) * 0.09; this.add(mesh(new THREE.CylinderGeometry(0.075, 0.085, h, 18), mat('#b3241a', { rough: 0.45, glow: 0.12 }), x, -0.24 + h / 2, z)); const f = flame(0.26, 0.5); f.position.set(x, -0.27 + h, z); this.add(f); this.fires.push(f); this.lamps.push(this.add(halo('#ff9a3c', 1.3, 0.5), x, -0.05 + h, z)) }
    // 九字
    ;[...ink('brush', '临兵斗者皆阵列前行')].forEach((c, i) => { const t = paint(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#fff'; g.font = fontAt('brush', 200); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c, w / 2, w * 0.54); g.lineWidth = 7; g.strokeStyle = '#fff'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.46, 0, TAU); g.stroke() }), a = (i - 4) * 0.33; const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), new THREE.MeshBasicMaterial({ map: t, color: col('#ff5a26').multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), Math.sin(a) * 3.1, 2.55 - Math.abs(i - 4) * 0.11, -Math.cos(a) * 1.9 - 0.2); m.visible = false; this.nine.push(m) })
    // 剑光
    this.slash = this.add(new THREE.Mesh(new THREE.RingGeometry(0.9, 2.1, 64, 1, 0, Math.PI * 1.15), new THREE.ShaderMaterial({ uniforms: { t: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying vec2 p;uniform float t;void main(){float r=length(p),a=atan(p.y,p.x);if(a<-.3)a+=6.2832;a/=3.61;float g=min(t*3.2,1.4);float k=smoothstep(g,g-.02,a)*smoothstep(g-.75,g,a);float e=smoothstep(.9,1.9,r)*smoothstep(2.1,2.02,r);e*=.6+.6*vn(vec2(r*30.,a*3.));gl_FragColor=vec4((vec3(1.,.38,.10)*e*2.+vec3(1.,.85,.6)*pow(e,4.)*2.)*k*smoothstep(1.,.4,t),1.);}' })), 0, 0.75, 0.75); this.slash.visible = false
    this.light = this.add(beam('#ffcf7a', 7, 0.25, 1.9, 0.9), 0, 6.6, 0)
    this.drift(new Drift({ n: 110, shape: 'ember', color: ['#ffb03a', '#ff7a2a'], box: [12, 5, 9], at: [0, -0.2, -1.5], vel: [0.05, 0.42, 0], size: 0.03, sway: 0.3, glow: 2.4, add: true }))
  }
  private write(i: number, now = false) { const c = this.charms[((i % 10) + 10) % 10]; c.at = now ? 0 : 0 }
  bar(n: number, k: Tick) {
    for (let i = 0; i < (k.energy > 0.7 ? 2 : 1); i++) this.write((this.next += 3))
    this.ringTo[0] += TAU / 8; this.ringTo[1] -= TAU / 24 * (n % 2 ? 2 : 1); this.ringTo[2] += TAU / 36
  }
  beat(n: number, k: Tick) { if (k.energy > 0.7) this.ringTo[1] -= TAU / 24; void n }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.stormTo = 0; this.gold.flop(); for (const c of this.charms) c.at = 0.8; return }
    this.gold.cheer(j === 'perfect' ? 1.2 : 0.6); this.roastUp = 1; this.pour = 1; if (j === 'perfect') this.toss.burst(6 + Math.min(14, combo / 2), 0, 1.5, -3, { speed: 2.6, up: 8, life: 2.1, spread: 1.6 })
    if (j !== 'perfect') { this.coins.burst(8, 0, 0.2, 0, { speed: 2.4, up: 3.6, life: 1.3 }); return }
    const n = Math.min(84, 16 + combo * 4)
    this.coins.emit(n, i => { const a = 0.95 + ((i * 0.618) % 1) * (TAU - 1.9), r = 1.65 + Math.random() * 0.4, s = 0.4 + Math.random() * 1.3; return { x: Math.sin(a) * r, y: -0.1, z: Math.cos(a) * r * 0.8 - 0.2, vx: Math.sin(a) * s, vy: 4.4 + Math.random() * 3.4, vz: -Math.abs(Math.cos(a)) * s, life: 1.5 + Math.random() * 0.8, size: 0.7 + Math.random() * 0.6 } })
    for (let i = 0; i < 10; i++) this.charms[i].heat = Math.max(this.charms[i].heat, i % 2 === combo % 2 || combo > 9 ? 1 : 0.4)
    if (combo % 5 === 0) this.bars.burst(16, 0, 3.4, -0.6, { speed: 3, up: 1, life: 1.7, spread: 2 })
  }
  cue(n: string) {
    if (n === 'cinnabar' || n === 'mantra') for (const c of this.charms) c.at = n === 'cinnabar' ? 0 : Math.min(c.at, 0.35)
    if (n === 'four') this.rushT = 0
    if (n === 'gold') this.bars.emit(60, () => ({ x: (Math.random() - 0.5) * 7, y: 5 + Math.random() * 2.5, z: -2.6 + Math.random() * 3.2, vx: 0, vy: -1, vz: 0, life: 2.4 + Math.random(), size: 0.8 + Math.random() * 0.7 }))
    if (n === 'cash') this.notes.emit(80, () => ({ x: (Math.random() - 0.5) * 8, y: 3.8 + Math.random() * 1.6, z: -2.4 + Math.random() * 3.4, vx: (Math.random() - 0.5) * 2, vy: 0, vz: (Math.random() - 0.5), life: 3.2 + Math.random(), size: 0.9 + Math.random() * 0.5 }))
    if (n === 'sword' || n === 'slash') { this.slashT = 0; this.slash.rotation.set(-0.5, 0, n === 'slash' ? 2.5 : 0.4) }
    if (n === 'array') this.nineT = 0
    if (n === 'taiji' || n === 'world') this.spin = 7
    if (n === 'sky' || n === 'bless') this.lightT = 0
    if (n === 'earth') { for (let i = 0; i < 3; i++) this.ringTo[i] += (i % 2 ? -1 : 1) * TAU / 2 }
    if (n === 'beyond') this.lift = 1
  }
  fever(l: number) { this.stormTo = [0, 0.12, 0.42, 0.75, 1][l]; if (l >= 3) this.toss.rain(26) }
  update(k: Tick) {
    const b = k.beat
    this.gold.step(k); this.pour = damp(this.pour, 0, 2.6, k.dt); this.roastUp = damp(this.roastUp, 0, 3.4, k.dt)
    const shake = k.kick * k.energy; this.pot.scale.set(1 + 0.03 * shake + 0.05 * this.pour, 1 - 0.045 * shake + 0.09 * this.pour, 1 + 0.03 * shake); this.pot.rotation.z = 0.025 * Math.sin(b * Math.PI) * k.energy
    this.hoard.scale.y = 1 + 0.1 * k.low * k.energy + 0.3 * this.pour; haloOn(this.potGlow, 0.3 + 0.08 * k.fever + 0.22 * shake + 0.4 * this.pour)
    this.roast.position.y = 0.48 + 0.7 * Math.sin(Math.PI * Math.min(1, this.roastUp)) ** 0.8 + 0.05 * Math.abs(Math.sin(b * Math.PI)); this.roast.rotation.y = -0.5 + this.roastUp * TAU
    // 场子热了，盆里一直往外冒铜钱
    if (k.fever > 1.4 && Math.random() < k.dt * (5 + k.fever * 7)) this.coins.burst(3, 0, 1.6, -3, { speed: 2.4, up: 7, life: 2, spread: 1.6 })
    for (const c of this.charms) { c.at += k.dt; c.heat = damp(c.heat, 0.05 * k.fever, 2.4, k.dt); c.u.show.value = clamp(c.at / 1.5); c.u.heat.value = c.heat + 0.12 * k.kick * k.energy; c.u.sway.value = 0.7 + 0.5 * k.energy + 0.8 * k.hit }
    this.rings.forEach((r, i) => { this.ringA[i] = damp(this.ringA[i], this.ringTo[i], 11, k.dt); r.rotation.z = this.ringA[i]; (r.material as THREE.MeshBasicMaterial).color.set(GOLD).multiplyScalar(0.28 + 0.1 * k.fever + 0.3 * k.kick * k.energy + 0.9 * k.hit) })
    this.spin = damp(this.spin, 0.16 + 0.12 * k.fever, 1.1, k.dt); this.taiji.rotation.y += this.spin * k.dt
    const h = this.halo.uniforms; (h.turn.value as number) += k.dt * (0.12 + 0.3 * k.energy); h.on.value = 0.26 + 0.13 * k.fever + 0.16 * k.kick * k.energy + 0.6 * k.hit
    // 绕场的元宝
    const n = 5 + k.fever * 5
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU * 3 + k.now * 0.16, on = smooth(i - 0.5, i + 0.5, n), r = 3.05 + 0.5 * Math.sin(i * 2.1), y = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(i * 1.7)) + 0.12 * Math.sin(b * Math.PI + i) + 0.7 * this.lift; this.ingots.put(i, Math.sin(a) * r, y, -Math.abs(Math.cos(a)) * r * 0.75 - 0.35, 0.1, a + i + k.now * 0.4, 0.12 * Math.sin(b * Math.PI + i), Math.max(0.0001, 0.42 * on * (1 + 0.1 * k.kick))) }
    this.ingots.flush()
    this.rushT += k.dt; this.rush.visible = this.rushT < 1.7
    if (this.rush.visible) { for (let i = 0; i < 28; i++) { const d = i % 4, q = i >> 2, t = clamp((this.rushT - q * 0.085) / 0.95), e = t * t, a = d * (TAU / 4) + 0.5, r = lerp(10, 1.75, e); this.rush.put(i, Math.sin(a) * r, 0.1 + 2.1 * Math.sin(Math.PI * t) * (0.7 + 0.06 * q), Math.cos(a) * r - 0.2, t * 7, a, 0, t <= 0 || t >= 1 ? 0.0001 : 0.55) } this.rush.flush(); if (this.rushT - k.dt < 1.0 && this.rushT >= 1.0) this.coins.burst(120, 0, 0.3, 0, { speed: 3.2, up: 6, life: 2, spread: 3 }) }
    // 铜钱旋风
    this.storm = damp(this.storm, this.stormTo, 1.4, k.dt); this.lift = damp(this.lift, 0, 0.5, k.dt); this.vortex.visible = this.storm > 0.02
    if (this.vortex.visible) { for (let i = 0; i < 150; i++) { const f = i / 150, y = ((f * 3.6 + k.now * (0.35 + 0.3 * this.storm)) % 3.6), a = i * 2.4 + k.now * (1.5 + 1.2 * this.storm) + y * 0.8, r = 1.95 + 0.42 * y + 0.18 * Math.sin(i * 7.3), front = smooth(0.2, 1.4, Math.cos(a) * r), on = i < this.storm * 150 ? 1 : 0; this.vortex.put(i, Math.sin(a) * r, y * (1 - front * 0.8) - 0.1, Math.cos(a) * r * 0.86, k.now * 3 + i, a, i, Math.max(0.0001, on * 0.2 * smooth(0, 0.4, y) * (1 - smooth(3.0, 3.6, y)))) } this.vortex.flush() }
    this.fires.forEach((f, i) => flameOn(f, 0.75 + 0.1 * k.fever + 0.25 * k.kick * ((i + Math.floor(b)) % 2) + 0.7 * k.hit)); for (const l of this.lamps) haloOn(l, 0.6 + 0.3 * k.kick + 0.8 * k.hit)
    // 九字，半拍一个
    this.nineT += (k.dt * this.st.song.bpm) / 60
    this.nine.forEach((m, i) => { const t = this.nineT - i * 0.5; m.visible = t > 0 && this.nineT < 9; if (m.visible) { m.scale.setScalar(back(clamp(t * 2.4), 2.4) * (1 + 0.05 * k.kick)); (m.material as THREE.MeshBasicMaterial).color.set('#ff5a26').multiplyScalar((0.9 + 2.6 * hitEnv(t, 2)) * clamp((9 - this.nineT) * 1.2)); m.lookAt(this.st.cam.position) } })
    this.slashT += k.dt; this.slash.visible = this.slashT < 0.6; (this.slash.material as THREE.ShaderMaterial).uniforms.t.value = clamp(this.slashT / 0.6)
    this.lightT += k.dt; beamOn(this.light, 0.05 * k.fever + 0.8 * hitEnv(this.lightT, 0.9) + 0.4 * k.hit)
  }
}
