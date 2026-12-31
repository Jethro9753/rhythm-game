import * as THREE from 'three'
import type { Game, GameEvent, Song } from '../core/types'
import { Combo } from './combo'
import { Conductor, type Tick } from './conductor'
import { chickenRack, leek, tasty } from './food'
import { beam, beamOn, Rings, SUN } from './fx'
import { Gl, type Grade } from './gl'
import { back, clamp, col, damp, free, hitEnv, mesh, NOISE, smooth } from './kit'
import { FALL, FINISH, MOVES, TRIP, type Move, type MoveName } from './moves'
import { Crew, Robot } from './robot'
import { dress, type Outfit } from './outfits'
import type { Look, Set } from './set'
import { SETS } from './sets'

interface Shot { az: number; el: number; zoom: number; y: number; roll: number; fov: number }
const HOME: Shot = { az: 0, el: 0, zoom: 1, y: 0, roll: 0, fov: 0 }
const SHOTS: Shot[] = [
  { az: 0.5, el: -0.03, zoom: 0.94, y: 0.04, roll: 0.05, fov: 0 },
  { az: -0.5, el: -0.03, zoom: 0.94, y: 0.04, roll: -0.05, fov: 0 },
  { az: 0.16, el: -0.13, zoom: 0.86, y: 0.16, roll: 0.03, fov: 6 },
  { az: -0.16, el: -0.13, zoom: 0.86, y: 0.16, roll: -0.03, fov: 6 },
  { az: 0, el: 0.16, zoom: 1.12, y: 0, roll: 0, fov: 0 },
  { az: 0, el: -0.02, zoom: 0.74, y: 0.02, roll: 0, fov: 0 },
]
const EASY: MoveName[] = ['step', 'groove', 'wave', 'clap', 'twist', 'kick', 'shake', 'march', 'disco']
const HOT: MoveName[] = ['spin', 'pump', 'flower', 'jack', 'run', 'lock', 'head', 'mill', 'copter', 'slide', 'bounce', 'disco']
/** 一段运镜：从哪走到哪，走几拍。hard 是直接切过去，不是慢慢移 */
interface Take { from: Partial<Shot>; to: Partial<Shot>; beats: number; hard?: boolean }
const TAKES: Take[] = [
  { from: { zoom: 1.2, el: 0.02 }, to: { zoom: 0.8, el: -0.03 }, beats: 4, hard: true },
  { from: { az: -0.56, el: -0.07, zoom: 0.9, roll: -0.1, fov: 5 }, to: { az: -0.3, el: -0.04, zoom: 0.84, roll: -0.05, fov: 5 }, beats: 4, hard: true },
  { from: { az: 0.5, zoom: 1.02 }, to: { az: -0.5, zoom: 0.96 }, beats: 8 },
  { from: { az: 0.56, el: -0.07, zoom: 0.9, roll: 0.1, fov: 5 }, to: { az: 0.3, el: -0.04, zoom: 0.84, roll: 0.05, fov: 5 }, beats: 4, hard: true },
  { from: { zoom: 0.62, y: 0.02, az: 0.14 }, to: { zoom: 0.68, y: 0.04, az: -0.1 }, beats: 2, hard: true },
  { from: { zoom: 1.16, el: 0.3, az: 0.24 }, to: { zoom: 1.06, el: 0.2, az: -0.2 }, beats: 4, hard: true },
  { from: { az: -0.46, zoom: 0.98 }, to: { az: 0.46, zoom: 0.94, el: -0.03 }, beats: 8 },
  { from: { zoom: 0.78, y: 0.12, el: -0.08, fov: 9 }, to: { zoom: 0.92, y: 0.06, el: -0.05, fov: 7 }, beats: 4, hard: true },
]
/** 平时慢慢晃的几段 */
const CALM: Take[] = [
  { from: { az: 0.26, zoom: 1.0 }, to: { az: -0.2, zoom: 0.92 }, beats: 16 },
  { from: { zoom: 1.08, el: 0.08 }, to: { zoom: 0.9, el: 0 }, beats: 16 },
  { from: { az: -0.28, zoom: 0.94 }, to: { az: 0.22, zoom: 1.0, el: 0.04 }, beats: 16 },
]

/** 整个舞台：灯光、镜头、主角、伴舞，加上当前这首歌的布景 */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 120)
  readonly robot = new Robot()
  readonly rings = new Rings()
  crew!: Crew
  combo!: Combo
  set!: Set
  song!: Song
  outfit!: Outfit
  private con!: Conductor
  /** 主光、轮廓光、天光：布景想让光跟着歌变，就在 update 里改它们 */
  readonly key = new THREE.DirectionalLight()
  readonly rim = new THREE.DirectionalLight()
  readonly fill = new THREE.HemisphereLight()
  /** 主角身边的一盏灯，按中时亮一下 */
  readonly spot = new THREE.PointLight('#fff', 0, 9, 1.6)
  private sky!: THREE.Mesh
  private env: THREE.WebGLRenderTarget | null = null
  grade!: Grade
  private view: Shot = { ...HOME }
  private aim: Shot = { ...HOME }
  private aimUntil = -1
  private take: { t: Take; at: number } | null = null
  private takes = 0
  /** 按中的那一下，镜头往里撞一下再弹回来 */
  private ram = { x: 0, v: 0, roll: 0 }
  /** 蓄力：一排按完、等着拍空格的时候 0..1 */
  charge = 0
  private gather!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private leap = 9
  private spring = 0
  private wasPart = ''
  private rig: { b: THREE.Mesh; i: number }[] = []
  /** 鸡架吉他：鸡架当琴身，大葱当琴杆 */
  private axe = new THREE.Group()
  private axeIn = 0
  private fever = 0
  private shake = 0
  private next: { at: number; move: Move; since: number } | null = null
  private lastMove = ''
  private nudge = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }
  /** 0 菜单，1 打歌：打歌时画面往上让，给按键留地方 */
  play = 0
  private lift = 0
  /** 菜单里人站哪边：-1 左，0 中，1 右 */
  side = 0
  private sway = 0
  /** 布景想让整个画面歪一点（弧度），比如喝多了 */
  tilt = 0
  calm = false
  /** 这一场的着色器编译好了没有 */
  ready: Promise<void> = Promise.resolve()
  private looked = 0

  constructor(readonly gl: Gl) {
    this.scene.add(this.key, this.key.target, this.rim, this.fill, this.spot, this.robot.root, this.rings)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    const c = this.key.shadow.camera
    c.left = -7; c.right = 7; c.top = 7; c.bottom = -5; c.near = 1; c.far = 40
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.03; this.key.shadow.radius = 3
    this.spot.position.set(0, 1.4, 2.2)
    this.gather = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 }, c: { value: col('#fff') }, uTime: SUN.uTime }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: NOISE + 'varying vec2 q;uniform float k,uTime;uniform vec3 c;void main(){float r=length(q),a=atan(q.y,q.x),e=mix(1.,.3,k*k);float s=smoothstep(.09,.0,abs(r-e))+.5*pow(vn(vec2(a*12.,r*5.+uTime*9.)),3.)*smoothstep(e-.05,e+.4,r)*smoothstep(1.,.8,r);gl_FragColor=vec4(c*s*k*1.6,1.);}',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }))
    this.gather.rotation.x = -Math.PI / 2; this.gather.position.y = 0.025; this.gather.scale.setScalar(2.1); this.gather.renderOrder = 2; this.scene.add(this.gather)
    const m = tasty({ rough: 0.3 }), body = mesh(chickenRack({ fine: true }), m), neck = mesh(leek(), m)
    body.rotation.set(Math.PI / 2, 0, Math.PI); body.position.set(0.12, 0.02, 0.0); body.scale.setScalar(0.74); neck.position.set(-0.56, -0.03, 0.03); neck.rotation.y = Math.PI; neck.scale.set(0.95, 1.1, 1.1)
    this.axe.add(body, neck); this.axe.position.set(0.02, -0.08, 0.5); this.axe.rotation.z = -0.24; this.axe.visible = false; this.robot.on.body.add(this.axe)
  }

  load(song: Song) {
    if (this.set) { this.scene.remove(this.set.root, this.crew.root, this.combo.root, this.sky); this.set.dispose(); this.outfit.remove(); free(this.crew.root); free(this.combo.root); free(this.sky); this.env?.dispose() }
    this.song = song
    this.con = new Conductor(song)
    this.set = new SETS[song.n - 1](this)
    const L = this.set.look
    this.light(L)
    this.set.build()
    this.outfit = dress(this.robot, song.n)
    this.crew = new Crew(8, L.crew ?? ['#e9e2d4', '#8fb7a6', '#e8b25a', '#c9604a'], this.outfit.crewHat, L.spread)
    this.combo = new Combo(L.combo?.color ?? '#f4ecdc', L.combo?.hot ?? '#ffb03a', L.combo?.size, L.combo?.edge, L.combo?.at, L.combo?.shade)
    this.crew.root.position.y = L.floor ?? 0
    this.scene.add(this.set.root, this.crew.root, this.combo.root)
    ;(this.gather.material as THREE.ShaderMaterial).uniforms.c.value.set(L.ring ?? L.key[0])
    // 头顶扫下来的光柱，场子热了才开
    this.rig = []
    if (L.rig) { const g = new THREE.Group(), n = 6; for (let i = 0; i < n; i++) { const b = beam(L.rig.colors[i % L.rig.colors.length], 9, 0.05, 1.15, L.rig.power ?? 0.5); b.position.set((i - (n - 1) / 2) * 1.9, L.rig.y ?? 6.2, L.rig.z ?? -2.6); beamOn(b, 0); g.add(b); this.rig.push({ b, i }) } this.set.root.add(g) }
    this.take = null; this.takes = 0; this.wasPart = ''; this.charge = 0; this.leap = 9; this.axeIn = 0; this.ram = { x: 0, v: 0, roll: 0 }
    this.fever = 0; this.tilt = 0; this.next = null; this.view = { ...HOME }; this.aim = { ...HOME }
    this.robot.dance('groove', 0); this.robot.heat = 0; this.robot.look('open')
    this.combo.set(0, 0)
    this.ready = this.gl.warm(this.scene, this.cam)
  }

  private light(L: Look) {
    const put = (l: THREE.DirectionalLight, [c, p, at]: Look['key']) => { l.color.set(c as THREE.ColorRepresentation); l.intensity = p; l.position.set(...at).normalize().multiplyScalar(14) }
    put(this.key, L.key); put(this.rim, L.rim)
    this.spot.color.set(L.key[0]); this.gl.flashColor.set(L.key[0])
    this.fill.color.set(L.fill[0]); this.fill.groundColor.set(L.fill[1]); this.fill.intensity = L.fill[2]
    this.scene.fog = new THREE.Fog(L.fog[0] as THREE.ColorRepresentation, L.fog[1], L.fog[2])
    SUN.uKey.value.set(L.key[0]).multiplyScalar(L.key[1] / Math.PI); SUN.uDir.value.set(...L.key[2]).normalize()
    SUN.uTop.value.set(L.fill[0]).multiplyScalar(L.fill[2] / Math.PI); SUN.uLow.value.set(L.fill[1]).multiplyScalar(L.fill[2] / Math.PI)
    SUN.uFog.value.set(L.fog[0]); SUN.uFogAt.value.set(L.fog[1], L.fog[2])
    const [a, b, c] = L.sky.map(col)
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 24), new THREE.ShaderMaterial({
      uniforms: { a: { value: a }, b: { value: b }, c: { value: c }, m: { value: L.skyMid ?? 0.12 }, uTime: SUN.uTime, uBeat: { value: 0 }, uFever: { value: 0 }, uHit: { value: 0 }, uEnergy: { value: 0 } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
      fragmentShader: NOISE + `varying vec3 d;uniform vec3 a,b,c;uniform float m,uTime,uBeat,uFever,uHit,uEnergy;void main(){vec3 d_=normalize(d);float y=d_.y;vec3 col=y>m?mix(b,a,pow(clamp((y-m)/(1.-m),0.,1.),.7)):mix(c,b,smoothstep(-.12,m,y));{vec3 d=d_;vec3 c=col;${L.skyExtra ?? ''}col=c;}gl_FragColor=vec4(col,1.);}`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    }))
    this.sky.renderOrder = -10; this.sky.frustumCulled = false
    this.scene.add(this.sky)
    // 反射环境：按这场的颜色搭几块柔光板
    const s = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.ShaderMaterial({ uniforms: { a: { value: a }, b: { value: b }, c: { value: c } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 a,b,c;void main(){float y=normalize(d).y;gl_FragColor=vec4(y>0.?mix(b,a,y):mix(b,c,-y)*.6,1.);}', side: THREE.BackSide }))
    const card = (c: THREE.Color, p: number, x: number, y: number, z: number, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
    s.add(dome)
    card(col(L.key[0]), 5, L.key[2][0] * 3 + 2, 8, 6, 7, 4); card(col(L.rim[0]), 4, L.rim[2][0] * 4, 4, -8, 3, 9); card(col('#ffffff'), 2, -7, 3, 6, 2, 8)
    const pm = new THREE.PMREMGenerator(this.gl.renderer)
    this.env = pm.fromScene(s, 0.05)
    pm.dispose()
    s.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } })
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = L.env ?? 0.5
    const g = L.grade ?? {}
    this.grade = { exposure: 1, contrast: 1.06, sat: 1.06, bloom: 0.55, vignette: 0.42, grain: 0.022, focus: 6.4, range: 2.6, blur: 0.8, ...g, lo: col(g.lo ?? '#ffffff'), hi: col(g.hi ?? '#ffffff') }
  }

  private pick(from: MoveName[]): MoveName {
    const l = from.filter(m => m !== this.lastMove)
    const m = l[Math.floor(Math.random() * l.length)]
    this.lastMove = m
    return m
  }
  private get easy() { return this.set.look.moves?.easy ?? EASY }
  private get hot() { return this.set.look.moves?.hot ?? HOT }
  /** 到 at 这一拍换成这个动作 */
  queue(move: Move | MoveName, at: number) { this.next = { at, move: typeof move === 'string' ? MOVES[move] : move, since: at } }
  shot(i: number | Shot, beats: number) { this.aim = typeof i === 'number' ? SHOTS[i % SHOTS.length] : i; this.aimUntil = this.con.tick.beat + beats }
  /** 整个场子炸一下：副歌进来、热度升级时用 */
  slam(power = 1) {
    this.gl.punch = 1; this.gl.rush = Math.max(this.gl.rush, 0.75 * power); this.ram.v -= 1.5 * power; this.jolt(0.3 * power)
    if (!this.calm) { this.gl.flash = Math.max(this.gl.flash, 0.1 * power); this.gl.lines = Math.max(this.gl.lines, 0.5 * power) }
    const L = this.set.look, a = L.ring ?? L.key[0]
    this.rings.go(a, 3.4, 0.7, 1); this.rings.go(L.rim[0], 6.5, 1.1, 0.8); this.rings.go(a, 9, 1.6, 0.5)
    this.crew.cheer(1.2 * power)
  }
  jolt(v: number) { this.shake = Math.max(this.shake, this.calm ? v * 0.3 : v) }

  /** 游戏里发生了什么，画面跟着反应 */
  on(e: GameEvent) {
    const k = this.con.tick
    if (e.type === 'key') {
      const n = this.nudge
      if (!e.ok) { n.vr += (Math.random() - 0.5) * 5; this.robot.look('sad', 0.35); return }
      if (e.dir === 0) { n.vx -= 1.6; n.vr += 2.2 }
      if (e.dir === 3) { n.vx += 1.6; n.vr -= 2.2 }
      if (e.dir === 2) n.vy += 2
      if (e.dir === 1) n.vy -= 1.7
      this.outfit.key?.(e.dir)
    }
    if (e.type === 'hit') {
      const near = Math.ceil(k.beat + 0.3)
      if (e.judge === 'miss') {
        this.robot.dance(FALL, k.beat); this.robot.look('cross', 1.1); this.queue('groove', Math.round(k.beat) + 2); this.jolt(0.35); this.crew.droop()
      } else if (e.judge === 'bad') {
        this.robot.dance(TRIP, k.beat); this.robot.look('sad', 0.9); this.queue('groove', near)
      } else {
        const p = e.judge === 'perfect', f = Object.values(FINISH)
        // 连得多了才翻跟头
        const pool = e.turn.finale ? [FINISH.flip] : e.combo > 6 ? f : [FINISH.star, FINISH.point, FINISH.burst]
        this.robot.dance(pool[Math.floor(Math.random() * pool.length)], k.beat)
        this.leap = 0; this.spring = p ? 1 : 0.55; this.ram.v -= p ? 1.0 + Math.min(0.5, e.combo * 0.03) : 0.5; this.ram.roll = (Math.random() < 0.5 ? -1 : 1) * (p ? 0.045 : 0.02)
        this.crew.cheer(p ? 0.75 + this.fever * 0.12 : 0.4)
        this.queue(p && e.combo > 1 ? this.pick(this.hot) : this.pick(this.easy), near)
        this.robot.look(p ? 'happy' : 'open', 1.2)
        if (p) {
          this.con.punch(1)
          this.gl.punch = Math.min(1, 0.6 + e.chain * 0.03); this.gl.rush = 0.42 + this.fever * 0.07; if (!this.calm) { this.gl.flash = Math.min(0.07, 0.025 + e.chain * 0.002); this.gl.lines = this.fever > 1 ? 0.16 + this.fever * 0.07 : 0 }
          this.rings.go(this.set.look.ring ?? this.set.look.key[0], 2.6 + Math.min(4, e.combo * 0.16), 0.9, 0.7 + this.fever * 0.15)
          if (this.fever >= 2) this.rings.go(this.set.look.rim[0], 4.5 + this.fever, 1.2, 0.5)
          this.jolt(0.14 + this.fever * 0.05)
          if (e.combo > 1 && !this.take?.t.hard) this.shot(Math.floor(Math.random() * SHOTS.length), 2.2)
          if (e.combo % 10 === 0) this.slam(0.8)
        } else { this.con.punch(0.45); this.gl.punch = 0.35; this.gl.rush = 0.25; this.rings.go(this.set.look.ring ?? this.set.look.key[0], 2.2, 0.6, 0.6) }
      }
      this.combo.set(e.combo, this.fever)
      this.outfit.hit?.(e.judge)
      this.set.hit(e.judge, e.combo, k)
    }
    if (e.type === 'fever') {
      if (e.level > this.fever) { this.slam(0.7 + e.level * 0.12); if (e.level >= 3 && this.hot.includes('guitar')) this.queue('guitar', Math.ceil(k.beat + 0.3)) }
      this.fever = e.level; this.set.fever(e.level, k)
    }
    if (e.type === 'end') { this.robot.dance(FINISH.burst, k.beat); this.slam(1); this.next = null; this.robot.look(e.result.rank === 'D' ? 'sad' : 'happy', 5) }
  }

  /** 每帧：time 是歌曲时间 */
  tick(time: number, dt: number, game?: Game) {
    SUN.uTime.value += dt
    const k = this.con.step(time, dt, this.fever, n => this.onBeat(n, game), c => { this.set.cue(c, this.con.tick); this.outfit.cue?.(c) })
    if (this.next && k.beat >= this.next.at) { this.robot.dance(this.next.move, this.next.since); this.crew.move = this.next.move; this.crew.since = this.next.since; this.next = null }
    // 一排按完了，越靠近拍子越绷紧
    const turn = game?.turn, left = turn && game.typed >= turn.keys.length ? turn.hit - k.beat : 9
    this.charge = damp(this.charge, left < 9 ? smooth(1.3, 0.05, left) : 0, left < 9 ? 16 : 30, dt); this.robot.charge = this.charge
    this.gather.visible = this.charge > 0.02; this.gather.material.uniforms.k.value = this.charge
    this.robot.heat = this.fever * 0.02 + k.hit * 0.09 * (this.fever > 0 ? 1 : 0.5) + this.charge * 0.1
    this.robot.amp = 0.95 + k.energy * 0.28 + this.fever * 0.07
    this.robot.update(k.beat, dt)
    // 按一个方向键，身子就往那边带一下
    const n = this.nudge, sp = (v: number, q: number, s: number, d: number) => q + (-s * v - d * q) * dt
    n.vx = sp(n.x, n.vx, 190, 15); n.vy = sp(n.y, n.vy, 260, 16); n.vr = sp(n.r, n.vr, 200, 14)
    n.x += n.vx * dt; n.y += n.vy * dt; n.r += n.vr * dt
    this.robot.root.position.x += n.x; this.robot.root.position.y += Math.max(-0.05, n.y); this.robot.root.rotation.z = n.r * 0.55
    if (n.y < 0) this.robot.root.scale.y = 1 + n.y * 1.4; else this.robot.root.scale.y = 1
    // 按中：蹿起来，落地再压一下
    this.leap += dt; const q = this.leap / 0.42, air = q < 1 ? 4 * q * (1 - q) : 0
    this.robot.root.position.y += 0.26 * air * this.spring; this.robot.root.scale.y *= 1 + (0.13 * hitEnv(this.leap, 9) - 0.12 * hitEnv(this.leap - 0.42, 12)) * this.spring
    const axe = this.robot.doing === MOVES.guitar; this.axeIn = damp(this.axeIn, axe ? 1 : 0, axe ? 12 : 16, dt); this.axe.visible = this.axeIn > 0.03; this.axe.scale.setScalar(Math.max(0.001, back(this.axeIn, 1.6))); this.axe.rotation.z = -0.24 + 0.1 * Math.sin(k.beat * Math.PI * 2)
    this.outfit.update?.(k, this.robot)
    this.crew.want = this.set.root.userData.crew ?? (this.play ? Math.min(8, 2 + this.fever * 2) : 2)
    this.crew.update(k.beat, dt)
    this.rings.update(dt)
    this.combo.update(dt, k.kick, k.beat)
    this.set.tickDrifts(dt)
    this.set.update(k)
    this.spot.intensity = 0.7 + k.hit * 2.2 + this.fever * 0.25 + this.charge * 2.4
    // 段落一换，场子先炸一下
    if (this.play && k.beat > 0 && k.part.kind !== this.wasPart) { if (k.part.kind === 'chorus' && this.wasPart) { this.slam(1); this.takes = 0; this.take = null; this.set.chorus(k) } this.wasPart = k.part.kind }
    const hot = clamp((k.fever - 0.9) / 2.6) * (0.55 + 0.45 * k.energy), step = Math.floor(k.beat / 2)
    for (const { b, i } of this.rig) { const w = k.beat * Math.PI / 4 + i * 0.9; b.rotation.set(0.42 + 0.2 * Math.sin(w * 0.7 + i), 0, 0.55 * Math.sin(w) * (i % 2 ? 1 : -1)); b.visible = hot > 0.01; beamOn(b, hot * ((i + step) % 3 === 0 ? 0.35 : 1) * (0.5 + 0.6 * k.kick + 0.5 * k.hit)) }
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms
    u.uBeat.value = k.beat; u.uFever.value = k.fever; u.uHit.value = k.hit; u.uEnergy.value = k.energy
    this.camera(k, dt)
    this.combo.place(this.cam)
    this.gl.punch = damp(this.gl.punch, 0, 7, dt); this.gl.flash = damp(this.gl.flash, 0, 9, dt); this.gl.rush = damp(this.gl.rush, 0, 6.5, dt); this.gl.lines = damp(this.gl.lines, 0, 5, dt)
    this.gl.pulse = (this.calm ? 0.4 : 1) * (0.075 * k.kick * k.energy + 0.05 * k.low * k.energy - 0.03 * k.energy)
    return k
  }

  private onBeat(n: number, game?: Game) {
    const k = this.con.tick
    this.set.beat(n, k)
    if (n % 4 === 0) this.set.bar(n / 4, k)
    // 没人玩的时候（菜单、间奏），八拍换一个动作
    if (n % 8 === 0 && !this.next && !(game && game.turn && n - this.looked < 8)) {
      this.looked = n
      const m = this.pick(k.energy > 0.7 && !this.play ? this.hot : this.easy)
      this.robot.dance(m, n); this.crew.move = MOVES[m]; this.crew.since = n
    }
    if (this.fever >= 2 && n % 2 === 0) this.gl.punch = Math.max(this.gl.punch, 0.16 + 0.05 * this.fever)
    if (this.play && k.energy > 0.7 && this.fever > 0) this.rings.go(this.set.look.ring ?? this.set.look.key[0], 1.7 + 0.25 * this.fever, 0.45, 0.3)
    // 运镜都卡在小节头上换
    if (this.play && n % 4 === 0 && (!this.take || n >= this.take.at + this.take.t.beats)) {
      const hot = k.energy > 0.72 || this.fever >= 3, list = hot ? TAKES : CALM
      this.take = hot || n % 8 === 0 ? { t: list[this.takes++ % list.length], at: n } : null
      if (this.take && this.calm) this.take = { t: { ...this.take.t, hard: false }, at: n }
      if (this.take?.t.hard) { this.cut(this.take.t.from); this.gl.rush = Math.max(this.gl.rush, 0.3) }
    }
  }
  /** 直接切到这个机位 */
  private cut(s: Partial<Shot>) { this.view = { ...HOME, ...s }; this.aimUntil = -1 }
  private along(k: Tick): Shot {
    const q = this.take!, f = clamp((k.beat - q.at) / q.t.beats), e = q.t.hard ? 1 - (1 - f) ** 2 : f * f * (3 - 2 * f), a = { ...HOME, ...q.t.from }, b = { ...HOME, ...q.t.to }
    for (const w of ['az', 'el', 'zoom', 'y', 'roll', 'fov'] as const) a[w] += (b[w] - a[w]) * e
    return a
  }

  private camera(k: Tick, dt: number) {
    const lead = this.play && this.take && k.beat >= this.take.at && k.beat < this.take.at + this.take.t.beats + 1 ? this.along(k) : HOME
    if (k.beat > this.aimUntil) this.aim = lead
    const v = this.view, a = this.aim, r = a === HOME ? 2.6 : a === lead ? (this.take?.t.hard ? 9 : 3) : 6.5
    for (const q of ['az', 'el', 'zoom', 'y', 'roll', 'fov'] as const) v[q] = damp(v[q], a[q], r, dt)
    const c = this.set.look.cam ?? {}
    this.sway += dt
    const swing = 0.05 + 0.05 * k.energy + 0.05 * k.fever
    const az = (c.az ?? 0) + v.az + Math.sin(this.sway * 0.31) * swing
    const el = clamp((c.el ?? 0.13) + v.el + Math.sin(this.sway * 0.23) * 0.018, c.low ?? 0.005, 1.2), m = this.ram
    m.v += (-m.x * 210 - m.v * 13) * dt; m.x = clamp(m.x + m.v * dt, -0.14, 0.1); m.roll = damp(m.roll, 0, 6, dt)
    const bob = this.play ? k.kick * k.energy : 0, d = (c.dist ?? 6.3) * v.zoom * (1 + m.x - 0.02 * bob - 0.05 * this.charge) * (this.play ? 1 : 1.02)
    const y = (c.y ?? 0.92) + v.y
    this.shake = damp(this.shake, 0, 6, dt)
    const s = this.shake * 0.16, t = k.now * 47
    this.cam.position.set(Math.sin(az) * Math.cos(el) * d + Math.sin(t) * s, y + Math.sin(el) * d + Math.sin(t * 1.3 + 1) * s, Math.cos(az) * Math.cos(el) * d)
    this.cam.up.set(Math.sin(v.roll + m.roll + this.tilt + Math.sin(t * 0.9) * s * 0.2), 1, 0)
    this.cam.lookAt(0, y - 0.018 * bob, 0)
    // 推近了，清楚的地方跟着走
    this.grade.near = (d - (c.dist ?? 6.3)) * 0.75
    this.cam.fov = (c.fov ?? 30) + v.fov + (this.cam.aspect < 1.5 ? (1.5 - this.cam.aspect) * 18 : 0)
    this.lift = damp(this.lift, this.play ? 0.115 : 0.02, 4, dt)
    const w = this.gl.width, h = this.gl.height
    this.cam.setViewOffset(w, h, -this.side * w * 0.2, h * this.lift, w, h)
  }

  resize(w: number, h: number) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  render() { this.gl.render(this.scene, this.cam, this.grade, SUN.uTime.value) }
  get tickNow() { return this.con.tick }
}
export { hitEnv }
