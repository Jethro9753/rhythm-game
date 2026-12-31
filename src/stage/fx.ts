import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { col, NOISE, rng, type Hex } from './kit'

/** 自写着色器共用的光：换场景时改这里，所有粒子跟着变 */
export const SUN = {
  uKey: { value: new THREE.Color(1, 1, 1) },
  uDir: { value: new THREE.Vector3(0.4, 0.8, 0.5) },
  uTop: { value: new THREE.Color(0.4, 0.4, 0.5) },
  uLow: { value: new THREE.Color(0.1, 0.1, 0.1) },
  uFog: { value: new THREE.Color(0, 0, 0) },
  uFogAt: { value: new THREE.Vector2(10, 40) },
  uTime: { value: 0 },
  /** 连击数字在画面上占的那块：中心、半宽半高（都是 -1..1 的屏幕坐标），和它离镜头多远。撒出来的东西飞到这块就算在它后面 */
  uBoard: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBoardAt: { value: 8 },
}
export const LIT_HEAD = /* glsl */ `uniform vec3 uKey,uDir,uTop,uLow,uFog;uniform vec2 uFogAt;uniform float uTime;
vec3 lit(vec3 c,vec3 n){float d=dot(n,uDir);return c*(uKey*max(d*.75+.25,0.)+mix(uLow,uTop,n.y*.5+.5));}
vec3 foggy(vec3 c,float z){return mix(c,uFog,smoothstep(uFogAt.x,uFogAt.y,z));}
`
const ROT = /* glsl */ `mat3 rotA(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
`

export interface SprayOptions {
  n?: number
  gravity?: number
  drag?: number
  spin?: number
  /** 自发光倍数，0 = 只受光照 */
  glow?: number
  /** 贴图；给了就按贴图上色 */
  map?: THREE.Texture
  /** 落到这个高度就停住 */
  floor?: number
  double?: boolean
  add?: boolean
  /** 飘的时候左右晃 */
  flutter?: number
  /** 金属那样的高光 */
  shine?: number
}
export interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; color?: THREE.Color }

/** 一把一把往外撒的东西：金币、纸片、火星。位置全在显卡里算 */
export class Spray extends THREE.Mesh {
  private at = 0
  private n: number
  private a: THREE.InstancedBufferAttribute[]
  constructor(geo: THREE.BufferGeometry, color: Hex, o: SprayOptions = {}) {
    const n = o.n ?? 400
    const g = new THREE.InstancedBufferGeometry()
    g.index = geo.index
    for (const k of ['position', 'normal', 'uv']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k])
    // 模型自己带颜色的，按它的颜色画
    const own = !!geo.attributes.color
    if (own) g.setAttribute('aTone', geo.attributes.color)
    g.instanceCount = n
    const mk = (k: string, s: number) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b }
    const a = [mk('aPos', 3), mk('aVel', 3), mk('aT', 4), mk('aCol', 3)]
    a[2].array.fill(-1e4)
    const m = new THREE.ShaderMaterial({
      uniforms: { ...SUN, color: { value: col(color) }, map: { value: o.map ?? null }, k: { value: new THREE.Vector4(o.gravity ?? 6, o.drag ?? 0.6, o.spin ?? 6, o.floor ?? -1e3) }, e: { value: new THREE.Vector2(o.glow ?? 0, o.flutter ?? 0) }, shine: { value: o.shine ?? 0 } },
      vertexShader: LIT_HEAD + ROT + /* glsl */ `attribute vec3 aPos,aVel,aCol${own ? ',aTone' : ''};attribute vec4 aT;uniform vec4 k,uBoard;uniform float uBoardAt;uniform vec2 e;varying vec3 vn_,vc,vw;varying vec2 vu;varying float vz,va;
void main(){float t=uTime-aT.x,l=t/aT.y;vu=uv;vc=aCol${own ? '*aTone' : ''};va=1.;
 if(t<0.||l>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float d=max(k.y,.001);vec3 p=aPos+aVel*(1.-exp(-d*t))/d;p.y-=.5*k.x*t*t/(1.+d*t*.6);
 p.x+=sin(t*3.+aT.w*20.)*e.y*min(t,1.);p.z+=cos(t*2.3+aT.w*33.)*e.y*min(t,1.);
 float still=step(k.w,p.y);p.y=max(p.y,k.w);
 vec3 ax=normalize(vec3(sin(aT.w*91.),cos(aT.w*57.),sin(aT.w*23.+1.)));mat3 r=rotA(ax,aT.w*6.28+k.z*(.4+fract(aT.w*7.))*min(t,still>.5?t:1.));
 float s=aT.z*smoothstep(0.,.06,l)*(1.-smoothstep(.78,1.,l));
 vw=p+r*(position*s);vec4 q=viewMatrix*vec4(vw,1.);vz=-q.z;vn_=r*normal;gl_Position=projectionMatrix*q;
 vec4 o=projectionMatrix*viewMatrix*vec4(p,1.);vec2 w=abs(o.xy/o.w-uBoard.xy);if(w.x<uBoard.z&&w.y<uBoard.w){vec4 b=projectionMatrix*vec4(0.,0.,-max(-q.z,uBoardAt),1.);gl_Position.z=b.z/b.w*gl_Position.w;}}`,
      fragmentShader: LIT_HEAD + /* glsl */ `uniform vec3 color;uniform vec2 e;uniform float shine;varying vec3 vn_,vc,vw;varying vec2 vu;varying float vz,va;${o.map ? 'uniform sampler2D map;' : ''}
void main(){vec3 c=color*vc;${o.map ? 'vec4 q=texture2D(map,vu);if(q.a<.4)discard;c*=q.rgb;' : ''}vec3 n=normalize(vn_);if(!gl_FrontFacing)n=-n;
 vec3 r=lit(c,n)+c*e.x;if(shine>0.){vec3 V=normalize(cameraPosition-vw),R=reflect(-V,n);float up=R.y*.5+.5;r=mix(r,c*(mix(uLow,uTop,up)*1.6+uKey*.25),.6*shine)+uKey*mix(vec3(1.),c,.5)*(pow(max(dot(R,uDir),0.),26.)*2.6+smoothstep(.15,.5,R.y)*smoothstep(.95,.6,R.y)*.35)*shine;}gl_FragColor=vec4(foggy(r,vz),1.);}`,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    })
    if (o.add) { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false }
    super(g, m)
    this.n = n; this.a = a
    this.frustumCulled = false
  }
  emit(count: number, make: (i: number) => Drop) {
    const [p, v, t, c] = this.a, now = SUN.uTime.value
    for (let i = 0; i < count; i++) {
      const d = make(i), j = this.at
      this.at = (this.at + 1) % this.n
      p.setXYZ(j, d.x, d.y, d.z); v.setXYZ(j, d.vx, d.vy, d.vz); t.setXYZW(j, now, d.life, d.size, Math.random())
      if (d.color) c.setXYZ(j, d.color.r, d.color.g, d.color.b); else c.setXYZ(j, 1, 1, 1)
    }
    for (const b of this.a) b.needsUpdate = true
  }
  /** 从一点往四周炸开 */
  burst(count: number, x: number, y: number, z: number, o: { speed?: number; up?: number; life?: number; size?: number; spread?: number; colors?: THREE.Color[] } = {}) {
    const s = o.speed ?? 3
    this.emit(count, i => {
      const a = Math.random() * 6.283, r = s * (0.35 + Math.random() * 0.65)
      return { x: x + (Math.random() - 0.5) * (o.spread ?? 0.4), y: y + (Math.random() - 0.5) * 0.3, z: z + (Math.random() - 0.5) * (o.spread ?? 0.4), vx: Math.cos(a) * r, vy: (o.up ?? 3) * (0.4 + Math.random() * 0.6), vz: Math.sin(a) * r, life: (o.life ?? 1.6) * (0.6 + Math.random() * 0.5), size: (o.size ?? 1) * (0.6 + Math.random() * 0.7), color: o.colors?.[i % o.colors.length] }
    })
  }
}

export type DriftShape = 'dot' | 'flake' | 'petal' | 'paper' | 'streak' | 'leaf' | 'ember'
const SHAPE: Record<DriftShape, string> = {
  dot: 'a=smoothstep(1.,.15,length(q));',
  ember: 'float r=length(q);a=exp(-r*r*5.)*1.2;',
  flake: 'float r=length(q),t=atan(q.y,q.x);float s=abs(cos(t*3.));a=smoothstep(.95,.7,r)*smoothstep(.62,.92,s+.45*(1.-r));',
  petal: 'vec2 w=q*vec2(1.25,1.);float r=length(w-vec2(0.,-.1));a=smoothstep(.86,.78,r+.25*q.y*q.y+.35*smoothstep(.12,.0,abs(q.x))*smoothstep(.5,1.,q.y));',
  paper: 'a=step(abs(q.x),.7);',
  streak: 'a=smoothstep(1.,.0,abs(q.y))*smoothstep(1.,.2,abs(q.x)*1.);',
  leaf: 'float w=.55*(1.-q.y*q.y);a=smoothstep(w,w-.06,abs(q.x));',
}
export interface DriftOptions {
  n: number
  shape: DriftShape
  color: Hex | Hex[]
  /** 在多大的一块空间里循环 */
  box: [number, number, number]
  at?: [number, number, number]
  vel: [number, number, number]
  size: number
  sway?: number
  /** 自己翻滚；不翻就始终朝着镜头 */
  tumble?: boolean
  glow?: number
  opacity?: number
  add?: boolean
  /** 横竖比，拉成条 */
  long?: number
  seed?: number
}
/** 一直飘着的东西：雪、花瓣、灰尘、火星 */
export class Drift extends THREE.Mesh {
  readonly u: Record<string, THREE.IUniform>
  private pos = new THREE.Vector3()
  /** 风：每秒走多少米，随时可以改 */
  readonly vel: THREE.Vector3
  constructor(o: DriftOptions) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), R = rng(o.seed ?? 5)
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal)
    g.instanceCount = o.n
    const a = new Float32Array(o.n * 4), c = new Float32Array(o.n * 3), cs = (Array.isArray(o.color) ? o.color : [o.color]).map(col)
    for (let i = 0; i < o.n; i++) { a.set([R(), R(), R(), R()], i * 4); const k = cs[(R() * cs.length) | 0]; c.set([k.r, k.g, k.b], i * 3) }
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3))
    const u = { ...SUN, box: { value: new THREE.Vector3(...o.box) }, at: { value: new THREE.Vector3(...(o.at ?? [0, 0, 0])) }, go: { value: new THREE.Vector3() }, k: { value: new THREE.Vector4(o.size, o.sway ?? 0.2, o.glow ?? 0, o.opacity ?? 1) }, tall: { value: o.long ?? 1 }, show: { value: 1 } }
    super(g, new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: LIT_HEAD + ROT + /* glsl */ `attribute vec4 aS;attribute vec3 aC;uniform vec3 box,at,go;uniform vec4 k;uniform float tall,show;varying vec2 vq;varying vec3 vc,vN;varying float vz,vf;
void main(){vq=position.xy;vc=aC;float w=aS.w;vec3 p=fract(aS.xyz+go/box*(.65+.7*w))*box;
 p+=vec3(sin(uTime*(.6+w)+w*50.),sin(uTime*.7+w*31.)*.4,cos(uTime*(.5+w*.7)+w*77.))*k.y;
 vec3 e=min(p,box-p)/box;vf=smoothstep(0.,.08,min(e.x,min(e.y,e.z)))*step(w,show*1.001);
 p+=at-vec3(box.x*.5,0.,box.z*.5);float s=k.x*(.55+.8*fract(w*13.));vec4 q;vN=vec3(0,0,1);
 ${o.tumble ? 'mat3 r=rotA(normalize(vec3(sin(w*91.),cos(w*57.),.4)),uTime*(1.+2.*w)+w*40.);vN=r*vec3(0,0,1);q=viewMatrix*vec4(p+r*vec3(position.x*s,position.y*s*tall,0.),1.);' : 'q=viewMatrix*vec4(p,1.);q.xy+=vec2(position.x*s,position.y*s*tall);'}
 vz=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader: LIT_HEAD + /* glsl */ `uniform vec4 k;varying vec2 vq;varying vec3 vc,vN;varying float vz,vf;
void main(){vec2 q=vq;float a=0.;${SHAPE[o.shape]}a*=vf*k.w;if(a<.02)discard;
 vec3 c=${o.tumble ? 'lit(vc,gl_FrontFacing?normalize(vN):-normalize(vN))' : 'vc*(uKey*.35+uTop*.8+uLow*.3)'}+vc*k.z;gl_FragColor=vec4(${o.add ? 'c*(1.-smoothstep(uFogAt.x,uFogAt.y,vz))' : 'foggy(c,vz)'},a);}`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    }))
    this.u = u
    this.vel = new THREE.Vector3(...o.vel)
    this.frustumCulled = false
    this.renderOrder = 4
  }
  update(dt: number) { this.pos.addScaledVector(this.vel, dt); (this.u.go.value as THREE.Vector3).copy(this.pos) }
  set show(v: number) { this.u.show.value = v }
}

/** 地上一圈往外扩的光环 */
export class Rings extends THREE.Group {
  private list: { m: THREE.Mesh; t: number; life: number; size: number }[] = []
  constructor(n = 5) {
    super()
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { ...SUN, t: { value: 1 }, color: { value: col('#fff') }, w: { value: 0.085 } },
        vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: NOISE + /* glsl */ `varying vec2 q;uniform float t,w;uniform vec3 color;void main(){float r=length(q),e=1.-pow(1.-t,3.);float d=r-e*.96;float n=.7+.6*vn(vec2(atan(q.y,q.x)*9.,t*4.));float a=(smoothstep(w*(.35+.65*t),0.,abs(d))+smoothstep(.34,.0,-d)*step(d,0.)*.07)*n*(1.-t)*(1.-t);gl_FragColor=vec4(color*a,1.);}`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }))
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2
      this.add(m); this.list.push({ m, t: 9, life: 1, size: 1 })
    }
  }
  go(color: Hex | THREE.Color, size = 4, life = 0.8, power = 1.6, y = 0.02, x = 0, z = 0) {
    const r = this.list.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a))
    r.t = 0; r.life = life; r.size = size; r.m.visible = true; r.m.position.set(x, y, z)
    ;(r.m.material as THREE.ShaderMaterial).uniforms.color.value.copy(color instanceof THREE.Color ? color : col(color)).multiplyScalar(power)
  }
  update(dt: number) {
    for (const r of this.list) {
      if (!r.m.visible) continue
      r.t += dt
      const k = r.t / r.life
      if (k >= 1) { r.m.visible = false; continue }
      r.m.scale.setScalar(r.size);
      (r.m.material as THREE.ShaderMaterial).uniforms.t.value = k
    }
  }
}

/** 一束光柱 */
export function beam(color: Hex, length: number, r0: number, r1: number, power = 1) {
  const g = new THREE.CylinderGeometry(r0, r1, length, 32, 1, true)
  g.translate(0, -length / 2, 0)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SUN, color: { value: col(color).multiplyScalar(power) }, on: { value: 1 } },
    vertexShader: 'varying float h;varying vec3 n,e;void main(){h=uv.y;vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
    fragmentShader: NOISE + 'varying float h;varying vec3 n,e;uniform vec3 color;uniform float on,uTime;void main(){float f=pow(abs(dot(n,e)),2.2);float a=f*pow(h,1.6)*on*(.8+.4*vn(vec2(h*5.-uTime*.3,uTime*.2)));gl_FragColor=vec4(color*a,1.);}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  })
  const o = new THREE.Mesh(g, m)
  o.renderOrder = 3
  return o
}
export const beamOn = (o: THREE.Mesh, v: number) => { (o.material as THREE.ShaderMaterial).uniforms.on.value = v }

/** 一团火。v：0 灭，1 正常，再大就窜高 */
export function flame(w: number, h: number, colors: [Hex, Hex, Hex] = ['#ff3a12', '#ff9a2e', '#fff0b0'], power = 2.2) {
  const g = new THREE.PlaneGeometry(w, h)
  g.translate(0, h / 2, 0)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SUN, a: { value: col(colors[0]) }, b: { value: col(colors[1]) }, c: { value: col(colors[2]) }, v: { value: 1 }, p: { value: power }, s: { value: Math.random() * 50 } },
    vertexShader: /* glsl */ `varying vec2 q;uniform float v;void main(){q=vec2(uv.x*2.-1.,uv.y);vec4 o=modelMatrix*vec4(0.,0.,0.,1.);vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vec3 w=o.xyz+r*position.x*(.7+.3*v)+vec3(0.,position.y*max(v,.001),0.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: NOISE + /* glsl */ `varying vec2 q;uniform vec3 a,b,c;uniform float v,p,s,uTime;void main(){float y=q.y;float n=fbm(vec2(q.x*1.7+s,y*2.2-uTime*1.9)),m=fbm(vec2(q.x*4.+s*2.,y*4.-uTime*3.1));float w=.72*pow(max(1.-y,0.),.75)*smoothstep(-.12,.16,y);float d=abs(q.x+(n-.5)*1.1*y)/max(w,.01);float k=smoothstep(1.05,.1,d+(m-.5)*.5)*smoothstep(1.02,.35,y+(n-.4)*.9);k*=smoothstep(0.,.25,v);vec3 r=mix(a*.7,b,smoothstep(.15,.55,k));r=mix(r,c,smoothstep(.55,.95,k));gl_FragColor=vec4(r*k*p,k);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const o = new THREE.Mesh(g, m)
  o.renderOrder = 3; o.frustumCulled = false
  return o
}
export const flameOn = (o: THREE.Mesh, v: number) => { (o.material as THREE.ShaderMaterial).uniforms.v.value = v }

/** 发光的光晕，永远朝镜头 */
export function halo(color: Hex, size: number, power = 1) {
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: col(color).multiplyScalar(power) }, on: { value: 1 } },
    vertexShader: 'varying vec2 q;void main(){q=position.xy*2.;vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.);o.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*o;}',
    fragmentShader: 'varying vec2 q;uniform vec3 c;uniform float on;void main(){float r=length(q);float a=pow(max(1.-r,0.),2.4)*on;gl_FragColor=vec4(c*a,1.);}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m)
  o.scale.setScalar(size); o.renderOrder = 3
  return o
}
export const haloOn = (o: THREE.Mesh, v: number) => { (o.material as THREE.ShaderMaterial).uniforms.on.value = v }

/** 湿地面：照出上面的东西，带一点水纹。会把场景多画一遍，一场最多用一块 */
export function wet(w: number, d: number, o: { tint?: Hex; power?: number; ripple?: number; scale?: number; rough?: number } = {}) {
  const r = new Reflector(new THREE.PlaneGeometry(w, d), {
    textureWidth: Math.round(960 * (o.scale ?? 1)), textureHeight: Math.round(540 * (o.scale ?? 1)), clipBias: 0.002, multisample: 0,
    shader: {
      name: 'wet', uniforms: { ...SUN, color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tint: { value: col(o.tint ?? '#ffffff') }, p: { value: new THREE.Vector3(o.power ?? 0.8, o.ripple ?? 0.02, o.rough ?? 0.5) } },
      vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;varying float vz;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;vec4 q=viewMatrix*vec4(w,1.);vz=-q.z;gl_Position=projectionMatrix*q;}',
      fragmentShader: NOISE + LIT_HEAD.replace('uniform float uTime;', 'uniform float uTime;') + `uniform sampler2D tDiffuse;uniform vec3 tint,p;varying vec4 u;varying vec3 w;varying float vz;void main(){vec2 n=vec2(fbm(w.xz*3.+uTime*.15),fbm(w.zx*3.-uTime*.12))-.5;float dry=smoothstep(.38,.66,fbm(w.xz*.9+7.));vec2 q=u.xy/u.w+n*p.y*(1.+dry);vec3 c=vec3(0.);float k=.004*p.z*(1.+3.*dry);for(int i=0;i<5;i++){c+=texture2D(tDiffuse,q+vec2(0.,(float(i)-2.)*k*2.2)).rgb;c+=texture2D(tDiffuse,q+vec2((float(i)-2.)*k,0.)).rgb;}c*=.1;float f=pow(1.-clamp(normalize(cameraPosition-w).y,0.,1.),2.);vec3 r=c*tint*p.x*(.35+.65*f)*(1.-.72*dry);gl_FragColor=vec4(foggy(r,vz),1.);}`,
    } as never,
  })
  const m = r.material as THREE.ShaderMaterial
  m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false
  r.rotation.x = -Math.PI / 2
  r.renderOrder = 1
  return r
}

/** 不动的东西先画进贴图，省得每帧重算。frag 里用 u（0..1）和 NOISE，写 gl_FragColor */
export function bake(r: THREE.WebGLRenderer, w: number, h: number, frag: string, o: { repeat?: boolean; uniforms?: Record<string, THREE.IUniform> } = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 })
  if (o.repeat) t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping
  const m = new THREE.ShaderMaterial({ uniforms: o.uniforms ?? {}, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: NOISE + 'varying vec2 u;' + frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), old = r.getRenderTarget()
  q.frustumCulled = false; s.add(q); r.setRenderTarget(t); r.clear(); r.render(s, new THREE.Camera()); r.setRenderTarget(old)
  m.dispose(); q.geometry.dispose()
  t.texture.addEventListener('dispose', () => t.dispose())
  return t.texture
}
/** 首尾相接的噪声贴图：r、g 两种粗细，纸纹、石纹都能用 */
export const grain = (r: THREE.WebGLRenderer, w = 512) => bake(r, w, w, `float t(vec2 p,float n){vec2 f=fract(p),b=smoothstep(0.,1.,f);vec2 q=p*n;float a=fbm(q),c=fbm(q-vec2(n,0.)),d=fbm(q-vec2(0.,n)),e=fbm(q-vec2(n));return mix(mix(a,c,b.x),mix(d,e,b.x),b.y);}
void main(){gl_FragColor=vec4(t(u,12.),t(u*1.,40.),t(u+.37,5.),1.);}`, { repeat: true })
