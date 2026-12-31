import * as THREE from 'three'
import type { Judge } from '../../core/types'
import type { Tick } from '../conductor'
import { Buddies, chickenRack, dish, dumpling, dumplingBuddy, tasty, Toss } from '../food'
import { Drift, halo, haloOn, LIT_HEAD, Spray, SUN } from '../fx'
import { box, clamp, col, damp, fontAt, ink, inOut, lerp, mat, mesh, NOISE, out, paint, rng, smooth, TAU, type Many } from '../kit'
import { heartGeo } from '../robot'
import { Set, type Look } from '../set'
import { Beat, Bits, lathe, Smoke } from './parts'

const G = -0.2
/** 碗口半径、碗沿高 */
const RIM = 7.4, TOP = 1.02
/** 一天的几个钟点：第几拍、天顶、天中、天边、主光、主光强、天光、地光、强度、雾 */
const DAY: [number, string, string, string, string, number, string, string, number, string][] = [
  [0, '#8fb0dc', '#f6b9b4', '#ffd9b0', '#ffd2b0', 1.8, '#d9b9cf', '#a8703c', 0.8, '#f3c3b6'],
  [56, '#3f9be0', '#93d0f2', '#e9f6f2', '#fff2d8', 2.15, '#b4dcf2', '#b8864a', 0.86, '#cfeaf2'],
  [180, '#2f8ddb', '#84c9f1', '#eaf7f0', '#fff4de', 2.2, '#b4dcf4', '#b8864a', 0.88, '#cfeaf2'],
  [234, '#3a6fb4', '#f3a765', '#ffd072', '#ffc37c', 2.1, '#e8b490', '#a8602c', 0.85, '#f5bb80'],
  [286, '#2d6298', '#ee8a4c', '#ffb45a', '#ffa870', 1.9, '#a894b0', '#7a4428', 0.85, '#dc8a68'],
  [316, '#071a36', '#14406a', '#3a6c86', '#ffcf9c', 1.35, '#4a72a8', '#6a3c22', 0.75, '#24406a'],
]

/** 嘟嘟的一天：主角站在溏心蛋上，漂在一只巨大的青花面碗里。
 *  太阳跟着歌从日出走到日落；一双大筷子跟着节奏把面挑起来 */
export class S14 extends Set {
  look: Look = {
    sky: ['#3f9be0', '#93d0f2', '#e9f6f2'], skyMid: 0.18,
    skyExtra: /* glsl */ `float t=uBeat;vec3 A[6],B[6],C[6];${DAY.map((d, i) => `A[${i}]=${glsl(d[1])};B[${i}]=${glsl(d[2])};C[${i}]=${glsl(d[3])};`).join('')}
      float w[6];w[0]=0.;${DAY.slice(1).map((d, i) => `w[${i + 1}]=smoothstep(${DAY[i][0].toFixed(1)},${d[0].toFixed(1)},t);`).join('')}
      vec3 a=A[0],b=B[0],e=C[0];for(int i=1;i<6;i++){a=mix(a,A[i],w[i]);b=mix(b,B[i],w[i]);e=mix(e,C[i],w[i]);}
      float y=d.y;c=y>.2?mix(b,a,smoothstep(.2,.75,y)):mix(e,b,smoothstep(-.02,.2,y));
      vec2 g=floor(d.xy*220.);c+=w[5]*step(.9968,h21(g))*smoothstep(.05,.3,y)*(.5+.5*sin(uTime*2.+h21(g)*50.))*vec3(1.,.95,.82);
      float cl=fbm(vec2(d.x*2.4+uTime*.01,d.y*8.));c=mix(c,mix(vec3(1.),e,.35),smoothstep(.55,.8,cl)*.5*smoothstep(0.,.12,y)*(1.-w[5]*.8));`,
    fog: ['#cfeaf2', 18, 95],
    key: ['#fff2d8', 3.0, [0.4, 0.85, 0.8]],
    rim: ['#fff0c8', 2.6, [-0.4, 0.6, -1]],
    fill: ['#bfe2f4', '#b8864a', 1.3],
    env: 0.5,
    grade: { exposure: 0.96, contrast: 1.09, sat: 1.08, lo: '#fff6f0', hi: '#fffaf0', bloom: 0.42, focus: 7, range: 5, blur: 0.36, vignette: 0.28 },
    cam: { el: 0.12, dist: 7.5, y: 1.1, fov: 33 },
    crew: ['#fff3dc', '#f2a7a0', '#8cc48a', '#f3cf6a'],
    combo: { color: '#fffdf4', hot: '#e8432c', at: [0, 1.72, -2.3], size: 0.15, shade: 0 },
    ring: '#fff0b8',
    moves: { easy: ['wave', 'groove', 'clap', 'shake', 'step', 'twist'], hot: ['flower', 'spin', 'guitar', 'jack', 'pump', 'bounce', 'copter', 'run'] },
  }
  private soup!: THREE.ShaderMaterial
  private noodle!: THREE.ShaderMaterial
  private lift: { m: THREE.ShaderMaterial }[] = []
  private sticks!: THREE.Group; private stick: THREE.Group[] = []
  private pull = 0; private pullTo = 0
  private fish!: Many; private tomato!: Many
  private float: { o: THREE.Object3D | null; kind: number; n: number; x: number; z: number; r: number; a: number; d: number; s: number }[] = []
  private scallion!: Many; private sc: [number, number, number, number][] = []
  private sun!: THREE.Mesh; private sunGlow!: THREE.Mesh; private rays!: THREE.Mesh
  private smile = 0
  private ship = new THREE.Group(); private flag!: THREE.Mesh; private crewD!: Buddies; private swim!: Many; private pod: { t: number; d: number; z: number; h: number; k: number }[] = []; private leapers: THREE.Mesh[] = []; private toss!: Toss; private shipX = 2.7; private dive = 0
  /** 鸡架翻过来就是一条船，坐着三个饺子；左边一群饺子漂着；每按中一下，鸡架和饺子从汤里跃出来 */
  private makeFleet() {
    const hull = dish(chickenRack({ fine: true }), 1.95, { rough: 0.26 }); hull.rotation.set(Math.PI, 0.0, 0); hull.position.y = 0.72; this.ship.add(hull)
    const m = new Bits(); m.bar('#dcb878', [0, 0.1, 0], [0, 1.75, 0], 0.028, 8).bar('#dcb878', [-0.36, 1.18, 0], [0.42, 1.2, 0], 0.02, 6); this.ship.add(m.mesh({ rough: 0.7 }))
    const t = paint(384, 256, (g, w, h) => { g.fillStyle = '#d8342a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd75a'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillStyle = '#fff3d6'; g.font = fontAt('fat', 124); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ink('fat', '饺子号'), w / 2, h / 2 + 6) })
    this.flag = mesh(new THREE.PlaneGeometry(0.86, 0.56, 12, 4).translate(0.43, 0, 0), mat('#ffffff', { rough: 0.8, map: t, side: THREE.DoubleSide }), 0.03, 1.46, 0); this.ship.add(this.flag)
    this.crewD = new Buddies([{ x: -0.42, y: 0.34, z: 0, s: 0.5 }, { x: 0.12, y: 0.32, z: 0.04, s: 0.54 }, { x: 0.62, y: 0.38, z: 0, s: 0.46 }]); this.ship.add(this.crewD); this.ship.scale.setScalar(0.84); this.ship.position.set(2.7, G, 0.8); this.ship.rotation.y = -0.35; this.add(this.ship)
    this.swim = this.many(dumplingBuddy(), tasty(), 9)
    for (let i = 0; i < 8; i++) { const r = dish(i % 2 ? dumpling({ fine: true }) : chickenRack({ fine: true }), i % 2 ? 0.62 : 0.86, { rough: 0.28 }); r.visible = false; this.add(r); this.leapers.push(r); this.pod.push({ t: 9, d: 1, z: -1.4, h: 1, k: 0 }) }
    this.toss = this.add(new Toss([[dumpling(), 0.36, 0.66], [chickenRack(), 0.44, 0.34]], { floor: G }))
  }
  /** 一跃：n 个从两边往中间翻过去 */
  private breach(n: number) { for (let i = 0; i < n; i++) { const q = this.pod.reduce((a, b) => (b.t > a.t ? b : a)); q.t = -i * 0.09; q.d = i % 2 ? 1 : -1; q.z = -1.5 - Math.random() * 0.9; q.h = 1.7 + Math.random() * 0.8; q.k = 1.6 + Math.random() * 1.3 } }
  chorus() { this.breach(8); this.dive = 1; this.pop(20); this.wave = 0; this.pullTo = 1.4; this.toss.burst(30, 0, 0.3, -2.4, { speed: 4.2, up: 7, life: 2.3, spread: 3 }); this.crewD.cheer(1.5); this.stars.burst(30, 0, 1.4, -2.6, { speed: 3.4, up: 3.6, life: 1.7, size: 1.1, spread: 3 }) }
  fever(l: number) { this.breach(4); if (l >= 3) this.toss.rain(24) }
  private fleet(k: Tick) {
    this.crewD.step(k); this.dive = damp(this.dive, 0, 3, k.dt)
    this.shipX = 2.72 + 0.2 * Math.sin(k.now * 0.27); this.ship.position.set(this.shipX, G + 0.06 + 0.07 * Math.sin(k.beat * Math.PI) * (0.4 + k.energy) + 0.3 * this.dive, 0.75); this.ship.rotation.set(0.05 * Math.sin(k.beat * Math.PI * 0.5 + 1), -0.35 + 0.12 * Math.sin(k.now * 0.3), 0.09 * Math.sin(k.beat * Math.PI * 0.5) * (0.5 + k.energy) + 0.14 * this.dive)
    const p = this.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, x * 0.16 * Math.sin(x * 7 - k.now * 9)) } p.needsUpdate = true
    for (let i = 0; i < 9; i++) { const a = k.now * 0.16 + i * 0.7, x = (i < 6 ? -2.75 : 2.4) + (i < 6 ? 0.85 : 1.6) * Math.cos(a) * (0.6 + 0.4 * ((i * 0.37) % 1)), z = (i < 6 ? 0.95 : -2.6) + 0.5 * Math.sin(a), j = Math.max(0, Math.sin(k.beat * Math.PI + i * 1.57)), up = 0.24 * j * k.energy + 0.8 * Math.sin(Math.PI * Math.min(1, this.dive)) * (i % 2 ? 1 : 0.6); this.swim.put(i, x, G - 0.1 + up, z, 0.12 * Math.sin(k.now * 2 + i), 0.4 * Math.sin(a) + this.dive * TAU, 0.2 * Math.sin(k.beat * Math.PI * 0.5 + i) * (0.4 + k.energy), 0.54) } this.swim.flush()
    this.pod.forEach((q, i) => {
      const o = this.leapers[i], was = q.t; q.t += k.dt; const f = q.t / 0.95; o.visible = f > 0 && f < 1; if (!o.visible) return
      const x = q.d * (q.k + 2.6) * (1 - f) + q.d * -0.2 * f + q.d * q.k * 0.55 * f, y = G - 0.3 + q.h * 4 * f * (1 - f); o.position.set(x, y, q.z); o.rotation.set(0, q.d > 0 ? Math.PI : 0, (q.d > 0 ? 1 : -1) * (1.15 - 2.3 * f)); if (q.d > 0) o.rotation.z *= -1
      for (const e of [0.06, 0.93]) if (was / 0.95 < e && f >= e) this.drops.burst(26, x, G, q.z, { speed: 1.6, up: 3.6, life: 0.9, size: 1.3, spread: 0.3 })
    })
  }
  private steam: { s: Smoke; x: number; z: number }[] = []
  private egg!: THREE.Group; private yolk!: THREE.Mesh
  private drops!: Spray; private green!: Spray; private love!: Spray; private stars!: Spray; private bub!: Many
  private bubs: { x: number; z: number; t: number; life: number; s: number }[] = []
  private lampAt: [number, number, number][] = []
  private lamps!: Many
  private houses!: THREE.MeshStandardMaterial
  private wave = 9
  private flat = 0
  private night = new THREE.PointLight('#ffb866', 0, 14, 1.1)
  private c = [new THREE.Color(), new THREE.Color()]
  private b: Record<string, Beat> = {
    noodle: new Beat(1.4, 0.3, 1), soup: new Beat(1.6, 0.2, 1.2), boil: new Beat(2.4, 0.3, 1.4), yum: new Beat(1.6, 0.3, 1), fashion: new Beat(3, 0.3, 1), tall: new Beat(2.4, 0.5, 1.4), day: new Beat(2.4, 0.5, 1.4), share: new Beat(2.6, 0.3, 1),
    happy: new Beat(2, 0.1, 1), shine: new Beat(2.2, 0.4, 1.4), heart: new Beat(2.6, 0.5, 1.2), smile: new Beat(3, 0.4, 1), dream: new Beat(2.4, 0.5, 1.4), light: new Beat(2.4, 0.3, 1.4), bright: new Beat(2, 0.3, 1.4), love: new Beat(2.6, 0.5, 1.2),
    sun: new Beat(2.4, 0.4, 1.4), fire: new Beat(2.2, 0.3, 1.4), hope: new Beat(2.6, 0.5, 1.6),
  }

  build() {
    this.makeBowl(); this.makeSoup(); this.makeToppings(); this.makeChopsticks(); this.makeOutside(); this.makeFleet()
    this.drops = this.add(new Spray(new THREE.SphereGeometry(0.026, 7, 5), '#f0b050', { n: 420, gravity: 8, drag: 0.2, glow: 0.35, floor: G }))
    this.green = this.add(new Spray(new THREE.TorusGeometry(0.075, 0.03, 6, 12), '#6cbf55', { n: 260, gravity: 5.5, drag: 0.6, spin: 6, glow: 0.2, floor: G + 0.03 }))
    this.love = this.add(new Spray(heartGeo(0.1, 0.03), '#e8503c', { n: 160, gravity: -0.6, drag: 1.2, spin: 2, glow: 0.45, flutter: 0.3 }))
    this.stars = this.add(new Spray(starGeo(0.1), '#ffd95e', { n: 200, gravity: 2.4, drag: 0.9, spin: 5, glow: 1 }))
    this.add(this.night, 0, 3, -2.5)
  }

  /** 青花碗：里壁一圈缠枝莲，碗沿两道蓝线 */
  private makeBowl() {
    const blue = '#2b5fa8', tex = paint(2048, 256, (g, w, h) => {
      g.fillStyle = '#f7f6ef'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = blue; g.lineCap = 'round'
      g.fillRect(0, 6, w, 9); g.fillRect(0, 22, w, 4); g.fillRect(0, h - 26, w, 5)
      const n = 8, u = w / n
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * u, y = 128
        g.lineWidth = 6; g.beginPath(); g.moveTo(x - u / 2, y); g.bezierCurveTo(x - u * 0.3, y - 86, x - u * 0.12, y + 86, x, y); g.bezierCurveTo(x + u * 0.12, y - 86, x + u * 0.3, y + 86, x + u / 2, y); g.stroke()
        // 莲花
        for (let q = 0; q < 9; q++) { const a = (q / 9) * TAU; g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = q % 2 ? 0.75 : 1; g.beginPath(); g.moveTo(0, -10); g.bezierCurveTo(-19, -30, -13, -50, 0, -60); g.bezierCurveTo(13, -50, 19, -30, 0, -10); g.fill(); g.restore() } g.globalAlpha = 1
        g.fillStyle = '#f7f6ef'; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); g.fillStyle = blue; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill()
        // 卷叶
        for (const s of [-1, 1]) for (const e of [-1, 1]) { const a = x + s * u * 0.32, b = y + e * 44; g.beginPath(); g.moveTo(a, b); g.bezierCurveTo(a + s * 34, b - e * 34, a + s * 58, b + e * 8, a + s * 28, b + e * 26); g.bezierCurveTo(a + s * 16, b + e * 14, a + s * 8, b + e * 10, a, b); g.fill() }
      }
    }, { repeat: [3, 1] })
    const inner = new THREE.CylinderGeometry(RIM, RIM - 0.85, TOP - G + 0.5, 128, 1, true), wall = this.add(mesh(inner, mat('#ffffff', { rough: 0.42, map: tex, side: THREE.BackSide, env: 0.45 }), 0, (TOP + G - 0.5) / 2, 0)); wall.castShadow = false
    const lip = mesh(new THREE.TorusGeometry(RIM + 0.06, 0.12, 14, 140), mat('#f7f6ef', { rough: 0.14 }), 0, TOP, 0); lip.rotation.x = Math.PI / 2; lip.castShadow = false; this.add(lip)
    const line = mesh(new THREE.TorusGeometry(RIM + 0.06, 0.05, 8, 140), mat(blue, { rough: 0.2 }), 0, TOP + 0.085, 0, false); line.rotation.x = Math.PI / 2; this.add(line)
  }

  private makeSoup() {
    // 汤：清亮的，漂着一圈圈油花，热气底下微微翻
    this.soup = new THREE.ShaderMaterial({
      uniforms: { ...SUN, uKick: { value: 0 }, uBoil: { value: 0 }, uWave: { value: 9 }, uSky: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 w;varying float vz;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;q=viewMatrix*q;vz=-q.z;gl_Position=projectionMatrix*q;}',
      fragmentShader: NOISE + LIT_HEAD + /* glsl */ `varying vec3 w;varying float vz;uniform float uKick,uBoil,uWave;uniform vec3 uSky;
vec2 oil(vec2 p,float s){vec2 i=floor(p*s),f=fract(p*s);float m=9.,k=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h22(i+g);o=.5+.38*sin(uTime*.35+6.28*o);float r=.16+.3*h21(i+g+3.);float d=length(g+o-f)-r;if(d<m){m=d;k=h21(i+g);}}return vec2(m,k);}
void main(){vec2 p=w.xz;float r=length(p);float t=uTime;vec2 n=vec2(vn(p*2.2+t*.35),vn(p.yx*2.2-t*.3))-.5;n+=uBoil*(vec2(vn(p*6.+t*2.2),vn(p.yx*6.-t*2.))-.5)*1.6;
 float ring=sin((r-uWave*5.)*7.)*exp(-abs(r-uWave*5.)*1.3)*max(0.,1.-uWave*.6);n+=normalize(p+.001)*ring*.7;
 vec3 N=normalize(vec3(n.x*.5,1.,n.y*.5)),V=normalize(cameraPosition-w);
 vec3 c=mix(vec3(.60,.29,.06),vec3(.90,.54,.17),vn(p*.8+3.)*.6+.25);c=mix(c,vec3(.42,.19,.05),smoothstep(5.6,7.,r)*.5);
 vec2 a=oil(p+n*.06,1.5),b=oil(p*1.+7.+n*.04,3.4);float e=smoothstep(.02,-.02,a.x)*step(.35,a.y),f=smoothstep(.02,-.02,b.x)*step(.55,b.y);
 c=mix(c,c*1.18+vec3(.10,.06,.0),max(e,f)*.8);float edge=smoothstep(.045,.0,abs(a.x))*step(.35,a.y)+smoothstep(.05,.0,abs(b.x))*step(.55,b.y)*.7;c+=vec3(.36,.25,.08)*edge*.38;
 vec3 q=lit(c,N)*1.02;float fr=pow(1.-max(dot(N,V),0.),4.);q=mix(q,mix(uSky,vec3(1.,.82,.5),.45),fr*.26);vec3 H=normalize(V+uDir);q+=uKey*pow(max(dot(N,H),0.),160.)*1.3;gl_FragColor=vec4(foggy(q,vz),1.);}`,
    })
    const s = this.add(new THREE.Mesh(new THREE.CircleGeometry(RIM - 0.4, 96), this.soup)); s.rotation.x = -Math.PI / 2; s.position.y = G
    // 面条：三大窝，一圈圈盘着，高低跟着音乐起伏
    const mk = (lines: THREE.Vector3[][], r: number, seg: number) => {
      const b: THREE.BufferGeometry[] = lines.map(l => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), seg, r, 6)); const q = new Bits(); b.forEach((g, i) => q.put(g, ['#ffe3a3', '#fbd88e', '#ffeab6'][i % 3])); return q.geo()
    }
    const R = rng(12), nest = (cx: number, cz: number, n: number, r0: number, r1: number) => { const list: THREE.Vector3[][] = []; for (let i = 0; i < n; i++) { const r = lerp(r0, r1, i / (n - 1)) + (R() - 0.5) * 0.05, l: THREE.Vector3[] = [], h = 0.1 + 0.42 * (1 - i / n) ** 0.8 * (0.8 + R() * 0.4), a0 = R() * TAU, ex = 1 + (R() - 0.5) * 0.12, turn = TAU * (0.9 + R() * 0.25); for (let q = 0; q <= 14; q++) { const a = a0 + (q / 14) * turn, end = Math.min(1, Math.min(q, 14 - q) / 2); l.push(new THREE.Vector3(cx + Math.cos(a) * r * ex, G - 0.12 + (h + 0.03 * Math.sin(a * 5 + i)) * end, cz + Math.sin(a) * r / ex * 0.9)) } list.push(l) } return list }
    const lines = [...nest(-3.6, -3.7, 15, 0.12, 1.55), ...nest(3.65, -3.8, 15, 0.12, 1.55), ...nest(0, -4.9, 13, 0.12, 1.3)]
    // 前后各有几缕散着的
    for (let i = 0; i < 16; i++) { const a = R() * TAU, r = 3.6 + R() * 2.6, l: THREE.Vector3[] = [], w = 0.8 + R() * 0.8; if (Math.sin(a) > 0.75) continue; for (let q = 0; q <= 8; q++) { const b = a + (q / 8 - 0.5) * w; l.push(new THREE.Vector3(Math.cos(b) * (r + 0.16 * Math.sin(q * 1.4 + i)), G + 0.012 - 0.05 * Math.abs(q / 4 - 1), Math.sin(b) * (r + 0.16 * Math.sin(q * 1.4 + i)))) } lines.push(l) }
    this.noodle = this.dough(/* glsl */ `float r=length(p.xz-vec2(p.x<-1.7?-3.6:p.x>1.7?3.65:0.,p.x<-1.7?-3.7:p.x>1.7?-3.8:-4.9));float band=p.x<-1.7?uSpec.x:p.x>1.7?uSpec.z:uSpec.y;float up=smoothstep(${(G - 0.04).toFixed(2)},.5,p.y);p.y+=up*(band*.42*smoothstep(1.7,.2,r)+.09*sin(r*5.-uBeat*6.283)*uAmp)+.02*sin(uBeat*3.1416+p.x*2.)*uAmp;`)
    const m = this.add(new THREE.Mesh(mk(lines, 0.058, 60), this.noodle)); m.castShadow = true; m.receiveShadow = false
  }
  /** 面条的材质：软、透一点光，能按给的式子起伏 */
  private dough(move: string) {
    return new THREE.ShaderMaterial({
      uniforms: { ...SUN, uSpec: { value: new THREE.Vector3() }, uBeat: { value: 0 }, uAmp: { value: 0.5 }, uUp: { value: 0 }, uGlow: { value: 0 } },
      vertexShader: /* glsl */ `attribute vec3 color;uniform vec3 uSpec;uniform float uBeat,uAmp,uUp,uTime;varying vec3 n,c,w;varying float vz;void main(){vec3 p=(modelMatrix*vec4(position,1.)).xyz;${move}n=normalize(mat3(modelMatrix)*normal);c=color;w=p;vec4 q=viewMatrix*vec4(p,1.);vz=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: LIT_HEAD + /* glsl */ `varying vec3 n,c,w;varying float vz;uniform float uGlow;void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);vec3 r=lit(c,N)*(.72+.28*smoothstep(${(G - 0.05).toFixed(2)},.25,w.y));float f=pow(1.-max(dot(N,V),0.),2.5);r+=c*uKey*(.16*f+.05+uGlow*.4);r+=uKey*.35*pow(max(dot(N,normalize(V+uDir)),0.),40.);gl_FragColor=vec4(foggy(r,vz),1.);}`,
    })
  }

  private makeToppings() {
    // 溏心蛋：脚下的台子
    const e = new THREE.Group(), white = mat('#ece4d2', { rough: 0.3 }), sh = new THREE.Shape(), rad = (a: number) => 1.6 + 0.09 * Math.sin(a * 2 + 0.6) + 0.06 * Math.sin(a * 3 + 2) + 0.03 * Math.sin(a * 7)
    for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad(a), Math.sin(a) * rad(a)) }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.09, bevelSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.21, 0); e.add(mesh(g, white))
    const ym = new THREE.MeshPhysicalMaterial({ color: '#f29a08', roughness: 0.35, clearcoat: 0.35, clearcoatRoughness: 0.2, emissive: '#c87400', emissiveIntensity: 0.12, envMapIntensity: 0.4 }), y = mesh(new THREE.CylinderGeometry(0.98, 1.04, 0.05, 64), ym, 0, -0.016, 0); e.add(y); this.yolk = y
    this.add(e); this.egg = e
    // 番茄片
    const tom = paint(512, 512, (c, w) => { const r = w / 2; c.translate(r, r); c.fillStyle = '#d63a24'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = '#ee6a4a'; c.beginPath(); c.arc(0, 0, r * 0.88, 0, TAU); c.fill(); for (let i = 0; i < 6; i++) { c.save(); c.rotate((i / 6) * TAU); c.fillStyle = '#e2502f'; c.beginPath(); c.moveTo(0, -r * 0.16); c.bezierCurveTo(-r * 0.42, -r * 0.34, -r * 0.34, -r * 0.82, 0, -r * 0.8); c.bezierCurveTo(r * 0.34, -r * 0.82, r * 0.42, -r * 0.34, 0, -r * 0.16); c.fill(); c.fillStyle = '#ffd98a'; for (const [a, b] of [[-0.12, -0.42], [0.12, -0.42], [-0.15, -0.6], [0.15, -0.6], [0, -0.7]]) { c.beginPath(); c.ellipse(a * r, b * r, r * 0.03, r * 0.05, a * 2, 0, TAU); c.fill() } c.restore() } c.fillStyle = '#f7a184'; c.beginPath(); c.arc(0, 0, r * 0.13, 0, TAU); c.fill() })
    // 鱼板：白花边，中间一道粉卷
    const naru = paint(512, 512, (c, w) => { const r = w / 2; c.translate(r, r); c.fillStyle = '#fffaf2'; c.fillRect(-r, -r, w, w); c.strokeStyle = '#f0788a'; c.lineCap = 'round'; c.lineWidth = r * 0.15; c.beginPath(); for (let q = 0; q <= 80; q++) { const t = q / 80, a = t * TAU * 1.9; c.lineTo(Math.cos(a) * r * (0.08 + t * 0.56), Math.sin(a) * r * (0.08 + t * 0.56)) } c.stroke() })
    const tg = new THREE.CylinderGeometry(0.62, 0.62, 0.1, 40), tu = tg.attributes.uv, tn = tg.attributes.normal
    for (let i = 0; i < tu.count; i++) if (tn.getY(i) < 0.5) tu.setXY(i, 0.5, 0.985) // 侧面和底下用皮的颜色
    const ns = new THREE.Shape(); for (let q = 0; q <= 96; q++) { const a = (q / 96) * TAU, r = 0.62 + 0.05 * Math.cos(a * 12); ns[q ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
    const ng = new THREE.ExtrudeGeometry(ns, { depth: 0.12, bevelEnabled: false }); ng.rotateX(-Math.PI / 2); const pos = ng.attributes.position, uv = ng.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.4 + 0.5, pos.getZ(i) / 1.4 + 0.5)
    const nm = mat('#ffffff', { rough: 0.4, map: naru })
    this.fish = this.many(ng, nm, 6); this.tomato = this.many(tg, mat('#ffffff', { rough: 0.24, map: tom }), 6)
    const R = rng(31), count = [0, 0], put = (o: THREE.Object3D | number, x: number, z: number, s = 1, tilt = 0) => { const kind = typeof o === 'number' ? o : -1; if (typeof o !== 'number') { o.scale.setScalar(s); this.add(o) } this.float.push({ o: typeof o === 'number' ? null : o, kind, n: kind < 0 ? 0 : count[kind]++, x, z, r: tilt, a: R() * TAU, d: R() * TAU, s }) }
    const N = 0, T = 1
    // 伴舞站的地方：左右各两片大的
    put(N, -2.3, -0.5, 1.5); put(N, 3.35, -0.35, 1.45); put(T, 2.2, -0.65, 1.45); put(T, -3.6, -0.4, 1.4)
    put(T, -5.3, -2.0, 1.15, 0.12); put(N, 5.2, -2.2, 1.1, 0.1); put(N, -1.9, -3.2, 0.8, 0.14); put(T, 1.95, -3.0, 0.85, 0.1); put(T, 4.9, 1.0, 1.0); put(N, -5.0, 1.3, 0.95); put(T, -2.1, 2.5, 0.75); put(N, 2.3, 2.7, 0.7)
    // 青菜、卤肉
    const veg = new Bits(); for (let i = 0; i < 4; i++) { const a = -0.5 + i * 0.32, lf = new THREE.SphereGeometry(0.34, 12, 8); lf.scale(0.8, 0.16, 1.25); veg.put(lf, i % 2 ? '#3f8f3e' : '#57a84a', Math.sin(a) * 0.75, 0.13 + i * 0.03, -Math.cos(a) * 0.75, 0.25, -a, 0); veg.bar('#dff0c4', [Math.sin(a) * 0.1, 0.05, 0.1], [Math.sin(a) * 0.6, 0.12, -Math.cos(a) * 0.55], 0.06, 7) }
    const vg = veg.geo(), vm = mat('#ffffff', { rough: 0.4 }); vm.vertexColors = true; put(mesh(vg, vm), -5.7, -3.9, 1.3, 0.1); { const o = mesh(vg, vm); put(o, 5.9, -3.6, 1.25, 0.1); this.float[this.float.length - 1].d += 2 }
    this.sc = []; for (let k = 0; this.sc.length < 120 && k < 900; k++) { const a = R() * TAU, r = 2.0 + R() * 4.7, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 3.2) continue; this.sc.push([x, z, 0.7 + R() * 0.7, R() * TAU]) }
    this.scallion = this.many(new THREE.TorusGeometry(0.075, 0.032, 6, 14), mat('#ffffff', { rough: 0.4 }), this.sc.length)
    this.sc.forEach((_, i) => this.scallion.tint(i, col(['#5fae4a', '#7cc65e', '#a5dc84', '#3f8f3a'][i % 4])))
    this.bub = this.many(new THREE.SphereGeometry(1, 14, 9, 0, TAU, 0, Math.PI / 2), mat('#ffd08a', { rough: 0.08, opacity: 0.5, env: 1.2 }), 36, false); for (let i = 0; i < 36; i++) this.bubs.push({ x: 0, z: 0, t: 9, life: 1, s: 0 })
  }

  /** 一双大筷子，夹着一挂面往上挑 */
  private makeChopsticks() {
    const g = this.sticks = new THREE.Group(); this.add(g, 3.15, 0.4, -3.7)
    const wood = paint(64, 512, (c, w, h) => { const f = c.createLinearGradient(0, 0, w, 0); f.addColorStop(0, '#8a4a24'); f.addColorStop(0.5, '#c07a42'); f.addColorStop(1, '#8a4a24'); c.fillStyle = f; c.fillRect(0, 0, w, h); c.fillStyle = '#c8281f'; c.fillRect(0, 0, w, 120); c.fillStyle = '#f0c45a'; for (const y of [18, 104, 128]) c.fillRect(0, y, w, 9) })
    const m = mat('#ffffff', { rough: 0.32, map: wood }), sg = new THREE.CylinderGeometry(0.15, 0.075, 6.4, 14); sg.translate(0, 2.9, 0)
    for (const s of [-1, 1]) { const o = new THREE.Group(); o.add(mesh(sg, m)); o.position.set(s * 0.16, 0, s * 0.14); o.rotation.set(s * 0.03, 0, s < 0 ? -0.5 : -0.72); g.add(o); this.stick.push(o) }
    // 挂在筷子上的面：顶端跟着筷子走，下头还泡在汤里
    const R = rng(8), lines: THREE.Vector3[][] = []; for (let i = 0; i < 20; i++) { const x = (i / 19 - 0.5) * 0.95 + (R() - 0.5) * 0.05, z = 0.16 + R() * 0.12, w = 0.1 + R() * 0.12, l: THREE.Vector3[] = []; for (let q = 0; q <= 12; q++) { const t = q / 12, a = t * Math.PI; l.push(new THREE.Vector3(x + 0.03 * Math.sin(q + i), t < 0.4 ? lerp(-1, 0, t / 0.4) : t > 0.6 ? lerp(0, -1, (t - 0.6) / 0.4) : 0.05 * Math.sin(a), lerp(z, -z, smooth(0.36, 0.64, t)) * (1 + w))) } lines.push(l) }
    const b = new Bits(); lines.forEach((l, i) => b.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 34, 0.05, 6), ['#ffe3a3', '#fbd88e', '#ffeab6'][i % 3]))
    const dm = this.dough(/* glsl */ `float h=clamp(-position.y,0.,1.);float top=uUp;p=vec3(3.15,0.,-3.7)+vec3(position.x*(1.-.35*h)+.10*sin(h*4.+uBeat*3.1416+position.x*3.)*h*uAmp,0.,position.z*(1.+.6*h));p.y=mix(top-abs(position.x)*.0,${(G - 0.1).toFixed(2)},h);p.x-=.0;p.y+=position.x*.0;`)
    const h = this.add(new THREE.Mesh(b.geo(), dm)); h.frustumCulled = false; this.lift.push({ m: dm })
  }

  /** 碗外头：蓝格桌布、远处一排小房子，晚上亮灯；太阳从左走到右 */
  private makeOutside() {
    const cloth = paint(512, 512, (g, w) => { g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(70,126,190,.55)'; for (let i = 0; i < 4; i += 1) { g.fillRect(i * 128, 0, 64, w); g.fillRect(0, i * 128, w, 64) } g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let i = 0; i < w; i += 5) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke() } }, { repeat: [22, 22] })
    const t = this.add(mesh(new THREE.PlaneGeometry(110, 110), mat('#ffffff', { rough: 0.95, map: cloth }), 0, -2.2, -14, false)); t.rotation.x = -Math.PI / 2
    // 远处的小镇，坐在桌布的边上
    const R = rng(19), b = new Bits(), glow = new Bits()
    for (let i = 0; i < 30; i++) { const a = -0.98 + (i / 29) * 1.96, r = 25 + R() * 4 + (i % 2) * 3, x = Math.sin(a) * r, z = -Math.cos(a) * r, w = 1.5 + R() * 1.1, h = 1.5 + R() * 2.3, c = ['#f6e3c8', '#f3b79c', '#a9cfd8', '#f5d58a', '#e9948a', '#cfe0b8'][(R() * 6) | 0], roof = ['#c8503a', '#3f73a8', '#8a5a44'][(R() * 3) | 0]
      b.put(box(w, h + 2.6, 1.5, 0.05), c, x, -2.2 + (h + 2.6) / 2, z, 0, -a, 0); b.put(new THREE.ConeGeometry(w * 0.82, 0.85, 4), roof, x, -2.2 + h + 3.0, z, 0, -a + Math.PI / 4, 0, 1, 1, 0.9)
      for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const lx = (q - 0.5) * w * 0.46, ly = -2.2 + h + 2.0 - p * 0.95; glow.put(box(0.36, 0.46, 0.05, 0), '#fff', x + Math.cos(a) * lx + Math.sin(a) * -0.77, ly, z + Math.sin(a) * lx + Math.cos(a) * 0.77, 0, -a, 0) } }
    this.add(b.mesh({ rough: 0.9 }, false)); this.houses = mat('#41627a', { rough: 0.3, glow: 0.01, glowColor: '#ffb45a' }); this.add(mesh(glow.geo(), this.houses, 0, 0, 0, false))
    // 太阳：圆脸，会咧嘴笑；边上一圈光芒
    const face = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS: { value: 0 }, uC: { value: col('#ffd23e') }, uTime: SUN.uTime }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: /* glsl */ `varying vec2 p;uniform float uS,uTime;uniform vec3 uC;float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,r=b-a;return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.));}
void main(){float r=length(p);vec3 c=uC*(1.25-.25*r*r);float k=0.;vec2 q=vec2(abs(p.x),p.y);
 float eye=abs(length(q-vec2(.30,.10))-.10)-.030;eye=max(eye,-(q.y-.10));k=max(k,smoothstep(.02,.0,eye));
 float m=length(p-vec2(0.,-.10))-.34;m=max(m,p.y+.12);k=max(k,smoothstep(.02,.0,m));vec3 ink=vec3(.52,.16,.03);
 float tongue=smoothstep(.02,.0,max(length(p-vec2(0.,-.46))-.20,m+.02));float blush=smoothstep(.15,.02,length((q-vec2(.52,-.12))*vec2(1.,1.4)));
 c=mix(c,vec3(1.,.42,.22)*1.1,blush*uS*.7);c=mix(c,mix(ink,vec3(.95,.30,.22),tongue),k*uS);gl_FragColor=vec4(c,smoothstep(1.,.975,r));}` })
    this.sunGlow = this.add(halo('#ffdf9a', 15, 0.8)); this.sun = this.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64), face))
    const ray = new THREE.BufferGeometry(), v: number[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, w = 0.1, l = i % 2 ? 1.36 : 1.56; v.push(Math.cos(a - w) * 1.13, Math.sin(a - w) * 1.13, 0, Math.cos(a + w) * 1.13, Math.sin(a + w) * 1.13, 0, Math.cos(a) * l, Math.sin(a) * l, 0) } ray.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    this.rays = this.add(new THREE.Mesh(ray, new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false, fog: false, transparent: true, side: THREE.DoubleSide })))
    this.sunGlow.renderOrder = -3; this.sun.renderOrder = -1; this.rays.renderOrder = -2
    // 晚上碗沿上亮起一圈小灯
    for (let i = 0; i < 22; i++) { const a = Math.PI * (1.04 + (i / 21) * 0.92); this.lampAt.push([Math.cos(a) * (RIM + 0.06), TOP + 0.24, Math.sin(a) * (RIM + 0.06)]) }
    this.lamps = this.many(new THREE.SphereGeometry(0.1, 12, 9), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 22, false)
    for (const [x, z] of [[-3.6, -3.6], [0.1, -4.8], [3.2, -3.6], [-5.6, -1.2], [5.7, -1.0]]) { const s = new Smoke('#ffffff', 40, 0.3, 1.0, 0.95); this.add(s); this.steam.push({ s, x, z }) }
    this.drift(new Drift({ n: 70, shape: 'dot', color: '#fff6dc', box: [12, 4, 8], at: [0, G, -2], vel: [0.05, 0.3, 0], size: 0.018, sway: 0.4, glow: 0.7, opacity: 0.7 }))
  }

  beat(n: number, k: Tick) {
    // 两拍一挑：往上一提，抖一抖，再落下去
    if (n % 4 === 0) this.pullTo = 1; if (n % 4 === 2) this.pullTo = 0.25
    if (Math.random() < 0.4 + k.energy * 0.5) this.pop(1 + Math.round(k.fever * 0.7))
  }
  private pop(n: number) { for (const b of this.bubs) { if (n <= 0) return; if (b.t < b.life) continue; const a = Math.random() * TAU, r = 2.1 + Math.random() * 3.6; if (Math.sin(a) * r > 2.6) continue; b.x = Math.cos(a) * r; b.z = Math.sin(a) * r; b.t = 0; b.life = 0.5 + Math.random() * 0.7; b.s = 0.07 + Math.random() * 0.14; n-- } }
  hit(j: Judge, combo: number) {
    if (j === 'miss') { this.flat = 1; this.pullTo = 0; this.crewD.flop(); return }
    if (j !== 'bad') { this.crewD.cheer(1); this.dive = 1; this.breach(j === 'perfect' ? 2 + Math.min(3, Math.floor(combo / 8)) : 1) }
    if (j === 'bad') { this.flat = 0.5; return }
    if (j !== 'perfect') return
    const big = Math.min(1, combo / 24)
    this.wave = 0; this.flat = 0; this.pullTo = 1.25; this.smile = 1
    // 汤溅起来，葱花跟着蹦
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; this.drops.burst(9 + big * 22, Math.cos(a) * 1.9, G, Math.sin(a) * 1.9 - 0.1, { speed: 1.3, up: 3.4 + big * 1.8, life: 1.2, size: 1.1, spread: 0.4 }) }
    this.green.burst(12 + big * 42, 0, 0, -2.2, { speed: 2.6, up: 4.2 + big * 2, life: 1.8, size: 1.1, spread: 3.4 })
    if (combo > 9) this.stars.burst(8 + big * 22, 0, 1.6, -2.8, { speed: 3, up: 3, life: 1.5, size: 1, spread: 3 })
  }
  cue(n: string) {
    this.b[n]?.go()
    if (n === 'noodle') this.pullTo = 1.35
    if (n === 'soup') { this.wave = 0; this.drops.burst(60, 0, G, -2.6, { speed: 2.4, up: 4, life: 1.3, size: 1.3, spread: 3.4 }) }
    if (n === 'boil') this.pop(26)
    if (n === 'heart' || n === 'love') this.love.burst(28, 0, 1.2, -1.6, { speed: 2.2, up: 1.6, life: 2.4, size: 1.2, spread: 2.6 })
    if (n === 'happy' || n === 'yum' || n === 'fashion') this.stars.burst(30, 0, 1.4, -2.2, { speed: 2.8, up: 3.2, life: 1.6, size: 1.1, spread: 2.4 })
    if (n === 'fire') this.love.burst(30, 0, 0.4, -3, { speed: 2.4, up: 3, life: 1.8, size: 0.9, spread: 5 })
    if (n === 'smile') this.smile = 1
  }
  update(k: Tick) {
    this.st.crew.root.position.y = G + 0.2; this.fleet(k)
    const st = this.st, dt = k.dt, v: Record<string, number> = {}
    for (const q in this.b) v[q] = this.b[q].step(dt)
    this.wave += dt; this.flat = damp(this.flat, 0, 0.7, dt)
    const alive = 1 - 0.8 * this.flat, shine = Math.max(v.shine, v.light, v.bright, v.sun, v.hope)
    // 天光按钟点走
    let i = 0; while (i < DAY.length - 2 && k.beat > DAY[i + 1][0]) i++
    const A = DAY[i], B = DAY[i + 1], f = smooth(A[0], B[0], k.beat), [d, e] = this.c, mix = (o: THREE.Color, n: 1 | 2 | 3 | 4 | 6 | 7 | 9) => o.set(A[n]).lerp(d.set(B[n]), f)
    mix(st.key.color, 4); st.key.intensity = lerp(A[5], B[5], f) * (1 + 0.18 * shine) * (1 - 0.25 * this.flat); mix(st.fill.color, 6); mix(st.fill.groundColor, 7); st.fill.intensity = lerp(A[8], B[8], f)
    const fog = st.scene.fog as THREE.Fog; mix(fog.color, 9); mix(st.rim.color, 3); const dark = smooth(284, 314, k.beat); st.scene.environmentIntensity = lerp(0.34, 0.16, dark)
    // 太阳：一整首歌从左下升起、右下落山
    const day = clamp((k.beat - 2) / 304), a = Math.PI * (1.06 - day * 1.12), X = Math.cos(a) * 14.5, Y = -0.2 + Math.sin(a) * 7.6, up = smooth(-1.4, 1, Y)
    st.key.position.set(lerp(-0.7, 0.7, day) * 14, 11, 10); SUN.uDir.value.copy(st.key.position).normalize()
    SUN.uKey.value.copy(st.key.color).multiplyScalar(st.key.intensity / Math.PI); SUN.uTop.value.copy(st.fill.color).multiplyScalar(st.fill.intensity / Math.PI); SUN.uLow.value.copy(st.fill.groundColor).multiplyScalar(st.fill.intensity / Math.PI); SUN.uFog.value.copy(fog.color)
    mix(this.soup.uniforms.uSky.value, 2)
    this.smile = damp(this.smile, v.smile > 0 || k.fever > 2.5 ? 1 : 0.35, 1.2, dt)
    const s = 1.55 * (1 + 0.05 * k.kick * k.energy + 0.22 * Math.max(v.sun, v.shine) + 0.06 * k.hit), warm = smooth(210, 290, k.beat) + (1 - smooth(4, 50, k.beat)) * 0.7
    e.set('#ffd84a').lerp(d.set('#ff7a3a'), clamp(warm)); this.sun.position.set(X, Y, -34); this.rays.position.set(X, Y, -34.1); this.sunGlow.position.set(X, Y, -34.4); this.sun.scale.setScalar(s * 1.8); this.rays.scale.setScalar(s * 1.8 * (1 + 0.05 * k.kick)); this.rays.rotation.z = k.beat * 0.06
    const sm = (this.sun.material as THREE.ShaderMaterial).uniforms; sm.uC.value.copy(e); sm.uS.value = this.smile * (1 - 0.7 * this.flat); (this.rays.material as THREE.MeshBasicMaterial).color.copy(e); (this.rays.material as THREE.MeshBasicMaterial).opacity = up
    haloOn(this.sunGlow, (0.75 + 0.5 * shine + 0.15 * k.kick) * up); this.sun.visible = this.rays.visible = Y > -4
    // 夜里的灯
    this.houses.emissiveIntensity = 0.02 + 1.5 * dark + 0.3 * dark * k.kick; this.night.intensity = 9 * dark * (0.9 + 0.2 * k.kick)
    this.lampAt.forEach(([x, y, z], n) => { const q = smooth(0.1 + n * 0.03, 0.3 + n * 0.03, dark); this.lamps.put(n, x, y + 0.03 * Math.sin(k.beat * Math.PI + n), z, 0, 0, 0, Math.max(0.0001, q)); this.lamps.tint(n, d.set(n % 3 ? '#ffc46a' : '#ff8a5a').multiplyScalar(1 + 1.1 * (n % 2 === Math.floor(k.beat) % 2 ? k.kick : 0.2))) }); this.lamps.flush()
    // 汤、面、筷子
    const su = this.soup.uniforms, nu = this.noodle.uniforms; su.uKick.value = k.kick; su.uBoil.value = damp(su.uBoil.value, clamp(0.15 + 0.2 * k.fever + v.boil), 3, dt); su.uWave.value = this.wave
    ;(nu.uSpec.value as THREE.Vector3).set(k.low, k.mid, k.high).multiplyScalar((0.45 + 0.17 * k.fever + 0.9 * v.tall) * alive); nu.uBeat.value = k.beat; nu.uAmp.value = (0.35 + 0.5 * k.energy + 0.15 * k.fever) * alive; nu.uGlow.value = 0.4 * v.yum + 0.3 * dark
    this.pull = damp(this.pull, this.pullTo * alive + 0.9 * v.tall + 0.4 * v.dream, this.pullTo > this.pull ? 7 : 3.5, dt); if (this.pullTo > 1) this.pullTo = damp(this.pullTo, 1, 2, dt)
    const h = 0.55 + this.pull * (1.35 + 0.12 * k.fever) + 0.05 * Math.sin(k.beat * TAU) * k.energy, jig = 0.03 * Math.sin(k.beat * TAU * 2) * k.energy
    this.sticks.position.y = h - 0.02; this.sticks.rotation.z = -0.1 * this.pull + jig; this.stick.forEach((o, n) => { o.rotation.x = (n ? 1 : -1) * (0.03 + 0.02 * (1 - clamp(this.pull))) })
    for (const l of this.lift) { l.m.uniforms.uUp.value = h; l.m.uniforms.uBeat.value = k.beat; l.m.uniforms.uAmp.value = 0.6 + k.energy; l.m.uniforms.uGlow.value = nu.uGlow.value }
    // 漂着的东西跟着汤一浮一沉
    const bob = (x: number, z: number) => { const r = Math.hypot(x, z) - this.wave * 5; return 0.03 * Math.sin(k.now * 1.3 + x + z) + 0.03 * k.kick * k.energy + (this.wave < 1.6 ? 0.13 * Math.exp(-r * r * 0.7) * (1 - this.wave / 1.6) : 0) }
    this.float.forEach((q, n) => { const y = bob(q.x, q.z), t = 0.05 * Math.sin(k.beat * Math.PI * 0.5 + q.d); const crew = n < 4, X = q.x + (crew ? 0 : 0.12 * Math.sin(k.now * 0.3 + q.d)), Y = G + (crew ? 0.03 : 0.02 + y), rx = q.r + (crew ? 0 : t), ry = q.a + (crew ? 0 : k.now * 0.05), rz = crew ? 0 : t * 0.7
      if (q.o) { q.o.position.set(X, Y, q.z); q.o.rotation.set(rx, ry, rz) } else (q.kind ? this.tomato : this.fish).put(q.n, X, Y + (q.kind ? 0.05 : 0), q.z, rx, ry, rz, q.s) }); this.fish.flush(); this.tomato.flush()
    this.egg.position.y = 0.012 * Math.sin(k.beat * Math.PI); (this.yolk.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.12 + 0.5 * k.hit + 0.5 * shine + 0.2 * dark
    this.sc.forEach(([x, z, q, r], n) => { const y = bob(x, z), j = Math.max(0, Math.sin(k.beat * Math.PI + r)) ** 6 * 0.16 * k.fever * 0.4; this.scallion.put(n, x, G + 0.03 + y + j + v.happy * 0.3 * Math.abs(Math.sin(k.beat * Math.PI + n)), z, Math.PI / 2 + 0.2 * Math.sin(r * 9), 0, r + j * 6, q) }); this.scallion.flush()
    this.bubs.forEach((b, n) => { b.t += dt; const q = b.t / b.life; this.bub.put(n, b.x, G, b.z, 0, 0, 0, q < 1 ? b.s * out(q) : 0.0001) }); this.bub.flush()
    // 热气；唱到爱就拧成心
    const heart = inOut(Math.max(v.heart, v.love))
    this.steam.forEach((q, n) => { q.s.u.on.value = clamp(0.34 + 0.12 * k.fever + 0.35 * v.boil + 0.25 * v.yum + 0.4 * heart); q.s.shape((t, o) => { o.set(q.x + 0.35 * t * Math.sin(t * 5 - k.now * 1.1 + n * 2), G + 0.2 + t * (2.6 + 0.8 * v.boil), q.z); if (n < 3 && n !== 1 && heart > 0) { const b = n ? 1 : -1, c = Math.PI - b * -t * Math.PI, w = 0.09 * (1 + 0.05 * k.kick); o.x = lerp(o.x, 16 * Math.sin(c) ** 3 * w * 1.05, heart); o.y = lerp(o.y, 2.2 + (13 * Math.cos(c) - 5 * Math.cos(2 * c) - 2 * Math.cos(3 * c) - Math.cos(4 * c)) * 0.078, heart); o.z = lerp(o.z, -2.9, heart) } }) })
  }
}
const starGeo = (r: number) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) } return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }) }
function glsl(h: string) { const c = col(h); return `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})` }
