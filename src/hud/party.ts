import * as THREE from 'three'
import type { GameEvent, Judge } from '../core/types'
import { chickenRack, dumpling, tasty } from '../stage/food'
import { back, box, clamp, col, flat, hitEnv, Many, NOISE, out, smooth, type Hex } from '../stage/kit'
import { cheer, HEAT } from '../ui/words'
import data from './glyphs.json'

const GLYPHS = data as unknown as Record<string, [number, string]>
interface Letter { face: THREE.BufferGeometry; rim: THREE.BufferGeometry; w: number }
const cut = new Map<string, Letter>()
/** 一个立体字，和它背后那圈深色的边。1 = 一个字高 */
function letter(c: string): Letter {
  let l = cut.get(c)
  if (l) return l
  const [w, d] = GLYPHS[c] ?? GLYPHS['!'], p = new THREE.ShapePath()
  for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = m[2].trim().split(/\s+/).map(v => +v / 1000)
    if (m[1] === 'M') p.moveTo(n[0], n[1])
    if (m[1] === 'L') p.lineTo(n[0], n[1])
    if (m[1] === 'Q') p.quadraticCurveTo(n[0], n[1], n[2], n[3])
    if (m[1] === 'C') p.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5])
  }
  const s = p.toShapes(), put = (g: THREE.BufferGeometry) => { g.translate(-w / 2000, -0.36, 0); g.userData.keep = true; return g }
  l = {
    face: put(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.022, bevelSegments: 2, curveSegments: 5 })),
    rim: put(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 4 })), w: w / 1000,
  }
  cut.set(c, l)
  return l
}

type Style = Judge | 'cheer' | 'heat'
/** 上色、下色、侧面、多高 */
const INKS: Record<Style, [Hex, Hex, Hex, number]> = {
  perfect: ['#fffdf0', '#ffb01f', '#a2430f', 1.28], great: ['#fff6cf', '#ff8b32', '#8c3411', 1.12], good: ['#f0fff8', '#3fd0ab', '#0d6353', 1.05],
  bad: ['#ffe2c8', '#dd6a34', '#64260f', 0.92], miss: ['#efe2dc', '#a06a60', '#3f201b', 1.0], cheer: ['#ffffff', '#ffb01f', '#a2430f', 1.42], heat: ['#fff6b0', '#ff3b12', '#7a0f06', 1.6],
}
const SLOTS = 13, CHIPS = 110
interface Slot { face: THREE.Mesh; rim: THREE.Mesh; on: boolean; x: number; y: number; s: number; i: number; tail: boolean; spin: number; vx: number }
interface Chip { t: number; life: number; x: number; y: number; z: number; vx: number; vy: number; g: number; r: number; s: number; c: THREE.Color }
interface Loot { m: THREE.Mesh; t: number; life: number; a: THREE.Vector2; b: THREE.Vector2; big: number; done?: () => void }

/** 按完空格那一下的热闹：立体大字、崩出来的碎块、往右上角飞的饺子和鸡架。画在成片上面，镜头怎么晃它都不动 */
export class Party {
  readonly root = new THREE.Group()
  private word = new THREE.Group()
  private slots: Slot[] = []
  private face: THREE.ShaderMaterial
  private blast: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private chips: Many
  private chip: Chip[] = []
  private last = 0
  private loot: Record<'dumpling' | 'rack', Loot[]> = { dumpling: [], rack: [] }
  private t = 9
  private style: Style = 'perfect'
  private hold = 0.6
  private accent = col('#ffb01f')
  private lost = 0
  private fever = 0
  /** 右上角那个小兜在哪（和键帽同一套坐标），飞过去的东西落在这里 */
  readonly bag = new THREE.Vector2(6.6, 3.4)
  /** 落进兜里了 */
  got: (k: 'dumpling' | 'rack') => void = () => {}
  wide = 16

  constructor() {
    // 所有字先做好，别等按中那一刻才做，会卡
    for (const c of Object.keys(GLYPHS)) letter(c)
    this.face = new THREE.ShaderMaterial({
      uniforms: { a: { value: col('#fff') }, b: { value: col('#fff') }, c: { value: col('#fff') }, sweep: { value: 9 }, glow: { value: 0 }, fire: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec3 n,p,w;void main(){n=normal;p=position;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: NOISE + /* glsl */ `varying vec3 n,p,w;uniform vec3 a,b,c;uniform float sweep,glow,fire,time;void main(){float y=clamp((p.y+.36)/.72,0.,1.);vec3 m=normalize(n);
 vec3 f=mix(b,a,smoothstep(.12,.72,y+fire*.35*(vn(vec2(w.x*2.2,w.y*1.6-time*3.4))-.5)));f=mix(f,vec3(1.),smoothstep(.9,.4,abs(m.z))*step(.05,m.z)*max(m.y*.8+.35,0.));
 vec3 s=c*(.55+.55*max(m.y,0.)+.25*max(-m.x,0.));float k=step(.35,m.z);vec3 r=mix(s,f,k);
 float g=abs(w.x+w.y*.5-sweep);r+=k*vec3(1.)*smoothstep(.5,.0,g)*.7;r*=1.+glow*.5;gl_FragColor=vec4(pow(clamp(r,0.,1.),vec3(1./2.2)),1.);}`,
      toneMapped: false,
    })
    const dark = flat('#170e0c', 1, { fog: false })
    for (let i = 0; i < SLOTS; i++) { const face = new THREE.Mesh(letter('!').face, this.face), rim = new THREE.Mesh(letter('!').rim, dark); rim.position.z = -0.12; face.renderOrder = rim.renderOrder = 6; face.add(rim); face.visible = false; this.word.add(face); this.slots.push({ face, rim, on: false, x: 0, y: 0, s: 1, i, tail: false, spin: 0, vx: 0 }) }
    this.word.position.set(0, -0.8, 3)
    // 字背后炸开的一圈光
    this.blast = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: 1 }, c: { value: col('#fff') }, s: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: NOISE + /* glsl */ `varying vec2 q;uniform float t,s;uniform vec3 c;void main(){float r=length(q),a=atan(q.y,q.x);float e=1.-pow(1.-t,3.);float ray=pow(vn(vec2(a*7.,s)),3.)*1.6+pow(vn(vec2(a*19.,s+9.)),5.)*2.;float k=ray*smoothstep(e*1.05,e*.35,r)*smoothstep(e*.18-.06,e*.5,r)+smoothstep(.06,.0,abs(r-e*.86))*.55;k*=(1.-t)*(1.-t)*smoothstep(1.,.7,r);gl_FragColor=vec4(pow(c,vec3(.6))*k,1.);}`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    }))
    this.blast.renderOrder = 4; this.blast.position.set(0, -0.75, 0); this.blast.visible = false
    this.chips = new Many(box(1, 1, 1, 0.16, 1), flat('#ffffff', 1, { fog: false }), CHIPS, false); this.chips.renderOrder = 5
    for (let i = 0; i < CHIPS; i++) { this.chip.push({ t: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, g: 0, r: 0, s: 0, c: col('#fff') }); this.chips.tint(i, col('#fff')) }
    const m = tasty({ rough: 0.35 })
    for (const [k, g, n] of [['dumpling', dumpling({ fine: true }), 6], ['rack', chickenRack({ fine: true }), 3]] as const) for (let i = 0; i < n; i++) { const q = new THREE.Mesh(g, m); q.visible = false; q.renderOrder = 7; this.root.add(q); this.loot[k].push({ m: q, t: 9, life: 1, a: new THREE.Vector2(), b: new THREE.Vector2(), big: 1 }) }
    this.root.add(this.blast, this.chips, this.word)
  }

  theme(c: THREE.Color) { this.accent.copy(c) }
  reset() { this.t = 9; this.lost = 0; this.fever = 0; for (const s of this.slots) { s.on = false; s.face.visible = false } for (const l of [...this.loot.dumpling, ...this.loot.rack]) { l.t = 9; l.m.visible = false } for (const c of this.chip) c.t = 9; this.blast.visible = false }

  /** 蹦一行大字。tail 是跟在后面的小字，比如 ×7 */
  say(text: string, style: Style, tail = '') {
    this.t = 0; this.style = style
    const [a, b, c, h] = INKS[style], u = this.face.uniforms, set = [...text].map(q => (q === '！' ? '!' : q)), end = [...tail]
    u.a.value.set(a); u.b.value.set(b); u.c.value.set(c)
    if (style === 'cheer') { const q = this.accent.getHSL({ h: 0, s: 0, l: 0 }); u.b.value.setHSL(q.h, 1, 0.42); u.c.value.setHSL(q.h, 0.95, 0.12) }
    u.fire.value = style === 'heat' ? 1 : 0; this.hold = style === 'cheer' || style === 'heat' ? 0.9 : 0.46
    let w = 0
    const at: [string, number, number, boolean][] = []
    set.forEach(q => { const l = letter(q).w; at.push([q, w + l / 2, 1, false]); w += l + (q > '\u2fff' ? 0.02 : 0.012) })
    if (end.length) { w += 0.14; end.forEach(q => { const l = letter(q).w * 0.74; at.push([q, w + l / 2, 0.74, true]); w += l + 0.01 }) }
    const s = Math.min(h, (this.wide * 0.86) / w)
    this.slots.forEach((q, i) => {
      const v = at[i]; q.on = !!v; q.face.visible = false
      if (!v) return
      const l = letter(v[0]); q.face.geometry = l.face; q.rim.geometry = l.rim; q.x = (v[1] - w / 2) * s; q.y = v[3] ? -0.09 * s : 0; q.s = s * v[2]; q.tail = v[3]; q.spin = (Math.random() - 0.5) * 2; q.vx = (Math.random() - 0.5) * 2
    })
    const good = style !== 'bad' && style !== 'miss', e = this.blast.material.uniforms
    this.blast.visible = good; e.t.value = 0; e.s.value = Math.random() * 60; e.c.value.set(style === 'good' ? '#7fe9cd' : b); this.blast.scale.set(style === 'perfect' ? 5.2 : style === 'cheer' || style === 'heat' ? 7 : 3.6, style === 'cheer' || style === 'heat' ? 3.6 : 2.6, 1)
  }

  /** 从一点往上崩一把小方块 */
  burst(n: number, x: number, y: number, colors: THREE.Color[], power = 1) {
    for (let k = 0; k < n; k++) {
      const a = Math.PI * (0.14 + 0.72 * Math.random()), v = (3 + Math.random() * 6.5) * power, i = this.last++ % CHIPS
      Object.assign(this.chip[i], { t: 0, life: 0.35 + Math.random() * 0.45, x: x + (Math.random() - 0.5) * 0.5, y, z: 0.5 + Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 17, r: (Math.random() - 0.5) * 16, s: 0.05 + Math.random() * 0.1 })
      this.chip[i].c.copy(colors[k % colors.length])
    }
  }
  /** 一个饺子或鸡架从空格键上飞进兜里 */
  fly(k: 'dumpling' | 'rack', x: number, y: number) {
    const l = this.loot[k].reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a))
    if (l.t < l.life) this.got(k)
    Object.assign(l, { t: 0, life: k === 'rack' ? 0.95 : 0.68, big: k === 'rack' ? 1.9 : 0.95 }); l.a.set(x, y); l.b.copy(this.bag); l.m.visible = true
  }

  on(e: GameEvent, x: number, y: number) {
    if (e.type === 'hit') {
      const j = e.judge, w = cheer(j, e.combo, this.lost), big = w.charCodeAt(0) > 0x2fff && j !== 'miss' && j !== 'bad'
      this.say(w, big ? 'cheer' : j, !big && j === 'perfect' && e.chain > 1 ? '×' + Math.min(999, e.chain) : '')
      this.lost = e.combo
      const tint = [this.accent, col('#fff6e0'), this.accent.clone().lerp(col('#ffffff'), 0.5)]
      if (j === 'perfect') this.burst(30 + Math.min(24, e.chain * 2), x, y, tint, 1.15); else if (j === 'great') this.burst(18, x, y, tint); else if (j === 'good') this.burst(9, x, y, tint, 0.8)
      if (j === 'perfect') this.fly('dumpling', x, y)
      if (e.combo && e.combo % 10 === 0) this.fly('rack', 0, y + 1)
    }
    if (e.type === 'fever') { if (e.level > this.fever) { this.say(HEAT[e.level], 'heat'); this.burst(50, 0, -1, [col('#ffce4a'), col('#ff5a1c'), col('#fff3c0')], 1.4) } this.fever = e.level }
  }

  tick(dt: number, kick: number, now: number) {
    this.t += dt
    const t = this.t, good = this.style !== 'bad' && this.style !== 'miss', loud = this.style === 'cheer' || this.style === 'heat', u = this.face.uniforms
    u.time.value = now; u.sweep.value = -this.wide * 0.35 + (t - 0.08) * 26; u.glow.value = hitEnv(t, 9)
    // 整行先砸下来，再跟着拍子一顿一顿
    const slam = 1 + 0.55 * hitEnv(t, 16)
    this.word.scale.setScalar(slam * (1 + 0.05 * kick)); this.word.rotation.set(-0.1, 0, 0.045 + 0.05 * hitEnv(t, 10) * Math.sin(t * 60)); this.word.position.y = loud ? -0.62 : -0.8
    this.slots.forEach(q => {
      if (!q.on) return
      const v = t - q.i * (loud ? 0.03 : 0.013) - (q.tail ? 0.05 : 0), gone = t - this.hold - q.i * 0.016
      if (v < 0) { q.face.visible = false; return }
      q.face.visible = true
      const pop = back(clamp(v / 0.16), 2.6), end = clamp(gone / 0.24)
      let y = q.y + 0.5 * (1 - out(v / 0.12)) + (loud ? 0.09 * Math.sin(now * 11 - q.i * 0.9) * smooth(0.15, 0.3, v) : 0.035 * Math.sin(now * 9 - q.i)), r = (1 - out(v / 0.18)) * q.spin * 0.9, s = q.s * pop, x = q.x
      if (good) { y += 1.1 * end * end; r += q.spin * end * 0.6; s *= 1 - end ** 2 } else if (gone > 0) { y += 0.7 * gone - 13 * gone * gone; x += q.vx * gone; r += q.spin * gone * 3; s *= 1 - end ** 3 } else { x += 0.05 * Math.sin(v * 70) * hitEnv(v, 9); r += (q.i % 2 ? 1 : -1) * 0.09 * smooth(0.1, 0.4, v) }
      if (end >= 1) { q.on = false; q.face.visible = false; return }
      q.face.position.set(x, y, 0); q.face.rotation.set(0.12 * Math.sin(now * 7 + q.i), 0.16 * Math.sin(now * 5 - q.i * 0.7), r); q.face.scale.setScalar(Math.max(0.0001, s))
    })
    const e = this.blast.material.uniforms; e.t.value = Math.min(1, e.t.value + dt / 0.42); if (e.t.value >= 1) this.blast.visible = false
    for (const [k, list] of Object.entries(this.loot) as ['dumpling' | 'rack', Loot[]][]) for (const l of list) {
      if (l.t >= l.life) continue
      l.t += dt
      const f = clamp(l.t / l.life), g = f * f * (3 - 2 * f), rise = k === 'rack' ? 3.4 : 2.2, x = l.a.x + (l.b.x - l.a.x) * g ** 1.5, y = l.a.y + (l.b.y - l.a.y) * g + rise * Math.sin(Math.PI * f) * (1 - f)
      if (f >= 1) { l.m.visible = false; this.got(k); this.burst(k === 'rack' ? 12 : 5, l.b.x, l.b.y, [col('#fff6e0'), this.accent], 0.45); continue }
      l.m.position.set(x, y, 5); l.m.rotation.set(0.5 + l.t * 5, l.t * 8, l.t * 3); l.m.scale.setScalar(l.big * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, f * 1.25)) ** 0.6) * (1 - 0.35 * f))
      // 一路掉面粉、掉芝麻
      if (Math.random() < dt * 55) { const i = this.last++ % CHIPS; Object.assign(this.chip[i], { t: 0, life: 0.35 + Math.random() * 0.25, x, y, z: 4, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, g: 3, r: 4, s: 0.035 + Math.random() * 0.045 }); this.chip[i].c.set(k === 'rack' ? (Math.random() < 0.4 ? '#e2401f' : '#ffe9bd') : '#fff8ea') }
    }
    this.chip.forEach((c, i) => {
      if (c.t >= c.life) { this.chips.put(i, 0, -90, 0, 0, 0, 0, 0.0001); return }
      c.t += dt
      const q = c.t, k = 1 - clamp(q / c.life)
      this.chips.put(i, c.x + c.vx * q, c.y + c.vy * q - 0.5 * c.g * q * q, c.z, c.r * q, c.r * q * 0.7, c.r * q, Math.max(0.0001, c.s * Math.min(1, k * 2.4))); this.chips.tint(i, c.c)
    })
    this.chips.flush()
  }
}
