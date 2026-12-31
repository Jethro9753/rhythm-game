import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, pile, plateGeo, skewer, steam, Toss } from '../food'
import { Drift, flame, flameOn, halo, haloOn, LIT_HEAD, Spray, SUN } from '../fx'
import { box, clamp, col, damp, flat, fontAt, ink, lerp, mat, mesh, NOISE, paint, rng, TAU, type Many } from '../kit'
import { Set, type Look } from '../set'
import { Beat, Bits, hang, lathe, wire } from './parts'

/** 地面比台子低这么多 */
const G = -0.36

/** 窝囊的前半生：下班路边的卡拉OK摊，背后一城的窗户。
 *  连着按中，亮的窗越来越多；断了就灭掉一片 */
export class S03 extends Set {
  look: Look = {
    sky: ['#101d30', '#33536e', '#a99c9b'], skyMid: 0.2,
    skyExtra: /* glsl */ `float cl=fbm(vec2(d.x*2.2/(d.y+.25)+uTime*.02,d.y*7.));c=mix(c,c*vec3(.62,.68,.78),smoothstep(.45,.75,cl)*smoothstep(-.02,.2,d.y)*.7);
      c+=vec3(1.,.62,.34)*.07*uFever*exp(-max(d.y,0.)*9.);`,
    fog: ['#3d5a74', 10, 70],
    key: ['#ffd9b4', 2.3, [0.5, 0.75, 0.85]],
    rim: ['#8fc4ee', 3.0, [-0.5, 0.5, -1]],
    fill: ['#6d8fae', '#2b2a30', 1.05],
    env: 0.4,
    grade: { exposure: 1.08, contrast: 1.1, sat: 1.02, lo: '#e6f1ff', hi: '#fff4e4', bloom: 0.5, focus: 6.8, range: 4.2, blur: 0.42 },
    cam: { el: 0.055, dist: 7.4, y: 1.12, fov: 32 },
    crew: ['#7f97a8', '#e4ddcf', '#c2503f', '#4f6a7c'],
    combo: { color: '#f3efe4', hot: '#f04a30', at: [0, 1.72, -2.1], size: 0.15 },
    ring: '#ffc27a',
    moves: { easy: ['groove', 'wave', 'step', 'march', 'shake', 'twist'], hot: ['pump', 'guitar', 'jack', 'head', 'spin', 'run', 'lock', 'slide', 'bounce'] },
    rig: { colors: ['#ffb46a', '#7fc0ff', '#ff6a4a'], y: 6.4, z: -3.2, power: 0.3 },
  }
  private city!: THREE.ShaderMaterial
  private lit = 0.05
  private cranes: { arm: THREE.Group; load: THREE.Group; sp: number; at: number }[] = []
  private bulbs!: Many
  private bulbAt: [number, number, number][] = []
  private cones!: Many
  private coneAt: [number, number, number, number][] = []
  private tv!: { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; glow: THREE.PointLight; mode: string; t: number }
  private snow: Drift[] = []
  private bags: { m: THREE.Mesh; x: number; y: number; z: number; s: number; sp: number }[] = []
  private sparks!: Spray
  private notes!: Spray
  private weld: THREE.Mesh[] = []
  private red: THREE.Mesh[] = []
  private hillLamp!: THREE.Mesh
  private micBeam = new THREE.PointLight('#ffd9a0', 0, 7, 1.4)
  private gust = new Beat(2.4, 0.3, 2)
  private young = new Beat(1.6, 0.1, 1.2)
  private slow = new Beat(2.6, 0.5, 1.5)
  private micT = new Beat(1.6, 0.1, 0.9)
  private no = new Beat(0.7, 0.08, 0.9)
  private job = new Beat(3, 0.4, 2)
  private site = new Beat(3, 0.1, 1)
  private night = new Beat(3, 0.8, 1.5)
  private homes = new Beat(2.6, 1.2, 2)
  private town = new Beat(2.6, 0.3, 1.5)
  private hill = new Beat(3.4, 0.8, 2)
  private wave = 9
  private dark = 9
  private c1 = new THREE.Color()

  build() {
    this.makeCity(); this.makeSite(); this.makeStreet(); this.makeStall(); this.makeGrill()
    const air = (n: number, size: number, box: [number, number, number], at: [number, number, number], seed: number) => { const d = this.drift(new Drift({ n, shape: 'dot', color: ['#f2f7ff', '#cfe0ee'], box, at, vel: [-2, -0.7, 0.1], size, sway: 0.16, glow: 0.25, opacity: 0.85, seed })); this.snow.push(d) }
    air(520, 0.026, [16, 6, 9], [0, -0.6, 0], 3); air(420, 0.06, [34, 12, 12], [0, -1, -12], 8)
    this.sparks = this.add(new Spray(box(0.05, 0.05, 0.13, 0), '#ffa648', { n: 520, gravity: 3.6, drag: 0.5, spin: 9, glow: 6 }))
    this.notes = this.add(new Spray(new THREE.PlaneGeometry(0.2, 0.1), '#ffffff', { n: 80, gravity: 1.1, drag: 1.4, spin: 5, flutter: 0.4, double: true, glow: 0.15 }))
  }

  /** 远处的居民楼：窗户全在着色器里算，一次画完 */
  private makeCity() {
    this.city = new THREE.ShaderMaterial({
      uniforms: { ...SUN, uLit: { value: 0.05 }, uEq: { value: 0 }, uWave: { value: 9 }, uDark: { value: new THREE.Vector3(0, 0, 0) }, uSpec: { value: new THREE.Vector4() }, uWarm: { value: 0 }, uKick: { value: 0 } },
      vertexShader: LIT_HEAD + /* glsl */ `attribute vec4 aS;varying vec3 vp,vn_,vw,vc;varying vec2 vs;varying float vz;
void main(){vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vp=(position+vec3(.5,0.,.5))*s;vn_=normal;vs=aS.xy;vc=vec3(aS.z,s.y,aS.w);
 vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vw=w.xyz;vec4 q=viewMatrix*w;vz=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: NOISE + LIT_HEAD + /* glsl */ `varying vec3 vp,vn_,vw,vc;varying vec2 vs;varying float vz;uniform float uLit,uEq,uWave,uWarm,uKick;uniform vec3 uDark;uniform vec4 uSpec;
void main(){vec3 n=normalize(vn_);float tone=vc.x;vec3 wall=mix(vec3(.11,.16,.22),vec3(.27,.27,.29),tone);
 vec3 r=lit(wall,n);
 if(n.y<.5){
  vec2 p=vec2(abs(n.x)>.5?vp.z:vp.x,vp.y);vec2 cell=vec2(.5+.12*fract(vs.x*7.),.56);vec2 id=floor(p/cell),f=fract(p/cell);
  float side=abs(n.x)>.5?31.:0.;float h=h21(id+vs*173.+side),h2=h21(id*1.7+vs*91.+side+5.);
  // 楼层线、竖着的分户缝
  r*=1.-.22*smoothstep(.06,.0,f.y);r*=1.-.18*step(.5,fract(id.x*.5+.25))*smoothstep(.05,.0,f.x);
  float w=smoothstep(.17,.2,f.x)*smoothstep(.83,.8,f.x)*smoothstep(.24,.27,f.y)*smoothstep(.82,.79,f.y);
  float bar=smoothstep(.02,.035,abs(f.x-.5));
  float edge=step(vp.y,vc.y-.3);w*=edge;
  // 亮多少扇：平时零零星星，越来越多
  float on=smoothstep(h-.015,h+.015,uLit);
  // 全开时整座城变成灯阵，每栋楼跟一个音区
  float b=fract(vs.y*4.);float lv=b<.25?uSpec.x:b<.5?uSpec.y:b<.75?uSpec.z:uSpec.w;float row=(id.y+.5)*.56/vc.y;
  float eq=step(row,lv)*(.5+1.1*smoothstep(lv-.2,lv,row));
  on=mix(on,max(on*.12,eq*step(.1,h2)),uEq);
  // 按中时从中间往两边传的一道光
  float d=length(vw.xy-vec2(0.,1.))*.09;on+=1.3*smoothstep(.16,.0,abs(d-uWave))*step(.35,h2)*max(0.,1.-uWave*.6);
  on*=1.-uDark.z*smoothstep(uDark.y,uDark.y*.55,abs(vw.x-uDark.x))*step(.08,h2);
  vec3 lamp=h2<.66?vec3(1.,.50,.17):h2<.9?vec3(1.,.66,.32):h2<.96?vec3(.72,.86,1.):vec3(1.,.30,.18);lamp=mix(lamp,vec3(1.,.48,.15),uWarm);
  float cur=.62+.38*smoothstep(.1,.5,abs(f.x-.5+.3*(h-.5)))+.25*(f.y-.5);
  vec3 glass=mix(vec3(.03,.05,.08),vec3(.15,.23,.32),f.y*.6+.4*h2)*.8;
  vec3 win=mix(glass,lamp*(1.75+1.1*uKick*uEq)*cur*max(on,1.),clamp(on,0.,1.));
  r=mix(r,win*(.35+.65*bar),w);
  r+=lamp*.07*on*(1.-w)*edge;
 }else r+=vec3(.20,.26,.32)*.6;
 gl_FragColor=vec4(foggy(r,vz*.86),1.);}`,
    })
    const R = rng(33), list: [number, number, number, number, number][] = []
    // 从远到近几排，中间留矮一点给连击大字
    for (const [z, n, h0, h1, span] of [[-41, 22, 3.8, 9.4, 74], [-29, 17, 2.8, 6.8, 54], [-20, 12, 1.6, 4.6, 40]] as const)
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * span + (R() - 0.5) * 0.8, mid = clamp(Math.abs(x) / (span * 0.26)); list.push([x, z + (R() - 0.5) * 3, (span / n) * (0.62 + R() * 0.3), lerp(h0, h1, R()) * (0.62 + 0.38 * mid), 1.8 + R() * 1.4]) }
    const g = box(1, 1, 1, 0).clone(); g.translate(0, 0.5, 0); g.userData = {}
    const a = new Float32Array(list.length * 4)
    const m = this.many(g, this.city, list.length, false)
    list.forEach(([x, z, w, h, d], i) => { m.put(i, x, -2.2, z, 0, 0, 0, w, h + 2.2, d); a.set([R(), R(), R(), R()], i * 4) })
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4))
    // 楼顶的水箱、天线，轮廓才不像积木
    const top = new Bits()
    list.forEach(([x, z, w, h, d], i) => {
      if (i % 3 === 0) top.put(box(1, 1, 1, 0), '#33424f', x + w * 0.2, h + 0.2, z, 0, 0, 0, w * 0.34, 0.45, d * 0.5)
      if (i % 4 === 1) top.bar('#2c3a47', [x - w * 0.2, h, z], [x - w * 0.2, h + 0.9 + (i % 3) * 0.3, z], 0.022, 4)
      if (i % 5 === 2) top.put(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 10), '#46545f', x, h + 0.2, z)
    })
    this.add(top.mesh({ rough: 0.9 }, false))
    // 天边的山，山坡上一户人家
    for (const [z, y, c, s] of [[-74, 9.5, '#5b7186', 4], [-66, 6.6, '#465c71', 9]] as const) {
      const sh = new THREE.Shape(), r = rng(s); sh.moveTo(-170, -20)
      for (let i = 0; i <= 113; i++) { const x = -170 + i * 3; sh.lineTo(x, y + Math.sin(i * 0.31 + s) * 2.4 + Math.sin(i * 0.83 + s * 2) * 1.1 + r() * 0.5) }
      sh.lineTo(170, -20); this.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), flat(c, 1, { fog: false })), 0, 0, z)
    }
    this.hillLamp = this.add(halo('#ffc27a', 7, 2.2), -15.5, 9.6, -64)
  }

  /** 没盖完的楼和塔吊 */
  private makeSite() {
    const con = '#7f878b', dk = '#59636a', b = new Bits(), u = box(1, 1, 1, 0), R = rng(6)
    for (const [X, Z, fl, w, d] of [[-7.4, -11.5, 6, 4.6, 3], [8.2, -12.6, 7, 4.2, 3]] as const) {
      for (let f = 0; f <= fl; f++) {
        const y = -1 + f * 0.86, part = f === fl ? 0.55 : 1
        b.put(u, con, X - (w * (1 - part)) / 2, y, Z, 0, 0, 0, w * part + 0.2, 0.11, d + 0.2)
        if (f < fl) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.put(u, i % 2 ? dk : con, X + (i / 4 - 0.5) * w, y + 0.43, Z + (s * d) / 2, 0, 0, 0, 0.16, 0.8, 0.16)
        // 有的地方已经砌了墙
        if (f < fl - 2) for (let i = 0; i < 4; i++) if (R() < 0.55) b.put(u, '#6b6f70', X + ((i + 0.5) / 4 - 0.5) * w, y + 0.4 * (0.5 + R() * 0.5), Z + d / 2 - 0.05, 0, 0, 0, w / 4 - 0.18, 0.8 * (0.4 + R() * 0.6), 0.08)
      }
      // 露在外面的钢筋、脚手架
      for (let i = 0; i < 12; i++) b.bar('#7a4a3a', [X - w / 2 + (i / 11) * w * 0.5, -1 + fl * 0.86, Z + d / 2], [X - w / 2 + (i / 11) * w * 0.5 + (R() - 0.5) * 0.08, -1 + fl * 0.86 + 0.3 + R() * 0.25, Z + d / 2], 0.014, 4)
      const s = Math.sign(X), ex = X - (s * w) / 2 - s * 0.35
      for (let i = 0; i < 4; i++) b.bar('#96a3aa', [ex, -1.2, Z - d / 2 + (i / 3) * d], [ex, -1 + fl * 0.86, Z - d / 2 + (i / 3) * d], 0.02, 5)
      for (let f = 0; f < fl; f++) b.bar('#96a3aa', [ex, -0.6 + f * 0.86, Z - d / 2], [ex, -0.6 + f * 0.86, Z + d / 2], 0.018, 5)
    }
    this.add(b.mesh({ rough: 0.95 }))
    // 塔吊
    const yel = '#c99a3a', mast = (h: number) => { const m = new Bits(), r = 0.15; for (const [x, z] of [[-r, -r], [r, -r], [-r, r], [r, r]]) m.bar(yel, [x, 0, z], [x, h, z], 0.026, 4); for (let y = 0, i = 0; y < h - 0.3; y += 0.36, i++) { const s = i % 2 ? 1 : -1; m.bar(yel, [-r * s, y, r], [r * s, y + 0.36, r], 0.015, 4); m.bar(yel, [r, y, -r * s], [r, y + 0.36, r * s], 0.015, 4) } return m }
    const jib = () => {
      const m = new Bits(), L = 5.4, B = 1.7
      for (const z of [-0.12, 0.12]) m.bar(yel, [-B, 0, z], [L, 0, z], 0.02, 4)
      m.bar(yel, [-0.2, 0.26, 0], [L - 0.2, 0.2, 0], 0.02, 4)
      for (let x = 0; x < L - 0.4; x += 0.3) { m.bar(yel, [x, 0, 0.12], [x + 0.15, 0.24, 0], 0.012, 4); m.bar(yel, [x + 0.15, 0.24, 0], [x + 0.3, 0, -0.12], 0.012, 4) }
      m.bar(yel, [0, 0, 0], [0, 0.95, 0], 0.035, 5); m.bar('#8d969c', [0, 0.92, 0], [L * 0.7, 0.22, 0], 0.011, 4); m.bar('#8d969c', [0, 0.92, 0], [-B, 0.04, 0], 0.011, 4)
      m.put(box(0.5, 0.42, 0.3, 0.02), '#6e7a82', -B + 0.2, -0.1, 0); m.put(box(0.26, 0.32, 0.26, 0.03), '#dfe6ea', 0.2, -0.2, 0.18)
      return m
    }
    for (const [x, z, h, sp, at] of [[-4.6, -14.5, 6.0, 0.11, 0.5], [10.4, -17, 7.2, -0.08, 2.7], [-14, -23, 8.6, 0.07, 0.1]] as const) {
      this.add(mast(h + 2).mesh({ rough: 0.6 }, false), x, -2, z)
      const arm = new THREE.Group(); arm.add(jib().mesh({ rough: 0.6 }, false)); this.add(arm, x, h, z)
      const load = new THREE.Group(), l = new Bits(); l.bar('#aeb8bd', [0, 0, 0], [0, -1.9, 0], 0.012, 4); l.put(box(0.6, 0.16, 0.34, 0.02), '#8d5b45', 0, -2.0, 0); load.add(l.mesh({ rough: 0.8 }, false)); load.position.x = 3.4; arm.add(load)
      this.cranes.push({ arm, load, sp, at })
      const r = halo('#ff4a38', 0.75, 2.2); r.position.set(0, 1.02, 0); arm.add(r); this.red.push(r)
    }
    for (const [x, y, z] of [[-6.1, 3.35, -9.9], [6.9, 3.4, -11]]) this.weld.push(this.add(halo('#a9d2ff', 0.8, 5), x, y, z))
    // 工地围挡：蓝铁皮，上头一道红白条
    const tin = paint(1024, 128, (g, w, h) => {
      g.fillStyle = '#41627e'; g.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 16) { const f = g.createLinearGradient(x, 0, x + 16, 0); f.addColorStop(0, 'rgba(10,20,32,.5)'); f.addColorStop(0.35, 'rgba(190,215,235,.24)'); f.addColorStop(1, 'rgba(10,20,32,.12)'); g.fillStyle = f; g.fillRect(x, 0, 16, h) }
      const r = rng(2); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '96,62,44' : '20,30,40'},${r() * 0.2})`; g.fillRect(r() * w, h * (0.35 + r() * 0.65), 2 + r() * 5, h) }
      for (let x = 0; x < w; x += 64) { g.fillStyle = '#d9d4c8'; g.fillRect(x, 6, 64, 13); g.fillStyle = '#b23a30'; g.beginPath(); g.moveTo(x, 19); g.lineTo(x + 22, 6); g.lineTo(x + 54, 6); g.lineTo(x + 32, 19); g.fill() }
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0.55, 'rgba(12,18,28,0)'); f.addColorStop(1, 'rgba(12,18,28,.55)'); g.fillStyle = f; g.fillRect(0, 0, w, h)
    }, { repeat: [3, 1] })
    this.add(mesh(box(34, 1.35, 0.06, 0), mat('#ffffff', { rough: 0.6, metal: 0.15, map: tin }), 0, G + 0.66, -5.4))
    const post = this.many(box(0.1, 1.5, 0.12, 0.01), mat('#93a3ae', { rough: 0.6 }), 16)
    for (let i = 0; i < 16; i++) post.put(i, (i - 7.5) * 2.1, G + 0.72, -5.33)
    const cap = this.many(new THREE.SphereGeometry(0.5, 10, 6, 0, TAU, 0, Math.PI / 2), mat('#e9f1f7', { rough: 1 }), 60, false)
    for (let i = 0; i < 60; i++) cap.put(i, (i - 29.5) * 0.57, G + 1.33, -5.4, 0, 0, 0, 0.62, 0.1 + R() * 0.07, 0.17)
  }

  /** 路面、马路牙子、电线杆、电线、灯泡 */
  private makeStreet() {
    const asphalt = paint(1024, 1024, (g, w, h) => {
      g.fillStyle = '#46515b'; g.fillRect(0, 0, w, h); const r = rng(5)
      for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? `rgba(20,27,36,${r() * 0.4})` : `rgba(160,176,190,${r() * 0.2})`; g.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2.4) }
      // 雪被风扫成一道一道的
      for (let i = 0; i < 70; i++) { const y = r() * h, x = r() * w, l = 80 + r() * 330, t = 5 + r() * 20; const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(225,236,245,${0.22 + r() * 0.35})`); f.addColorStop(1, 'rgba(225,236,245,0)'); g.save(); g.translate(x, y); g.scale(l, t); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore() }
    }, { repeat: [3, 2] })
    const road = this.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 14), mat('#ffffff', { rough: 0.85, map: asphalt })), 0, G, 1.6)
    road.rotation.x = -Math.PI / 2; road.receiveShadow = true
    const curb = this.many(box(0.96, 0.16, 0.24, 0.03), mat('#9aa4aa', { rough: 0.95 }), 36)
    for (let i = 0; i < 36; i++) curb.put(i, (i - 17.5), G + 0.05, -3.9)
    const b = new Bits(), wood = '#54483f', iron = '#3d464e'
    const poles: [number, number, number][] = [[-5.0, -3.5, 1], [5.9, -4.2, -1]]
    for (const [x, z] of poles) {
      b.put(new THREE.CylinderGeometry(0.075, 0.11, 5.4, 12), '#8b9194', x, G + 2.7, z)
      for (const y of [3.35, 2.95]) { b.put(box(1.5, 0.08, 0.08, 0.01), wood, x, y, z + 0.09); for (const q of [-0.62, -0.25, 0.25, 0.62]) b.put(new THREE.CylinderGeometry(0.028, 0.045, 0.12, 8), '#d9d2c4', x + q, y + 0.09, z + 0.09) }
      b.put(box(0.34, 0.46, 0.24, 0.03), iron, x + 0.02, 1.7, z + 0.2)
    }
    // 小广告
    this.add(b.mesh({ rough: 0.85 }))
    const w = new Bits(), dark = '#161d25', z0 = poles[0][1] + 0.09, z1 = poles[1][1] + 0.09
    ;[-0.62, 0.62].forEach((q, i) => { for (const y of [3.35, 2.95]) { w.put(wire([-5 + q, y + 0.14, z0], [5.9 + q, y + 0.14, z1], 0.24 + i * 0.05 + (y < 3 ? 0.06 : 0), 0.011), dark); w.put(wire([-5 + q, y + 0.14, z0], [-15, y + 0.9, z0 + 3 - i], 0.5, 0.011), dark); w.put(wire([5.9 + q, y + 0.14, z1], [17, y + 1, z1 + 3 - i], 0.5, 0.011), dark) } })
    for (let i = 0; i < 5; i++) w.put(wire([5.9, 1.9 + i * 0.05, z1 + 0.1], [3.7 + i * 0.05, G + 1.4, -2.9], 0.5 + i * 0.06, 0.01), dark)
    // 一串灯泡，从左杆拉到右杆，再往前拉到摊子两边
    const runs: [[number, number, number], [number, number, number], number, number][] = [[[-5, 3.0, -3.2], [0.4, 3.15, -3.4], 0.34, 11], [[0.4, 3.15, -3.4], [5.9, 3.0, -3.9], 0.34, 11], [[-5, 3.0, -3.2], [-7.2, 2.7, 1.6], 0.3, 7], [[5.9, 3.0, -3.9], [7.4, 2.7, 1.2], 0.3, 7]]
    for (const [a, z, sag, n] of runs) { w.put(wire(a, z, sag, 0.013), dark); for (let i = 0; i < n; i++) this.bulbAt.push(hang(a, z, sag, (i + 0.5) / n)) }
    w.bar('#5b656d', [0.4, 3.12, -3.4], [0.4, 6, -3.6], 0.012, 4)
    this.add(w.mesh({ rough: 0.8 }, false))
    const cap = this.many(new THREE.CylinderGeometry(0.03, 0.036, 0.07, 8), mat('#20262c', { rough: 0.6 }), this.bulbAt.length, false)
    this.bulbAt.forEach(([x, y, z], i) => cap.put(i, x, y - 0.035, z))
    this.bulbs = this.many(lathe([[0, -0.075], [0.04, -0.06], [0.054, -0.02], [0.036, 0.03], [0.022, 0.055]], 12), flat('#ffffff', 1), this.bulbAt.length, false)
    this.bulbAt.forEach(([x, y, z], i) => { this.bulbs.put(i, x, y - 0.12, z); this.bulbs.tint(i, col('#ffc27a')) })
  }

  /** 电缆盘当舞台，旁边是老电视、音箱、话筒架、塑料凳 */
  private makeStall() {
    const plank = paint(1024, 1024, (g, w) => {
      const r = rng(9), n = 11
      for (let i = 0; i < n; i++) {
        const y = (i / n) * w, h = w / n, v = r() * 26; g.fillStyle = `rgb(${132 + v},${120 + v * 0.9},${106 + v * 0.8})`; g.fillRect(0, y, w, h)
        for (let q = 0; q < 26; q++) { g.strokeStyle = `rgba(${r() < 0.6 ? '58,48,42' : '205,196,180'},${0.08 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 2; const a = y + r() * h; g.beginPath(); g.moveTo(0, a); g.bezierCurveTo(w * 0.3, a + (r() - 0.5) * 12, w * 0.7, a + (r() - 0.5) * 12, w, a + (r() - 0.5) * 6); g.stroke() }
        g.fillStyle = 'rgba(22,19,20,.85)'; g.fillRect(0, y, w, 4)
      }
      g.translate(w / 2, w / 2); g.strokeStyle = 'rgba(196,60,46,.75)'; g.lineWidth = 20; g.beginPath(); g.arc(0, 0, w * 0.415, 0, TAU); g.stroke()
      g.fillStyle = 'rgba(30,26,26,.9)'; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beginPath(); g.arc(Math.cos(a) * w * 0.3, Math.sin(a) * w * 0.3, 11, 0, TAU); g.fill() }
    })
    const top = new THREE.CylinderGeometry(1.56, 1.56, 0.1, 80), side = mat('#77695c', { rough: 0.9 })
    const disc = new THREE.Mesh(top, [side, mat('#ffffff', { rough: 0.8, map: plank }), side]); disc.position.y = -0.05; disc.castShadow = disc.receiveShadow = true; this.add(disc)
    const s = new Bits()
    s.put(new THREE.CylinderGeometry(1.56, 1.56, 0.08, 64), '#6c5f54', 0, G + 0.04, 0)
    for (let i = 0; i < 4; i++) s.put(new THREE.TorusGeometry(1.24, 0.036, 8, 64), i % 2 ? '#b0402f' : '#1c2229', 0, G + 0.115 + i * 0.058, 0, Math.PI / 2)
    // 话筒架
    s.put(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 24), '#23282e', -1.12, 0.015, 0.05); s.bar('#aab3b9', [-1.12, 0.02, 0.05], [-1.12, 1.02, 0.05], 0.014, 8); s.bar('#2a3036', [-1.12, 1.0, 0.05], [-1.0, 1.12, 0.14], 0.022, 8)
    s.put(new THREE.SphereGeometry(0.05, 14, 10), '#c5ccd1', -0.975, 1.15, 0.16)
    // 塑料凳
    const red = '#c9372b', blue = '#3a6f9c', seat = (x: number, z: number, c: string, ry: number, y = G) => {
      const C = Math.cos(ry), S = Math.sin(ry), p = (a: number, h: number, e: number): [number, number, number] => [x + a * C + e * S, y + h, z - a * S + e * C]
      s.put(box(0.42, 0.05, 0.42, 0.024), c, ...p(0, 0.5, 0), 0, ry); s.put(box(0.36, 0.1, 0.36, 0.02), c, ...p(0, 0.44, 0), 0, ry)
      for (const a of [-1, 1]) for (const e of [-1, 1]) s.bar(c, p(a * 0.15, 0.46, e * 0.15), p(a * 0.21, 0, e * 0.21), 0.026, 6)
      for (const a of [-1, 1]) { s.bar(c, p(a * 0.18, 0.2, -0.18), p(a * 0.18, 0.2, 0.18), 0.018, 5); s.bar(c, p(-0.18, 0.2, a * 0.18), p(0.18, 0.2, a * 0.18), 0.018, 5) }
    }
    seat(-5.1, -1.5, red, 0.3); seat(-5.1, -1.5, red, 0.36, G + 0.12); seat(-5.1, -1.5, red, 0.25, G + 0.24); seat(4.95, -1.9, red, 0.8); seat(5.7, -0.9, blue, 0.2); seat(-4.6, 0.6, blue, 1.1); seat(4.3, 0.9, red, 0.5)
    // 折叠桌、啤酒、一把签子
    const tx = -5.6, tz = -0.4; s.put(box(1.2, 0.05, 0.8, 0.02), '#a9b3b8', tx, G + 0.72, tz); for (const a of [-1, 1]) for (const e of [-1, 1]) s.bar('#7d888f', [tx + a * 0.5, G + 0.7, tz + e * 0.32], [tx - a * 0.4, G, tz + e * 0.32], 0.018, 6)
    for (const [x, z] of [[-0.3, 0.1], [-0.12, -0.14], [0.1, 0.16], [0.36, -0.1]]) s.put(lathe([[0, 0], [0.06, 0], [0.062, 0.18], [0.025, 0.27], [0.022, 0.34], [0, 0.34]], 12), '#2a7048', tx + x, G + 0.745, tz + z)
    // 电视柜：两个啤酒箱摞起来
    const X = -3.55, Z = -2.55
    for (const [y, c] of [[0, '#2f6f8f'], [0.36, '#b83a2e']] as const) { s.put(box(0.86, 0.34, 0.6, 0.03), c, X, G + 0.17 + y, Z); for (let i = 0; i < 4; i++) s.put(box(0.13, 0.12, 0.02, 0.01), '#1b2229', X - 0.3 + i * 0.2, G + 0.2 + y, Z + 0.3) }
    s.put(box(1.36, 1.06, 0.8, 0.09, 3), '#2b2f35', X, G + 1.26, Z); s.put(box(1.24, 0.94, 0.06, 0.06, 3), '#3b4148', X, G + 1.27, Z + 0.4)
    for (let i = 0; i < 3; i++) s.put(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 12), '#b9c0c5', X + 0.51, G + 1.5 - i * 0.13, Z + 0.44, Math.PI / 2)
    for (let i = 0; i < 6; i++) s.put(box(0.1, 0.012, 0.01, 0), '#15191d', X + 0.51, G + 1.08 - i * 0.03, Z + 0.435)
    for (const a of [-1, 1]) s.bar('#b9c0c5', [X, G + 1.8, Z], [X + a * 0.42, G + 2.45, Z - 0.1], 0.01, 5)
    // 音箱：两只摞着
    const sx = 3.6, sz = -2.5
    for (const [y, h, w] of [[0, 1.12, 0.98], [1.13, 0.8, 0.84]]) { s.put(box(w, h, 0.72, 0.05, 3), '#434e5a', sx, G + h / 2 + y, sz); s.put(box(w - 0.1, h - 0.1, 0.02, 0.01), '#1d2228', sx, G + h / 2 + y, sz + 0.355) }
    this.add(s.mesh({ rough: 0.55 }))
    this.coneAt = [[sx, G + 0.42, sz + 0.37, 0.36], [sx, G + 0.9, sz + 0.37, 0.13], [sx - 0.17, G + 1.45, sz + 0.37, 0.17], [sx + 0.2, G + 1.45, sz + 0.37, 0.17], [sx, G + 1.77, sz + 0.37, 0.09]]
    const cone = lathe([[0, 0.1], [0.26, 0.12], [0.34, 0.0], [0.78, 0.16], [0.86, 0.22], [1, 0.2], [1.02, 0]], 32); cone.rotateX(Math.PI / 2)
    this.cones = this.many(cone, mat('#8a959d', { rough: 0.4 }), this.coneAt.length)
    // 电视画面
    const c = document.createElement('canvas'); c.width = 256; c.height = 192
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    const scr = new THREE.PlaneGeometry(0.92, 0.72, 12, 10), p = scr.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.46, y = p.getY(i) / 0.36; p.setZ(i, 0.05 * (1 - (x * x + y * y) * 0.5)) }
    this.add(new THREE.Mesh(scr, flat('#ffffff', 1.25, { map: tex })), X - 0.1, G + 1.29, Z + 0.425)
    const glow = new THREE.PointLight('#8fd0e8', 1.2, 4, 1.6); this.add(glow, X, G + 1.3, Z + 1)
    this.tv = { g: c.getContext('2d')!, tex, glow, mode: 'sing', t: 9 }
    this.add(this.micBeam, -0.9, 2.4, 1.2)
    // 被风刮着跑的塑料袋
    const geo = new THREE.SphereGeometry(0.17, 28, 20), q = geo.attributes.position, r = new THREE.Vector3()
    for (let i = 0; i < q.count; i++) { r.fromBufferAttribute(q, i); const a = Math.atan2(r.z, r.x), n = 1 + 0.1 * Math.sin(a * 4 + r.y * 12) + 0.03 * Math.sin(a * 11 - r.y * 30); r.multiplyScalar(n); if (r.y > 0.08) { r.x *= 0.45; r.z *= 0.45; r.y *= 1.5 } q.setXYZ(i, r.x, r.y, r.z) }
    geo.computeVertexNormals()
    for (let i = 0; i < 4; i++) { const m = mesh(geo, mat(['#eef3f5', '#d8483a', '#eef3f5', '#9cc7d8'][i], { rough: 0.35, opacity: 0.72, side: THREE.DoubleSide }), 0, 0, 0); m.renderOrder = 2; this.add(m); this.bags.push({ m, x: 6 - i * 5.3, y: 0.9 + i * 0.5, z: [-3, -4.4, 1.9, -2.6][i], s: 0.8 + (i % 2) * 0.35, sp: 1 + i * 0.17 }) }
  }

  private racks: THREE.Mesh[] = []; private flip = [0, 0, 0]; private coals!: THREE.MeshStandardMaterial; private fires: THREE.Mesh[] = []; private heat = new THREE.PointLight('#ff7a2e', 0, 5, 1.5); private blaze = 0
  private buddies!: Buddies; private toss!: Toss; private sign!: THREE.MeshBasicMaterial; private lampRun!: Many; private van = new THREE.Group(); private vanAt = 99; private vanDir = 1; private ash!: Drift
  /** 右前一架烤炉，炭上躺着鸡架和肉串；左前灯箱招牌和一盘饺子；马路后头时不时过一辆小面 */
  private makeGrill() {
    const g = this.add(new THREE.Group(), 2.95, G, 0.85), b = new Bits(), iron = '#23272b'; g.rotation.y = -0.3
    b.put(box(1.9, 0.05, 0.62, 0.01), iron, 0, 0.3, 0); for (const s of [-1, 1]) { b.put(box(1.9, 0.2, 0.04, 0.01), iron, 0, 0.41, s * 0.3).put(box(0.04, 0.2, 0.62, 0.01), iron, s * 0.94, 0.41, 0); for (const z of [-0.24, 0.24]) b.bar('#3b4248', [s * 0.84, 0.3, z], [s * 0.9, 0, z * 1.2], 0.022, 6) }
    for (let i = 0; i < 9; i++) b.bar('#6a737a', [-0.86 + i * 0.215, 0.52, -0.3], [-0.86 + i * 0.215, 0.52, 0.3], 0.009, 5)
    g.add(b.mesh({ rough: 0.6, metal: 0.4 }))
    const R = rng(4), c = new Bits(); for (let i = 0; i < 70; i++) c.put(new THREE.DodecahedronGeometry(0.055 + R() * 0.03), R() < 0.5 ? '#ff6a1e' : '#c22d0c', (R() - 0.5) * 1.76, 0.36 + R() * 0.05, (R() - 0.5) * 0.5, R() * 3, R() * 3)
    const cm = c.mesh({ rough: 1 }, false); this.coals = cm.material as THREE.MeshStandardMaterial; this.coals.emissive = col('#ff3a08'); this.coals.emissiveIntensity = 0.7; g.add(cm)
    for (let i = 0; i < 3; i++) { const m = dish(chickenRack({ fine: true, sticks: true }), 0.72, { rough: 0.28 }); m.position.set(-0.56 + i * 0.42, 0.5, 0.02); m.rotation.y = 1.45; g.add(m); this.racks.push(m) }
    for (let i = 0; i < 4; i++) { const m = dish(skewer(), 0.8, { rough: 0.35 }); m.position.set(0.52 + i * 0.12, 0.5, 0.08); m.rotation.y = 1.5 + i * 0.03; g.add(m) }
    for (const x of [-0.6, -0.1, 0.5]) { const f = flame(0.5, 0.75); f.position.set(x, 0.36, -0.02); g.add(f); this.fires.push(f) }
    this.heat.position.set(0, 0.9, 0.2); g.add(this.heat)
    this.drift(steam(2.95, 0.15, 0.7, 1.7, 2.4, 34, '#cfd6dc')); this.ash = this.drift(new Drift({ n: 46, shape: 'ember', color: ['#ffb04a', '#ff6a1e'], box: [2, 3, 1.4], at: [2.95, 0.1, 0.7], vel: [-0.5, 0.9, 0], size: 0.022, sway: 0.25, glow: 3, add: true }))
    // 灯箱招牌：烤鸡架、饺子，一圈跑马灯
    const face = paint(384, 512, (q, w, h) => {
      q.fillStyle = '#c32a18'; q.fillRect(0, 0, w, h); q.fillStyle = '#ffe9b8'; q.textAlign = 'center'; q.textBaseline = 'middle'
      q.font = fontAt('fat', 150); q.fillText(ink('fat', '烤'), w / 2, 92); q.fillText(ink('fat', '鸡架'), w / 2, 238); q.fillStyle = '#ffd24a'; q.fillRect(48, 330, w - 96, 7); q.font = fontAt('fat', 96); q.fillText(ink('fat', '饺子'), w / 2, 408)
    })
    const s = this.add(new THREE.Group(), -3.05, G, 0.75); s.rotation.y = 0.34
    this.sign = flat('#ffffff', 1.1, { map: face }); s.add(mesh(box(1.02, 1.32, 0.2, 0.03), mat('#1f2327', { rough: 0.5 }), 0, 0.78, 0), (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.15), this.sign); m.position.set(0, 0.79, 0.105); return m })())
    for (const x of [-0.42, 0.42]) s.add(mesh(box(0.06, 0.14, 0.36, 0.02), mat('#1f2327'), x, 0.07, 0))
    this.lampRun = this.many(new THREE.SphereGeometry(0.026, 8, 6), flat('#ffffff', 1), 36, false); s.add(this.lampRun)
    for (let i = 0; i < 36; i++) { const t = i / 36 * 4, e = Math.floor(t), f = t - e, x = e === 0 ? f - 0.5 : e === 1 ? 0.5 : e === 2 ? 0.5 - f : -0.5, y = e === 0 ? 0.5 : e === 1 ? 0.5 - f : e === 2 ? -0.5 : f - 0.5; this.lampRun.put(i, x * 0.94, 0.79 + y * 1.24, 0.115); this.lampRun.tint(i, col('#ffd24a')) } this.lampRun.flush()
    const p = this.add(new THREE.Group(), -2.0, G, 1.12); p.add(dish(plateGeo(), 0.95, { rough: 0.2 }), pile(dumpling({ skin: 'fried' }), 8, 0.3, 0.26)); this.buddies = new Buddies([{ x: -0.5, z: 0.12, s: 0.36, yaw: 0.3 }, { x: 0.52, z: 0.14, s: 0.36, yaw: -0.3 }], { skin: 'fried' }); p.add(this.buddies)
    this.toss = this.add(new Toss([[chickenRack(), 0.44, 0.55], [dumpling({ skin: 'fried' }), 0.32, 0.45]], { floor: G }))
    // 小面包车
    const v = new Bits(); v.put(box(2.7, 0.62, 1.05, 0.1, 3), '#d9dde0', 0, 0.56, 0).put(box(2.3, 0.5, 0.98, 0.14, 3), '#d9dde0', -0.1, 1.05, 0).put(box(2.72, 0.1, 1.06, 0.02), '#c23a2c', 0, 0.52, 0); for (const x of [-0.85, 0.85]) for (const z of [-0.45, 0.45]) v.put(new THREE.CylinderGeometry(0.23, 0.23, 0.16, 18), '#15181b', x, 0.23, z, Math.PI / 2)
    this.van.add(v.mesh({ rough: 0.4 })); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), flat('#ffd79a', 1.3)); m.position.set(-0.95 + i * 0.52, 1.06, 0.5); this.van.add(m) }
    const hl = halo('#fff0c8', 2.6, 1.6); hl.position.set(1.42, 0.5, 0.2); const tl = halo('#ff3a22', 1.2, 1.4); tl.position.set(-1.42, 0.6, 0.2); this.van.add(hl, tl); this.van.position.set(0, -90, -4.75); this.add(this.van)
  }
  bar(n: number, k: Tick) { if (n % 4 === 2 && this.vanAt > 3) { this.vanAt = 0; this.vanDir = n % 8 === 2 ? 1 : -1 } void k }
  chorus() { this.blaze = 1.6; this.flip = [1, 1, 1]; this.site.go(); this.toss.burst(30, 2.6, 0.4, 0.4, { speed: 3, up: 8, life: 2.2, spread: 1.6 }); this.toss.burst(16, -2.6, 0.4, 0.4, { speed: 3, up: 8, life: 2.2, spread: 1.6 }); this.vanAt = 0 }
  fever(l: number) { if (l >= 3) this.toss.rain(24); this.blaze = 1 }
  private grill(k: Tick) {
    this.blaze = damp(this.blaze, 0, 1.9, k.dt); this.buddies.step(k)
    this.racks.forEach((m, i) => { this.flip[i] = damp(this.flip[i], 0, 2.9, k.dt); const f = this.flip[i], up = Math.sin(Math.PI * Math.min(1, f)) ** 0.8; m.position.y = 0.5 + 1.15 * up + 0.05 * Math.abs(Math.sin(k.beat * Math.PI + i)) * k.energy; m.rotation.set(f * TAU * 1.5, 1.45, 0.12 * Math.sin(k.beat * Math.PI + i) * k.energy) })
    this.coals.emissiveIntensity = 0.42 + 0.35 * k.kick * k.energy + 0.6 * this.blaze + 0.08 * Math.sin(k.now * 7); this.fires.forEach((f, i) => flameOn(f, 0.24 + 0.12 * k.fever + 0.18 * k.kick * k.energy + this.blaze * (1.3 - 0.2 * i)))
    this.heat.intensity = 2.4 + 1.4 * k.kick + 3.4 * this.blaze; this.ash.show = clamp(0.3 + 0.15 * k.fever + this.blaze)
    const run = Math.floor(k.beat * 4); for (let i = 0; i < 36; i++) this.lampRun.tint(i, this.c1.set((i + run) % 3 === 0 ? '#ffe08a' : '#5a2a10').multiplyScalar((i + run) % 3 === 0 ? 2.2 : 1)); this.lampRun.flush()
    this.sign.color.setScalar(1.0 + 0.35 * k.kick * k.energy + 0.5 * k.hit)
    this.vanAt += k.dt; const t = this.vanAt / 2.3; this.van.visible = t < 1; if (t < 1) { this.van.position.set(this.vanDir * (t * 22 - 11), G + 0.03 * Math.abs(Math.sin(k.now * 19)), -4.75); this.van.rotation.y = this.vanDir > 0 ? 0 : Math.PI }
  }

  /** 老电视里的画面：点歌机那种，底下一条跟着走的进度 */
  private drawTv(k: Tick) {
    const { g, tex } = this.tv, w = 256, h = 192, no = this.no.v > 0.05, old = this.slow.v > 0.05
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, no ? '#1b1c22' : old ? '#5a4326' : '#1d5a78'); f.addColorStop(1, no ? '#0c0d10' : old ? '#c99652' : '#d98d62'); g.fillStyle = f; g.fillRect(0, 0, w, h)
    if (no) {
      for (let i = 0; i < 240; i++) { const v = (Math.random() * 200) | 0; g.fillStyle = `rgb(${v},${v},${v + 12})`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 16, 2) }
      g.strokeStyle = '#ff4a38'; g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.moveTo(88, 50); g.lineTo(168, 134); g.moveTo(168, 50); g.lineTo(88, 134); g.stroke()
    } else {
      // 夕阳、海、一条小路，过去卡拉OK的风景片
      g.fillStyle = old ? '#f6d9a0' : '#ffd9a0'; g.beginPath(); g.arc(168, 74, 22, 0, TAU); g.fill()
      g.fillStyle = old ? '#8a6234' : '#2c6d86'; g.fillRect(0, 96, w, 50); g.fillStyle = 'rgba(255,226,170,.6)'; for (let i = 0; i < 9; i++) g.fillRect(150 + Math.sin(k.now * 2 + i) * 12 - i * 2, 100 + i * 5, 34 + i * 3, 2)
      g.fillStyle = old ? '#3a2714' : '#153141'; g.beginPath(); g.moveTo(0, 90); g.quadraticCurveTo(50, 60, 118, 112); g.lineTo(0, 146); g.fill()
      for (let r = 0; r < 2; r++) { const n = r ? 6 : 7, y = 154 + r * 19, a = clamp((k.beat % 8) / 4 - r); for (let i = 0; i < n; i++) { const x = (r ? 74 : 26) + i * 24; g.fillStyle = (i + 0.5) / n < a ? '#ffd24a' : '#f4f8fa'; g.fillRect(x, y, 19, 12) } }
    }
    g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2)
    tex.needsUpdate = true
  }

  hit(j: Judge, combo: number) {
    if (j === 'miss') this.buddies.flop(); else if (j !== 'bad') { this.buddies.cheer(1); this.flip[Math.floor(Math.random() * 3)] = 1; this.blaze = Math.max(this.blaze, j === 'perfect' ? 1 : 0.5) }
    if (j === 'perfect') { this.toss.burst(4 + Math.min(9, combo / 3), 2.8, 0.4, 0.5, { speed: 1.8, up: 6.4 }); this.toss.burst(2 + Math.min(5, combo / 5), -2.3, 0.2, 0.6, { speed: 1.5, up: 6 }) }
    if (j === 'miss') { this.lit *= 0.3; this.dark = 0; (this.city.uniforms.uDark.value as THREE.Vector3).set((Math.random() - 0.5) * 12, 17, 1); return }
    if (j === 'bad') { this.lit *= 0.75; return }
    this.lit = Math.min(0.72, this.lit + (j === 'perfect' ? 0.035 : 0.02))
    if (j !== 'perfect') return
    this.wave = 0
    // 楼架子上焊花往下掉，连得越多掉得越密
    const n = 14 + Math.min(46, combo * 2)
    for (const w of this.weld) { const p = w.position; this.sparks.emit(n, () => ({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 3.4, vy: 0.4 + Math.random() * 2.2, vz: Math.random() * 1.6, life: 0.7 + Math.random() * 1.1, size: 1 + Math.random() * 1.3 })) }
    this.site.t = Math.min(this.site.t, 2.9)
  }
  cue(n: string) {
    const m: Record<string, Beat> = { wind: this.gust, young: this.young, mic: this.micT, no: this.no, memory: this.slow, jobs: this.job, site: this.site, night: this.night, homes: this.homes, city: this.town, village: this.hill }
    m[n]?.go()
    if (n === 'wind') for (const b of this.bags) b.sp = 1 + Math.random() * 0.4
    if (n === 'no') this.dark = Math.min(this.dark, 1.6)
    if (n === 'money') {
      const c = ['#c96a6a', '#7fae8a', '#8a9fc4', '#caa56a'].map(col)
      this.notes.emit(26, i => ({ x: (Math.random() - 0.5) * 6, y: 3 + Math.random() * 0.8, z: -1.6 + Math.random() * 1.6, vx: (Math.random() - 0.7) * 1.4, vy: -0.2, vz: 0, life: 2.6 + Math.random(), size: 1, color: c[i % 4] }))
    }
  }
  update(k: Tick) {
    this.st.crew.root.position.y = G; this.grill(k)
    const dt = k.dt, u = this.city.uniforms
    for (const b of [this.gust, this.young, this.slow, this.micT, this.no, this.job, this.site, this.night, this.homes, this.town, this.hill]) b.step(dt)
    // 窗户
    this.lit = damp(this.lit, 0.05 + k.fever * 0.12 + k.energy * 0.03, 0.12, dt)
    this.wave += dt; this.dark += dt
    const no = this.no.v
    u.uLit.value = (this.lit + this.homes.v * 0.4 + this.night.v * -0.02) * (1 - 0.9 * no)
    u.uEq.value = damp(u.uEq.value, clamp(k.fever - 2.4) * (1 - no) + this.town.v * 0.85 * (1 - no), 4, dt)
    u.uWave.value = this.wave * 1.6; u.uWarm.value = Math.max(this.homes.v, this.slow.v); u.uKick.value = k.kick
    ;(u.uDark.value as THREE.Vector3).z = this.dark < 0.4 ? 1 : Math.max(0, 1 - (this.dark - 0.4) / 2.6)
    ;(u.uSpec.value as THREE.Vector4).set(0.25 + 0.75 * k.low, 0.2 + 0.8 * k.mid, 0.2 + 0.85 * k.high, 0.25 + 0.4 * k.kick + 0.35 * k.mid)
    // 塔吊
    const job = this.job.v
    this.cranes.forEach((c, i) => {
      c.at += c.sp * dt * (1 + job * 5 + k.fever * 0.4); c.arm.rotation.y = c.at
      c.load.rotation.z = 0.06 * Math.sin(k.beat * Math.PI * 0.5 + i) + 0.1 * this.gust.v * Math.sin(k.now * 3); c.load.position.x = 3.2 + Math.sin(k.beat * 0.2 + i * 2); c.load.scale.y = 1 - 0.5 * job
      haloOn(this.red[i], 0.4 + 0.9 * Math.max(0, Math.sin(k.beat * Math.PI * 0.5 + i)) ** 4)
    })
    const w = Math.max(this.site.v, 0)
    this.weld.forEach(h => { const f = Math.random() < 0.25 ? 0.3 : 1; haloOn(h, w * f * (0.7 + 0.6 * Math.random())); if (w > 0.6 && Math.random() < 0.35) { const p = h.position; this.sparks.emit(2, () => ({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.4, vz: Math.random(), life: 0.5 + Math.random() * 0.9, size: 1 })) } })
    haloOn(this.hillLamp, 0.12 + 1.2 * this.hill.v)
    // 灯泡：一盏一盏往下传
    const y = this.young.v, c = this.c1
    this.bulbAt.forEach((_, i) => {
      const run = Math.max(0, Math.cos(((i / 11 - k.beat * 0.5) % 1) * TAU)) ** 3, v = (0.75 + 0.9 * k.kick * (0.3 + k.energy) + run * (0.5 + k.fever * 0.45) + y * 1.6 * (((i + Math.floor(k.beat * 4)) % 2) * 0.8 + 0.4)) * (1 - 0.8 * no * (i % 3 ? 1 : 0.4))
      this.bulbs.tint(i, c.set('#ffb868').multiplyScalar(v * 1.5))
    })
    this.bulbs.flush()
    // 音箱
    this.coneAt.forEach(([a, b, z, r], i) => { const v = i === 0 ? k.low * 0.5 + k.kick * 0.5 : i < 4 ? k.mid : k.high; this.cones.put(i, a, b, z + 0.03 * v, 0, 0, 0, r * (1 + 0.05 * v), r * (1 + 0.05 * v), r * (0.7 + 0.9 * v)) })
    this.cones.flush()
    if (Math.floor(k.now * 15) !== Math.floor((k.now - dt) * 15)) this.drawTv(k)
    this.tv.glow.intensity = (no > 0.05 ? 2.4 * Math.random() + 0.6 : 1.4) + this.micT.v; this.tv.glow.color.set(no > 0.05 ? '#dfe8f2' : this.slow.v > 0.05 ? '#ffb868' : '#9fd4e6')
    this.micBeam.intensity = 9 * this.micT.v + 3 * y
    // 风雪
    const g = this.gust.v, sp = (1.5 + 1.2 * k.energy + 5.5 * g) * (1 - 0.86 * this.slow.v)
    this.snow.forEach((d, i) => d.vel.set(-sp * (i ? 1.4 : 1), -0.75 + 0.35 * g, 0.1))
    for (const b of this.bags) {
      b.x -= dt * b.sp * (0.7 + 0.5 * k.energy + 4.2 * g) * (1 - 0.8 * this.slow.v)
      if (b.x < -9) { b.x = 9 + Math.random() * 7; b.y = 0.5 + Math.random() * 1.6 }
      const t = k.now * 1.3 * b.sp + b.z
      b.m.position.set(b.x, b.y + 0.4 * Math.sin(t) + 0.12 * Math.sin(t * 2.7), b.z); b.m.rotation.set(t * 0.7, t * 0.5, Math.sin(t) * 0.9); b.m.scale.set(b.s * (1 + 0.12 * Math.sin(t * 3)), b.s * (1 - 0.12 * Math.sin(t * 3)), b.s)
    }
  }
}
