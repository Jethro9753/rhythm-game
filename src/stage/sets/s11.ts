import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Drift, LIT_HEAD, Rings, Spray, SUN } from '../fx'
import { box, clamp, col, damp, hitEnv, lerp, mat, mesh, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Beat, Bits, lathe } from './parts'

const G = -0.42
/** 剪纸小人有这么多种，各占贴图一格 */
const KINDS = 6
interface Imp { x: number; y: number; z: number; s: number; kind: number; up: number; want: number; t: number; vx: number; vy: number; vz: number; r: number; wait: number }

/** 别让小人反了天儿：云海上的雷台。乌云里冒出一队队剪纸小人，
 *  按中一次劈一道雷，把他们抽飞；断了他们就越来越多 */
export class S11 extends Set {
  look: Look = {
    sky: ['#060a18', '#1c2f50', '#7488a4'], skyMid: 0.2,
    skyExtra: /* glsl */ `vec2 q=vec2(d.x/(abs(d.y)+.32),1./(abs(d.y)+.32));float f=fbm(q*1.3+vec2(uTime*.035,0.)),g=fbm(q*2.7-vec2(uTime*.05,3.));float k=smoothstep(.35,.8,f*.65+g*.45);
      c=mix(c,vec3(.018,.028,.07),k*.86*smoothstep(-.05,.15,d.y));c+=vec3(.16,.21,.33)*smoothstep(.52,.36,abs(f-.5)*2.+g*.4)*k*.5;
      c+=vec3(1.,.90,.62)*uHit*smoothstep(.45,.75,g)*.42*exp(-abs(d.x)*1.4);c*=mix(.16,1.,smoothstep(-.2,.0,d.y));`,
    fog: ['#31466a', 11, 48],
    key: ['#ffe6c0', 2.8, [0.45, 0.8, 0.8]],
    rim: ['#9ccbff', 3.6, [-0.4, 0.5, -1]],
    fill: ['#5d7bb0', '#241a24', 1.0],
    env: 0.5,
    grade: { exposure: 1.08, contrast: 1.13, sat: 1.02, lo: '#e8f0ff', hi: '#fff4dc', bloom: 0.55, focus: 6.8, range: 4.2, blur: 0.4 },
    cam: { el: 0.075, dist: 7.6, y: 1.12, fov: 33 },
    crew: ['#e8dcc0', '#5b76a0', '#b98a45', '#8fa3b8'],
    combo: { color: '#fff6da', hot: '#ffd23e', at: [0, 1.78, -2.2], size: 0.15 },
    ring: '#fff0b3',
    moves: { easy: ['lock', 'step', 'groove', 'march', 'pump'], hot: ['spin', 'mill', 'copter', 'pump', 'jack', 'lock', 'run'] },
  }
  private skin!: THREE.MeshStandardMaterial
  private drums: { x: number; y: number; z: number; ry: number; v: number }[] = []
  private barrel!: Many; private face!: Many; private rims!: Many; private frame!: THREE.Group
  private imps: Imp[] = []
  private imp!: Many; private impA!: THREE.InstancedBufferAttribute
  private layers: { o: THREE.Mesh; m: THREE.ShaderMaterial; y: number; sp: number }[] = []
  private air!: { flash: { value: THREE.Vector4 }; grey: { value: number } }
  private pad!: Many
  private pads: number[][] = []
  private bolts: { m: THREE.Mesh; t: number }[] = []
  private boltAt = 0
  private flash = new THREE.PointLight('#fff0b8', 0, 16, 1.2)
  private bits!: Spray; private scrap!: Spray; private crumbs!: Spray
  private ringUp = new Rings(5)
  private whipLeft = 0
  private next = 0
  private bold = 0
  private b: Record<string, Beat> = {
    snake: new Beat(2.4, 0.3, 1), smoke: new Beat(2.6, 0.3, 1.4), sigh: new Beat(1.6, 0.4, 1.4), drill: new Beat(2.2, 0.3, 1), aside: new Beat(2, 0.3, 1), gossip: new Beat(2.8, 0.2, 0.8),
    envy: new Beat(2.4, 0.3, 1.2), cake: new Beat(2.2, 0.2, 0.8), flip: new Beat(1.6, 0.3, 0.9), step: new Beat(1.6, 0.05, 0.4), trick: new Beat(2.4, 0.2, 1),
  }
  private cookie!: THREE.Mesh
  private rings!: Drift

  build() {
    this.makeStage(); this.makeClouds(); this.makeImps(); this.makeBolts()
    this.bits = this.add(new Spray(box(0.035, 0.035, 0.1, 0), '#fff2b0', { n: 420, gravity: 5, drag: 0.8, spin: 9, glow: 6 }))
    this.scrap = this.add(new Spray(new THREE.CircleGeometry(0.07, 3), '#d8362c', { n: 420, gravity: 1.1, drag: 1.5, spin: 5, flutter: 0.6, double: true, glow: 0.25 }))
    this.crumbs = this.add(new Spray(box(0.05, 0.03, 0.05, 0.01), '#e6b566', { n: 80, gravity: 6, drag: 0.4, spin: 6 }))
    this.drift(new Drift({ n: 150, shape: 'paper', color: ['#c8322b', '#a62a26', '#e0b04a'], box: [18, 7, 9], at: [0, -1, -3], vel: [0.5, -0.32, 0], size: 0.032, sway: 0.5, tumble: true, glow: 0.1 }))
    // 小人吐的烟圈
    this.rings = this.drift(new Drift({ n: 26, shape: 'dot', color: '#c9d6ea', box: [10, 3, 3], at: [0, 0.4, -4.5], vel: [0.2, 0.6, 0], size: 0.26, sway: 0.2, glow: 0.05, opacity: 0.3 })); this.rings.show = 0
    this.add(this.flash, 0, 3.4, -2.4); this.add(this.ringUp)
  }

  private makeStage() {
    // 脚下的大鼓：牛皮鼓面，一圈铜钉，红漆鼓身
    const top = (big: boolean) => paint(1024, 1024, (g, w) => {
      const c = w / 2, r = rng(big ? 4 : 9), f = g.createRadialGradient(c, c, 20, c, c, c); f.addColorStop(0, '#d8c296'); f.addColorStop(0.62, '#c9ac78'); f.addColorStop(1, '#8d6a40'); g.fillStyle = f; g.fillRect(0, 0, w, w)
      for (let i = 0; i < 340; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '92,60,34' : '255,240,208'},${r() * 0.07})`; g.beginPath(); g.ellipse(r() * w, r() * w, 20 + r() * 120, 6 + r() * 36, r() * 3, 0, TAU); g.fill() }
      g.translate(c, c)
      // 三团火纹追着转，雷神鼓上常见的
      const swirl = (R: number, k: string) => { g.fillStyle = k; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i / 3) * TAU); g.beginPath(); g.arc(0, -R * 0.5, R * 0.36, 0, TAU); g.fill(); g.beginPath(); g.moveTo(R * 0.34, -R * 0.56); g.bezierCurveTo(R * 0.52, -R * 0.1, R * 0.3, R * 0.34, -R * 0.12, R * 0.62); g.bezierCurveTo(R * 0.12, R * 0.2, R * 0.12, -R * 0.1, -R * 0.1, -R * 0.24); g.fill(); g.restore() } }
      swirl(c * (big ? 0.44 : 0.62), '#a3271f'); g.strokeStyle = '#a3271f'; g.lineWidth = big ? 15 : 24; g.beginPath(); g.arc(0, 0, c * (big ? 0.62 : 0.8), 0, TAU); g.stroke()
      if (big) { g.lineWidth = 6; g.beginPath(); g.arc(0, 0, c * 0.66, 0, TAU); g.stroke(); g.lineWidth = 9; for (let i = 0; i < 24; i++) { g.save(); g.rotate((i / 24) * TAU); g.beginPath(); g.moveTo(-34, -c * 0.72); g.lineTo(26, -c * 0.72); g.lineTo(26, -c * 0.82); g.lineTo(-14, -c * 0.82); g.lineTo(-14, -c * 0.765); g.lineTo(8, -c * 0.765); g.stroke(); g.restore() } }
      g.fillStyle = 'rgba(48,26,16,.9)'; g.lineWidth = 1; for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; g.beginPath(); g.arc(Math.cos(a) * c * 0.94, Math.sin(a) * c * 0.94, big ? 9 : 14, 0, TAU); g.fill() }
    })
    this.skin = mat('#ffffff', { rough: 0.7, map: top(true) }); this.skin.emissive = col('#ffcf6a'); this.skin.emissiveIntensity = 0
    const s = this.add(mesh(new THREE.CircleGeometry(1.52, 80), this.skin, 0, 0, 0)); s.rotation.x = -Math.PI / 2
    this.add(mesh(lathe([[1.36, G - 0.5], [1.62, G - 0.28], [1.7, G + 0.02], [1.66, -0.12], [1.56, -0.02], [1.52, 0.004]], 80), mat('#8f2620', { rough: 0.34 })))
    const st = new Bits(); st.put(new THREE.TorusGeometry(1.565, 0.05, 10, 80), '#a37a40', 0, -0.045, 0, Math.PI / 2); st.put(new THREE.TorusGeometry(1.68, 0.035, 8, 80), '#a37a40', 0, G + 0.14, 0, Math.PI / 2)
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; st.put(new THREE.SphereGeometry(0.034, 8, 6), '#c89a50', Math.cos(a) * 1.625, -0.1, Math.sin(a) * 1.625) }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; st.put(new THREE.TorusGeometry(0.09, 0.02, 8, 18), '#c89a50', Math.cos(a) * 1.72, G + 0.02, Math.sin(a) * 1.72, 0, -a + Math.PI / 2, 0) }
    this.add(st.mesh({ rough: 0.35, metal: 0.65 }))
    // 雷公的连鼓：身后竖着一大圈小鼓
    const f = new THREE.Group(); this.add(f, 0, 1.18, -3.55); this.frame = f
    const hoop = new Bits(); hoop.put(new THREE.TorusGeometry(2.72, 0.06, 10, 90), '#8c6a3a', 0, 0, -0.12); hoop.put(new THREE.TorusGeometry(2.36, 0.028, 8, 90), '#8c6a3a', 0, 0, -0.12); f.add(hoop.mesh({ rough: 0.35, metal: 0.7 }))
    const n = 11, prof: [number, number][] = [[0.3, -0.2], [0.37, -0.08], [0.37, 0.08], [0.3, 0.2]], bg = lathe(prof, 26); bg.rotateX(Math.PI / 2)
    for (let i = 0; i < n; i++) { const a = -0.62 + (i / (n - 1)) * (Math.PI + 1.24); this.drums.push({ x: Math.cos(a) * 2.72, y: Math.sin(a) * 2.72, z: 0.05, ry: 0, v: 0 }) }
    const all = this.drums.length
    this.barrel = this.many(bg, mat('#8f2620', { rough: 0.36 }), all); this.rims = this.many(new THREE.TorusGeometry(0.3, 0.032, 8, 30), mat('#b98a45', { rough: 0.3, metal: 0.75 }), all)
    const fm = mat('#ffffff', { rough: 0.65, map: top(false) }); fm.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance+=vec3(1.,.74,.30)*max(vColor.r-1.,0.)*1.5;\n#endif').replace('#include <color_fragment>', 'diffuseColor.rgb*=min(vColor.rgb,vec3(1.));') }
    this.face = this.many(new THREE.CircleGeometry(0.3, 36), fm, all, false)
    for (const m of [this.barrel, this.rims, this.face]) f.add(m)
    for (let i = 0; i < all; i++) this.face.tint(i, col('#ffffff'))
  }

  /** 云海：一层层剪纸祥云，像老戏台上的布景片，左右错着走。雷一劈，边上的金线先亮 */
  private makeClouds() {
    // 一段能左右接上的云纹：红通道是刻线，绿通道是往下的深浅，透明的地方剪掉
    const strip = (seed: number) => paint(2048, 512, (g, w, h) => {
      const R = rng(seed), list: [number, number, number, number][] = []
      for (let x = 0; x < w; x += 92 + R() * 46) list.push([x, 104 + R() * 64, 62 + R() * 40, 1])
      for (let j = 1; j < 5; j++) for (let x = (j % 2) * 60; x < w - 30; x += 128 + R() * 40) list.push([x, 130 + j * 82 + R() * 26, 74 + R() * 30, 0.42 - j * 0.07])
      g.lineCap = 'round'
      list.forEach(([x, y, r, k]) => { for (const o of [-w, 0, w]) {
        const X = x + o; if (X < -200 || X > w + 200) continue
        const f = g.createLinearGradient(0, y - r, 0, y + r * 1.5), v = Math.round(255 * (1 - y / h)); f.addColorStop(0, `rgb(0,${v},0)`); f.addColorStop(1, `rgb(0,${Math.max(0, v - 90)},0)`); g.fillStyle = f
        g.beginPath(); g.arc(X, y, r, Math.PI, 0); g.lineTo(X + r, h); g.lineTo(X - r, h); g.fill()
        g.strokeStyle = `rgb(${Math.round(255 * k)},${v},0)`; g.lineWidth = k > 0.9 ? 9 : 5; g.beginPath(); g.arc(X, y, r - 4, Math.PI * 0.98, Math.PI * 0.02); g.stroke()
        // 里面一道卷进去的云头纹
        const s = Math.sin(x) > 0 ? 1 : -1; g.strokeStyle = `rgb(${Math.round(150 * k)},${v},0)`; g.lineWidth = 5; g.beginPath(); for (let q = 0; q <= 40; q++) { const t = q / 40, a = Math.PI * (1 + 0.1) + t * 8.4, e = r * (0.7 - t * 0.56); g.lineTo(X + s * Math.cos(a) * e, y + 6 + Math.sin(a) * e) } g.stroke()
      } })
    }, { repeat: [1, 1] })
    const tex = [strip(5), strip(21)]
    const flash = { value: new THREE.Vector4(0, 2, -4, 0) }, grey = { value: 0 }
    this.air = { flash, grey }
    // [z, 云顶多高, 底色, 亮边, 往哪边走]
    const rows: [number, number, string, string, number][] = [[-16, 3.5, '#8397b6', '#c4d2e6', 0.05], [-11.2, 2.35, '#5d779f', '#b3c5e0', -0.09], [-8.1, 1.45, '#40598a', '#a5bbdf', 0.13], [-5.75, 0.72, '#2c426d', '#b0c5e6', -0.18], [-4.05, 0.02, '#1f3158', '#d3e0f4', 0.22], [2.3, -0.7, '#1a2a4d', '#c4d4ec', -0.26], [3.4, -0.52, '#14223f', '#93aacb', 0.3]]
    rows.forEach(([z, y, c, e, sp], i) => {
      const W = i < 5 ? 78 - i * 6 : 40, H = 3.4, m = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { ...SUN, map: { value: tex[i % 2] }, c: { value: col(c) }, e: { value: col(e) }, go: { value: 0 }, n: { value: W / (H * 4) }, uFlash: flash, uGrey: grey, uHit: { value: 0 } },
        vertexShader: 'varying vec2 vu;varying vec3 vw;varying float vz;uniform float go,n;void main(){vu=vec2(uv.x*n+go,uv.y);vec4 w=modelMatrix*vec4(position,1.);vw=w.xyz;vec4 q=viewMatrix*w;vz=-q.z;gl_Position=projectionMatrix*q;}',
        fragmentShader: LIT_HEAD + /* glsl */ `uniform sampler2D map;uniform vec3 c,e;uniform vec4 uFlash;uniform float uGrey,uHit;varying vec2 vu;varying vec3 vw;varying float vz;void main(){vec4 t=texture2D(map,vu);if(t.a<.5)discard;
 vec3 base=c*(.42+1.45*t.g*t.g);base=mix(base,vec3(dot(base,vec3(.33)))*.8,uGrey*.7);vec3 r=base*(uTop*1.5+uKey*.5);float d=length(vw-uFlash.xyz),f=uFlash.w*exp(-d*.34);
 r+=e*t.r*(.34+.25*uHit)*(1.-.6*uGrey);r+=vec3(1.,.80,.42)*f*(.30*t.g+1.5*t.r);gl_FragColor=vec4(foggy(r,vz*.55),1.);}`,
      })
      const o = this.add(new THREE.Mesh(new THREE.PlaneGeometry(W, H), m), 0, y - H / 2 + 0.35, z); this.layers.push({ o, m, y: o.position.y, sp })
    })
    // 脚下几朵厚云：伴舞站两朵大的，别处漂几朵小的
    const sh = new THREE.Shape(); for (let q = 0; q <= 120; q++) { const a = (q / 120) * TAU, r = 0.86 + 0.16 * Math.abs(Math.sin(a * 4 + 0.4)) ** 0.7; sh[q ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.15, 0)
    this.pads = [[-2.95, -0.62, 1.85, 1.2, 0], [2.95, -0.62, 1.85, 1.2, 0], [-5.6, 0.9, 1.0, 0.7, -0.35], [5.7, 0.7, 1.1, 0.7, -0.3], [-6.8, -1.9, 1.3, 0.8, 0.15], [6.9, -2.0, 1.3, 0.8, 0.1]]
    this.pad = this.many(g, mat('#a9bcd8', { rough: 0.85 }), this.pads.length * 2)
    this.pads.forEach((_, i) => { this.pad.tint(i * 2, col('#a3b5d0')); this.pad.tint(i * 2 + 1, col('#5d779f')) })
  }

  /** 剪纸小人：歪嘴斜眼的六种姿势，边上剪出锯齿和月牙 */
  private makeImps() {
    const W = 256, tex = paint(W * KINDS, 384, g => {
      const eyeS = (x: number, y: number, q: number, s = 1) => { g.beginPath(); g.ellipse(x, y, 15 * s, 7 * s, q, 0, TAU); g.fill() }
      for (let i = 0; i < KINDS; i++) {
        g.save(); g.beginPath(); g.rect(i * W, 0, W, 384); g.clip(); g.translate(i * W + W / 2, 0)
        g.fillStyle = g.strokeStyle = '#ffffff'; g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'source-over'
        const lean = [0, -0.1, 0.12, 0, 0.06, -0.06][i]; g.translate(0, 372); g.rotate(lean); g.translate(0, -372)
        // 身子：大褂，下摆剪成一排尖
        g.beginPath(); g.moveTo(-36, 164); g.quadraticCurveTo(-60, 250, -64, 330); for (let q = 0; q < 8; q++) { g.lineTo(-64 + q * 16 + 8, 346); g.lineTo(-64 + (q + 1) * 16, 330) } g.quadraticCurveTo(60, 250, 36, 164); g.closePath(); g.fill()
        // 腿、翘头鞋
        g.lineWidth = 19; g.beginPath(); g.moveTo(-26, 330); g.lineTo(-30, 366); g.lineTo(-54, 366); g.moveTo(26, 330); g.lineTo(30, 366); g.lineTo(54, 364); g.stroke()
        // 胳膊
        g.lineWidth = 21; g.beginPath()
        if (i === 0) { g.moveTo(-34, 186); g.lineTo(-86, 220); g.lineTo(-44, 262); g.moveTo(34, 186); g.lineTo(86, 220); g.lineTo(44, 262) } // 叉腰
        if (i === 1) { g.moveTo(-34, 188); g.lineTo(-84, 236); g.lineTo(-92, 286); g.moveTo(34, 186); g.lineTo(82, 160); g.lineTo(56, 118) } // 捂着嘴嘀咕
        if (i === 2) { g.moveTo(34, 188); g.lineTo(84, 236); g.lineTo(92, 286); g.moveTo(-34, 186); g.lineTo(-82, 160); g.lineTo(-56, 118) }
        if (i === 3) { g.moveTo(-34, 188); g.lineTo(-96, 130); g.lineTo(-104, 76); g.moveTo(34, 188); g.lineTo(96, 130); g.lineTo(104, 76) } // 得意地举手
        if (i === 4) { g.moveTo(-34, 188); g.lineTo(-76, 250); g.lineTo(-20, 262); g.moveTo(34, 188); g.lineTo(98, 190); g.lineTo(118, 172) } // 指指点点
        if (i === 5) { g.moveTo(-34, 188); g.lineTo(-70, 232); g.lineTo(-8, 240); g.moveTo(34, 188); g.lineTo(70, 232); g.lineTo(8, 240) } // 搓手
        g.stroke()
        // 脑袋和瓜皮帽，后面一条小辫
        g.beginPath(); g.ellipse(0, 104, 62, 54, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, 70, 58, 34, 0, Math.PI, TAU); g.fill(); g.fillRect(-66, 64, 132, 12); g.beginPath(); g.arc(0, 32, 11, 0, TAU); g.fill()
        g.lineWidth = 9; g.beginPath(); g.moveTo(i % 2 ? 56 : -56, 122); g.quadraticCurveTo(i % 2 ? 96 : -96, 140, i % 2 ? 82 : -82, 178); g.stroke()
        // 剪空的地方：斜眼、歪嘴、八字胡、月牙花纹
        g.globalCompositeOperation = 'destination-out'
        const s = i % 2 ? 1 : -1; eyeS(-24, 98, 0.35 + 0.1 * s); eyeS(24, 98, -0.35 + 0.1 * s)
        g.lineWidth = 7; g.beginPath(); g.moveTo(-42, 82); g.lineTo(-10, 88); g.moveTo(42, 82); g.lineTo(10, 88); g.stroke()
        g.beginPath(); if (i === 3 || i === 0) { g.moveTo(-30, 122); g.quadraticCurveTo(s * 10, 158, 34, 118); g.quadraticCurveTo(s * 6, 136, -30, 122); g.fill() } else { g.moveTo(-26, 134 + s * 5); g.quadraticCurveTo(0, 120, 28, 134 - s * 8); g.stroke() }
        g.lineWidth = 4; g.beginPath(); g.moveTo(0, 116); g.quadraticCurveTo(-18, 110, -30, 120); g.moveTo(0, 116); g.quadraticCurveTo(18, 110, 30, 120); g.stroke()
        g.fillRect(-52, 68, 104, 4); g.lineWidth = 5; g.beginPath(); g.moveTo(0, 172); g.lineTo(0, 312); g.stroke()
        for (const e of [-1, 1]) for (let q = 0; q < 3; q++) { g.beginPath(); g.arc(e * (22 + q * 5), 206 + q * 40, 12, e > 0 ? -1.3 : 1.84, e > 0 ? 1.3 : 4.44); g.arc(e * (17 + q * 5), 206 + q * 40, 11, e > 0 ? 1.2 : 4.34, e > 0 ? -1.2 : 1.94, true); g.fill() }
        g.beginPath(); for (let q = 0; q <= 16; q++) { const a = (q / 16) * TAU, r = q % 2 ? 6 : 14; g.lineTo(Math.cos(a) * r, 50 + Math.sin(a) * r * 0.8) } g.fill()
        g.restore()
      }
    })
    const g = new THREE.PlaneGeometry(1, 1.5, 1, 6); g.translate(0, 0.75, 0)
    const N = 64; this.impA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.impA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', this.impA)
    this.imp = this.many(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...SUN, map: { value: tex }, uGreen: { value: 0 }, uFlash: this.air.flash },
      vertexShader: LIT_HEAD + /* glsl */ `attribute vec4 aI;varying vec2 vu;varying float vz,vb,vs;varying vec3 vw;void main(){vu=vec2((aI.x+uv.x)/${KINDS}.,uv.y);vb=uv.y;vs=aI.w;vec3 p=position;p.x+=aI.y*uv.y*uv.y;p.z+=aI.z*uv.y*uv.y+.05*sin(uv.y*5.+uTime*3.+aI.x*3.);vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vw=w.xyz;vec4 q=viewMatrix*w;vz=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: LIT_HEAD + /* glsl */ `uniform sampler2D map;uniform float uGreen;uniform vec4 uFlash;varying vec2 vu;varying float vz,vb,vs;varying vec3 vw;void main(){float a=texture2D(map,vu).a;if(a<.5)discard;vec3 c=mix(vec3(.62,.05,.035),vec3(.90,.13,.08),vb);c=mix(c,vec3(.16,.62,.24),uGreen*smoothstep(.55,.85,vb));
 vec3 r=lit(c,vec3(0.,.35,.93))*.95+c*.03;r+=vec3(1.,.85,.5)*vs*1.6;r+=c*vec3(1.6,1.2,.7)*uFlash.w*exp(-length(vw-uFlash.xyz)*.35)*1.2;gl_FragColor=vec4(foggy(r,vz*.8),1.);}`,
    }), N, false)
    const R = rng(77)
    // 三排，前排矮后排高，中间让开主角
    for (let i = 0; i < N; i++) {
      const row = i % 3, q = Math.floor(i / 3), n = Math.ceil(N / 3), x = ((q + 0.5) / n - 0.5) * [13.5, 17, 21][row] + (R() - 0.5) * 0.3
      this.imps.push({ x, y: [-0.45, 0.22, 0.95][row], z: [-4.75, -6.7, -9.3][row] + (R() - 0.5) * 0.5, s: [0.82, 0.98, 1.2][row] * (0.88 + R() * 0.24), kind: (R() * KINDS) | 0, up: 0, want: 0, t: -1, vx: 0, vy: 0, vz: 0, r: 0, wait: R() })
    }
    this.cookie = this.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.13, 28), mat('#ffffff', { rough: 0.8, map: paint(256, 256, (g, w) => { g.fillStyle = '#dca653'; g.fillRect(0, 0, w, w); const r = rng(2); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#8a5426' : '#f3cf8c'; g.beginPath(); g.arc(r() * w, r() * w, 6 + r() * 9, 0, TAU); g.fill() } }) }), 0, -9, 0)); this.cookie.visible = false
  }

  /** 闪电：一次建好六副有分叉的，用的时候挪过去闪一下 */
  private makeBolts() {
    const R = rng(3)
    for (let q = 0; q < 6; q++) {
      const p: number[] = [], u: number[] = [], id: number[] = []
      // 主干走完再走分叉
      const parts: [number, number, number, number, number, number, number][] = [[0, 0, 0, 0, 6.4, 0.075, 0]]
      while (parts.length) {
        const [x, y, z, dx, len, w, d] = parts.shift()!, n = Math.max(3, Math.round(len / 0.34)); let px = x, py = y
        for (let i = 0; i <= n; i++) {
          const t = i / n, e = w * (1 - t * (d ? 0.92 : 0.4)), k = p.length / 3; p.push(px - e, py, z, px + e, py, z); u.push(0, d, 1, d); if (i < n) id.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
          if (d < 2 && i > 1 && i < n - 1 && R() < (d ? 0.2 : 0.4)) parts.push([px, py, z, (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.7), len * (0.18 + R() * 0.24), w * 0.5, d + 1])
          px += (len / n) * dx + (R() - 0.5) * 0.36 * (d ? 0.7 : 1); py -= (len / n) * (0.8 + R() * 0.4)
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(id)
      const m = this.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { v: { value: 0 } }, vertexShader: 'varying vec2 q;varying float y;void main(){q=uv;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;varying float y;uniform float v;void main(){float a=1.-abs(q.x*2.-1.);float grow=smoothstep(-9.*(1.-v)-1.,0.,y+9.);gl_FragColor=vec4(mix(vec3(1.,.72,.26),vec3(1.,.98,.86),smoothstep(.2,.7,a))*(4.4/(1.+q.y*.8))*smoothstep(0.,.35,a)*v,1.);}' })))
      m.visible = false; m.frustumCulled = false; m.renderOrder = 5; this.bolts.push({ m, t: 9 })
    }
  }

  /** 往 (x, z) 劈一道，抽飞附近的 n 个小人 */
  private strike(x: number, z: number, n: number, ground = 0) {
    const b = this.bolts[this.boltAt++ % this.bolts.length]
    b.t = 0; b.m.visible = true; b.m.position.set(x, ground + 5.0, z); b.m.scale.set((Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.4), 0.94, 1)
    const f = this.air.flash.value; f.set(x, ground + 1.2, z, 1.15)
    this.flash.position.set(x * 0.8, 3, z + 1.6); this.flash.intensity = 11
    this.bits.burst(18, x, ground + 0.3, z + 0.2, { speed: 3.4, up: 3.2, life: 0.8, size: 1.2, spread: 0.3 })
    this.ringUp.go('#ffe6a0', 1.8, 0.7, 1.3, ground + 0.05, x, z)
    const near = this.imps.filter(i => i.t < 0 && i.up > 0.3).sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z)).slice(0, n)
    for (const i of near) {
      i.t = 0; i.vx = (i.x - x) * 0.8 + (Math.random() - 0.5) * 3.2; i.vy = 3.6 + Math.random() * 2.6; i.vz = 0.6 + Math.random() * 1.8; i.r = (Math.random() - 0.5) * 7; i.want = 0
      this.scrap.burst(5, i.x, i.y + 0.7, i.z, { speed: 1.6, up: 2, life: 2.4, size: 1, spread: 0.6 })
    }
  }
  private pick(): [number, number, number] { const a = this.imps.filter(i => i.t < 0 && i.up > 0.4), i = a[(Math.random() * a.length) | 0]; return i ? [i.x, i.z, i.y] : [(Math.random() - 0.5) * 9, -6, 0.3] }

  beat(n: number, k: Tick) {
    // 小鼓轮着响：一拍一面，热起来就两面对着响
    const m = this.drums.length; this.drums[n % m].v = 1; if (k.fever > 1.5) this.drums[(m - 1 - (n % m)) % m].v = 1; if (k.fever > 3.2 && n % 4 === 0) for (const d of this.drums) d.v = Math.max(d.v, 0.8)
    if (this.whipLeft > 0) { this.whipLeft--; const x = [-3.6, 3.4, -1.9, 2.1, 0][this.whipLeft % 5]; this.strike(x, -5.4, 7, 0.2); this.st.jolt(0.32) }
  }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.bold = 1; for (const i of this.imps) if (i.t < 0) i.want = 1; return }
    if (j === 'bad') { this.bold = Math.max(this.bold, 0.5); return }
    this.bold = 0
    for (const d of this.drums) d.v = 1
    const n = j === 'perfect' ? 1 + (combo > 12 ? 1 : 0) + (combo > 26 ? 1 : 0) : 0
    for (let q = 0; q < n; q++) { const [x, z, y] = this.pick(); this.strike(x, z, 2 + Math.min(4, Math.floor(combo / 6)), y - 0.2) }
    if (j === 'perfect') this.scrap.burst(14 + Math.min(30, combo), 0, 0.2, -2, { speed: 3, up: 3, life: 2.4, size: 0.9, spread: 3 })
  }
  cue(n: string) {
    this.b[n]?.go()
    const rise = (q: number) => { for (const i of this.imps) if (i.t < 0 && Math.random() < q) i.want = 1 }
    if (n === 'villain') rise(0.7)
    if (n === 'flip') rise(1)
    if (n === 'whip') this.whipLeft = 5
    if (n === 'hit') { for (const x of [-2.6, 2.6]) this.strike(x, -5, 6, 0.2) }
    if (n === 'cake') { this.cookie.visible = true; this.crumbs.burst(24, 2.4, 1.9, -3.6, { speed: 1.4, up: 1.6, life: 1.4, size: 1, spread: 0.4 }) }
    if (n === 'step') for (let q = 0; q < 3; q++) this.ringUp.go('#ffd98a', 1.9 + q * 0.9, 0.7 + q * 0.3, 1.2)
  }

  update(k: Tick) {
    this.st.crew.root.position.y = G
    const dt = k.dt, v: Record<string, number> = {}
    for (const q in this.b) v[q] = this.b[q].step(dt)
    this.bold = damp(this.bold, 0, 0.35, dt)
    this.skin.emissiveIntensity = 0.05 + 0.22 * k.kick * k.energy + 0.6 * k.hit + 0.5 * v.step * k.kick
    this.drums.forEach((d, i) => {
      d.v = damp(d.v, 0, 4.2, dt); const p = 1 + 0.12 * d.v, L = 1 + d.v * (1.1 + 0.35 * k.fever)
      this.barrel.put(i, d.x, d.y, d.z, 0, 0, 0, p); this.rims.put(i, d.x, d.y, d.z + 0.2 * p, 0, 0, 0, p); this.face.put(i, d.x, d.y, d.z + 0.205 * p, 0, 0, i * 0.5, p); this.face.tint(i, this.C.setRGB(L, L, L))
    })
    for (const m of [this.barrel, this.rims, this.face]) m.flush()
    this.frame.rotation.z = 0.03 * Math.sin(k.beat * Math.PI * 0.5); this.frame.position.y = 1.18 + 0.025 * k.kick
    // 云
    const f = this.air.flash.value; f.w = damp(f.w, 0, 5, dt); if (k.fever > 2 && k.phase < 0.05 && Math.random() < 0.2) f.set((Math.random() - 0.5) * 16, 1, -10, 0.55)
    this.air.grey.value = damp(this.air.grey.value, Math.max(this.bold, v.sigh), 3, dt)
    this.layers.forEach((l, i) => { const u = l.m.uniforms; u.go.value += l.sp * dt * 0.12 * (1 + k.fever * 0.5); u.uHit.value = k.hit + 0.3 * k.kick * k.energy; l.o.position.x = 0.22 * Math.sin(k.beat * Math.PI * 0.5 + i * Math.PI); l.o.position.y = l.y + 0.07 * Math.sin(k.beat * Math.PI + i * 1.3) * (0.4 + k.energy) })
    this.pads.forEach(([x, z, a, b, y], i) => { const e = i < 2 ? 0 : 0.06 * Math.sin(k.now * 0.8 + i), Y = G + y + e; this.pad.put(i * 2, x, Y, z, 0, 0, 0, a, 1, b); this.pad.put(i * 2 + 1, x, Y - 0.17, z, 0, 0.3, 0, a * 0.8, 1, b * 0.8) })
    this.pad.flush()
    // 小人：几个几个往外冒；热度高时来得也快，被抽得也快
    this.next -= dt
    const many = Math.round(this.imps.length * clamp(0.3 + 0.18 * k.energy + 0.03 * k.fever + this.bold * 0.6))
    if (this.next <= 0) { this.next = 0.16; const up = this.imps.filter(i => i.want > 0).length, idle = this.imps.filter(i => i.want === 0 && i.t < 0); if (up < many && idle.length) idle[(Math.random() * idle.length) | 0].want = 1; else if (up > many + 6) { const a = this.imps.filter(i => i.want > 0); a[(Math.random() * a.length) | 0].want = 0 } }
    const u = (this.imp.material as THREE.ShaderMaterial).uniforms; u.uGreen.value = v.envy
    const cocky = 0.12 + 0.3 * this.bold + 0.16 * v.trick
    this.imps.forEach((i, n) => {
      if (i.t >= 0) {
        // 被抽飞：先弹起来，再像纸一样飘着转着落
        i.t += dt; const t = i.t, d = 1.5, e = (1 - Math.exp(-d * t)) / d, x = i.x + i.vx * e + 0.5 * Math.sin(t * 3.1 + n) * Math.min(1, t), y = i.y + i.vy * e * 1.3 - 1.25 * t * t * 0.62, z = i.z + i.vz * e
        this.imp.put(n, x, y, z, i.r * t * 0.32, t * 2.6 * Math.sign(i.r), i.r * t * 0.6, i.s * (1 - smooth(2.4, 3.2, t))); this.impA.setXYZW(n, i.kind, 0.5 * Math.sin(t * 7 + n), 0.5 * Math.cos(t * 6 + n), hitEnv(t, 5))
        if (t > 3.2) { i.t = -1; i.up = 0; i.want = 0; i.kind = (Math.random() * KINDS) | 0 }
        return
      }
      i.up = damp(i.up, i.want, i.want ? 5 : 3, dt)
      const side = Math.sin(k.beat * Math.PI + i.wait * 0.9), pair = n % 2 ? 1 : -1, flip = v.flip * Math.PI * smooth(0, 1, v.flip)
      const lean = side * cocky + v.gossip * 0.36 * pair + v.snake * 0.3 * Math.sin(k.now * 6 + n), x = i.x + v.aside * 0.9 * Math.sign(i.x || 1) - v.drill * 0.55 * Math.sign(i.x) * (Math.abs(i.x) > 2.6 ? 1 : 0), hop = 0.09 * Math.abs(Math.sin(k.beat * Math.PI + i.wait)) * (1 + this.bold * 1.6 + v.cake)
      const h = i.s * 1.5, y = i.y - h * (1 - i.up) - 0.35 * v.sigh * i.up + hop * i.up
      this.imp.put(n, x, y + (flip > 0.01 ? h * 0.5 * (1 - Math.cos(flip)) : 0), i.z, 0, 0.25 * side * pair, flip, i.s * (i.up > 0.02 ? 1 : 0.001)); this.impA.setXYZW(n, i.kind, lean, 0.1 * k.kick, 0)
    })
    this.imp.flush(); this.impA.needsUpdate = true
    this.rings.show = v.smoke
    // 闪电一闪即灭，中间断一下再亮一次
    for (const b of this.bolts) { if (!b.m.visible) continue; b.t += dt; const t = b.t, q = t < 0.07 ? 1 : t < 0.11 ? 0.25 : t < 0.18 ? 0.85 : Math.max(0, 0.8 - (t - 0.18) * 4.5); (b.m.material as THREE.ShaderMaterial).uniforms.v.value = q; if (q <= 0) b.m.visible = false }
    this.flash.intensity = damp(this.flash.intensity, 0, 8, dt)
    const c = v.cake; if (this.cookie.visible) { this.cookie.visible = c > 0.01; const s = out(c); this.cookie.position.set(2.4 + 0.25 * Math.sin(k.now * 9), lerp(0.4, 2.0, s), -3.4); this.cookie.rotation.set(Math.PI / 2 + 0.3 * Math.sin(k.now * 7), 0, 0.5 * Math.sin(k.now * 8)); this.cookie.scale.setScalar(s) }
    this.ringUp.update(dt)
  }
  private C = new THREE.Color()
}
