import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { timeAt } from '../core/clock'
import type { Game, GameEvent, Judge, Song, Turn } from '../core/types'
import type { Gl } from '../stage/gl'
import { back, clamp, col, damp, fontAt, hitEnv, ink, Many, paint, type Hex } from '../stage/kit'
import { Party } from './party'

/** 键帽：四边往里收、顶面微微凹下去 */
function capGeo(w: number, d: number, h: number, taper = 0.1) {
  const per = 9, ring: { s: number; y: number; r: number }[] = [{ s: 0, y: 0, r: 0.1 }]
  for (let i = 1; i <= 4; i++) ring.push({ s: taper * (i / 4) ** 0.9, y: (h - 0.06) * (i / 4), r: 0.12 + 0.05 * (i / 4) })
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); ring.push({ s: taper + 0.06 * (1 - Math.cos(a)), y: h - 0.06 + 0.06 * Math.sin(a), r: 0.17 - 0.03 * (i / 4) }) }
  const pos: number[] = [], idx: number[] = [], n = per * 4
  const put = (a: number, b: number, r: number, y: (x: number, z: number) => number) => {
    for (let c = 0; c < 4; c++) for (let i = 0; i < per; i++) {
      const t = ((c + i / (per - 1)) * Math.PI) / 2, sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1
      const x = sx * (a - r) + Math.cos(t) * r, z = sz * (b - r) + Math.sin(t) * r
      pos.push(x, y(x, z), z)
    }
  }
  for (const q of ring) put(w / 2 - q.s, d / 2 - q.s, q.r, () => q.y)
  const top = ring[ring.length - 1], A = w / 2 - top.s, B = d / 2 - top.s, dish = 0.035
  for (const k of [0.8, 0.55, 0.28]) put(A * k + (A > B ? (A - B) * (1 - k) : 0), B * k, top.r * k, (_x, z) => h - dish * (1 - (z / B) ** 2) * (1 - k * k) ** 0.5)
  const rings = pos.length / 3 / n
  for (let r = 0; r < rings - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, e = b + n; idx.push(a, c, b, b, c, e) }
  const last = (rings - 1) * n
  for (let i = 1; i < n - 1; i++) idx.push(last, last + i + 1, last + i)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
/** 箭头，朝 -z（屏幕上就是朝上） */
function arrowGeo() {
  const s = new THREE.Shape(), p: [number, number][] = [[0, 0.27], [-0.27, 0.0], [-0.105, 0.0], [-0.105, -0.25], [0.105, -0.25], [0.105, 0.0], [0.27, 0.0]]
  p.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath()
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2)
  return g
}

interface Key { on: boolean; dir: number; flip: boolean; x: number; y: number; z: number; s: number; press: number; born: number; dead: number; vx: number; vy: number; vz: number; spin: number; roll: number; shake: number; tone: THREE.Color; glyph: THREE.Color; done: boolean; miss: boolean }
const MAX = 40, IVORY = col('#f3eee2'), INK = col('#26221f'), PALE = col('#57504a'), WHITE = col('#ffffff'), RED = col('#d23a2c'), GREY = col('#7b756c')
/** 屏幕高度算 10 个单位 */
const VIEW = 10
const BAR = 8.8, TARGET = 0.8

/** 屏幕下方那一排键帽和空格键 */
export class Keys {
  readonly scene = new THREE.Scene()
  readonly cam = new THREE.PerspectiveCamera(18, 1.78, 1, 80)
  private board = new THREE.Group()
  private caps: Many
  private glyphs: Many
  private keys: Key[] = []
  private live: Key[] = []
  private bar: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  private track: THREE.ShaderMaterial
  private barAt = { press: 0, glow: 0, y: 0 }
  private accent = col('#ff9a3c')
  private turn: Turn | null = null
  private now = 0
  private hitAt = 9
  private show = 0
  private scaleK = 1
  private dim = 1
  private label!: THREE.MeshBasicMaterial
  visible = false
  readonly party = new Party()

  constructor(gl: Gl) {
    const pm = new THREE.PMREMGenerator(gl.renderer)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose()
    this.scene.environmentIntensity = 0.42
    const k = new THREE.DirectionalLight('#fff6e8', 2.3); k.position.set(-5, 9, 10); this.scene.add(k)
    const r = new THREE.DirectionalLight('#cfe4ff', 0.8); r.position.set(7, 3, -4); this.scene.add(r)
    this.cam.position.z = VIEW / 2 / Math.tan((9 * Math.PI) / 180)
    // 底下压一层暗，亮背景上也看得清
    const dim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { a: { value: 0 } }, vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=vec4(position.xy,.999,1.);}', fragmentShader: 'varying float y;uniform float a;void main(){float k=clamp(1.-y/.5,0.,1.);gl_FragColor=vec4(.02,.018,.02,a*k*k*(3.-2.*k)*.74);}', blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthTest: false }))
    dim.name = 'dim'; dim.renderOrder = -1; dim.frustumCulled = false; this.scene.add(dim)
    this.scene.add(this.board)
    this.board.rotation.x = (60 * Math.PI) / 180
    const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.5 })
    this.caps = new Many(capGeo(1, 1, 0.44), m, MAX, false); this.glyphs = new Many(arrowGeo(), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAX, false)
    this.board.add(this.caps, this.glyphs)
    for (let i = 0; i < MAX; i++) { this.keys.push({ on: false, dir: 0, flip: false, x: 0, y: 0, z: 0, s: 0, press: 0, born: 9, dead: -1, vx: 0, vy: 0, vz: 0, spin: 0, roll: 0, shake: 9, tone: IVORY.clone(), glyph: INK.clone(), done: false, miss: false }); this.caps.setColorAt(i, IVORY); this.glyphs.setColorAt(i, INK) }
    // 空格键
    this.bar = new THREE.Mesh(capGeo(BAR + 0.5, 1.0, 0.4, 0.09), new THREE.MeshPhysicalMaterial({ color: IVORY, roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.5, emissive: '#000000' }))
    this.track = new THREE.ShaderMaterial({
      uniforms: { mark: { value: -1 }, target: { value: TARGET }, per: { value: 0.1 }, win: { value: new THREE.Vector3(0.01, 0.02, 0.03) }, color: { value: this.accent }, ready: { value: 0 }, flash: { value: 0 }, froze: { value: new THREE.Vector2(-1, 0) }, fc: { value: WHITE.clone() }, wide: { value: BAR / 0.5 }, time: { value: 0 }, beat: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: /* glsl */ `varying vec2 u;uniform float mark,target,per,ready,flash,wide,time,beat;uniform vec3 win,color,fc;uniform vec2 froze;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){
  vec2 p=vec2((u.x-.5)*wide,u.y-.5);float px=fwidth(p.y);
  float d=box(p,vec2(wide*.5,.5),.5);if(d>0.)discard;
  vec3 c=mix(vec3(.028,.026,.03),vec3(.07,.065,.07),u.y);
  float X=(u.x)*wide;
  // 走过的光
  float m=mark*wide;float tail=clamp((m-X)/(wide*.34),0.,1.);
  if(X<m)c+=color*(.10+.85*pow(1.-tail,3.))*smoothstep(.5,.12,abs(p.y));
  // 每拍一道刻度，光走过时亮一下
  for(int i=1;i<8;i++){float x=(target-per*float(i))*wide;if(x<.35)break;float near=exp(-abs(m-x)*2.2)*step(x,m+.05);float t=smoothstep(.035+px,.035,abs(X-x))*smoothstep(.27,.24,abs(p.y));c+=t*mix(vec3(.30),color*2.+.4,near);}
  // 亮格：外圈能过，里圈最准
  float w=abs(X-target*wide),a=win.z*wide,b=win.y*wide,e=max(win.x*wide,.09);
  float pulse=.75+.25*exp(-fract(beat)*4.);
  float in3=smoothstep(a+px,a-px,w),in2=smoothstep(b+px,b-px,w),in1=smoothstep(e+px,e-px,w);
  c=mix(c,vec3(.16)+color*.16,in3);c=mix(c,vec3(.30)+color*.28,in2);
  c=mix(c,(ready>.5?color*1.15+vec3(.25):vec3(.95))*pulse,in1);
  c+=color*ready*.55*exp(-max(w-e,0.)*1.7);
  // 光标
  float k=box(vec2(X-m,p.y),vec2(.085,.40),.085);c=mix(c,vec3(1.),smoothstep(px,-px,k));c+=(color*.7+.3)*exp(-max(k,0.)*5.5)*.9*step(.0,mark);
  // 上一下按在哪
  float f=box(vec2(X-froze.x*wide,p.y),vec2(.05,.36),.05);c=mix(c,fc,smoothstep(px,-px,f)*froze.y);c+=fc*exp(-max(f,0.)*4.)*froze.y*.8;
  c+=color*flash*.9;
  gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`,
      transparent: true,
    })
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(BAR, 0.5), this.track)
    strip.rotation.x = -Math.PI / 2; strip.position.y = 0.405; strip.renderOrder = 2
    this.bar.add(strip)
    const label = paint(256, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = fontAt('hei', 52); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('hei', '空 格'), w / 2, h / 2) })
    this.label = new THREE.MeshBasicMaterial({ map: label, color: PALE, transparent: true, depthWrite: false })
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.3225), this.label); lm.rotation.x = -0.25; lm.position.set(0, 0.17, 0.5); lm.renderOrder = 3; this.bar.add(lm)
    this.board.add(this.bar)
    this.bar.position.set(0, 0, 1.0)
    this.scene.add(this.party.root)
  }

  /** 强调色，外加键帽的底色和箭头色 */
  theme(c: Hex, k: { base?: Hex; ink?: Hex; dim?: number } = {}) {
    this.accent.set(c)
    // 太浅的颜色压深一点，按过的键才认得出来
    const q = this.accent.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace); this.accent.setHSL(q.h, Math.max(q.s, 0.82), Math.min(q.l, 0.6), THREE.SRGBColorSpace)
    this.party.theme(this.accent)
    IVORY.set(k.base ?? '#f3eee2'); INK.set(k.ink ?? '#26221f'); this.dim = k.dim ?? 1
    PALE.copy(INK).lerp(IVORY, 0.25); this.label.color.copy(PALE)
  }
  resize(w: number, h: number) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.scaleK = Math.min(1, (w / h) / 1.45); this.party.wide = (VIEW * w) / h; this.party.bag.set((VIEW * w) / h / 2 - 1.3, 3.35) }
  reset() { for (const k of this.keys) { k.on = false; k.s = 0; k.dead = -1 } this.live = []; this.turn = null; this.show = 0; this.hitAt = 9; this.track.uniforms.froze.value.set(-1, 0); this.party.reset() }

  private lay(t: Turn) {
    this.turn = t; this.live = []
    const n = t.keys.length, pitch = Math.min(1.28, 12.2 / n), free = [...this.keys].sort((a, b) => Number(a.on) - Number(b.on) || b.dead - a.dead)
    t.keys.forEach((dir, i) => {
      const k = free[i]
      Object.assign(k, { on: true, dir, flip: t.flip[i], x: (i - (n - 1) / 2) * pitch, y: 0, z: -0.42 + (dir === 2 ? -0.1 : dir === 1 ? 0.1 : 0), s: Math.min(1.16, pitch / 1.1), press: 0, born: -i * 0.022, dead: -1, vx: 0, vy: 0, vz: 0, spin: 0, roll: 0, shake: 9, done: false, miss: false })
      k.tone.copy(k.flip ? RED : IVORY); k.glyph.copy(k.flip ? WHITE : INK)
      this.live.push(k)
    })
  }

  on(e: GameEvent, song: Song) {
    this.party.on(e, (TARGET - 0.5) * BAR * this.scaleK, -3.05)
    if (e.type === 'turn') this.lay(e.turn)
    if (e.type === 'key') {
      if (e.ok) { const k = this.live[e.index]; if (k) { k.done = true; k.press = 1.25 } if (e.done) this.barAt.glow = 1 } else {
        for (const k of this.live) { k.done = false; k.shake = 0 }
        const k = this.live[e.index]; if (k) k.miss = true
      }
    }
    if (e.type === 'hit') {
      const ok = e.judge !== 'miss' && e.judge !== 'bad', u = this.track.uniforms
      this.live.forEach((k, i) => {
        k.dead = ok ? -i * 0.012 : 0
        if (ok) { k.vx = k.x * 0.55; k.vy = 7 + Math.random() * 2.5; k.vz = -5 - Math.random() * 2; k.spin = (Math.random() - 0.5) * 9; k.roll = (Math.random() - 0.5) * 7 } else { k.miss = true; k.vx = (Math.random() - 0.5) * 2; k.vy = 1 + Math.random() * 2; k.vz = 3 + Math.random() * 3; k.spin = (Math.random() - 0.5) * 5; k.roll = (Math.random() - 0.5) * 5 }
      })
      this.live = []
      this.barAt.press = 1.3; this.barAt.glow = 0; this.hitAt = 0
      if (e.delta !== null) { const per = u.per.value as number, sec = timeAt(song, e.turn.hit + 0.5) - timeAt(song, e.turn.hit - 0.5); u.froze.value.set(TARGET + (e.delta / 1000 / sec) * per, 1) }
      ;(u.fc.value as THREE.Color).copy(({ perfect: col('#ffffff'), great: col('#ffe08a'), good: col('#9fe0c0'), bad: col('#ff9a5a'), miss: col('#ff4a3a') } as Record<Judge, THREE.Color>)[e.judge])
      u.flash.value = e.judge === 'perfect' ? 1 : e.judge === 'great' ? 0.5 : 0
      this.turn = null
    }
  }

  tick(beat: number, dt: number, song: Song, game: Game | null) {
    this.now += dt; this.hitAt += dt
    this.show = damp(this.show, this.visible ? 1 : 0, 7, dt)
    const u = this.track.uniforms
    // 光标：不管回合长短，都从最左边走到亮格
    const t = this.turn ?? game?.chart.turns.find(q => q.hit > beat && q.start - beat < 2) ?? null
    if (t) {
      const len = Math.max(3.5, Math.min(7.5, t.hit - t.start)), per = (TARGET - 0.03) / (len + 0.5)
      u.per.value = per; u.mark.value = beat < t.start - 0.02 ? -1 : clamp(TARGET - (t.hit - beat) * per, -0.02, 1.02)
      const sec = timeAt(song, t.hit + 0.5) - timeAt(song, t.hit - 0.5)
      u.win.value.set((0.045 / sec) * per, (0.085 / sec) * per, (0.13 / sec) * per)
    } else u.mark.value = -1
    u.beat.value = beat; u.time.value = this.now
    u.froze.value.y = hitEnv(Math.max(0, this.hitAt - 0.25), 7); u.flash.value = damp(u.flash.value as number, 0, 7, dt)
    const ready = !!this.turn && !!game && game.typed >= this.turn.keys.length
    u.ready.value = damp(u.ready.value as number, ready ? 1 : 0, 14, dt)
    this.barAt.press = damp(this.barAt.press, 0, 9, dt)
    const phase = beat - Math.floor(beat), kick = Math.exp(-phase * 5)
    this.bar.position.y = -0.26 * clamp(this.barAt.press) + 0.015 * kick
    this.bar.material.emissive.copy(this.accent).multiplyScalar(0.5 * (u.ready.value as number) * (0.35 + 0.65 * kick) + 0.9 * (u.flash.value as number))
    this.bar.material.color.copy(IVORY)
    this.party.tick(dt, kick, this.now)
    // 键帽
    let next = this.live.findIndex(k => !k.done)
    this.keys.forEach((k, i) => {
      if (!k.on) { this.caps.put(i, 0, -50, 0, 0, 0, 0, 0.0001); this.glyphs.put(i, 0, -50, 0, 0, 0, 0, 0.0001); return }
      k.born += dt; k.shake += dt
      const mine = this.live.indexOf(k), pop = back(clamp(k.born / 0.2), 2.2)
      let s = k.s * Math.max(0.0001, k.born < 0 ? 0.0001 : pop), x = k.x, y = 0.9 * (1 - clamp(k.born / 0.16)) ** 2, z = k.z, rx = 0, rz = 0, ry = 0
      k.press = damp(k.press, k.done ? 0.62 : 0, k.done ? 16 : 12, dt)
      y -= 0.24 * k.press
      if (mine >= 0 && mine === next) y += 0.07 + 0.05 * kick
      if (k.shake < 0.4) x += Math.sin(k.shake * 60) * 0.09 * (1 - k.shake / 0.4)
      const want = k.miss && k.dead >= 0 ? GREY : k.miss && k.shake < 0.3 ? RED : k.done ? this.accent : k.flip ? RED : IVORY
      k.tone.lerp(want, 1 - Math.exp(-(k.done ? 26 : 14) * dt)); k.glyph.lerp(k.done || k.flip || k.miss ? WHITE : INK, 1 - Math.exp(-26 * dt))
      if (k.miss && k.dead < 0 && k.shake > 0.3) k.miss = false
      if (k.dead > -1 && mine < 0) {
        k.dead += dt
        const q = Math.max(0, k.dead)
        if (q > 0.55) { k.on = false; return }
        x += k.vx * q; y += k.vy * q - (k.miss ? 16 : 5) * q * q; z += k.vz * q; rx = k.spin * q; rz = k.roll * q; ry = k.roll * q * 0.5
        s *= k.miss ? 1 - clamp((q - 0.25) / 0.3) : 1 - clamp(q / 0.5) ** 2
        s = Math.max(s, 0.0001)
      }
      this.caps.put(i, x, y, z, rx, ry, rz, s)
      const h = 0.445 * s, up = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(rx, ry, rz)), a = [Math.PI / 2, Math.PI, 0, -Math.PI / 2][k.dir]
      this.glyphs.put(i, x + up.x, y + up.y, z + up.z, rx, a + ry, rz, s * 1.02)
      this.caps.tint(i, k.tone); this.glyphs.tint(i, k.glyph)
    })
    this.caps.flush(); this.glyphs.flush()
    const v = this.show, S = this.scaleK
    this.board.position.set(0, -2.78 - (1 - v) * 4, 0); this.board.scale.setScalar(S)
    ;((this.scene.getObjectByName('dim') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.a.value = v * this.dim
    this.scene.visible = v > 0.01
  }
}
