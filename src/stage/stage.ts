import * as THREE from 'three'
import type { Game, GameEvent, Song } from '../core/types'
import { Combo } from './combo'
import { Conductor, type Tick } from './conductor'
import { Rings, SUN } from './fx'
import { Gl, type Grade } from './gl'
import { clamp, col, damp, free, hitEnv, NOISE } from './kit'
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
const EASY: MoveName[] = ['step', 'groove', 'wave', 'clap', 'twist', 'kick', 'shake', 'march']
const HOT: MoveName[] = ['spin', 'pump', 'flower', 'jack', 'run', 'lock', 'head', 'mill', 'copter', 'slide']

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
    this.crew = new Crew(8, L.crew ?? ['#e9e2d4', '#8fb7a6', '#e8b25a', '#c9604a'], this.outfit.crewHat)
    this.combo = new Combo(L.combo?.color ?? '#f4ecdc', L.combo?.hot ?? '#ffb03a', L.combo?.size, L.combo?.edge, L.combo?.at, L.combo?.shade)
    this.scene.add(this.set.root, this.crew.root, this.combo.root)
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
        this.robot.dance(FALL, k.beat); this.robot.look('cross', 1.1); this.queue('groove', Math.round(k.beat) + 2); this.jolt(0.35)
      } else if (e.judge === 'bad') {
        this.robot.dance(TRIP, k.beat); this.robot.look('sad', 0.9); this.queue('groove', near)
      } else {
        const p = e.judge === 'perfect', f = Object.values(FINISH)
        this.robot.dance(f[e.turn.finale ? 2 : Math.floor(Math.random() * (e.combo > 6 ? 3 : 2))], k.beat)
        this.queue(p && e.combo > 1 ? this.pick(this.hot) : this.pick(this.easy), near)
        this.robot.look(p ? 'happy' : 'open', 1.2)
        if (p) {
          this.con.punch(1)
          this.gl.punch = Math.min(1, 0.45 + e.chain * 0.03); if (!this.calm) this.gl.flash = Math.min(0.06, 0.02 + e.chain * 0.002)
          this.rings.go(this.set.look.ring ?? this.set.look.key[0], 2.6 + Math.min(4, e.combo * 0.16), 0.9, 0.7 + this.fever * 0.15)
          if (this.fever >= 2) this.rings.go(this.set.look.rim[0], 4.5 + this.fever, 1.2, 0.5)
          this.jolt(0.12 + this.fever * 0.05)
          if (e.combo > 1) this.shot(Math.floor(Math.random() * SHOTS.length), 2.2)
        } else { this.con.punch(0.45); this.gl.punch = 0.3; this.rings.go(this.set.look.ring ?? this.set.look.key[0], 2.2, 0.6, 0.6) }
      }
      this.combo.set(e.combo, this.fever)
      this.outfit.hit?.(e.judge)
      this.set.hit(e.judge, e.combo, k)
    }
    if (e.type === 'fever') { this.fever = e.level; this.set.fever(e.level, k) }
    if (e.type === 'end') { this.robot.dance(FINISH.point, k.beat); this.next = null; this.robot.look(e.result.rank === 'D' ? 'sad' : 'happy', 5) }
  }

  /** 每帧：time 是歌曲时间 */
  tick(time: number, dt: number, game?: Game) {
    SUN.uTime.value += dt
    const k = this.con.step(time, dt, this.fever, n => this.onBeat(n, game), c => { this.set.cue(c, this.con.tick); this.outfit.cue?.(c) })
    if (this.next && k.beat >= this.next.at) { this.robot.dance(this.next.move, this.next.since); this.crew.move = this.next.move; this.crew.since = this.next.since; this.next = null }
    this.robot.heat = this.fever * 0.02 + k.hit * 0.07 * (this.fever > 0 ? 1 : 0.4)
    this.robot.amp = 0.85 + k.energy * 0.25 + this.fever * 0.05
    this.robot.update(k.beat, dt)
    // 按一个方向键，身子就往那边带一下
    const n = this.nudge, sp = (v: number, q: number, s: number, d: number) => q + (-s * v - d * q) * dt
    n.vx = sp(n.x, n.vx, 190, 15); n.vy = sp(n.y, n.vy, 260, 16); n.vr = sp(n.r, n.vr, 200, 14)
    n.x += n.vx * dt; n.y += n.vy * dt; n.r += n.vr * dt
    this.robot.root.position.x += n.x; this.robot.root.position.y += Math.max(-0.05, n.y); this.robot.root.rotation.z = n.r * 0.55
    if (n.y < 0) this.robot.root.scale.y = 1 + n.y * 1.4; else this.robot.root.scale.y = 1
    this.outfit.update?.(k, this.robot)
    this.crew.want = this.set.root.userData.crew ?? (this.fever > 0 || !this.play ? Math.round(this.fever * 2) : 0)
    this.crew.update(k.beat, dt)
    this.rings.update(dt)
    this.combo.update(dt, k.kick, k.beat)
    this.set.tickDrifts(dt)
    this.set.update(k)
    this.spot.intensity = 0.7 + k.hit * 2.2 + this.fever * 0.25
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms
    u.uBeat.value = k.beat; u.uFever.value = k.fever; u.uHit.value = k.hit; u.uEnergy.value = k.energy
    this.camera(k, dt)
    this.combo.place(this.cam)
    this.gl.punch = damp(this.gl.punch, 0, 7, dt); this.gl.flash = damp(this.gl.flash, 0, 9, dt)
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
    if (this.fever >= 3 && n % 2 === 0) this.gl.punch = Math.max(this.gl.punch, 0.28)
  }

  private camera(k: Tick, dt: number) {
    if (k.beat > this.aimUntil) this.aim = HOME
    const v = this.view, a = this.aim, r = a === HOME ? 2.6 : 6.5
    for (const q of ['az', 'el', 'zoom', 'y', 'roll', 'fov'] as const) v[q] = damp(v[q], a[q], r, dt)
    const c = this.set.look.cam ?? {}
    this.sway += dt
    const swing = 0.05 + 0.05 * k.energy + 0.05 * k.fever
    const az = (c.az ?? 0) + v.az + Math.sin(this.sway * 0.31) * swing
    const el = clamp((c.el ?? 0.13) + v.el + Math.sin(this.sway * 0.23) * 0.018, 0.005, 1.2)
    const d = (c.dist ?? 6.3) * v.zoom * (1 - 0.012 * k.kick * k.energy - 0.02 * k.hit) * (this.play ? 1 : 1.02)
    const y = (c.y ?? 0.92) + v.y
    this.shake = damp(this.shake, 0, 6, dt)
    const s = this.shake * 0.16, t = k.now * 47
    this.cam.position.set(Math.sin(az) * Math.cos(el) * d + Math.sin(t) * s, y + Math.sin(el) * d + Math.sin(t * 1.3 + 1) * s, Math.cos(az) * Math.cos(el) * d)
    this.cam.up.set(Math.sin(v.roll + this.tilt + Math.sin(t * 0.9) * s * 0.2), 1, 0)
    this.cam.lookAt(0, y, 0)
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
